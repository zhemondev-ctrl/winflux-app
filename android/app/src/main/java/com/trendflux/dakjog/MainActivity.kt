package com.trendflux.dakjog

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import java.time.Instant
import java.time.Duration

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        setContent {
            MaterialTheme(colorScheme = lightColorScheme(
                primary = Color(0xFF145B45), background = Color(0xFFF7F8F5),
                surface = Color.White, onSurface = Color(0xFF172B24)
            )) { DakJogPreview() }
        }
    }
}

@Composable
private fun DakJogPreview() {
    val tabs = listOf("আজ", "লিড", "কল", "AI", "প্রোফাইল")
    var tab by rememberSaveable { mutableIntStateOf(0) }
    var outcome by rememberSaveable { mutableStateOf(Outcome.NO_ANSWER.name) }
    var consent by rememberSaveable { mutableStateOf(Consent.UNKNOWN.name) }
    var next by rememberSaveable { mutableStateOf(NextAction.REVIEW.name) }
    var note by rememberSaveable { mutableStateOf("") }
    var verified by rememberSaveable { mutableStateOf(false) }
    var saved by rememberSaveable { mutableIntStateOf(0) }
    var attempted by rememberSaveable { mutableStateOf(false) }
    var feedback by rememberSaveable { mutableStateOf("") }
    val report = Report(
        Outcome.valueOf(outcome), note, Consent.valueOf(consent), verified,
        NextAction.valueOf(next),
        if (next == NextAction.STOP.name) null else Instant.now().plus(Duration.ofDays(1))
    )
    val errors = validateReport(report, Instant.now())
    Scaffold(bottomBar = {
        NavigationBar {
            tabs.forEachIndexed { i, label ->
                NavigationBarItem(selected = tab == i, onClick = { tab = i },
                    icon = { Text((i + 1).toString()) }, label = { Text(label) })
            }
        }
    }) { padding ->
        Column(Modifier.padding(padding).fillMaxSize().verticalScroll(rememberScrollState())
            .padding(20.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
            Text("DakJog", style = MaterialTheme.typography.headlineLarge)
            Text("ডেভেলপমেন্ট ডেমো • লাইভ CRM সংযুক্ত নয়", color = MaterialTheme.colorScheme.primary)
            when (tab) {
                0 -> {
                    Text("আজকের করণীয়", style = MaterialTheme.typography.headlineSmall)
                    ElevatedCard(Modifier.fillMaxWidth()) {
                        Column(Modifier.padding(20.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                            Text("অনুশীলন রিপোর্ট: $saved")
                            Text("কলের আগে ইতিহাস পড়ুন, পরে প্রকৃত ফল লিখুন।")
                            Button(onClick = { tab = 1 }, modifier = Modifier.fillMaxWidth()) {
                                Text("পরবর্তী অনুশীলন")
                            }
                        }
                    }
                }
                1 -> {
                    Text("লিড ব্রিফ • নমুনা", style = MaterialTheme.typography.headlineSmall)
                    Text("নমুনা লিড: DEMO-001 (কোনো বাস্তব গ্রাহক নয়)")
                    Text("আগে জানা: ফ্ল্যাট সম্পর্কে তথ্য জানতে চেয়েছেন।")
                    Text("জানা বাকি: প্রয়োজন, বাজেট, লোকেশন, সময়।")
                    Text("কথার শুরু: আমি উইনস্টোন থেকে বলছি। এখন কি কথা বলা সুবিধাজনক?")
                    Button(onClick = { tab = 2 }, modifier = Modifier.fillMaxWidth()) {
                        Text("কল রিপোর্ট অনুশীলন")
                    }
                }
                2 -> {
                    Text("Quick After-Call Report", style = MaterialTheme.typography.headlineSmall)
                    Text("ফলাফল")
                    Outcome.entries.forEach { item ->
                        Choice(item.label, outcome == item.name) {
                            outcome = item.name; verified = false; feedback = ""
                            if (item == Outcome.WRONG_NUMBER) next = NextAction.REVIEW.name
                        }
                    }
                    if (outcome == Outcome.WRONG_NUMBER.name) {
                        Row(verticalAlignment = androidx.compose.ui.Alignment.CenterVertically) {
                            Checkbox(checked = verified, onCheckedChange = { verified = it; feedback = "" })
                            Text("ভুল নম্বর যাচাই করা হয়েছে")
                        }
                    }
                    OutlinedTextField(value = note, onValueChange = { note = it; feedback = "" },
                        modifier = Modifier.fillMaxWidth(), label = { Text("প্রকৃত কথোপকথন / ফল") },
                        supportingText = { Text("শুধু জানা তথ্য; অনিশ্চিত তথ্য অনুমান নয়") })
                    Text("যোগাযোগের সম্মতি")
                    Consent.entries.forEach { item ->
                        Choice(item.label, consent == item.name) {
                            consent = item.name; feedback = ""
                            if (item == Consent.REFUSED) next = NextAction.STOP.name
                        }
                    }
                    Text("পরবর্তী পদক্ষেপ")
                    NextAction.entries.filter {
                        consent != Consent.REFUSED.name || it == NextAction.STOP
                    }.forEach { item ->
                        Choice(item.label, next == item.name) { next = item.name; feedback = "" }
                    }
                    if (next != NextAction.STOP.name) Text("ডেমো সময়: আগামীকাল (লাইভ শিডিউল নয়)")
                    if (attempted) errors.forEach {
                        Text(it, color = MaterialTheme.colorScheme.error)
                    }
                    Button(onClick = {
                        attempted = true
                        if (errors.isEmpty()) {
                            saved++; feedback = "ডেমো রিপোর্ট গৃহীত। কোনো CRM ডেটা পরিবর্তিত হয়নি।"
                            note = ""; verified = false; attempted = false
                            outcome = Outcome.NO_ANSWER.name; consent = Consent.UNKNOWN.name
                            next = NextAction.REVIEW.name
                        }
                    }, modifier = Modifier.fillMaxWidth().heightIn(min = 52.dp)) {
                        Text("অনুশীলন সেভ")
                    }
                    if (feedback.isNotEmpty()) Text(feedback)
                }
                3 -> {
                    Text("Sales Coach", style = MaterialTheme.typography.headlineSmall)
                    Text("ফোন বন্ধ মানেই Wrong Number নয়।")
                    Text("কথা হয়েছে মানেই Qualified নয়।")
                    Text("গ্রাহক যোগাযোগ প্রত্যাখ্যান করলে আর যোগাযোগ নয়।")
                    Text("এগুলো নিয়মভিত্তিক প্রশিক্ষণ; AI বা ভয়েস সংযোগ এখনো সক্রিয় নয়।")
                }
                else -> {
                    Text("Agent Profile", style = MaterialTheme.typography.headlineSmall)
                    Text("নমুনা এজেন্ট • প্রশিক্ষণ মোড")
                    Text("লাইভ লগইন ও নিরাপদ সেশন সংযুক্ত হলে আসল প্রোফাইল দেখা যাবে।")
                }
            }
        }
    }
}
@Composable
private fun Choice(label: String, selected: Boolean, onClick: () -> Unit) {
    if (selected) Button(onClick = onClick, modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp)) {
        Text(label)
    } else OutlinedButton(onClick = onClick, modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp)) {
        Text(label)
    }
}
