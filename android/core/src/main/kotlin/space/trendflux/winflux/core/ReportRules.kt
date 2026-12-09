package space.trendflux.winflux.core

import java.time.Duration
import java.time.Instant

// After-call report rules. These mirror src/lib/call-report.ts and the database function
// `lead_report_contact`, which is the one that decides; these copies only give instant feedback.
// The wire values are the server's own: nothing here is mapped to a different result.

enum class Channel(val wire: String) {
    CALL("call"), MESSAGE("message"), MEETING("meeting"), SITE_VISIT("site_visit")
}

enum class CallResult(val wire: String) {
    CONNECTED("connected"), NO_ANSWER("no_answer"), PHONE_OFF("phone_off"), CALLBACK("callback"),
    NOT_INTERESTED("not_interested"), WRONG_NUMBER("wrong_number"), DO_NOT_CONTACT("do_not_contact");

    /** These results end the lead: it is closed as lost and takes no next action. */
    val terminal: Boolean get() = this == WRONG_NUMBER || this == NOT_INTERESTED || this == DO_NOT_CONTACT
}

enum class Reason(val wire: String) {
    PRICE("price"), LOCATION("location"), SIZE("size"), TIMING("timing"),
    BOUGHT_ELSEWHERE("bought_elsewhere"), OTHER("other"), UNKNOWN("unknown")
}

enum class NextAction(val wire: String) {
    CALL_BACK("call_back"), SEND_DETAILS("send_details"), SITE_VISIT("site_visit"), MEETING("meeting"),
    SEND_OFFER("send_offer"), COLLECT_BOOKING("collect_booking"), OTHER("other")
}

enum class ReportField { RESULT, SUMMARY, REASON, VERIFIED, NEXT_ACTION, NEXT_DUE }

enum class ReportProblem {
    CALL_ONLY, NOTE_REQUIRED, NOTE_TOO_LONG, REASON_REQUIRED, VERIFY_WRONG_NUMBER,
    NEXT_ACTION_REQUIRED, DEADLINE_REQUIRED, CALLBACK_TIME_REQUIRED, DEADLINE_PAST, DEADLINE_TOO_FAR
}

const val NEXT_ACTION_MAX_DAYS = 14L
const val SUMMARY_MAX = 2000

fun isClosedStage(stage: String): Boolean = stage == "won" || stage == "lost"

/** "Phone off" and "Wrong number" only describe a phone call. */
fun resultsFor(channel: Channel): List<CallResult> = CallResult.entries.filter {
    channel == Channel.CALL || (it != CallResult.PHONE_OFF && it != CallResult.WRONG_NUMBER)
}

data class ReportDraft(
    /** Made once when the form opens, so a retry or double tap can never save a second report. */
    val reportId: String,
    val channel: Channel = Channel.CALL,
    val result: CallResult? = null,
    val progressed: Boolean = false,
    val summary: String = "",
    val reason: Reason? = null,
    val verified: Boolean = false,
    val stage: String,
    val nextAction: NextAction? = null,
    val nextDueAt: Instant? = null,
) {
    val closesLead: Boolean get() = result?.terminal == true || isClosedStage(stage)
}

/** Field-by-field problems; an empty map means the report can be sent. */
fun reportErrors(draft: ReportDraft, now: Instant): Map<ReportField, ReportProblem> {
    val errors = LinkedHashMap<ReportField, ReportProblem>()
    val result = draft.result
    if (result == null) {
        errors[ReportField.RESULT] = ReportProblem.CALL_ONLY
        return errors
    }
    val summary = draft.summary.trim()
    if (result !in resultsFor(draft.channel)) errors[ReportField.RESULT] = ReportProblem.CALL_ONLY
    if (result == CallResult.WRONG_NUMBER && !draft.verified)
        errors[ReportField.VERIFIED] = ReportProblem.VERIFY_WRONG_NUMBER
    if (result == CallResult.NOT_INTERESTED && draft.reason == null)
        errors[ReportField.REASON] = ReportProblem.REASON_REQUIRED
    val needsNote = result == CallResult.CONNECTED || result == CallResult.DO_NOT_CONTACT ||
        (result == CallResult.NOT_INTERESTED && draft.reason == Reason.OTHER)
    if (needsNote && summary.isEmpty()) errors[ReportField.SUMMARY] = ReportProblem.NOTE_REQUIRED
    else if (summary.length > SUMMARY_MAX) errors[ReportField.SUMMARY] = ReportProblem.NOTE_TOO_LONG
    if (draft.closesLead) return errors

    val callback = result == CallResult.CALLBACK
    if (!callback && draft.nextAction == null)
        errors[ReportField.NEXT_ACTION] = ReportProblem.NEXT_ACTION_REQUIRED
    val due = draft.nextDueAt
    when {
        due == null -> errors[ReportField.NEXT_DUE] =
            if (callback) ReportProblem.CALLBACK_TIME_REQUIRED else ReportProblem.DEADLINE_REQUIRED
        !due.isAfter(now) -> errors[ReportField.NEXT_DUE] = ReportProblem.DEADLINE_PAST
        due.isAfter(now.plus(Duration.ofDays(NEXT_ACTION_MAX_DAYS))) ->
            errors[ReportField.NEXT_DUE] = ReportProblem.DEADLINE_TOO_FAR
    }
    return errors
}

data class Suggestion(val action: NextAction?, val dueAt: Instant?)

/** What the system proposes after a result. A callback has no proposed time: the agent enters it. */
fun suggestAfter(result: CallResult, progressed: Boolean, now: Instant): Suggestion = when {
    result.terminal -> Suggestion(null, null)
    result == CallResult.CALLBACK -> Suggestion(NextAction.CALL_BACK, null)
    result == CallResult.NO_ANSWER -> Suggestion(NextAction.CALL_BACK, now.plus(Duration.ofHours(4)))
    result == CallResult.PHONE_OFF -> Suggestion(NextAction.CALL_BACK, now.plus(Duration.ofHours(24)))
    progressed -> Suggestion(NextAction.SEND_DETAILS, now.plus(Duration.ofHours(24)))
    else -> Suggestion(NextAction.CALL_BACK, now.plus(Duration.ofHours(72)))
}

enum class ActionStatus { NONE, ESCALATED, OVERDUE, DUE_SOON, UPCOMING }

/** Where an open lead's next action stands; "escalated" is more than 24 hours late. */
fun nextActionStatus(dueAt: Instant?, now: Instant): ActionStatus = when {
    dueAt == null -> ActionStatus.NONE
    dueAt.isBefore(now.minus(Duration.ofHours(24))) -> ActionStatus.ESCALATED
    dueAt.isBefore(now) -> ActionStatus.OVERDUE
    dueAt.isBefore(now.plus(Duration.ofHours(24))) -> ActionStatus.DUE_SOON
    else -> ActionStatus.UPCOMING
}

/**
 * Whether the app may open the phone's dialler for this lead. A client who refused contact, a
 * closed lead and a lead without a number are never dialled. The agent still presses Call in the
 * dialler themselves; the app never places, detects, logs or records a call.
 */
fun canDial(lead: Lead): Boolean =
    !lead.doNotContact && !isClosedStage(lead.stage) && lead.phone.matches(Regex("^\\+[1-9][0-9]{7,14}$"))
