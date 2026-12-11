package space.trendflux.winflux.agent

/**
 * Device call-log labels only. Never infer a customer conversation, connectivity
 * or server-confirmed outcome from a duration or an Android call-log type.
 * Values follow the Android CallLog.Calls TYPE constants.
 */
enum class CallReviewKind(val wireLabel: String, val outgoing: Boolean = false) {
    INCOMING("incoming"),
    OUTGOING("outgoing", true),
    MISSED("missed"),
    REJECTED("rejected"),
    BLOCKED("blocked"),
    ;

    companion object {
        fun fromDeviceType(type: Int): CallReviewKind? = when (type) {
            1 -> INCOMING
            2 -> OUTGOING
            3 -> MISSED
            5 -> REJECTED
            6 -> BLOCKED
            else -> null
        }
    }
}
