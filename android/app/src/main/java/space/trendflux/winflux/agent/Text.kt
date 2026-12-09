package space.trendflux.winflux.agent

import androidx.compose.runtime.Composable
import androidx.compose.runtime.ReadOnlyComposable
import androidx.compose.runtime.compositionLocalOf
import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.util.Locale
import space.trendflux.winflux.core.ActionStatus
import space.trendflux.winflux.core.CallResult
import space.trendflux.winflux.core.Channel
import space.trendflux.winflux.core.NextAction
import space.trendflux.winflux.core.Reason
import space.trendflux.winflux.core.ReportProblem

// Bangla first; English is the second language, switched from the profile screen.
enum class Lang { BN, EN }

val LocalLang = compositionLocalOf { Lang.BN }

@Composable @ReadOnlyComposable
fun tr(bn: String, en: String): String = if (LocalLang.current == Lang.BN) bn else en

fun Lang.pick(bn: String, en: String): String = if (this == Lang.BN) bn else en

fun Lang.result(wire: String): String = when (wire) {
    CallResult.CONNECTED.wire, "spoke" -> pick("কথা হয়েছে", "Spoke with client")
    CallResult.NO_ANSWER.wire -> pick("ফোন ধরেননি", "No answer")
    CallResult.PHONE_OFF.wire -> pick("ফোন বন্ধ", "Phone off")
    CallResult.CALLBACK.wire -> pick("পরে কল করতে বলেছেন", "Asked to call back")
    CallResult.NOT_INTERESTED.wire -> pick("আগ্রহী নন", "Not interested")
    CallResult.WRONG_NUMBER.wire -> pick("ভুল নম্বর", "Wrong number")
    CallResult.DO_NOT_CONTACT.wire -> pick("যোগাযোগ করতে নিষেধ করেছেন", "Do not contact")
    else -> wire
}

fun Lang.channel(wire: String): String = when (wire) {
    Channel.CALL.wire -> pick("কল", "Call")
    Channel.MESSAGE.wire -> pick("মেসেজ", "Message")
    Channel.MEETING.wire -> pick("মিটিং", "Meeting")
    Channel.SITE_VISIT.wire -> pick("সাইট ভিজিট", "Site visit")
    else -> wire
}

fun Lang.reason(reason: Reason): String = when (reason) {
    Reason.PRICE -> pick("দাম", "Price")
    Reason.LOCATION -> pick("লোকেশন", "Location")
    Reason.SIZE -> pick("আকার", "Size")
    Reason.TIMING -> pick("সময়", "Timing")
    Reason.BOUGHT_ELSEWHERE -> pick("অন্য জায়গায় কিনেছেন", "Bought elsewhere")
    Reason.OTHER -> pick("অন্য কারণ", "Other")
    Reason.UNKNOWN -> pick("কারণ জানা যায়নি", "Reason not known")
}

fun Lang.action(wire: String): String = when (wire) {
    NextAction.CALL_BACK.wire -> pick("আবার কল", "Call back")
    NextAction.SEND_DETAILS.wire -> pick("প্রজেক্টের তথ্য পাঠানো", "Send project details")
    NextAction.SITE_VISIT.wire -> pick("সাইট ভিজিট ঠিক করা", "Arrange site visit")
    NextAction.MEETING.wire -> pick("মিটিং করা", "Hold meeting")
    NextAction.SEND_OFFER.wire -> pick("দামের অফার পাঠানো", "Send price offer")
    NextAction.COLLECT_BOOKING.wire -> pick("বুকিং মানি সংগ্রহ", "Collect booking money")
    NextAction.OTHER.wire -> pick("অন্য ফলোআপ", "Other follow-up")
    "" -> pick("ঠিক করা নেই", "Not set")
    else -> wire
}

fun Lang.stage(wire: String): String = when (wire) {
    "new" -> pick("নতুন", "New")
    "contacted" -> pick("যোগাযোগ হয়েছে", "Contacted")
    "qualified" -> pick("যোগ্য", "Qualified")
    "proposal" -> pick("প্রস্তাব", "Proposal")
    "won" -> pick("সফল", "Won")
    "lost" -> pick("বন্ধ", "Lost")
    else -> wire
}

fun Lang.status(status: ActionStatus): String = when (status) {
    ActionStatus.NONE -> pick("পরবর্তী কাজ নেই", "No next action")
    ActionStatus.ESCALATED -> pick("অনেক দেরি", "Very late")
    ActionStatus.OVERDUE -> pick("দেরি হয়েছে", "Late")
    ActionStatus.DUE_SOON -> pick("২৪ ঘণ্টার মধ্যে", "Due within 24 hours")
    ActionStatus.UPCOMING -> pick("সামনে", "Upcoming")
}

fun Lang.problem(problem: ReportProblem): String = when (problem) {
    ReportProblem.CALL_ONLY -> pick("ফলাফল বেছে নিন।", "Choose the result.")
    ReportProblem.NOTE_REQUIRED -> pick("গ্রাহক যা বলেছেন তা লিখুন।", "Write what the client said.")
    ReportProblem.NOTE_TOO_LONG -> pick("নোট সর্বোচ্চ ২০০০ অক্ষর।", "The note is 2000 characters at most.")
    ReportProblem.REASON_REQUIRED -> pick("আগ্রহ না থাকার কারণ বেছে নিন।", "Choose why the client is not interested.")
    ReportProblem.VERIFY_WRONG_NUMBER -> pick(
        "কেউ ফোন ধরে ভুল নম্বর বলেছেন — এটি নিশ্চিত করুন; না হলে ‘ফোন বন্ধ’ বা ‘ফোন ধরেননি’ বেছে নিন।",
        "Confirm that someone answered and said it is the wrong number; otherwise choose Phone off or No answer.",
    )
    ReportProblem.NEXT_ACTION_REQUIRED -> pick("পরবর্তী কাজ বেছে নিন।", "Choose the next action.")
    ReportProblem.DEADLINE_REQUIRED -> pick("পরবর্তী কাজের সময় দিন।", "Set when the next action is due.")
    ReportProblem.CALLBACK_TIME_REQUIRED -> pick("গ্রাহক যে সময়ে কল করতে বলেছেন তা দিন।", "Enter the time the client asked for.")
    ReportProblem.DEADLINE_PAST -> pick("সময়টি ভবিষ্যতে হতে হবে।", "The time must be in the future.")
    ReportProblem.DEADLINE_TOO_FAR -> pick("সময়টি ১৪ দিনের মধ্যে হতে হবে।", "The time must be within 14 days.")
}

/** What the server's refusal word means for the person. Unknown words are never shown as success. */
fun Lang.refusal(code: String): String = when (code) {
    "invalid" -> pick("আইডি বা পিন সঠিক নয়।", "The ID or PIN is not correct.")
    "locked" -> pick("অনেকবার ভুল হয়েছে। এই আইডি ১৫ মিনিটের জন্য বন্ধ।", "Too many wrong tries. This ID is locked for 15 minutes.")
    "expired", "pin_expired" -> pick(
        "শুরুর পিন ২৪ ঘণ্টার মধ্যে বদলানো হয়নি, তাই এটি আর কাজ করে না। ম্যানেজারের কাছ থেকে নতুন পিন নিন।",
        "The starting PIN was not changed within 24 hours, so it no longer works. Ask your manager for a new one.",
    )
    "session_ended" -> pick("আপনার পিন রিসেট হয়েছে। ম্যানেজারের দেওয়া নতুন পিন দিয়ে সাইন ইন করুন।", "Your PIN was reset. Sign in with the new PIN from your manager.")
    "not_enabled" -> pick("আইডি ও পিন দিয়ে সাইন ইন এখন বন্ধ আছে।", "Signing in with an ID and PIN is turned off.")
    "weak_pin" -> pick("৬ সংখ্যার এমন পিন দিন যা অনুমান করা কঠিন এবং আগেরটির থেকে আলাদা।", "Choose a 6-digit PIN that is harder to guess and different from the old one.")
    "service_missing" -> pick(
        "WinFlux সাইটে এই অ্যাপের সেবা এখনো চালু হয়নি। সাইট প্রকাশের পর আবার চেষ্টা করুন।",
        "The WinFlux site does not offer this app's service yet. Try again after the site is published.",
    )
    "lead_not_found" -> pick("এই লিডটি নেই অথবা আপনার নামে নয়।", "This lead doesn't exist or isn't assigned to you.")
    "do_not_contact" -> pick("এই গ্রাহক যোগাযোগ করতে নিষেধ করেছেন। শুধু ম্যানেজার আবার অনুমতি দিতে পারেন।", "This client asked not to be contacted. Only a manager can allow contact again.")
    "next_action_required" -> pick("পরবর্তী কাজ ও ১৪ দিনের মধ্যে একটি সময় দিন।", "Set the next action and a time within 14 days.")
    "summary_required" -> pick("গ্রাহকের সাথে যা কথা হয়েছে তা লিখুন।", "Write what was discussed with the client.")
    "wrong_number_unverified" -> problem(ReportProblem.VERIFY_WRONG_NUMBER)
    "reason_required" -> problem(ReportProblem.REASON_REQUIRED)
    "duplicate_report" -> pick("একই রিপোর্ট একটু আগে সংরক্ষিত হয়েছে, তাই আবার সংরক্ষণ করা হয়নি।", "The same report was saved a moment ago, so it was not saved again.")
    "lead_closed" -> pick("বন্ধ লিডে ফলোআপ রাখা যায় না।", "A won or lost lead can't have a follow-up.")
    "manager_only" -> pick("এটি শুধু ম্যানেজার করতে পারেন।", "Only a manager can do this.")
    "invalid_assignee" -> pick("এই ব্যক্তি আপনার দলের সক্রিয় সদস্য নন।", "That person isn't an active member of your team.")
    "not_a_member" -> pick("আপনি কোনো দলে যুক্ত নন।", "You are not part of a team.")
    "ai_busy" -> pick("AI এখন ব্যস্ত। একটু পরে আবার চেষ্টা করুন।", "The AI is busy. Try again shortly.")
    "ai_unavailable" -> pick("AI পরামর্শ এখন পাওয়া যাচ্ছে না।", "AI suggestions are unavailable right now.")
    else -> pick("কাজটি হয়নি। আবার চেষ্টা করুন।", "That didn't work. Please try again.")
}

private val ZONE: ZoneId get() = ZoneId.systemDefault()
fun Lang.dateTime(at: Instant?): String =
    if (at == null) pick("সময় নেই", "No time")
    else DateTimeFormatter.ofPattern("d MMM, h:mm a", if (this == Lang.BN) Locale("bn", "BD") else Locale.ENGLISH).format(at.atZone(ZONE))
fun Lang.clock(at: Instant): String =
    DateTimeFormatter.ofPattern("h:mm a", if (this == Lang.BN) Locale("bn", "BD") else Locale.ENGLISH).format(at.atZone(ZONE))
