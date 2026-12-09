package space.trendflux.winflux.agent.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Search
import androidx.compose.material3.Icon
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import space.trendflux.winflux.agent.AppModel
import space.trendflux.winflux.agent.Sync
import space.trendflux.winflux.agent.byUrgency
import java.time.Instant
import java.time.ZoneId

@Composable
fun LeadsScreen(model: AppModel) {
    val context = LocalContext.current
    var query by rememberSaveable { mutableStateOf("") }
    val wanted = query.trim()
    val digits = wanted.filter(Char::isDigit)
    val shown = byUrgency(model.leads, Instant.now(), ZoneId.systemDefault()) { it.nextFollowUpAt }.filter {
        wanted.isEmpty() || it.name.contains(wanted, ignoreCase = true) || (digits.length >= 3 && it.phone.filter(Char::isDigit).contains(digits))
    }
    LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        item {
            OutlinedTextField(
                value = query, onValueChange = { query = it.take(60) }, singleLine = true, modifier = Modifier.fillMaxWidth(), shape = RoundedCornerShape(14.dp),
                leadingIcon = { Icon(Icons.Filled.Search, contentDescription = null) },
                placeholder = { Text(tr("নাম বা ফোন নম্বর দিয়ে খুঁজুন", "Search by name or phone")) },
            )
        }
        item { SyncLine(model.leadsSync, model.leads.isNotEmpty(), model::refresh) }
        items(shown, key = { it.id }) { lead ->
            LeadRow(lead, onOpen = { model.open(lead.id) }, onCall = { if (openDialler(context, lead.phone)) model.noteDialled(lead.id) })
        }
        if (shown.isEmpty() && model.leadsSync is Sync.Done) item {
            if (model.leads.isEmpty()) EmptyNote(tr("কোনো খোলা লিড নেই", "No open leads"), tr("আপনাকে দেওয়া খোলা লিডগুলো এখানে দেখাবে।", "Open leads assigned to you appear here."))
            else EmptyNote(tr("মিল পাওয়া যায়নি", "No match"), tr("আপনার লিডের মধ্যে এই নাম বা নম্বর নেই।", "None of your leads has this name or number."))
        }
    }
}
