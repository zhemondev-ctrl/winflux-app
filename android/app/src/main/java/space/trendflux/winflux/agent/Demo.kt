package space.trendflux.winflux.agent

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.ElevatedCard
import androidx.compose.material3.FilterChip
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import java.time.Duration
import java.time.Instant
import space.trendflux.winflux.core.CallResult
import space.trendflux.winflux.core.NextAction
import space.trendflux.winflux.core.ReportDraft
import space.trendflux.winflux.core.reportErrors
import space.trendflux.winflux.core.suggestAfter

/**
 * Shown only when the app was built without a server address. It practises the after-call rules on
 * an invented lead; nothing is sent anywhere and nothing is saved.
 */
@Composable
fun DemoApp() {
    val lang = Lang.BN
    var picked by rememberSaveable { mutableStateOf("") }
    val result = CallResult.entries.firstOrNull { it.name == picked }
    val now = Instant.now()
    val suggestion = result?.let { suggestAfter(it, false, now) }
    val draft = ReportDraft(
        reportId = "demo", result = result, stage = "contacted",
        nextAction = suggestion?.action ?: NextAction.CALL_BACK,
        nextDueAt = suggestion?.dueAt ?: now.plus(Duration.ofHours(4)),
    )
    Column(
        Modifier.fillMaxSize().safeDrawingPadding().verticalScroll(rememberScrollState()).padding(20.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Text("WinFlux", style = MaterialTheme.typography.headlineLarge)
        Text("অনুশীলন মোড • সার্ভারের ঠিকানা ছাড়া তৈরি • কোনো তথ্য পাঠানো বা সংরক্ষণ হয় না", color = MaterialTheme.colorScheme.error)
        ElevatedCard(Modifier.fillMaxWidth()) {
            Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("নমুনা লিড: DEMO-001 (বাস্তব গ্রাহক নন)", style = MaterialTheme.typography.titleMedium)
                Text("কলের ফলাফল বেছে নিয়ে দেখুন কোন তথ্য লাগবে।")
                CallResult.entries.forEach { option ->
                    FilterChip(selected = option == result, onClick = { picked = option.name }, label = { Text(lang.result(option.wire)) })
                }
            }
        }
        if (result != null) {
            val errors = reportErrors(draft, now)
            if (errors.isEmpty()) Text("এই রিপোর্টটি পাঠানোর জন্য প্রস্তুত হতো।")
            errors.values.forEach { Text(lang.problem(it), color = MaterialTheme.colorScheme.error) }
            if (suggestion?.action != null) Text("প্রস্তাবিত পরবর্তী কাজ: ${lang.action(suggestion.action!!.wire)}")
            if (result.terminal) Text("এই ফলাফলে লিডটি বন্ধ হয়; কোনো ফলোআপ থাকে না।")
        }
    }
}
