package space.trendflux.winflux.core

import java.time.Duration
import java.time.Instant
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class ReportRulesTest {
    private val now = Instant.parse("2026-12-09T06:00:00Z")
    private fun draft(result: CallResult?, stage: String = "contacted") =
        ReportDraft(reportId = "r", result = result, stage = stage)
    private fun open(result: CallResult) =
        draft(result).copy(nextAction = NextAction.CALL_BACK, nextDueAt = now.plus(Duration.ofHours(4)))

    @Test fun anOpenLeadNeedsANextActionAndDeadline() {
        val errors = reportErrors(draft(CallResult.NO_ANSWER), now)
        assertEquals(ReportProblem.NEXT_ACTION_REQUIRED, errors[ReportField.NEXT_ACTION])
        assertEquals(ReportProblem.DEADLINE_REQUIRED, errors[ReportField.NEXT_DUE])
        assertTrue(reportErrors(open(CallResult.NO_ANSWER), now).isEmpty())
    }

    @Test fun theDeadlineIsInTheFutureAndWithin14Days() {
        val late = open(CallResult.NO_ANSWER).copy(nextDueAt = now)
        assertEquals(ReportProblem.DEADLINE_PAST, reportErrors(late, now)[ReportField.NEXT_DUE])
        val far = open(CallResult.NO_ANSWER).copy(nextDueAt = now.plus(Duration.ofDays(14)).plusSeconds(1))
        assertEquals(ReportProblem.DEADLINE_TOO_FAR, reportErrors(far, now)[ReportField.NEXT_DUE])
        val edge = open(CallResult.NO_ANSWER).copy(nextDueAt = now.plus(Duration.ofDays(14)))
        assertTrue(reportErrors(edge, now).isEmpty())
    }

    @Test fun aConversationNeedsANote() {
        assertEquals(ReportProblem.NOTE_REQUIRED, reportErrors(open(CallResult.CONNECTED), now)[ReportField.SUMMARY])
        assertTrue(reportErrors(open(CallResult.CONNECTED).copy(summary = "Wants 3 bed"), now).isEmpty())
        val long = open(CallResult.NO_ANSWER).copy(summary = "x".repeat(2001))
        assertEquals(ReportProblem.NOTE_TOO_LONG, reportErrors(long, now)[ReportField.SUMMARY])
    }

    @Test fun aCallbackNeedsTheTimeTheClientAsked() {
        val errors = reportErrors(draft(CallResult.CALLBACK), now)
        assertEquals(ReportProblem.CALLBACK_TIME_REQUIRED, errors[ReportField.NEXT_DUE])
        assertNull(errors[ReportField.NEXT_ACTION])
    }

    @Test fun phoneOffIsNeverTreatedAsWrongNumber() {
        assertTrue(reportErrors(open(CallResult.PHONE_OFF), now).isEmpty())
        assertFalse(CallResult.PHONE_OFF.terminal)
        val wrong = draft(CallResult.WRONG_NUMBER)
        assertEquals(ReportProblem.VERIFY_WRONG_NUMBER, reportErrors(wrong, now)[ReportField.VERIFIED])
        assertTrue(reportErrors(wrong.copy(verified = true), now).isEmpty())
    }

    @Test fun phoneOnlyResultsAreRefusedOnOtherChannels() {
        val message = open(CallResult.PHONE_OFF).copy(channel = Channel.MESSAGE)
        assertEquals(ReportProblem.CALL_ONLY, reportErrors(message, now)[ReportField.RESULT])
        assertFalse(CallResult.WRONG_NUMBER in resultsFor(Channel.MEETING))
        assertEquals(CallResult.entries, resultsFor(Channel.CALL))
    }

    @Test fun notInterestedNeedsAReasonAndOtherNeedsANote() {
        assertEquals(ReportProblem.REASON_REQUIRED, reportErrors(draft(CallResult.NOT_INTERESTED), now)[ReportField.REASON])
        assertTrue(reportErrors(draft(CallResult.NOT_INTERESTED).copy(reason = Reason.UNKNOWN), now).isEmpty())
        val other = draft(CallResult.NOT_INTERESTED).copy(reason = Reason.OTHER)
        assertEquals(ReportProblem.NOTE_REQUIRED, reportErrors(other, now)[ReportField.SUMMARY])
    }

    // Consent: a client who refuses contact ends the lead, with their words on record and no follow-up.
    @Test fun refusalNeedsTheClientsWordsAndTakesNoFollowUp() {
        val refusal = draft(CallResult.DO_NOT_CONTACT)
        assertEquals(ReportProblem.NOTE_REQUIRED, reportErrors(refusal, now)[ReportField.SUMMARY])
        assertTrue(reportErrors(refusal.copy(summary = "Asked not to be called"), now).isEmpty())
        assertTrue(refusal.closesLead)
        assertEquals(Suggestion(null, null), suggestAfter(CallResult.DO_NOT_CONTACT, false, now))
    }

    @Test fun theDiallerOpensOnlyForAnOpenLeadThatAllowsContact() {
        val lead = Lead("1", "Example", "+8801700000101", "", "", "contacted", "u", "", null, null, false)
        assertTrue(canDial(lead))
        assertFalse(canDial(lead.copy(doNotContact = true)))
        assertFalse(canDial(lead.copy(stage = "lost")))
        assertFalse(canDial(lead.copy(stage = "won")))
        assertFalse(canDial(lead.copy(phone = "")))
        assertFalse(canDial(lead.copy(phone = "tel:123;ext=9")))
    }

    @Test fun suggestionsMatchTheWebApp() {
        assertEquals(Suggestion(NextAction.CALL_BACK, now.plus(Duration.ofHours(4))), suggestAfter(CallResult.NO_ANSWER, false, now))
        assertEquals(Suggestion(NextAction.CALL_BACK, now.plus(Duration.ofHours(24))), suggestAfter(CallResult.PHONE_OFF, false, now))
        assertEquals(Suggestion(NextAction.CALL_BACK, null), suggestAfter(CallResult.CALLBACK, false, now))
        assertEquals(Suggestion(NextAction.SEND_DETAILS, now.plus(Duration.ofHours(24))), suggestAfter(CallResult.CONNECTED, true, now))
        assertEquals(Suggestion(NextAction.CALL_BACK, now.plus(Duration.ofHours(72))), suggestAfter(CallResult.CONNECTED, false, now))
    }

    @Test fun lateWorkEscalatesAfter24Hours() {
        assertEquals(ActionStatus.NONE, nextActionStatus(null, now))
        assertEquals(ActionStatus.OVERDUE, nextActionStatus(now.minusSeconds(60), now))
        assertEquals(ActionStatus.ESCALATED, nextActionStatus(now.minus(Duration.ofHours(25)), now))
        assertEquals(ActionStatus.DUE_SOON, nextActionStatus(now.plus(Duration.ofHours(3)), now))
        assertEquals(ActionStatus.UPCOMING, nextActionStatus(now.plus(Duration.ofDays(3)), now))
    }
}
