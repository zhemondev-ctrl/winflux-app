package space.trendflux.winflux.core

import java.time.Duration
import java.time.Instant
import java.util.UUID
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Assume.assumeTrue
import org.junit.Before
import org.junit.Test

/**
 * The same client the app uses, against a real WinFlux backend with the invented people from
 * db/seed.sql. Runs only when WINFLUX_TEST_BASE_URL names a server on this machine (a draft's own
 * dev server); it refuses any other address so it can never touch the company's data.
 */
class LiveApiTest {
    private val baseUrl = System.getenv("WINFLUX_TEST_BASE_URL") ?: ""
    private val rimasLead = "f0000000-0000-4000-8000-000000000003"   // assigned to rima01
    private val tanvirsLead = "f0000000-0000-4000-8000-000000000004" // assigned to tanvir01

    private fun client() = WinfluxApi(baseUrl, NetTransport(allowLoopbackHttp = true), MemorySessionStore())
    private fun signedIn(loginId: String, pin: String) = client().also {
        assertEquals("fixture $loginId", ApiResult.Ok(false), it.signIn(loginId, pin))
    }
    private fun noAnswer(note: String = "") = ReportDraft(
        reportId = UUID.randomUUID().toString(), result = CallResult.NO_ANSWER, summary = note,
        stage = "qualified", nextAction = NextAction.CALL_BACK, nextDueAt = Instant.now().plus(Duration.ofHours(4)),
    )

    @Before fun onlyOnThisMachine() {
        assumeTrue("WINFLUX_TEST_BASE_URL not set to a local server", Regex("^http://(localhost|127\\.0\\.0\\.1)(:\\d+)?$").matches(baseUrl))
    }

    @Test fun signInNeedsTheRightPinAndWorkNeedsASession() {
        val api = client()
        assertEquals(ApiResult.SignedOut, api.today())
        assertEquals(ApiResult.Refused("invalid", 401), api.signIn("nobody99", "481516"))
        assertFalse(api.signedIn)
        assertEquals(ApiResult.Ok(false), api.signIn("rima01", "481516"))
        val me = (api.me() as ApiResult.Ok).value
        assertEquals("agent", me.membership?.role)
        assertEquals("ok", me.signInState)

        val forged = WinfluxApi(baseUrl, NetTransport(allowLoopbackHttp = true), MemorySessionStore().apply { save(Tokens("a.b.c", "nope")) })
        assertEquals(ApiResult.SignedOut, forged.today())
    }

    @Test fun signOutEndsTheSessionOnTheServer() {
        val store = MemorySessionStore()
        val api = WinfluxApi(baseUrl, NetTransport(allowLoopbackHttp = true), store)
        api.signIn("rima01", "481516")
        val kept = store.load()!!
        api.signOut()
        assertEquals(ApiResult.SignedOut, api.today())
        // The old refresh token must be useless now: a copy of the session cannot be revived.
        val revived = WinfluxApi(baseUrl, NetTransport(allowLoopbackHttp = true), MemorySessionStore().apply { save(Tokens("a.b.c", kept.refreshToken)) })
        assertEquals(ApiResult.SignedOut, revived.today())
    }

    @Test fun aStartingPinOpensNothingButThePinChange() {
        val api = client()
        assertEquals(ApiResult.Ok(true), api.signIn("testnew", "602214"))
        assertEquals("pin_change_required", (api.me() as ApiResult.Ok).value.signInState)
        assertEquals(ApiResult.Refused("pin_change_required", 403), api.today())
        assertEquals(ApiResult.Refused("pin_change_required", 403), api.leads())
    }

    @Test fun anAgentSeesAndReportsOnlyTheirOwnLeads() {
        val rima = signedIn("rima01", "481516")
        val mine = (rima.today() as ApiResult.Ok).value.leads.map { it.id }
        assertTrue(rimasLead in mine)
        assertFalse(tanvirsLead in mine)
        assertFalse(tanvirsLead in (rima.leads() as ApiResult.Ok).value.map { it.id })
        assertEquals(ApiResult.Refused("lead_not_found", 404), rima.lead(tanvirsLead))
        assertEquals(ApiResult.Refused("lead_not_found", 404), rima.report(tanvirsLead, noAnswer()))

        val otherCompany = signedIn("testb1", "314159")
        assertEquals(ApiResult.Refused("lead_not_found", 404), otherCompany.lead(rimasLead))
        assertEquals(ApiResult.Refused("lead_not_found", 404), otherCompany.report(rimasLead, noAnswer()))

        val tanvir = signedIn("tanvir01", "271828")
        assertTrue((tanvir.lead(tanvirsLead) as ApiResult.Ok).value.activities.none { it.summary.startsWith("live-test") })
    }

    @Test fun agentsCannotUseManagerCommands() {
        val rima = signedIn("rima01", "481516")
        assertEquals(ApiResult.Refused("manager_only", 403), rima.team())
        assertEquals(ApiResult.Refused("manager_only", 403), rima.assign(rimasLead, "a0000000-0000-4000-8000-000000000003"))
    }

    @Test fun aRepeatedReportIsSavedOnceAndSetsTheNextAction() {
        val rima = signedIn("rima01", "481516")
        val note = "live-test ${UUID.randomUUID()}"
        val draft = noAnswer(note)
        assertEquals(ApiResult.Ok(false), rima.report(rimasLead, draft))
        assertEquals(ApiResult.Ok(true), rima.report(rimasLead, draft))
        val detail = (rima.lead(rimasLead) as ApiResult.Ok).value
        assertEquals(1, detail.activities.count { it.summary == note })
        assertEquals("call_back", detail.lead.nextAction)
        assertTrue(detail.lead.nextDueAt!!.isAfter(Instant.now()))
    }

    @Test fun anOpenLeadIsNeverSavedWithoutANextStep() {
        val rima = signedIn("rima01", "481516")
        val before = (rima.lead(rimasLead) as ApiResult.Ok).value.activities.size
        assertEquals(ApiResult.Refused("next_action_required", 422), rima.report(rimasLead, noAnswer().copy(nextDueAt = null)))
        assertEquals(ApiResult.Refused("next_action_required", 422), rima.report(rimasLead, noAnswer().copy(nextAction = null)))
        assertEquals(ApiResult.Refused("summary_required", 422), rima.report(rimasLead, noAnswer().copy(result = CallResult.CONNECTED)))
        assertEquals(before, (rima.lead(rimasLead) as ApiResult.Ok).value.activities.size)
    }
}
