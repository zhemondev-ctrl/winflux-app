package space.trendflux.winflux.core

import java.time.Instant
import java.time.OffsetDateTime
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.doubleOrNull

internal fun JsonObject.text(key: String): String =
    (this[key] as? JsonPrimitive)?.takeIf { it !is JsonNull }?.content ?: ""
internal fun JsonObject.flag(key: String): Boolean = (this[key] as? JsonPrimitive)?.booleanOrNull ?: false
internal fun JsonObject.number(key: String): Int = (this[key] as? JsonPrimitive)?.doubleOrNull?.toInt() ?: 0
internal fun JsonObject.obj(key: String): JsonObject? = this[key] as? JsonObject
internal fun JsonObject.list(key: String): List<JsonObject> =
    (this[key] as? JsonArray)?.mapNotNull { it as? JsonObject } ?: emptyList()
internal fun JsonObject.strings(key: String): List<String> =
    (this[key] as? JsonArray)?.mapNotNull { (it as? JsonPrimitive)?.content } ?: emptyList()
internal fun JsonObject.instant(key: String): Instant? = parseInstant(text(key))

fun parseInstant(text: String): Instant? =
    if (text.isBlank()) null else runCatching { OffsetDateTime.parse(text).toInstant() }.getOrNull()

data class Tokens(val accessToken: String, val refreshToken: String)

data class Membership(val role: String, val displayName: String, val orgName: String) {
    val isManager: Boolean get() = role == "manager"
}

data class Me(val userId: String, val signInState: String, val membership: Membership?)

data class Lead(
    val id: String,
    val fullName: String,
    val phone: String,
    val source: String,
    val notes: String,
    val stage: String,
    val assignedTo: String,
    val nextAction: String,
    val nextDueAt: Instant?,
    val lastActivityAt: Instant?,
    val doNotContact: Boolean,
) {
    companion object {
        fun from(json: JsonObject) = Lead(
            id = json.text("id"),
            fullName = json.text("full_name"),
            phone = json.text("phone_e164"),
            source = json.text("source"),
            notes = json.text("notes"),
            stage = json.text("stage"),
            assignedTo = json.text("assigned_to"),
            nextAction = json.text("next_action"),
            nextDueAt = json.instant("next_follow_up_at"),
            lastActivityAt = json.instant("last_activity_at"),
            doNotContact = json.flag("do_not_contact"),
        )
    }
}

data class Activity(
    val id: String,
    val leadId: String,
    val leadName: String,
    val channel: String,
    val result: String,
    val progressed: Boolean,
    val summary: String,
    val nextAction: String,
    val nextDueAt: Instant?,
    val createdAt: Instant?,
) {
    companion object {
        fun from(json: JsonObject) = Activity(
            id = json.text("id"),
            leadId = json.text("lead_id"),
            leadName = json.obj("lead")?.text("full_name") ?: "",
            channel = json.text("channel"),
            // Older entries carry only the two-value outcome; it is shown as it was recorded.
            result = json.text("result").ifEmpty { json.text("outcome") },
            progressed = json.flag("progressed"),
            summary = json.text("summary"),
            nextAction = json.text("next_action"),
            nextDueAt = json.instant("next_due_at"),
            createdAt = json.instant("created_at"),
        )
    }
}

data class Today(val serverTime: Instant?, val contactsToday: Int, val leads: List<Lead>)
data class LeadDetail(val lead: Lead, val activities: List<Activity>)
data class Brief(val known: List<String>, val missing: List<String>, val script: String, val expectedAction: String)
data class Intelligence(val counts: Map<String, Int>, val contacts: Int, val reached: Int, val progressed: Int, val progressRate: Int)
data class TeamMember(val userId: String, val displayName: String, val role: String, val active: Boolean)

internal fun JsonElement?.asObject(): JsonObject? = this as? JsonObject
