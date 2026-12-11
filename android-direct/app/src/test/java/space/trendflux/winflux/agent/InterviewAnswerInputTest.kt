package space.trendflux.winflux.agent

import org.junit.Assert.*
import org.junit.Test

class InterviewAnswerInputTest {
    @Test fun acceptsExactLimitWithoutDroppingCharacters() {
        val answer = "ক".repeat(INTERVIEW_ANSWER_LIMIT)
        assertEquals(InterviewAnswerEdit(answer, true), editInterviewAnswer("", answer))
    }

    @Test fun rejectsOverLimitWithoutMutatingPreviousText() {
        val previous = "An important client objection"
        assertEquals(
            InterviewAnswerEdit(previous, false),
            editInterviewAnswer(previous, "a".repeat(INTERVIEW_ANSWER_LIMIT + 1)),
        )
    }

    @Test fun dictationAppendsInsteadOfOverwritingTypedAnswer() {
        assertEquals(
            InterviewAnswerEdit("Budget discussed Site visit requested", true),
            appendInterviewDictation("Budget discussed", " Site visit requested "),
        )
    }

    @Test fun overlongDictationCannotErasePriorAnswer() {
        val previous = "Original agent statement"
        assertEquals(
            InterviewAnswerEdit(previous, false),
            appendInterviewDictation(previous, "x".repeat(INTERVIEW_ANSWER_LIMIT)),
        )
    }

    @Test fun blankDictationLeavesExistingTextUnchanged() {
        assertEquals(
            InterviewAnswerEdit("Existing answer", false),
            appendInterviewDictation("Existing answer", "   "),
        )
    }
}
