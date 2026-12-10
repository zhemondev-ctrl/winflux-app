package space.trendflux.winflux.agent

// Keep the existing report-note limit and never discard a user's words without notice.
const val INTERVIEW_ANSWER_LIMIT = 220

data class InterviewAnswerEdit(val value: String, val accepted: Boolean)

/**
 * Returns the unchanged answer when an edit would exceed the visible per-answer limit.
 * The UI can then explain the rejection instead of silently truncating text.
 */
fun editInterviewAnswer(previous: String, proposed: String): InterviewAnswerEdit =
    if (proposed.length <= INTERVIEW_ANSWER_LIMIT) {
        InterviewAnswerEdit(proposed, true)
    } else {
        InterviewAnswerEdit(previous, false)
    }

/**
 * Dictation is appended rather than replacing a previously entered answer.
 * Oversize transcripts are rejected atomically, so existing work is safe.
 */
fun appendInterviewDictation(previous: String, transcript: String): InterviewAnswerEdit {
    val addition = transcript.trim()
    if (addition.isEmpty()) return InterviewAnswerEdit(previous, false)
    val next = if (previous.isBlank()) addition else previous.trimEnd() + " " + addition
    return editInterviewAnswer(previous, next)
}
