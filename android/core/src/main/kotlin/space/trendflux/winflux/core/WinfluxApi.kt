package space.trendflux.winflux.core

import java.io.IOException
import java.net.HttpURLConnection
import java.net.URI
import java.net.URLEncoder
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put

/** What came back from the server, or why nothing did. */
sealed class ApiResult<out T> {
    data class Ok<T>(val value: T) : ApiResult<T>()
    /** The server answered and said no; `code` is its own word for why (for example `lead_not_found`). */
    data class Refused(val code: String, val status: Int) : ApiResult<Nothing>()
    /** The session is over: the person has to sign in again. */
    data object SignedOut : ApiResult<Nothing>()
    /** No answer from the server (no network, timeout). Nothing was confirmed either way. */
    data object Offline : ApiResult<Nothing>()
}

data class HttpReply(val status: Int, val body: String)

fun interface Transport {
    @Throws(IOException::class)
    fun send(method: String, url: String, bearer: String?, jsonBody: String?): HttpReply
}

/** Where the session is kept between launches. The Android app keeps it encrypted. */
interface SessionStore {
    fun load(): Tokens?
    fun save(tokens: Tokens)
    fun clear()
}

class MemorySessionStore : SessionStore {
    @Volatile private var tokens: Tokens? = null
    override fun load() = tokens
    override fun save(tokens: Tokens) { this.tokens = tokens }
    override fun clear() { tokens = null }
}

/** Plain HTTPS. An address that is not https is refused unless the caller is a test on this machine. */
class NetTransport(private val allowLoopbackHttp: Boolean = false) : Transport {
    override fun send(method: String, url: String, bearer: String?, jsonBody: String?): HttpReply {
        val target = URI(url).toURL()
        val loopback = target.host == "localhost" || target.host == "127.0.0.1"
        if (target.protocol != "https" && !(allowLoopbackHttp && loopback))
            throw IOException("Only https addresses are allowed")
        val connection = target.openConnection() as HttpURLConnection
        try {
            connection.requestMethod = method
            connection.connectTimeout = 15_000
            connection.readTimeout = 30_000
            connection.instanceFollowRedirects = false
            connection.setRequestProperty("Accept", "application/json")
            if (bearer != null) connection.setRequestProperty("Authorization", "Bearer $bearer")
            if (jsonBody != null) {
                connection.doOutput = true
                connection.setRequestProperty("Content-Type", "application/json; charset=utf-8")
                connection.outputStream.use { it.write(jsonBody.toByteArray(Charsets.UTF_8)) }
            }
            val status = connection.responseCode
            val stream = if (status >= 400) connection.errorStream else connection.inputStream
            val body = stream?.use { it.readBytes().toString(Charsets.UTF_8) } ?: ""
            return HttpReply(status, body)
        } finally {
            connection.disconnect()
        }
    }
}

/**
 * The phone app's only door to WinFlux: the site's own `/api/public/mobile/v1` routes. It holds no
 * key of its own; every call carries the signed-in person's session, and the server and database
 * decide what that person may see or change.
 */
class WinfluxApi(baseUrl: String, private val transport: Transport, private val store: SessionStore) {
    private val root = baseUrl.trimEnd('/') + "/api/public/mobile/v1/"
    private val refreshLock = Any()

    val signedIn: Boolean get() = store.load() != null

    fun signIn(loginId: String, pin: String): ApiResult<Boolean> {
        val body = buildJsonObject { put("loginId", loginId.trim().lowercase()); put("pin", pin) }
        return when (val reply = open("POST", "session/sign-in", null, body)) {
            is ApiResult.Ok -> {
                val access = reply.value.text("accessToken")
                val refresh = reply.value.text("refreshToken")
                if (access.isEmpty() || refresh.isEmpty()) ApiResult.Refused("failed", 500)
                else {
                    store.save(Tokens(access, refresh))
                    ApiResult.Ok(reply.value.flag("mustChange"))
                }
            }
            is ApiResult.Refused -> reply
            ApiResult.Offline -> ApiResult.Offline
            ApiResult.SignedOut -> ApiResult.Refused("invalid", 401)
        }
    }

    /** Ends the session on the server when it can be reached, and always forgets it on this phone. */
    fun signOut() {
        val tokens = store.load()
        if (tokens != null) runCatching { transport.send("POST", root + "session/sign-out", tokens.accessToken, "{}") }
        store.clear()
    }

    fun changePin(current: String, next: String): ApiResult<Unit> =
        authed("POST", "session/change-pin", buildJsonObject { put("current", current); put("next", next) }).map { }

    fun me(): ApiResult<Me> = authed("GET", "me").map { json ->
        Me(
            userId = json.text("userId"),
            signInState = json.text("signInState"),
            membership = json.obj("membership")?.let {
                Membership(it.text("role"), it.text("displayName"), it.text("orgName"))
            },
        )
    }

    fun today(): ApiResult<Today> = authed("GET", "today").map { json ->
        Today(json.instant("serverTime"), json.number("contactsToday"), json.list("leads").map(Lead::from))
    }

    fun leads(search: String = "", stage: String = ""): ApiResult<List<Lead>> {
        val query = listOf("q" to search.trim(), "stage" to stage).filter { it.second.isNotEmpty() }
            .joinToString("&") { "${it.first}=${URLEncoder.encode(it.second, "UTF-8")}" }
        return authed("GET", if (query.isEmpty()) "leads" else "leads?$query").map { it.list("leads").map(Lead::from) }
    }

    fun lead(leadId: String): ApiResult<LeadDetail> = authed("GET", "leads/$leadId").map { json ->
        LeadDetail(Lead.from(json.obj("lead") ?: JsonObject(emptyMap())), json.list("activities").map(Activity::from))
    }

    /** Sends an after-call report. `true` means the server had already saved this very report. */
    fun report(leadId: String, draft: ReportDraft): ApiResult<Boolean> {
        val result = draft.result ?: return ApiResult.Refused("invalid_activity", 422)
        val body = buildJsonObject {
            put("reportId", draft.reportId)
            put("channel", draft.channel.wire)
            put("result", result.wire)
            put("progressed", draft.progressed)
            put("summary", draft.summary.trim())
            put("reason", draft.reason?.wire ?: "")
            put("verified", draft.verified)
            put("stage", draft.stage)
            put("nextAction", if (draft.closesLead) "" else draft.nextAction?.wire ?: "")
            val due = if (draft.closesLead) null else draft.nextDueAt
            put("nextDueAt", due?.let { JsonPrimitive(it.toString()) } ?: kotlinx.serialization.json.JsonNull)
        }
        return authed("POST", "leads/$leadId/report", body).map { it.flag("already") }
    }

    /** A before-call brief drafted by the server's AI from this lead's recorded facts only. */
    fun brief(leadId: String, language: String): ApiResult<Brief> =
        authed("POST", "leads/$leadId/brief", buildJsonObject { put("language", language) }).map { json ->
            val brief = json.obj("brief") ?: JsonObject(emptyMap())
            Brief(brief.strings("known"), brief.strings("missing"), brief.text("script"), brief.text("expectedAction"))
        }

    fun reports(): ApiResult<List<Activity>> = authed("GET", "reports").map { it.list("reports").map(Activity::from) }

    fun intelligence(): ApiResult<Intelligence> = authed("GET", "intelligence").map { json ->
        val summary = json.obj("summary") ?: JsonObject(emptyMap())
        val week = json.obj("last7Days") ?: JsonObject(emptyMap())
        Intelligence(
            counts = summary.keys.associateWith { summary.number(it) },
            contacts = week.number("contacts"),
            reached = week.number("reached"),
            progressed = week.number("progressed"),
            progressRate = week.number("progressRate"),
        )
    }

    /** Manager only; the server answers `manager_only` to anyone else. */
    fun team(): ApiResult<List<TeamMember>> = authed("GET", "team").map { json ->
        json.list("members").map { TeamMember(it.text("user_id"), it.text("display_name"), it.text("role"), it.flag("active")) }
    }

    /** Manager only, and only after the manager confirmed it on screen. */
    fun assign(leadId: String, assigneeId: String): ApiResult<Unit> =
        authed("POST", "leads/$leadId/assign", buildJsonObject { put("assigneeId", assigneeId); put("confirmed", true) }).map { }

    private fun <T, R> ApiResult<T>.map(transform: (T) -> R): ApiResult<R> = when (this) {
        is ApiResult.Ok -> ApiResult.Ok(transform(value))
        is ApiResult.Refused -> this
        ApiResult.SignedOut -> ApiResult.SignedOut
        ApiResult.Offline -> ApiResult.Offline
    }

    private fun open(method: String, path: String, bearer: String?, body: JsonObject?): ApiResult<JsonObject> {
        val reply = try {
            transport.send(method, root + path, bearer, body?.toString())
        } catch (_: IOException) {
            return ApiResult.Offline
        }
        val json = runCatching { Json.parseToJsonElement(reply.body) as? JsonObject }.getOrNull()
        if (reply.status in 200..299 && json != null && json.flag("ok")) return ApiResult.Ok(json)
        if (reply.status == 401 && bearer != null) return ApiResult.SignedOut
        // A page that is not this API (for example a site that has not been updated yet) has no code.
        val code = json?.text("code")?.ifEmpty { null } ?: if (reply.status == 404) "service_missing" else "failed"
        return ApiResult.Refused(code, reply.status)
    }

    private fun authed(method: String, path: String, body: JsonObject? = null): ApiResult<JsonObject> {
        val tokens = store.load() ?: return ApiResult.SignedOut
        val first = open(method, path, tokens.accessToken, body)
        if (first !is ApiResult.SignedOut) return first
        // The short-lived access token ran out: renew once, then repeat the same request.
        val renewed = renew(tokens) ?: return ApiResult.Offline
        if (!renewed) {
            store.clear()
            return ApiResult.SignedOut
        }
        val again = open(method, path, store.load()?.accessToken ?: return ApiResult.SignedOut, body)
        if (again is ApiResult.SignedOut) store.clear()
        return again
    }

    /** true = renewed, false = the server ended the session, null = server not reachable. */
    private fun renew(stale: Tokens): Boolean? = synchronized(refreshLock) {
        val current = store.load() ?: return false
        if (current != stale) return true // another request already renewed it
        val body = buildJsonObject { put("refreshToken", current.refreshToken) }
        when (val reply = open("POST", "session/refresh", null, body)) {
            is ApiResult.Ok -> {
                val access = reply.value.text("accessToken")
                val refresh = reply.value.text("refreshToken")
                if (access.isEmpty() || refresh.isEmpty()) false
                else { store.save(Tokens(access, refresh)); true }
            }
            ApiResult.Offline -> null
            is ApiResult.Refused -> if (reply.status == 401) false else null
            ApiResult.SignedOut -> false
        }
    }
}

/** Sign-in states in which the server holds all work data back. */
val HELD_BACK_CODES = setOf("pin_change_required", "pin_expired", "session_ended")

