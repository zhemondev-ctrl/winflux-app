package space.trendflux.winflux.agent

import org.junit.Assert.*
import org.junit.Test

class GuidedInterviewTest {
    @Test fun asksRelevantQuestionsOnly() {
        assertEquals(listOf("attempt"), interviewQuestions(CallResult.NO_ANSWER).map { it.id })
        assertTrue(interviewQuestions(CallResult.CONNECTED).any { it.id == "budget" })
        assertTrue(interviewQuestions(CallResult.CALLBACK).any { it.id == "callback" })
        assertFalse(interviewQuestions(CallResult.DO_NOT_CONTACT).any { it.id == "budget" })
    }
    @Test fun retainsOtherNotesAndReplacesInterview() {
        val q = interviewQuestions(CallResult.NO_ANSWER)
        val first = mergeInterview("Existing device evidence", q, listOf("First attempt"), false)!!
        val second = mergeInterview(first, q, listOf("Second attempt"), false)!!
        assertTrue(second.contains("Existing device evidence"))
        assertTrue(second.contains("Second attempt"))
        assertFalse(second.contains("First attempt"))
    }
    @Test fun refusesBlankOrOverflow() {
        val q = interviewQuestions(CallResult.NO_ANSWER)
        assertNull(mergeInterview("", q, listOf(""), false))
        assertNull(mergeInterview("x".repeat(SUMMARY_MAX), q, listOf("a"), false))
        assertEquals(q, interviewMissing(q, listOf("")))
    }

    @Test fun rejectsIncompleteOrReversedMarkers() {
        val start = "[Guided interview / agent report]"
        val end = "[End guided interview]"
        val q = interviewQuestions(CallResult.NO_ANSWER)
        for (notes in listOf("Evidence $start", "$end Evidence", "$end old $start")) {
            assertNull(mergeInterview(notes, q, listOf("New answer"), false))
        }
    }

    @Test fun rejectsDuplicateOrNestedBlocks() {
        val start = "[Guided interview / agent report]"
        val end = "[End guided interview]"
        val q = interviewQuestions(CallResult.NO_ANSWER)
        for (notes in listOf("$start old $end $start other $end",
                "$start $start old $end", "$start old $end $end",
                "$start $start old $end $end")) {
            assertNull(mergeInterview(notes, q, listOf("New answer"), false))
        }
    }

    @Test fun rejectsMarkersInjectedThroughAnswer() {
        val q = interviewQuestions(CallResult.NO_ANSWER)
        for (marker in listOf("[Guided interview / agent report]", "[End guided interview]")) {
            assertNull(mergeInterview("Device evidence", q, listOf("Answer $marker"), false))
        }
    }

    @Test fun preservesNotesOnBothSidesAndRepeatedMergeIsIdempotent() {
        val q = interviewQuestions(CallResult.NO_ANSWER)
        val first = mergeInterview("Before", q, listOf("Old answer"), false)!!
        val second = mergeInterview("$first\n\nAfter", q, listOf("New answer"), false)!!
        assertTrue(second.startsWith("Before"))
        assertTrue(second.contains("After"))
        assertFalse(second.contains("Old answer"))
        assertEquals(second, mergeInterview(second, q, listOf("New answer"), false))
    }
}
