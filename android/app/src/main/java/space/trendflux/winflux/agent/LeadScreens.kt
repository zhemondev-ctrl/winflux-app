package space.trendflux.winflux.agent

import android.app.Activity as AndroidActivity
import android.app.DatePickerDialog
import android.app.TimePickerDialog
import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.speech.RecognizerIntent
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.Checkbox
import androidx.compose.material3.ElevatedCard
import androidx.compose.material3.FilterChip
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import java.time.Duration
import java.time.Instant
import java.time.LocalDateTime
import java.time.ZoneId
import java.util.UUID
import kotlinx.coroutines.launch
import space.trendflux.winflux.core.ApiResult
import space.trendflux.winflux.core.Brief
import space.trendflux.winflux.core.CallResult
import space.trendflux.winflux.core.Channel
import space.trendflux.winflux.core.Lead
import space.trendflux.winflux.core.Me
import space.trendflux.winflux.core.NextAction
import space.trendflux.winflux.core.Reason
import space.trendflux.winflux.core.ReportDraft
import space.trendflux.winflux.core.ReportField
import space.trendflux.winflux.core.TeamMember
import space.trendflux.winflux.core.canDial
import space.trendflux.winflux.core.isClosedStage
import space.trendflux.winflux.core.reportErrors
import space.trendflux.winflux.core.resultsFor
import space.trendflux.winflux.core.suggestAfter

/** Opens the phone's own dialler with the number filled in. The agent decides whether to call. */
private fun openDialler(context: Context, lead: Lead): Boolean {
    if (!canDial(lead)) return false
    return try {
        context.startActivity(Intent(Intent.ACTION_DIAL, Uri.fromParts("tel", lead.phone, null)))
        true
    } catch (_: ActivityNotFoundException) {
        false
    }
}

@Composable
fun LeadScreen(app: AppModel, me: Me, leadId: String, onBack: () -> Unit) {
    val context = LocalContext.current
    val lang = LocalLang.current
    val (state, retry) = app.load("lead:$leadId") { app.api.lead(leadId) }
    var reporting by rememberSaveable { mutableStateOf(false) }
    var dialled by rememberSaveable { mutableStateOf(false) }
    var notice by rememberSaveable { mutableStateOf<String?>(null) }

    val detail = (state as? Load.Ready)?.value
    if (reporting && detail != null) {
        BackHandler { reporting = false }
        ReportScreen(app, detail.lead, onClose = { saved ->
            reporting = false
            if (saved != null) { dialled = false; notice = saved; app.changed() }
        })
        return
    }
    Column(
        Modifier.fillMaxSize().safeDrawingPadding().verticalScroll(rememberScrollState()).padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            OutlinedButton(onClick = onBack) { Text(tr("← ফিরে যান", "← Back")) }
        }
        notice?.let { Card(colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.primaryContainer), modifier = Modifier.fillMaxWidth()) { Text(it, Modifier.padding(14.dp)) } }
        LoadBody(state, retry) { data ->
            val lead = data.lead
            val closed = isClosedStage(lead.stage)
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Text(lead.fullName, style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold)
                Text("${lang.stage(lead.stage)} • ${lead.phone}" + if (lead.source.isNotBlank()) " • ${lead.source}" else "")
                if (lead.doNotContact) Card(colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.errorContainer), modifier = Modifier.fillMaxWidth()) {
                    Text(
                        tr("এই গ্রাহক যোগাযোগ করতে নিষেধ করেছেন। কল বা মেসেজ করবেন না। শুধু ম্যানেজার আবার অনুমতি দিতে পারেন।", "This client asked not to be contacted. Do not call or message. Only a manager can allow contact again."),
                        Modifier.padding(14.dp), color = MaterialTheme.colorScheme.onErrorContainer, fontWeight = FontWeight.SemiBold,
                    )
                }
                if (!closed) ElevatedCard(Modifier.fillMaxWidth()) {
                    Column(Modifier.padding(14.dp)) {
                        Text(tr("পরবর্তী কাজ", "Next action"), style = MaterialTheme.typography.labelLarge)
                        Text("${lang.action(lead.nextAction)} • ${lang.dateTime(lead.nextDueAt)}", style = MaterialTheme.typography.titleMedium)
                    }
                }
                if (lead.notes.isNotBlank()) Text(lead.notes)

                if (canDial(lead)) Button(
                    modifier = Modifier.fillMaxWidth().height(52.dp),
                    onClick = {
                        if (openDialler(context, lead)) dialled = true
                        else notice = lang.pick("এই ফোনে ডায়ালার খোলা যায়নি।", "The dialler could not be opened on this phone.")
                    },
                ) { Text(tr("ডায়ালারে নম্বর খুলুন", "Open number in dialler")) }
                if (dialled) Text(
                    tr("ডায়ালার খোলা হয়েছিল। কল হয়েছে কি না অ্যাপ জানে না — কল করে থাকলে ফলাফল নিজে লিখুন।", "The dialler was opened. The app does not know whether a call happened — if you called, write the result yourself."),
                    color = MaterialTheme.colorScheme.tertiary,
                )
                if (!closed) OutlinedButton(onClick = { notice = null; reporting = true }, modifier = Modifier.fillMaxWidth().height(52.dp)) {
                    Text(tr("কলের ফলাফল লিখুন", "Write after-call report"))
                }
                BriefCard(app, lead)
                if (me.membership?.isManager == true) AssignCard(app, lead)

                Text(tr("আগের যোগাযোগ", "Earlier contacts"), style = MaterialTheme.typography.titleMedium)
                if (data.activities.isEmpty()) Text(tr("এখনো কোনো যোগাযোগ লেখা হয়নি।", "No contact has been recorded yet."))
                data.activities.forEach { ActivityCard(it, showLead = false) }
            }
        }
    }
}

/** A before-call brief, only when the agent asks. Drafted on the server; never invented on the phone. */
@Composable
private fun BriefCard(app: AppModel, lead: Lead) {
    val scope = rememberCoroutineScope()
    val lang = LocalLang.current
    var busy by remember { mutableStateOf(false) }
    var brief by remember(lead.id) { mutableStateOf<Brief?>(null) }
    var problem by remember(lead.id) { mutableStateOf<String?>(null) }
    ElevatedCard(Modifier.fillMaxWidth()) {
        Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Text(tr("কলের আগে AI ব্রিফ", "AI brief before the call"), style = MaterialTheme.typography.titleMedium)
            brief?.let { ready ->
                if (ready.known.isNotEmpty()) Text(tr("জানা আছে: ", "Known: ") + ready.known.joinToString("; "))
                if (ready.missing.isNotEmpty()) Text(tr("জানা বাকি: ", "Still to find out: ") + ready.missing.joinToString("; "))
                if (ready.script.isNotBlank()) Text(tr("কথার শুরু: ", "Opening: ") + ready.script)
                if (ready.expectedAction.isNotBlank()) Text(tr("লক্ষ্য: ", "Aim: ") + ready.expectedAction)
                Text(tr("এটি AI-এর খসড়া, শুধু এই লিডের লেখা তথ্য থেকে। ব্যবহার করার আগে যাচাই করুন।", "This is an AI draft from this lead's recorded facts only. Check it before you use it."), style = MaterialTheme.typography.bodySmall)
            }
            problem?.let { Text(problemText(it), color = MaterialTheme.colorScheme.error) }
            OutlinedButton(enabled = !busy, onClick = {
                busy = true; problem = null
                scope.launch {
                    val reply = app.io { app.api.brief(lead.id, if (lang == Lang.BN) "bn" else "en") }
                    busy = false
                    when (reply) {
                        is ApiResult.Ok -> brief = reply.value
                        ApiResult.Offline -> problem = "offline"
                        is ApiResult.Refused -> problem = if (reply.code == "ai_busy") "ai_busy" else if (reply.status == 404 && reply.code != "lead_not_found") "ai_unavailable" else if (reply.code == "failed") "ai_unavailable" else reply.code
                        ApiResult.SignedOut -> app.absorb(reply)
                    }
                }
            }) { Text(if (busy) tr("তৈরি হচ্ছে…", "Drafting…") else tr("ব্রিফ চাই", "Ask for a brief")) }
        }
    }
}

/** Manager command with an explicit confirmation; the server refuses it for anyone who is not a manager. */
@Composable
private fun AssignCard(app: AppModel, lead: Lead) {
    val scope = rememberCoroutineScope()
    val (team, retry) = app.load("team") { app.api.team() }
    var choice by remember { mutableStateOf<TeamMember?>(null) }
    var problem by remember { mutableStateOf<String?>(null) }
    ElevatedCard(Modifier.fillMaxWidth()) {
        Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Text(tr("দায়িত্ব বদল (অপারেটর)", "Reassign (Operator)"), style = MaterialTheme.typography.titleMedium)
            LoadBody(team, retry) { members ->
                Column {
                    members.filter { it.active && it.userId != lead.assignedTo }.forEach { member ->
                        TextButton(onClick = { choice = member }) { Text(member.displayName) }
                    }
                }
            }
            problem?.let { Text(problemText(it), color = MaterialTheme.colorScheme.error) }
        }
    }
    choice?.let { member ->
        AlertDialog(
            onDismissRequest = { choice = null },
            title = { Text(tr("নিশ্চিত করুন", "Confirm")) },
            text = { Text(tr("“${lead.fullName}” লিডটি ${member.displayName}-কে দেবেন?", "Give the lead “${lead.fullName}” to ${member.displayName}?")) },
            confirmButton = {
                Button(onClick = {
                    choice = null
                    scope.launch {
                        when (val reply = app.io { app.api.assign(lead.id, member.userId) }) {
                            is ApiResult.Ok -> { problem = null; app.changed() }
                            ApiResult.Offline -> problem = "offline"
                            is ApiResult.Refused -> problem = reply.code
                            ApiResult.SignedOut -> app.absorb(reply)
                        }
                    }
                }) { Text(tr("হ্যাঁ, দিন", "Yes, assign")) }
            },
            dismissButton = { TextButton(onClick = { choice = null }) { Text(tr("না", "No")) } },
        )
    }
}

private fun pickDateTime(context: Context, start: Instant, onPicked: (Instant) -> Unit) {
    val zone = ZoneId.systemDefault()
    val from = start.atZone(zone)
    DatePickerDialog(context, { _, year, month, day ->
        TimePickerDialog(context, { _, hour, minute ->
            onPicked(LocalDateTime.of(year, month + 1, day, hour, minute).atZone(zone).toInstant())
        }, from.hour, from.minute, false).show()
    }, from.year, from.monthValue - 1, from.dayOfMonth).show()
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun ReportScreen(app: AppModel, lead: Lead, onClose: (saved: String?) -> Unit) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val lang = LocalLang.current
    // One id per opened form: sending again, however often, can only ever save one report.
    val reportId = rememberSaveable { UUID.randomUUID().toString() }
    var channel by rememberSaveable { mutableStateOf(Channel.CALL) }
    var result by rememberSaveable { mutableStateOf<CallResult?>(null) }
    var progressed by rememberSaveable { mutableStateOf(false) }
    var summary by rememberSaveable { mutableStateOf("") }
    var reason by rememberSaveable { mutableStateOf<Reason?>(null) }
    var verified by rememberSaveable { mutableStateOf(false) }
    var nextAction by rememberSaveable { mutableStateOf<NextAction?>(null) }
    var dueMillis by rememberSaveable { mutableStateOf<Long?>(null) }
    var attempted by rememberSaveable { mutableStateOf(false) }
    var sending by remember { mutableStateOf(false) }
    var problem by rememberSaveable { mutableStateOf<String?>(null) }
    var voiceNote by remember { mutableStateOf<String?>(null) }

    // Dictation: the phone's own speech screen, opened only by the microphone button. The words
    // land in the note box, where the agent reads and edits them before anything is sent.
    val speech = rememberLauncherForActivityResult(ActivityResultContracts.StartActivityForResult()) { done ->
        val heard = done.data?.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS)?.firstOrNull()
        if (done.resultCode == AndroidActivity.RESULT_OK && !heard.isNullOrBlank())
            summary = (summary.trim() + " " + heard.trim()).trim().take(2000)
    }

    fun choose(picked: CallResult) {
        result = picked
        val suggestion = suggestAfter(picked, progressed, Instant.now())
        nextAction = suggestion.action
        dueMillis = suggestion.dueAt?.toEpochMilli()
        if (picked != CallResult.NOT_INTERESTED) reason = null
        if (picked != CallResult.WRONG_NUMBER) verified = false
    }

    val draft = ReportDraft(
        reportId = reportId, channel = channel, result = result, progressed = progressed, summary = summary,
        reason = reason, verified = verified, stage = lead.stage, nextAction = nextAction,
        nextDueAt = dueMillis?.let(Instant::ofEpochMilli),
    )
    val errors = reportErrors(draft, Instant.now())
    val shown = if (attempted) errors else emptyMap()
    val fieldError: @Composable (ReportField) -> Unit = { field ->
        shown[field]?.let { Text(lang.problem(it), color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall) }
    }

    Column(
        Modifier.fillMaxSize().safeDrawingPadding().imePadding().verticalScroll(rememberScrollState()).padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        OutlinedButton(enabled = !sending, onClick = { onClose(null) }) { Text(tr("← ফিরে যান", "← Back")) }
        Text(tr("কলের পরের রিপোর্ট", "After-call report"), style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold)
        Text(lead.fullName, color = MaterialTheme.colorScheme.onSurfaceVariant)

        Text(tr("যোগাযোগের মাধ্যম", "Channel"), style = MaterialTheme.typography.labelLarge)
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Channel.entries.forEach { option ->
                FilterChip(selected = channel == option, label = { Text(lang.channel(option.wire)) }, onClick = {
                    channel = option
                    if (result != null && result !in resultsFor(option)) result = null
                })
            }
        }

        Text(tr("কী হয়েছে?", "What happened?"), style = MaterialTheme.typography.labelLarge)
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            resultsFor(channel).forEach { option ->
                FilterChip(selected = result == option, onClick = { choose(option) }, label = { Text(lang.result(option.wire)) })
            }
        }
        fieldError(ReportField.RESULT)

        if (result == CallResult.CONNECTED || result == CallResult.CALLBACK) Row(verticalAlignment = Alignment.CenterVertically) {
            Switch(checked = progressed, onCheckedChange = { progressed = it })
            Text(tr("  বিক্রির কাজ এগিয়েছে", "  The sale moved forward"))
        }
        if (result == CallResult.NOT_INTERESTED) {
            Text(tr("কেন আগ্রহী নন?", "Why not interested?"), style = MaterialTheme.typography.labelLarge)
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Reason.entries.forEach { option ->
                    FilterChip(selected = reason == option, onClick = { reason = option }, label = { Text(lang.reason(option)) })
                }
            }
            fieldError(ReportField.REASON)
        }
        if (result == CallResult.WRONG_NUMBER) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Checkbox(checked = verified, onCheckedChange = { verified = it })
                Text(tr("কেউ ফোন ধরে বলেছেন এটি ভুল নম্বর", "Someone answered and said it is the wrong number"))
            }
            fieldError(ReportField.VERIFIED)
        }
        if (result == CallResult.DO_NOT_CONTACT) Text(
            tr("এটি সংরক্ষণ করলে লিডটি বন্ধ হবে এবং কেউ আর এই গ্রাহককে যোগাযোগ করতে পারবে না।", "Saving this closes the lead, and nobody will be able to contact this client again."),
            color = MaterialTheme.colorScheme.error,
        )

        OutlinedTextField(
            value = summary, onValueChange = { summary = it.take(2000) }, minLines = 3, modifier = Modifier.fillMaxWidth(),
            label = { Text(tr("নোট — গ্রাহক যা বলেছেন", "Note — what the client said")) },
        )
        fieldError(ReportField.SUMMARY)
        OutlinedButton(onClick = {
            voiceNote = null
            val ask = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
                .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                .putExtra(RecognizerIntent.EXTRA_LANGUAGE, if (lang == Lang.BN) "bn-BD" else "en-US")
                .putExtra(RecognizerIntent.EXTRA_PROMPT, lang.pick("নোট বলুন", "Speak your note"))
            try { speech.launch(ask) } catch (_: ActivityNotFoundException) {
                voiceNote = lang.pick("এই ফোনে কথা থেকে লেখা পাওয়া যাচ্ছে না। নোটটি হাতে লিখুন।", "Speech-to-text is not available on this phone. Please type the note.")
            }
        }) { Text(tr("🎤 বলে নোট লিখুন", "🎤 Dictate the note")) }
        Text(
            voiceNote ?: tr("বোতাম চাপলে ফোনের নিজস্ব ‘কথা থেকে লেখা’ খোলে। লেখা এই বাক্সে আসে; পাঠানোর আগে পড়ে ঠিক করুন। কল রেকর্ড হয় না।", "The button opens the phone's own speech-to-text. The words land in this box; read and fix them before sending. Calls are not recorded."),
            style = MaterialTheme.typography.bodySmall,
            color = if (voiceNote != null) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.onSurfaceVariant,
        )

        if (result != null && !draft.closesLead) {
            Text(tr("পরবর্তী কাজ (আবশ্যক)", "Next action (required)"), style = MaterialTheme.typography.labelLarge)
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                NextAction.entries.forEach { option ->
                    FilterChip(selected = nextAction == option, onClick = { nextAction = option }, label = { Text(lang.action(option.wire)) })
                }
            }
            fieldError(ReportField.NEXT_ACTION)
            Text(tr("কখন করতে হবে (১৪ দিনের মধ্যে)", "Due (within 14 days)"), style = MaterialTheme.typography.labelLarge)
            Text(lang.dateTime(dueMillis?.let(Instant::ofEpochMilli)), style = MaterialTheme.typography.titleMedium)
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                listOf(4L to tr("৪ ঘণ্টা পরে", "In 4 hours"), 24L to tr("আগামীকাল", "Tomorrow"), 72L to tr("৩ দিন পরে", "In 3 days"), 168L to tr("৭ দিন পরে", "In 7 days")).forEach { (hours, label) ->
                    OutlinedButton(onClick = { dueMillis = Instant.now().plus(Duration.ofHours(hours)).toEpochMilli() }) { Text(label) }
                }
                OutlinedButton(onClick = {
                    pickDateTime(context, dueMillis?.let(Instant::ofEpochMilli) ?: Instant.now().plus(Duration.ofHours(4))) { dueMillis = it.toEpochMilli() }
                }) { Text(tr("তারিখ ও সময় বাছুন", "Pick date and time")) }
            }
            fieldError(ReportField.NEXT_DUE)
        }
        if (result != null && draft.closesLead) Text(tr("এই ফলাফলে লিডটি বন্ধ হবে; কোনো ফলোআপ থাকবে না।", "This result closes the lead; there will be no follow-up."))

        problem?.let {
            Card(colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.errorContainer), modifier = Modifier.fillMaxWidth()) {
                Text(
                    if (it == "offline") tr(
                        "পাঠানো যায়নি — সার্ভার থেকে উত্তর আসেনি, তাই রিপোর্টটি সংরক্ষিত হয়েছে বলে ধরা হচ্ছে না। আবার পাঠান; একই রিপোর্ট দুবার সংরক্ষিত হবে না।",
                        "Not sent — the server did not answer, so the report is not treated as saved. Send again; the same report cannot be saved twice.",
                    ) else problemText(it),
                    Modifier.padding(14.dp), color = MaterialTheme.colorScheme.onErrorContainer,
                )
            }
        }
        Button(
            enabled = !sending, modifier = Modifier.fillMaxWidth().height(52.dp),
            onClick = {
                attempted = true
                if (errors.isNotEmpty()) return@Button
                sending = true; problem = null
                scope.launch {
                    val reply = app.io { app.api.report(lead.id, draft) }
                    sending = false
                    when (reply) {
                        is ApiResult.Ok -> onClose(
                            if (reply.value) lang.pick("এই রিপোর্টটি আগেই সংরক্ষিত ছিল; দ্বিতীয়বার সংরক্ষণ হয়নি।", "This report was already saved; it was not saved a second time.")
                            else lang.pick("রিপোর্ট সার্ভারে সংরক্ষিত হয়েছে।", "The report was saved on the server."),
                        )
                        ApiResult.Offline -> problem = "offline"
                        is ApiResult.Refused -> { problem = reply.code; app.absorb(reply) }
                        ApiResult.SignedOut -> app.absorb(reply)
                    }
                }
            },
        ) { Text(if (sending) tr("পাঠানো হচ্ছে…", "Sending…") else if (problem == "offline") tr("আবার পাঠান", "Send again") else tr("রিপোর্ট সংরক্ষণ করুন", "Save report")) }
    }
}
