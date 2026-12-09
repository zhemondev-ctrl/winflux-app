package space.trendflux.winflux.core

import java.io.IOException
import java.time.Instant
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** The client's own behaviour against a scripted server: what it sends and how it treats answers. */
class WinfluxApiTest {
    private data class Sent(val method: String, val path: String, val bearer: String?, val body: String?)

    private class Script(val answer: (Sent) -> HttpReply) : Transport {
        val sent = mutableListOf<Sent>()
        override fun send(method: String, url: String, bearer: String?, jsonBody: String?): HttpReply {
            val call = Sent(method, url.substringAfter("/api/public/mobile/v1/"), bearer, jsonBody)
            sent += call
            return answer(call)
        }
    }

    private val ok = HttpReply(200, """{"ok":true}""")
    private fun refused(status: Int, code: String) = HttpReply(status, """{"ok":false,"code":"$code"}""")
    private fun api(store: SessionStore, answer: (Sent) -> HttpReply): Pair<WinfluxApi, Script> {
        val script = Script(answer)
        return WinfluxApi("https://winflux.test/", script, store) to script
    }
    private fun signedInStore() = MemorySessionStore().apply { save(Tokens("old-access", "old-refresh")) }

    @Test fun signInKeepsTheSessionAndNeverThePin() {
        val store = MemorySessionStore()
        val (api, script) = api(store) {
            HttpReply(200, """{"ok":true,"accessToken":"a.b.c","refreshToken":"r1","mustChange":true}""")
        }
        assertEquals(ApiResult.Ok(true), api.signIn(" Rima01 ", "481516"))
        assertEquals(Tokens("a.b.c", "r1"), store.load())
        assertEquals("""{"loginId":"rima01","pin":"481516"}""", script.sent.single().body)
        assertNull(script.sent.single().bearer)
        assertFalse(store.load().toString().contains("481516"))
    }

    @Test fun aWrongPinStoresNothing() {
        val store = MemorySessionStore()
        val (api, _) = api(store) { refused(401, "invalid") }
        assertEquals(ApiResult.Refused("invalid", 401), api.signIn("rima01", "000000"))
        assertNull(store.load())
        assertFalse(api.signedIn)
    }

    @Test fun withoutASessionNothingIsSent() {
        val (api, script) = api(MemorySessionStore()) { ok }
        assertEquals(ApiResult.SignedOut, api.today())
        assertTrue(script.sent.isEmpty())
    }

    @Test fun anExpiredSessionIsRenewedOnceAndTheRequestRepeated() {
        val store = signedInStore()
        val (api, script) = api(store) { call ->
            when {
                call.path == "session/refresh" -> HttpReply(200, """{"ok":true,"accessToken":"new-access","refreshToken":"new-refresh"}""")
                call.bearer == "old-access" -> refused(401, "unauthorized")
                else -> HttpReply(200, """{"ok":true,"contactsToday":2,"leads":[]}""")
            }
        }
        assertEquals(ApiResult.Ok(Today(null, 2, emptyList())), api.today())
        assertEquals(listOf("today", "session/refresh", "today"), script.sent.map { it.path })
        assertEquals("new-access", script.sent.last().bearer)
        assertEquals(Tokens("new-access", "new-refresh"), store.load())
    }

    @Test fun anEndedSessionIsForgottenOnThePhone() {
        val store = signedInStore()
        val (api, _) = api(store) { refused(401, "unauthorized") }
        assertEquals(ApiResult.SignedOut, api.leads())
        assertNull(store.load())
    }

    @Test fun noNetworkKeepsTheSessionAndClaimsNothing() {
        val store = signedInStore()
        val (api, _) = api(store) { throw IOException("no route") }
        assertEquals(ApiResult.Offline, api.today())
        assertEquals(Tokens("old-access", "old-refresh"), store.load())

        val (flaky, _) = api(store) { call ->
            if (call.path == "session/refresh") throw IOException("timeout") else refused(401, "unauthorized")
        }
        assertEquals(ApiResult.Offline, flaky.today())
        assertEquals(Tokens("old-access", "old-refresh"), store.load())
    }

    @Test fun aHeldBackSessionIsReportedWithTheServersWord() {
        val (api, _) = api(signedInStore()) { refused(403, "pin_change_required") }
        val reply = api.today()
        assertEquals(ApiResult.Refused("pin_change_required", 403), reply)
        assertTrue((reply as ApiResult.Refused).code in HELD_BACK_CODES)
    }

    @Test fun aRetriedReportCarriesTheSameIdSoItIsSavedOnce() {
        val (api, script) = api(signedInStore()) { call ->
            if (script(call)) HttpReply(200, """{"ok":true,"already":false}""") else HttpReply(200, """{"ok":true,"already":true}""")
        }
        val due = Instant.parse("2026-12-10T06:00:00Z")
        val draft = ReportDraft(
            reportId = "11111111-1111-4111-8111-111111111111", result = CallResult.NO_ANSWER,
            stage = "contacted", nextAction = NextAction.CALL_BACK, nextDueAt = due,
        )
        assertEquals(ApiResult.Ok(false), api.report("lead-1", draft))
        assertEquals(ApiResult.Ok(true), api.report("lead-1", draft))
        assertEquals(2, script.sent.size)
        assertEquals(script.sent[0].body, script.sent[1].body)
        val body = script.sent[0].body!!
        assertTrue(body.contains(""""reportId":"11111111-1111-4111-8111-111111111111""""))
        assertTrue(body.contains(""""result":"no_answer""""))
        assertTrue(body.contains(""""nextAction":"call_back""""))
        assertTrue(body.contains(""""nextDueAt":"2026-12-10T06:00:00Z""""))
        assertEquals("leads/lead-1/report", script.sent[0].path)
    }
    private var first = true
    private fun script(@Suppress("UNUSED_PARAMETER") call: Sent): Boolean = first.also { first = false }

    @Test fun aRefusalIsSentWithoutAnyFollowUp() {
        val (api, script) = api(signedInStore()) { HttpReply(200, """{"ok":true,"already":false}""") }
        val draft = ReportDraft(
            reportId = "r", result = CallResult.DO_NOT_CONTACT, summary = "Asked not to be called",
            stage = "contacted", nextAction = NextAction.CALL_BACK, nextDueAt = Instant.parse("2026-12-10T06:00:00Z"),
        )
        api.report("lead-1", draft)
        val body = script.sent.single().body!!
        assertTrue(body.contains(""""result":"do_not_contact""""))
        assertTrue(body.contains(""""nextAction":"""""))
        assertTrue(body.contains(""""nextDueAt":null"""))
    }

    @Test fun theServersRefusalIsPassedOnUnchanged() {
        val (api, _) = api(signedInStore()) { refused(422, "do_not_contact") }
        val draft = ReportDraft(reportId = "r", result = CallResult.NO_ANSWER, stage = "contacted")
        assertEquals(ApiResult.Refused("do_not_contact", 422), api.report("lead-1", draft))
        val (other, _) = api(signedInStore()) { refused(404, "lead_not_found") }
        assertEquals(ApiResult.Refused("lead_not_found", 404), other.lead("someone-elses"))
    }

    @Test fun aSiteWithoutTheServiceIsNamedAsSuch() {
        val (api, _) = api(MemorySessionStore()) { HttpReply(404, "<html>Not found</html>") }
        assertEquals(ApiResult.Refused("service_missing", 404), api.signIn("rima01", "481516"))
    }

    @Test fun signOutForgetsTheSessionEvenWithoutNetwork() {
        val store = signedInStore()
        val (api, script) = api(store) { throw IOException("offline") }
        api.signOut()
        assertNull(store.load())
        assertEquals("session/sign-out", script.sent.single().path)
    }

    @Test fun leadsAndBriefsAreRead() {
        val (api, _) = api(signedInStore()) { call ->
            if (call.path.endsWith("/brief")) HttpReply(200, """{"ok":true,"brief":{"known":["3 bed"],"missing":["budget"],"script":"Hello","expectedAction":"Visit"}}""")
            else HttpReply(200, """{"ok":true,"lead":{"id":"L","full_name":"Example","phone_e164":"+8801700000101","stage":"contacted","do_not_contact":true,"next_follow_up_at":"2026-12-10T06:00:00+00:00","notes":null},"activities":[{"id":7,"outcome":"spoke","result":null,"summary":"Talked"}]}""")
        }
        val detail = (api.lead("L") as ApiResult.Ok).value
        assertEquals("Example", detail.lead.fullName)
        assertTrue(detail.lead.doNotContact)
        assertEquals(Instant.parse("2026-12-10T06:00:00Z"), detail.lead.nextDueAt)
        assertEquals("", detail.lead.notes)
        assertEquals("spoke", detail.activities.single().result)
        assertEquals(Brief(listOf("3 bed"), listOf("budget"), "Hello", "Visit"), (api.brief("L", "bn") as ApiResult.Ok).value)
    }

    @Test fun onlyHttpsLeavesThePhone() {
        val error = runCatching { NetTransport().send("GET", "http://winflux.test/api", null, null) }.exceptionOrNull()
        assertTrue(error is IOException)
        val local = runCatching { NetTransport().send("GET", "http://127.0.0.1:9/api", null, null) }.exceptionOrNull()
        assertEquals("Only https addresses are allowed", local?.message)
    }
}
