package space.trendflux.winflux.agent

import org.junit.Assert.*
import org.junit.Test

class CallReviewKindTest {
    @Test fun preservesDistinctDeviceTypes() {
        assertEquals(CallReviewKind.INCOMING, CallReviewKind.fromDeviceType(1))
        assertEquals(CallReviewKind.OUTGOING, CallReviewKind.fromDeviceType(2))
        assertEquals(CallReviewKind.MISSED, CallReviewKind.fromDeviceType(3))
        assertEquals(CallReviewKind.REJECTED, CallReviewKind.fromDeviceType(5))
        assertEquals(CallReviewKind.BLOCKED, CallReviewKind.fromDeviceType(6))
    }
    @Test fun unsupportedTypesAreNeverInventedAsMissedCalls() {
        for (type in listOf(-1, 0, 4, 7, 99)) assertNull(CallReviewKind.fromDeviceType(type))
    }
    @Test fun onlyOutgoingMatchesAnOutgoingAttemptWindow() {
        assertEquals(listOf(CallReviewKind.OUTGOING), CallReviewKind.values().filter { it.outgoing })
    }
    @Test fun labelsNeverClaimConnection() {
        assertEquals(setOf("incoming", "outgoing", "missed", "rejected", "blocked"),
            CallReviewKind.values().map { it.wireLabel }.toSet())
    }
}
