package space.trendflux.winflux.agent

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Call
import androidx.compose.material.icons.filled.Home
import androidx.compose.material.icons.filled.Person
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.Star
import androidx.compose.material.icons.automirrored.filled.List
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ElevatedCard
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import java.time.Instant
import kotlinx.coroutines.launch
import space.trendflux.winflux.core.ActionStatus
import space.trendflux.winflux.core.Activity
import space.trendflux.winflux.core.ApiResult
import space.trendflux.winflux.core.Lead
import space.trendflux.winflux.core.Me
import space.trendflux.winflux.core.nextActionStatus

@Composable
fun WinFluxApp(app: AppModel) {
    val scope = rememberCoroutineScope()
    when (val phase = app.phase) {
        Phase.Checking -> Centered { CircularProgressIndicator(); Text(tr("সার্ভারের সাথে যাচাই হচ্ছে…", "Checking with the server…")) }
        is Phase.Unreachable -> Centered {
            Text(problemText(phase.code), style = MaterialTheme.typography.titleMedium)
            Button(onClick = { scope.launch { app.check() } }) { Text(tr("আবার চেষ্টা", "Try again")) }
            TextButton(onClick = { scope.launch { app.signOut() } }) { Text(tr("সাইন আউট", "Sign out")) }
        }
        is Phase.SignedOut -> SignInScreen(app, phase.notice)
        Phase.ChangePin -> ChangePinScreen(app, forced = true, onDone = { scope.launch { app.check() } })
        is Phase.Working -> Shell(app, phase.me)
    }
}

@Composable
fun problemText(code: String): String =
    if (code == "offline") tr("সার্ভারে পৌঁছানো যায়নি। ইন্টারনেট দেখে আবার চেষ্টা করুন।", "The server could not be reached. Check the internet and try again.")
    else LocalLang.current.refusal(code)

@Composable
fun Centered(content: @Composable () -> Unit) {
    Column(
        Modifier.fillMaxSize().safeDrawingPadding().padding(24.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp, Alignment.CenterVertically),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) { content() }
}

@Composable
private fun SignInScreen(app: AppModel, notice: String?) {
    val scope = rememberCoroutineScope()
    val lang = LocalLang.current
    var loginId by rememberSaveable { mutableStateOf("") }
    var pin by remember { mutableStateOf("") } // deliberately not saved across process death
    var busy by remember { mutableStateOf(false) }
    var problem by remember { mutableStateOf(notice) }
    Column(
        Modifier.fillMaxSize().safeDrawingPadding().imePadding().verticalScroll(rememberScrollState()).padding(24.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        Spacer(Modifier.height(24.dp))
        Text("WinFlux", style = MaterialTheme.typography.displaySmall, fontWeight = FontWeight.Bold)
        Text(tr("প্রতিটি লিডের একটি পরবর্তী কাজ থাকে।", "Every lead gets a next step."), color = MaterialTheme.colorScheme.onSurfaceVariant)
        Spacer(Modifier.height(8.dp))
        Text(tr("কর্মী আইডি ও পিন দিয়ে সাইন ইন", "Sign in with Employee ID and PIN"), style = MaterialTheme.typography.titleLarge)
        OutlinedTextField(
            value = loginId, onValueChange = { loginId = it.take(12) }, singleLine = true,
            label = { Text(tr("কর্মী আইডি", "Employee ID")) }, modifier = Modifier.fillMaxWidth(),
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Ascii, autoCorrectEnabled = false),
        )
        OutlinedTextField(
            value = pin, onValueChange = { text -> pin = text.filter(Char::isDigit).take(6) }, singleLine = true,
            label = { Text(tr("৬ সংখ্যার পিন", "6-digit PIN")) }, modifier = Modifier.fillMaxWidth(),
            visualTransformation = PasswordVisualTransformation(),
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.NumberPassword),
        )
        problem?.let { Text(problemText(it), color = MaterialTheme.colorScheme.error) }
        Button(
            enabled = !busy && loginId.trim().length >= 4 && pin.length == 6,
            modifier = Modifier.fillMaxWidth().height(52.dp),
            onClick = {
                busy = true; problem = null
                scope.launch {
                    val reply = app.io { app.api.signIn(loginId, pin) }
                    pin = ""
                    busy = false
                    when (reply) {
                        is ApiResult.Ok -> app.check()
                        ApiResult.Offline -> problem = "offline"
                        is ApiResult.Refused -> problem = reply.code
                        ApiResult.SignedOut -> problem = "invalid"
                    }
                }
            },
        ) { Text(if (busy) tr("যাচাই হচ্ছে…", "Checking…") else tr("লগ ইন", "Log in")) }
        Text(
            tr(
                "পিন এই ফোনে রাখা হয় না। ম্যানেজার ও মালিকের পিন নেই — তাঁরা WinFlux ওয়েবসাইট ব্যবহার করবেন।",
                "The PIN is not kept on this phone. Managers and the owner have no PIN — they use the WinFlux website.",
            ),
            style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        TextButton(onClick = { app.switchLanguage() }) { Text(if (lang == Lang.BN) "English" else "বাংলা") }
    }
}

@Composable
fun ChangePinScreen(app: AppModel, forced: Boolean, onDone: () -> Unit, onCancel: (() -> Unit)? = null) {
    val scope = rememberCoroutineScope()
    var current by remember { mutableStateOf("") }
    var next by remember { mutableStateOf("") }
    var repeat by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    var problem by remember { mutableStateOf<String?>(null) }
    val pinField: @Composable (String, String, (String) -> Unit) -> Unit = { label, value, change ->
        OutlinedTextField(
            value = value, onValueChange = { text -> change(text.filter(Char::isDigit).take(6)) }, singleLine = true,
            label = { Text(label) }, modifier = Modifier.fillMaxWidth(),
            visualTransformation = PasswordVisualTransformation(),
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.NumberPassword),
        )
    }
    Column(
        Modifier.fillMaxSize().safeDrawingPadding().imePadding().verticalScroll(rememberScrollState()).padding(24.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        Text(tr("নিজের পিন ঠিক করুন", "Set your own PIN"), style = MaterialTheme.typography.headlineSmall)
        if (forced) Text(
            tr(
                "ম্যানেজারের দেওয়া শুরুর পিন ২৪ ঘণ্টার মধ্যে বদলাতে হয়। বদলানোর আগে কোনো লিড বা রিপোর্ট দেখা যাবে না।",
                "The starting PIN from your manager must be changed within 24 hours. Until then no leads or reports can be opened.",
            ),
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        pinField(tr("এখনকার পিন", "Current PIN"), current) { current = it }
        pinField(tr("নতুন পিন", "New PIN"), next) { next = it }
        pinField(tr("নতুন পিন আবার", "New PIN again"), repeat) { repeat = it }
        if (repeat.length == 6 && repeat != next) Text(tr("নতুন পিন দুটি মিলছে না।", "The two new PINs do not match."), color = MaterialTheme.colorScheme.error)
        problem?.let { Text(problemText(it), color = MaterialTheme.colorScheme.error) }
        Button(
            enabled = !busy && current.length == 6 && next.length == 6 && next == repeat,
            modifier = Modifier.fillMaxWidth().height(52.dp),
            onClick = {
                busy = true; problem = null
                scope.launch {
                    val reply = app.io { app.api.changePin(current, next) }
                    busy = false
                    current = ""; next = ""; repeat = ""
                    when (reply) {
                        is ApiResult.Ok -> onDone()
                        ApiResult.Offline -> problem = "offline"
                        ApiResult.SignedOut -> app.signOut()
                        is ApiResult.Refused -> if (reply.code == "expired" || reply.code == "session_ended") app.absorb(ApiResult.Refused(if (reply.code == "expired") "pin_expired" else reply.code, 403)) else problem = reply.code
                    }
                }
            },
        ) { Text(if (busy) tr("সংরক্ষণ হচ্ছে…", "Saving…") else tr("পিন বদলান", "Change PIN")) }
        if (onCancel != null) TextButton(onClick = onCancel) { Text(tr("বাতিল", "Cancel")) }
        else TextButton(onClick = { scope.launch { app.signOut() } }) { Text(tr("সাইন আউট", "Sign out")) }
    }
}

private data class Tab(val icon: ImageVector, val bn: String, val en: String)
private val TABS = listOf(
    Tab(Icons.Filled.Home, "আজ", "Today"),
    Tab(Icons.AutoMirrored.Filled.List, "লিড", "Leads"),
    Tab(Icons.Filled.Call, "কল", "Calls"),
    Tab(Icons.Filled.Star, "ইন্টেলিজেন্স", "Intelligence"),
    Tab(Icons.Filled.Person, "প্রোফাইল", "Profile"),
)

@Composable
private fun Shell(app: AppModel, me: Me) {
    var tab by rememberSaveable { mutableIntStateOf(0) }
    var openLead by rememberSaveable { mutableStateOf<String?>(null) }
    var changingPin by rememberSaveable { mutableStateOf(false) }
    if (changingPin) {
        BackHandler { changingPin = false }
        ChangePinScreen(app, forced = false, onDone = { changingPin = false }, onCancel = { changingPin = false })
        return
    }
    val leadId = openLead
    if (leadId != null) {
        BackHandler { openLead = null }
        LeadScreen(app, me, leadId, onBack = { openLead = null })
        return
    }
    Scaffold(bottomBar = {
        NavigationBar {
            TABS.forEachIndexed { index, item ->
                NavigationBarItem(
                    selected = tab == index, onClick = { tab = index },
                    icon = { Icon(item.icon, contentDescription = null) },
                    label = { Text(tr(item.bn, item.en), maxLines = 1) },
                )
            }
        }
    }) { padding ->
        Box(Modifier.padding(padding).fillMaxSize()) {
            when (tab) {
                0 -> TodayTab(app, me) { openLead = it }
                1 -> LeadsTab(app) { openLead = it }
                2 -> CallsTab(app) { openLead = it }
                3 -> IntelligenceTab(app)
                else -> ProfileTab(app, me, onChangePin = { changingPin = true })
            }
        }
    }
}

/** Header with the screen's name, when the data was fetched, and a refresh button. */
@Composable
private fun <T> SyncHeader(title: String, state: Load<T>, retry: () -> Unit) {
    val lang = LocalLang.current
    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
        Column(Modifier.weight(1f)) {
            Text(title, style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold)
            Text(
                when (state) {
                    Load.Loading -> tr("আনা হচ্ছে…", "Loading…")
                    is Load.Ready -> tr("সার্ভার থেকে আনা: ", "From the server at ") + lang.clock(state.at)
                    is Load.Failed -> tr("আনা যায়নি", "Could not load")
                },
                style = MaterialTheme.typography.bodySmall,
                color = if (state is Load.Failed) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
        IconButton(onClick = retry) { Icon(Icons.Filled.Refresh, contentDescription = tr("আবার আনুন", "Refresh")) }
    }
}

@Composable
fun <T> LoadBody(state: Load<T>, retry: () -> Unit, content: @Composable (T) -> Unit) {
    when (state) {
        Load.Loading -> Box(Modifier.fillMaxWidth().padding(32.dp), contentAlignment = Alignment.Center) { CircularProgressIndicator() }
        is Load.Failed -> Card(colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.errorContainer), modifier = Modifier.fillMaxWidth()) {
            Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(problemText(state.code), color = MaterialTheme.colorScheme.onErrorContainer)
                OutlinedButton(onClick = retry) { Text(tr("আবার চেষ্টা", "Try again")) }
            }
        }
        is Load.Ready -> content(state.value)
    }
}

private val screenPadding = PaddingValues(horizontal = 16.dp, vertical = 16.dp)

@Composable
fun LeadRow(lead: Lead, now: Instant, onOpen: () -> Unit) {
    val lang = LocalLang.current
    val status = nextActionStatus(lead.nextDueAt, now)
    val late = status == ActionStatus.ESCALATED || status == ActionStatus.OVERDUE
    ElevatedCard(Modifier.fillMaxWidth().clickable(onClick = onOpen)) {
        Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Text(lead.fullName, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold)
            Text("${lang.stage(lead.stage)} • ${lead.phone}", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            when {
                lead.doNotContact -> Text(tr("যোগাযোগ নিষেধ", "Do not contact"), color = MaterialTheme.colorScheme.error, fontWeight = FontWeight.SemiBold)
                lead.stage == "won" || lead.stage == "lost" -> Unit
                else -> Text(
                    "${lang.action(lead.nextAction)} • ${lang.dateTime(lead.nextDueAt)} • ${lang.status(status)}",
                    color = if (late || status == ActionStatus.NONE) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.primary,
                    style = MaterialTheme.typography.bodyMedium,
                )
            }
        }
    }
}

@Composable
private fun TodayTab(app: AppModel, me: Me, open: (String) -> Unit) {
    val (state, retry) = app.load("today") { app.api.today() }
    LazyColumn(contentPadding = screenPadding, verticalArrangement = Arrangement.spacedBy(10.dp)) {
        item { SyncHeader(tr("আজকের কাজ", "Today"), state, retry) }
        item {
            Text(tr("স্বাগতম, ", "Welcome, ") + (me.membership?.displayName ?: ""), color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
        item {
            LoadBody(state, retry) { today ->
                val now = Instant.now()
                val pending = today.leads.count { nextActionStatus(it.nextDueAt, now) != ActionStatus.UPCOMING }
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    Stat(tr("এখন করণীয়", "To do now"), pending, Modifier.weight(1f))
                    Stat(tr("আজকের রিপোর্ট", "Reports today"), today.contactsToday, Modifier.weight(1f))
                    Stat(tr("খোলা লিড", "Open leads"), today.leads.size, Modifier.weight(1f))
                }
            }
        }
        if (state is Load.Ready) {
            val now = Instant.now()
            // Most urgent first: longest overdue, then leads with no plan, then what is coming.
            val order = listOf(ActionStatus.ESCALATED, ActionStatus.OVERDUE, ActionStatus.DUE_SOON, ActionStatus.NONE, ActionStatus.UPCOMING)
            val sorted = state.value.leads.sortedWith(compareBy({ order.indexOf(nextActionStatus(it.nextDueAt, now)) }, { it.nextDueAt ?: Instant.MAX }))
            if (sorted.isEmpty()) item { Text(tr("আপনার নামে কোনো খোলা লিড নেই।", "No open leads are assigned to you.")) }
            items(sorted, key = { it.id }) { lead -> LeadRow(lead, now) { open(lead.id) } }
        }
    }
}

@Composable
private fun Stat(label: String, value: Int, modifier: Modifier = Modifier) {
    Card(modifier, colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.secondary)) {
        Column(Modifier.padding(12.dp)) {
            Text(value.toString(), style = MaterialTheme.typography.headlineMedium, fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.onSecondary)
            Text(label, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSecondary)
        }
    }
}

@Composable
private fun LeadsTab(app: AppModel, open: (String) -> Unit) {
    var typed by rememberSaveable { mutableStateOf("") }
    var search by rememberSaveable { mutableStateOf("") }
    val (state, retry) = app.load("leads:$search") { app.api.leads(search) }
    LazyColumn(contentPadding = screenPadding, verticalArrangement = Arrangement.spacedBy(10.dp)) {
        item { SyncHeader(tr("আমার লিড", "My leads"), state, retry) }
        item {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedTextField(
                    value = typed, onValueChange = { typed = it.take(80) }, singleLine = true,
                    label = { Text(tr("নাম বা ফোন", "Name or phone")) }, modifier = Modifier.weight(1f),
                )
                Button(onClick = { search = typed.trim() }) { Text(tr("খুঁজুন", "Search")) }
            }
        }
        item {
            LoadBody(state, retry) { leads ->
                if (leads.isEmpty()) Text(tr("কোনো লিড পাওয়া যায়নি।", "No leads found."))
            }
        }
        if (state is Load.Ready) {
            val now = Instant.now()
            items(state.value, key = { it.id }) { lead -> LeadRow(lead, now) { open(lead.id) } }
        }
    }
}

@Composable
fun ActivityCard(activity: Activity, showLead: Boolean, onOpen: (() -> Unit)? = null) {
    val lang = LocalLang.current
    Card(Modifier.fillMaxWidth().then(if (onOpen != null) Modifier.clickable(onClick = onOpen) else Modifier)) {
        Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
            if (showLead && activity.leadName.isNotEmpty()) Text(activity.leadName, fontWeight = FontWeight.SemiBold)
            Text("${lang.channel(activity.channel)} • ${lang.result(activity.result)} • ${lang.dateTime(activity.createdAt)}", style = MaterialTheme.typography.bodyMedium)
            if (activity.summary.isNotBlank()) Text(activity.summary, style = MaterialTheme.typography.bodySmall)
            if (activity.nextAction.isNotEmpty()) Text(
                tr("পরবর্তী: ", "Next: ") + lang.action(activity.nextAction) + " • " + lang.dateTime(activity.nextDueAt),
                style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.primary,
            )
        }
    }
}

@Composable
private fun CallsTab(app: AppModel, open: (String) -> Unit) {
    val (state, retry) = app.load("reports") { app.api.reports() }
    LazyColumn(contentPadding = screenPadding, verticalArrangement = Arrangement.spacedBy(10.dp)) {
        item { SyncHeader(tr("কল রিপোর্ট", "Call reports"), state, retry) }
        item {
            Text(
                tr(
                    "এখানে শুধু আপনার লেখা রিপোর্ট দেখা যায়। অ্যাপটি ফোনের কল লগ পড়ে না, কল শোনে না বা রেকর্ড করে না।",
                    "Only the reports you wrote appear here. The app does not read the phone's call log, listen to calls or record them.",
                ),
                style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
        item { LoadBody(state, retry) { reports -> if (reports.isEmpty()) Text(tr("এখনো কোনো রিপোর্ট নেই।", "No reports yet.")) } }
        if (state is Load.Ready) items(state.value, key = { it.id }) { report ->
            ActivityCard(report, showLead = true, onOpen = if (report.leadId.isNotEmpty()) ({ open(report.leadId) }) else null)
        }
    }
}

@Composable
private fun IntelligenceTab(app: AppModel) {
    val (state, retry) = app.load("intelligence") { app.api.intelligence() }
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        SyncHeader(tr("ইন্টেলিজেন্স", "Intelligence"), state, retry)
        LoadBody(state, retry) { data ->
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text(tr("গত ৭ দিন", "Last 7 days"), style = MaterialTheme.typography.titleMedium)
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    Stat(tr("যোগাযোগ", "Contacts"), data.contacts, Modifier.weight(1f))
                    Stat(tr("কথা হয়েছে", "Reached"), data.reached, Modifier.weight(1f))
                    Stat(tr("অগ্রগতি %", "Progress %"), data.progressRate, Modifier.weight(1f))
                }
                Text(tr("আমার লিডের অবস্থা", "My leads"), style = MaterialTheme.typography.titleMedium)
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    Stat(tr("খোলা", "Open"), data.counts["open"] ?: 0, Modifier.weight(1f))
                    Stat(tr("দেরি", "Late"), data.counts["overdue"] ?: 0, Modifier.weight(1f))
                    Stat(tr("২৪ ঘণ্টায়", "Due in 24h"), data.counts["due_next_24h"] ?: 0, Modifier.weight(1f))
                }
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    Stat(tr("কাজ ঠিক নেই", "No next action"), data.counts["no_next_action"] ?: 0, Modifier.weight(1f))
                    Stat(tr("সফল", "Won"), data.counts["won"] ?: 0, Modifier.weight(1f))
                    Stat(tr("বন্ধ", "Lost"), data.counts["lost"] ?: 0, Modifier.weight(1f))
                }
            }
        }
        Text(
            tr(
                "এই সংখ্যাগুলো সার্ভারে রাখা রিপোর্ট থেকে গোনা — কোনো অনুমান নয়। কলের আগের AI পরামর্শ প্রতিটি লিডের পাতায় চাইলে পাওয়া যায়।",
                "These numbers are counted from the reports saved on the server — nothing is estimated. An AI brief before a call is available on request on each lead's page.",
            ),
            style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
    }
}

@Composable
private fun ProfileTab(app: AppModel, me: Me, onChangePin: () -> Unit) {
    val scope = rememberCoroutineScope()
    val lang = LocalLang.current
    val membership = me.membership
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Text(tr("প্রোফাইল", "Profile"), style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold)
        ElevatedCard(Modifier.fillMaxWidth()) {
            Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text(membership?.displayName ?: tr("নাম নেই", "No name"), style = MaterialTheme.typography.titleLarge)
                Text(
                    when (membership?.role) {
                        "manager" -> tr("অপারেটর", "Operator")
                        "agent" -> tr("এজেন্ট", "Agent")
                        else -> tr("কোনো দলে যুক্ত নন", "Not part of a team")
                    },
                )
                if (membership != null) Text(membership.orgName, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
        }
        if (membership?.isManager == true) ManagerCommands(app)
        OutlinedButton(onClick = { app.switchLanguage() }, modifier = Modifier.fillMaxWidth()) {
            Text(if (lang == Lang.BN) "Switch to English" else "বাংলায় দেখুন")
        }
        OutlinedButton(onClick = onChangePin, modifier = Modifier.fillMaxWidth()) { Text(tr("পিন বদলান", "Change PIN")) }
        Button(onClick = { scope.launch { app.signOut() } }, modifier = Modifier.fillMaxWidth()) { Text(tr("সাইন আউট", "Sign out")) }
        Card(Modifier.fillMaxWidth()) {
            Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text(tr("এই অ্যাপ যা করে না", "What this app does not do"), fontWeight = FontWeight.SemiBold)
                Text(
                    tr(
                        "• ফোনের কল লগ, কন্টাক্ট বা লোকেশন পড়ে না\n• কল শোনে না, রেকর্ড করে না, কল চলছে কি না বোঝার চেষ্টা করে না\n• আপনি মাইক বোতাম না চাপলে কিছু শোনে না\n• ইন্টারনেট ছাড়া আর কোনো অনুমতি চায় না",
                        "• Does not read the phone's call log, contacts or location\n• Does not listen to or record calls, or try to detect a call\n• Hears nothing unless you tap the microphone button\n• Asks for no permission other than internet",
                    ),
                    style = MaterialTheme.typography.bodySmall,
                )
            }
        }
        Text("WinFlux ${BuildConfig.VERSION_NAME} • ${app.server}", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
    }
}

/** Shown only when the server said this person is a manager; the server checks again on every command. */
@Composable
private fun ManagerCommands(app: AppModel) {
    val (state, retry) = app.load("team") { app.api.team() }
    ElevatedCard(Modifier.fillMaxWidth()) {
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Text(tr("দল (অপারেটর)", "Team (Operator)"), style = MaterialTheme.typography.titleMedium)
            LoadBody(state, retry) { members ->
                Column {
                    members.forEach { member ->
                        Text("${member.displayName} • ${if (member.role == "manager") tr("অপারেটর", "Operator") else tr("এজেন্ট", "Agent")}${if (member.active) "" else tr(" • নিষ্ক্রিয়", " • inactive")}")
                    }
                    Text(tr("লিডের দায়িত্ব বদলাতে লিডের পাতা খুলুন।", "Open a lead's page to reassign it."), style = MaterialTheme.typography.bodySmall)
                }
            }
        }
    }
}
