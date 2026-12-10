package space.trendflux.winflux.agent

import org.json.JSONArray
import org.json.JSONException
import org.json.JSONObject
import java.io.IOException
import java.util.Base64

/**
 * Read-only, opt-in compatibility adapter for the active DakJog Supabase schema.
 *
 * IMPORTANT: this does not implement employee ID/PIN login, call reporting, assignment,
 * do-not-contact verification or AI. Do not use it to enable dialling or submissions.
 * All requests use a Supabase Auth user JWT belonging to THIS project; RLS remains authoritative.
 */
data class DakJogLeadPreview(
    val id: String,
    val name: String,
    val phone: String,
    val status: String,
    val source: String,
    val updatedAt: String,
)

enum class WinFluxAiReadiness { CONFIGURED_NOT_VERIFIED, NOT_CONFIGURED }

data class WinFluxReadiness(val contractVersion: Int, val ai: WinFluxAiReadiness)

class DakJogReadOnlyApi(
    private val transport: Transport,
    private val sessions: SessionStore,
    private val publishableKey: String = DakJogConfig.PUBLIC_KEY,
) {
    /**
     * No secrets or customer information cross this endpoint. AI configured means only
     * that a server-side key exists, not that an AI request has succeeded.
     */
    fun readiness(): Reply<WinFluxReadiness> {
        val current = sessions.load() ?: return Reply.Fail(Problem.SIGNED_OUT)
        if (dakJogUserId(current.accessToken) != current.userId)
            return Reply.Fail(Problem.SIGNED_OUT, "wrong_backend_session")
        if (!publishableKey.startsWith("sb_publishable_")) return Reply.Fail(Problem.SERVER)
        val headers = mapOf("apikey" to publishableKey, "Authorization" to "Bearer ${current.accessToken}")
        return try {
            val response = transport.send("GET", "${DakJogConfig.DATA_URL}/functions/v1/winflux-health", headers, null)
            if (sessions.load() != current) return Reply.Fail(Problem.SIGNED_OUT, "session_changed")
            if (response.status !in 200..299) return failForStatus(response.status)
            val json = JSONObject(response.body)
            if (json.opt("ok") != true || json.opt("databaseReachable") != true ||
                json.optString("product") != "WinFlux AI" || json.opt("contractVersion") != 1 ||
                json.opt("aiConfigured") !is Boolean
            ) return Reply.Fail(Problem.SERVER, "invalid_health_contract")
            val ai = if (json.getBoolean("aiConfigured")) WinFluxAiReadiness.CONFIGURED_NOT_VERIFIED
                else WinFluxAiReadiness.NOT_CONFIGURED
            Reply.Ok(WinFluxReadiness(1, ai))
        } catch (_: IOException) {
            Reply.Fail(Problem.OFFLINE)
        } catch (_: JSONException) {
            Reply.Fail(Problem.SERVER, "invalid_health_contract")
        }
    }

    fun assignedLeadPreviews(): Reply<List<DakJogLeadPreview>> {
        val current = sessions.load() ?: return Reply.Fail(Problem.SIGNED_OUT)
        val userId = dakJogUserId(current.accessToken)
            ?: return Reply.Fail(Problem.SIGNED_OUT, "wrong_backend_session")
        if (userId != current.userId) return Reply.Fail(Problem.SIGNED_OUT, "wrong_backend_session")
        if (!publishableKey.startsWith("sb_publishable_")) return Reply.Fail(Problem.SERVER)
        val headers = mapOf("apikey" to publishableKey, "Authorization" to "Bearer ${current.accessToken}")
        return try {
            val profileResponse = transport.send(
                "GET",
                "${DakJogConfig.DATA_URL}/rest/v1/profiles?select=id,user_id,is_active,approval_status&user_id=eq.$userId&limit=2",
                headers,
                null,
            )
            if (sessions.load() != current) return Reply.Fail(Problem.SIGNED_OUT, "session_changed")
            val profileBody = accepted(profileResponse) ?: return failForStatus(profileResponse.status)
            val profiles = JSONArray(profileBody)
            if (profiles.length() != 1) return Reply.Fail(Problem.REFUSED, "profile_unavailable")
            val profile = profiles.getJSONObject(0)
            val profileId = profile.optString("id")
            if (profile.optString("user_id") != userId || !WinFluxApi.isUuid(profileId) ||
                profile.opt("is_active") != true || profile.optString("approval_status") != "approved"
            ) return Reply.Fail(Problem.REFUSED, "profile_inactive")

            // Both owner columns are used by this project's current RLS. This query does not
            // confer permission; the server enforces the authenticated user's row visibility.
            val url = "${DakJogConfig.DATA_URL}/rest/v1/leads?" +
                "select=id,name,phone_number,status,source,updated_at&" +
                "or=(assigned_to.eq.$profileId,and(assigned_to.is.null,assigned_agent_id.eq.$profileId))&" +
                "order=updated_at.desc&limit=100"
            val leadsResponse = transport.send("GET", url, headers, null)
            if (sessions.load() != current) return Reply.Fail(Problem.SIGNED_OUT, "session_changed")
            val leadsBody = accepted(leadsResponse) ?: return failForStatus(leadsResponse.status)
            val leads = JSONArray(leadsBody)
            val mapped = (0 until leads.length()).map { index ->
                val lead = leads.getJSONObject(index)
                val leadId = lead.getString("id")
                if (!WinFluxApi.isUuid(leadId)) throw JSONException("Invalid lead id")
                DakJogLeadPreview(
                    id = leadId,
                    name = lead.getString("name"),
                    phone = lead.getString("phone_number"),
                    status = lead.getString("status"),
                    source = lead.optString("source"),
                    updatedAt = lead.optString("updated_at"),
                )
            }
            Reply.Ok(mapped)
        } catch (_: IOException) {
            Reply.Fail(Problem.OFFLINE)
        } catch (_: JSONException) {
            Reply.Fail(Problem.SERVER)
        }
    }

    private fun accepted(response: HttpResponse): String? =
        response.body.takeIf { response.status in 200..299 }

    private fun failForStatus(status: Int): Reply.Fail = when (status) {
        401 -> Reply.Fail(Problem.SIGNED_OUT)
        403 -> Reply.Fail(Problem.REFUSED, "not_authorized")
        else -> Reply.Fail(Problem.SERVER)
    }
}

/** Client-side origin check is only a routing safeguard; Supabase verifies JWT signatures. */
fun dakJogUserId(token: String): String? {
    return try {
        val segment = token.split(".").getOrNull(1) ?: return null
        val payload = JSONObject(String(Base64.getUrlDecoder().decode(segment), Charsets.UTF_8))
        val userId = payload.optString("sub")
        userId.takeIf {
            WinFluxApi.isUuid(it) &&
                payload.optString("iss") == "${DakJogConfig.DATA_URL}/auth/v1"
        }
    } catch (_: Exception) {
        null
    }
}
