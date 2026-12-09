package space.trendflux.winflux.agent.ui

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.net.Uri
import android.provider.CallLog
import android.telephony.PhoneNumberUtils
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.Button
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import space.trendflux.winflux.agent.SUMMARY_MAX
import java.time.Instant
import java.time.Duration

private data class BusinessCall(val at: Long, val duration: Long, val type: Int)

private fun permitted(context: Context) =
    context.checkSelfPermission(Manifest.permission.READ_CALL_LOG) == PackageManager.PERMISSION_GRANTED

// The system provider is asked for one lead number, never for the whole call history.
// An exact E.164 match is checked again locally; unmatched data is not retained.
private fun readLeadCalls(context: Context, phone: String): List<BusinessCall> {
    if (!permitted(context)) throw SecurityException("Call log permission not granted")
    val normalized = PhoneNumberUtils.formatNumberToE164(phone, "BD") ?: return emptyList()
    val now = System.currentTimeMillis()
    val cutoff = now - Duration.ofDays(7).toMillis()
    val uri = Uri.withAppendedPath(CallLog.Calls.CONTENT_FILTER_URI, Uri.encode(normalized))
    val columns = arrayOf(CallLog.Calls.NUMBER, CallLog.Calls.DATE, CallLog.Calls.DURATION, CallLog.Calls.TYPE)
    val calls = linkedSetOf<BusinessCall>()
    val cursor = context.contentResolver.query(
        uri, columns, "${CallLog.Calls.DATE} >= ? AND ${CallLog.Calls.DATE} <= ?",
        arrayOf(cutoff.toString(), now.toString()), "${CallLog.Calls.DATE} DESC"
    ) ?: error("Call log unavailable")
    cursor.use {
        while (it.moveToNext() && calls.size < 20) {
            if (PhoneNumberUtils.formatNumberToE164(it.getString(0).orEmpty(), "BD") != normalized) continue
            val type = it.getInt(3)
            if (type !in listOf(CallLog.Calls.INCOMING_TYPE, CallLog.Calls.OUTGOING_TYPE, CallLog.Calls.MISSED_TYPE)) continue
            calls += BusinessCall(it.getLong(1), it.getLong(2).coerceAtLeast(0L), type)
        }
    }
    return calls.toList()
}

private fun direction(type: Int): String = when (type) {
    CallLog.Calls.INCOMING_TYPE -> "incoming"
    CallLog.Calls.OUTGOING_TYPE -> "outgoing"
    else -> "missed"
}

// Attaching a note is not a new contact event and never asserts a server-verified call.
@Composable
fun BusinessCallLogPanel(leadId: String, phone: String, summary: String, onAttach: (String) -> Unit) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var records by remember(leadId, phone) { mutableStateOf<List<BusinessCall>>(emptyList()) }
    var busy by remember(leadId, phone) { mutableStateOf(false) }
    var status by remember(leadId, phone) { mutableStateOf("") }
    val denied = tr("কল লগ অনুমতি নেই। ম্যানুয়াল রিপোর্ট দিন।", "Call log permission unavailable. Use a manual report.")
    val ready = tr("অনুমতি পাওয়া গেছে। দেখতে আবার চাপুন।", "Permission granted. Tap again to view.")
    val failed = tr("কল লগ পড়া যায়নি। ম্যানুয়াল রিপোর্ট দিন।", "Unable to read call log. Use a manual report.")
    val empty = tr("গত সাত দিনে এই লিডের মিল পাওয়া যায়নি।", "No matching calls for this lead in the last seven days.")
    val full = tr("নোটে পর্যাপ্ত জায়গা নেই।", "Not enough space in the report note.")
    val permission = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        records = emptyList()
        status = if (granted) ready else denied
    }
    Panel {
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Text(tr("ডিভাইসের ব্যবসায়িক কল লগ", "Device business call log"))
            Text(tr(
                "শুধু আপনার অনুমতিতে এই লিডের গত ৭ দিনের কল দেখা হবে। ব্যক্তিগত কল আপলোড হয় না। আপনি বেছে নিলে কেবল সময়, ধরন ও স্থায়িত্ব রিপোর্টের নোটে যাবে।",
                "Only with your permission, view this lead's last 7 days of calls. Personal calls are not uploaded. Only a selected time, direction and duration are added to the report note."
            ), color = Muted)
            Button(onClick = {
                records = emptyList()
                status = ""
                if (!permitted(context)) permission.launch(Manifest.permission.READ_CALL_LOG)
                else {
                    busy = true
                    scope.launch {
                        try {
                            val result = withContext(Dispatchers.IO) { readLeadCalls(context, phone) }
                            if (!permitted(context)) status = denied
                            else { records = result; if (result.isEmpty()) status = empty }
                        } catch (cancelled: CancellationException) { throw cancelled }
                        catch (_: SecurityException) { status = denied }
                        catch (_: Exception) { status = failed }
                        finally { busy = false }
                    }
                }
            }, enabled = !busy && phone.isNotBlank(), modifier = Modifier.fillMaxWidth()) {
                Text(if (busy) tr("পড়া হচ্ছে…", "Reading…") else tr("এই লিডের কল দেখুন", "View this lead's calls"))
            }
            if (status.isNotBlank()) Text(status, color = Muted)
            records.forEach { record ->
                val dir = direction(record.type)
                val time = Instant.ofEpochMilli(record.at).toString()
                val label = when (dir) {
                    "incoming" -> tr("ইনকামিং", "Incoming")
                    "outgoing" -> tr("আউটগোয়িং", "Outgoing")
                    else -> tr("মিসড", "Missed")
                }
                val local = tr("সেকেন্ড", "seconds")
                Text("$label · $time · ${record.duration} $local")
                val note = "[Agent-selected device log; not server verified] $dir | $time | ${record.duration}s"
                OutlinedButton(onClick = {
                    if (!permitted(context)) { records = emptyList(); status = denied }
                    else if (!summary.lineSequence().any { it == note }) {
                        val next = listOf(summary.trimEnd(), note).filter { it.isNotBlank() }.joinToString("\n")
                        if (next.length <= SUMMARY_MAX) onAttach(next) else status = full
                    }
                }, enabled = !summary.lineSequence().any { it == note }, modifier = Modifier.fillMaxWidth()) {
                    Text(tr("রিপোর্টে এই রেকর্ড যোগ করুন", "Add this record to report"))
                }
            }
            if (records.isNotEmpty()) OutlinedButton(onClick = { records = emptyList(); status = "" }) {
                Text(tr("কল তালিকা বন্ধ করুন", "Hide call list"))
            }
        }
    }
}
