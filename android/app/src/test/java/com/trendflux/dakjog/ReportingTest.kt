package com.trendflux.dakjog

import org.junit.Assert.*
import org.junit.Test
import java.time.Instant
import java.time.Duration

class ReportingTest {
    private val now = Instant.parse("2026-12-09T00:00:00Z")
    private val due = now.plus(Duration.ofDays(1))
    @Test fun connectedRequiresNote() {
        assertTrue(validateReport(Report(Outcome.SPOKE, nextDue = due), now).isNotEmpty())
    }
    @Test fun phoneOffIsNotWrongNumber() {
        assertTrue(validateReport(Report(Outcome.PHONE_OFF, nextDue = due), now).isEmpty())
        assertTrue(validateReport(Report(Outcome.WRONG_NUMBER, nextDue = due), now).isNotEmpty())
    }
    @Test fun refusalBlocksCallback() {
        assertTrue(validateReport(Report(Outcome.NO_ANSWER, consent = Consent.REFUSED,
            nextAction = NextAction.CALLBACK, nextDue = due), now).isNotEmpty())
        assertTrue(validateReport(Report(Outcome.NO_ANSWER, consent = Consent.REFUSED,
            nextAction = NextAction.STOP), now).isEmpty())
    }
    @Test fun unknownConsentDoesNotAuthorizeOutbound() {
        assertTrue(validateReport(Report(Outcome.CALLBACK,
            nextAction = NextAction.CALLBACK, nextDue = due), now).isNotEmpty())
    }
    @Test fun deadlineMustBeInWindow() {
        assertTrue(validateReport(Report(Outcome.NO_ANSWER, nextDue = now), now).isNotEmpty())
        assertTrue(validateReport(Report(Outcome.NO_ANSWER,
            nextDue = now.plus(Duration.ofDays(15))), now).isNotEmpty())
    }
}
