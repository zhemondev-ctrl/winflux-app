package com.trendflux.dakjog

import java.time.Instant
import java.time.Duration

enum class Outcome(val label: String) {
    SPOKE("কথা হয়েছে"), NO_ANSWER("ফোন ধরেননি"), BUSY("ব্যস্ত"),
    PHONE_OFF("ফোন বন্ধ"), WRONG_NUMBER("ভুল নম্বর"), CALLBACK("পরে কল করবেন")
}
enum class Consent(val label: String) {
    UNKNOWN("অজানা"), GRANTED("সম্মত"), REFUSED("প্রত্যাখ্যান")
}
enum class NextAction(val label: String) {
    REVIEW("যাচাই"), CALLBACK("ফলোআপ"), SEND_DETAILS("তথ্য পাঠানো"),
    SITE_VISIT("সাইট ভিজিট"), STOP("যোগাযোগ বন্ধ")
}
data class Report(
    val outcome: Outcome,
    val summary: String = "",
    val consent: Consent = Consent.UNKNOWN,
    val wrongNumberVerified: Boolean = false,
    val nextAction: NextAction = NextAction.REVIEW,
    val nextDue: Instant? = null
)
fun validateReport(report: Report, now: Instant): List<String> = buildList {
    if (report.summary.length > 2000) add("নোট সর্বোচ্চ ২০০০ অক্ষর।")
    if (report.outcome == Outcome.SPOKE && report.summary.isBlank())
        add("গ্রাহকের প্রকৃত বক্তব্য লিখুন।")
    if (report.outcome == Outcome.WRONG_NUMBER &&
        (!report.wrongNumberVerified || report.summary.isBlank()))
        add("ফোন বন্ধ নয়, ভুল নম্বরের যাচাইকৃত কারণ লিখুন।")
    if (report.consent == Consent.REFUSED && report.nextAction != NextAction.STOP)
        add("গ্রাহক প্রত্যাখ্যান করলে যোগাযোগ বন্ধ করুন।")
    if (report.outcome == Outcome.WRONG_NUMBER && report.nextAction !in setOf(NextAction.REVIEW, NextAction.STOP))
        add("ভুল নম্বর যাচাই না করে পুনরায় যোগাযোগ নয়।")
    if (report.nextAction in setOf(NextAction.CALLBACK, NextAction.SEND_DETAILS, NextAction.SITE_VISIT)
        && report.consent != Consent.GRANTED)
        add("পরবর্তী যোগাযোগের জন্য অনুমতি নিশ্চিত করুন।")
    if (report.nextAction != NextAction.STOP) {
        val due = report.nextDue
        if (due == null || !due.isAfter(now) || due.isAfter(now.plus(Duration.ofDays(14))))
            add("পরবর্তী কাজের সময় আগামী ১৪ দিনের মধ্যে নির্ধারণ করুন।")
    } else if (report.nextDue != null) add("বন্ধ যোগাযোগের কোনো ফলোআপ নয়।")
}
