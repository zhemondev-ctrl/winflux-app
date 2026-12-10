package space.trendflux.winflux.agent

import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Test
import java.util.ArrayDeque
import java.util.Base64

class DakJogReadOnlyApiTest {
    private val userId = "10000000-0000-4000-8000-000000000001"
    private val profileId = "20000000-0000-4000-8000-000000000002"
    private val leadId = "30000000-0000-4000-8000-000000000003"

    private fun jwt(issuer: String = "${DakJogConfig.DATA_URL}/auth/v1"): String {
        val payload = JSONObject().put("sub", userId).put("iss", issuer).toString()
        val encoded = Base64.getUrlEncoder().withoutPadding()
            .encodeToString(payload.toByteArray(Charsets.UTF_8))
        return "header.$encoded.signature"
    }

    private fun store(token: String?): SessionStore = object : SessionStore {
        private var item = token?.let { Session(it, "placeholder-refresh", userId) }
        override fun load(): Session? = item
        override fun save(session: Session) { item = session }
        override fun clear() { item = null }
    }

    private class RecordingTransport(vararg responses: HttpResponse) : Transport {
        val requests = mutableListOf<Pair<String, String>>()
        val authHeaders = mutableListOf<Map<String, String>>()
        private val queue = ArrayDeque(responses.toList())
        override fun send(method: String, url: String, headers: Map<String, String>, body: String?): HttpResponse {
            assertNull(body)
            requests.add(method to url)
            authHeaders.add(headers)
            return queue.removeFirst()
        }
    }

    @Test fun rejectsLegacyWinFluxTokenBeforeNetwork() {
        val t = RecordingTransport()
        val result = DakJogReadOnlyApi(t, store(jwt("https://other.supabase.co/auth/v1")), "sb_publishable_test")
            .assignedLeadPreviews()
        assertEquals(Reply.Fail(Problem.SIGNED_OUT, "wrong_backend_session"), result)
        assertTrue(t.requests.isEmpty())
    }

    @Test fun requiresSignedInSession() {
        val t = RecordingTransport()
        assertEquals(Reply.Fail(Problem.SIGNED_OUT),
            DakJogReadOnlyApi(t, store(null), "sb_publishable_test").assignedLeadPreviews())
        assertTrue(t.requests.isEmpty())
    }

    @Test fun readsOnlyOwnActiveProfileAndAssignedLeads() {
        val profiles = """[{"id":"$profileId","user_id":"$userId","is_active":true,"approval_status":"approved"}]"""
        val leads = """[{"id":"$leadId","name":"Client","phone_number":"01700000000","status":"follow_up","source":"import","updated_at":"2026-12-10T02:00:00Z"}]"""
        val t = RecordingTransport(HttpResponse(200, profiles), HttpResponse(200, leads))
        val result = DakJogReadOnlyApi(t, store(jwt()), "sb_publishable_test").assignedLeadPreviews()
        assertTrue(result is Reply.Ok)
        val value = (result as Reply.Ok).value
        assertEquals(1, value.size)
        assertEquals("follow_up", value.single().status)
        assertTrue(t.requests.all { it.first == "GET" })
        assertTrue(t.requests[0].second.contains("user_id=eq.$userId"))
        assertTrue(t.requests[1].second.contains("assigned_to.eq.$profileId"))
        assertTrue(t.requests[1].second.contains("assigned_agent_id.eq.$profileId"))
        assertTrue(t.authHeaders.all { it["Authorization"] == "Bearer ${jwt()}" })
    }

    @Test fun inactiveProfileCannotReadLeads() {
        val profiles = """[{"id":"$profileId","user_id":"$userId","is_active":false,"approval_status":"approved"}]"""
        val t = RecordingTransport(HttpResponse(200, profiles))
        val result = DakJogReadOnlyApi(t, store(jwt()), "sb_publishable_test").assignedLeadPreviews()
        assertEquals(Reply.Fail(Problem.REFUSED, "profile_inactive"), result)
        assertEquals(1, t.requests.size)
    }

    @Test fun serverAuthorizationFailureStopsImmediately() {
        val t = RecordingTransport(HttpResponse(401, """{"message":"JWT expired"}"""))
        assertEquals(Reply.Fail(Problem.SIGNED_OUT),
            DakJogReadOnlyApi(t, store(jwt()), "sb_publishable_test").assignedLeadPreviews())
        assertEquals(1, t.requests.size)
    }

    @Test fun missingProfileDoesNotFetchLeads() {
        val t = RecordingTransport(HttpResponse(200, "[]"))
        assertEquals(Reply.Fail(Problem.REFUSED, "profile_unavailable"),
            DakJogReadOnlyApi(t, store(jwt()), "sb_publishable_test").assignedLeadPreviews())
        assertEquals(1, t.requests.size)
    }

    @Test fun malformedLeadPayloadFailsClosed() {
        val profiles = """[{"id":"$profileId","user_id":"$userId","is_active":true,"approval_status":"approved"}]"""
        val t = RecordingTransport(HttpResponse(200, profiles), HttpResponse(200, """[{"name":"Missing ID"}]"""))
        assertEquals(Reply.Fail(Problem.SERVER),
            DakJogReadOnlyApi(t, store(jwt()), "sb_publishable_test").assignedLeadPreviews())
    }

    @Test fun rejectsPrivilegedKeyShape() {
        val t = RecordingTransport()
        assertEquals(Reply.Fail(Problem.SERVER),
            DakJogReadOnlyApi(t, store(jwt()), "not-publishable").assignedLeadPreviews())
        assertTrue(t.requests.isEmpty())
    }
    @Test fun readinessDistinguishesConfiguredFromNotConfigured() {
        for (configured in listOf(true, false)) {
            val body = """{"ok":true,"product":"WinFlux AI","contractVersion":1,"databaseReachable":true,"aiConfigured":$configured}"""
            val t = RecordingTransport(HttpResponse(200, body))
            val result = DakJogReadOnlyApi(t, store(jwt()), "sb_publishable_test").readiness()
            val expected = if (configured) WinFluxAiReadiness.CONFIGURED_NOT_VERIFIED else WinFluxAiReadiness.NOT_CONFIGURED
            assertEquals(Reply.Ok(WinFluxReadiness(1, expected)), result)
            assertEquals("GET" to "${DakJogConfig.DATA_URL}/functions/v1/winflux-health", t.requests.single())
            assertEquals("Bearer ${jwt()}", t.authHeaders.single()["Authorization"])
            assertEquals("sb_publishable_test", t.authHeaders.single()["apikey"])
        }
    }

    @Test fun readinessRejectsWrongProjectBeforeNetwork() {
        val t = RecordingTransport()
        val api = DakJogReadOnlyApi(t, store(jwt("https://other.supabase.co/auth/v1")), "sb_publishable_test")
        assertEquals(Reply.Fail(Problem.SIGNED_OUT, "wrong_backend_session"), api.readiness())
        assertTrue(t.requests.isEmpty())
    }

    @Test fun readinessRejectsIncompleteOrInvalidContract() {
        val bodies = listOf(
            """{"ok":true}""",
            """{"ok":true,"product":"WinFlux AI","contractVersion":2,"databaseReachable":true,"aiConfigured":true}""",
            """{"ok":true,"product":"WinFlux AI","contractVersion":1,"databaseReachable":true,"aiConfigured":"true"}""",
            """{"ok":true,"product":"WinFlux AI","contractVersion":1,"databaseReachable":false,"aiConfigured":true}"""
        )
        for (body in bodies) {
            val t = RecordingTransport(HttpResponse(200, body))
            assertEquals(Reply.Fail(Problem.SERVER, "invalid_health_contract"),
                DakJogReadOnlyApi(t, store(jwt()), "sb_publishable_test").readiness())
        }
    }

    @Test fun readinessDistinguishesUnauthorizedAndUnavailable() {
        for ((status, expected) in listOf(401 to Reply.Fail(Problem.SIGNED_OUT),
                403 to Reply.Fail(Problem.REFUSED, "not_authorized"),
                503 to Reply.Fail(Problem.SERVER))) {
            val t = RecordingTransport(HttpResponse(status, "{}"))
            assertEquals(expected, DakJogReadOnlyApi(t, store(jwt()), "sb_publishable_test").readiness())
        }
    }

    @Test fun unapprovedProfileCannotReadLeads() {
        val t = RecordingTransport(HttpResponse(200, """[{"id":"$profileId","user_id":"$userId","is_active":true,"approval_status":"pending"}]"""))
        assertEquals(Reply.Fail(Problem.REFUSED, "profile_inactive"),
            DakJogReadOnlyApi(t, store(jwt()), "sb_publishable_test").assignedLeadPreviews())
        assertEquals(1, t.requests.size)
    }

    @Test fun changedSessionCannotReceivePreviousAccountReadiness() {
        val session = store(jwt())
        val transport = object : Transport {
            override fun send(method: String, url: String, headers: Map<String, String>, body: String?): HttpResponse {
                session.clear()
                return HttpResponse(200, """{"ok":true,"product":"WinFlux AI","contractVersion":1,"databaseReachable":true,"aiConfigured":true}""")
            }
        }
        assertEquals(Reply.Fail(Problem.SIGNED_OUT, "session_changed"),
            DakJogReadOnlyApi(transport, session, "sb_publishable_test").readiness())
    }
}
