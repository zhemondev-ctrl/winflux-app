package space.trendflux.winflux.agent

import android.content.Context
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import java.time.Instant
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import space.trendflux.winflux.core.ApiResult
import space.trendflux.winflux.core.HELD_BACK_CODES
import space.trendflux.winflux.core.Me
import space.trendflux.winflux.core.NetTransport
import space.trendflux.winflux.core.WinfluxApi

/** What a screen is showing: still loading, real data with the time it was fetched, or why not. */
sealed interface Load<out T> {
    data object Loading : Load<Nothing>
    data class Ready<T>(val value: T, val at: Instant) : Load<T>
    /** `code` is "offline" or the server's own refusal word. */
    data class Failed(val code: String) : Load<Nothing>
}

sealed interface Phase {
    data object Checking : Phase
    data class Unreachable(val code: String) : Phase
    data class SignedOut(val notice: String? = null) : Phase
    data object ChangePin : Phase
    data class Working(val me: Me) : Phase
}

class AppModel(context: Context, baseUrl: String) {
    private val prefs = context.applicationContext.getSharedPreferences("winflux_prefs", Context.MODE_PRIVATE)
    val server: String = baseUrl
    val api = WinfluxApi(baseUrl, NetTransport(), SecureSessionStore(context))

    var lang by mutableStateOf(if (prefs.getString("lang", "bn") == "en") Lang.EN else Lang.BN)
        private set
    var phase by mutableStateOf<Phase>(if (api.signedIn) Phase.Checking else Phase.SignedOut())
        private set
    /** Raised after anything is saved so open lists fetch fresh data. */
    var dataVersion by mutableIntStateOf(0)
        private set

    fun switchLanguage() {
        lang = if (lang == Lang.BN) Lang.EN else Lang.BN
        prefs.edit().putString("lang", if (lang == Lang.EN) "en" else "bn").apply()
    }

    fun changed() { dataVersion++ }

    suspend fun <T> io(block: () -> T): T = withContext(Dispatchers.IO) { block() }

    /** Asks the server who this session is and what it may do; nothing is assumed from the phone. */
    suspend fun check() {
        phase = Phase.Checking
        phase = when (val reply = io { api.me() }) {
            is ApiResult.Ok -> when (reply.value.signInState) {
                "ok" -> Phase.Working(reply.value)
                "pin_change_required" -> Phase.ChangePin
                else -> ended(reply.value.signInState)
            }
            ApiResult.SignedOut -> Phase.SignedOut()
            ApiResult.Offline -> Phase.Unreachable("offline")
            is ApiResult.Refused -> Phase.Unreachable(reply.code)
        }
    }

    private suspend fun ended(code: String): Phase {
        io { api.signOut() }
        return Phase.SignedOut(code)
    }

    suspend fun signOut() {
        io { api.signOut() }
        phase = Phase.SignedOut()
    }

    /** Turns an answer into what a screen shows, and reacts when the session is over or held back. */
    suspend fun <T> absorb(reply: ApiResult<T>): Load<T> = when (reply) {
        is ApiResult.Ok -> Load.Ready(reply.value, Instant.now())
        ApiResult.Offline -> Load.Failed("offline")
        ApiResult.SignedOut -> { phase = Phase.SignedOut(); Load.Failed("signed_out") }
        is ApiResult.Refused -> {
            if (reply.code == "pin_change_required") phase = Phase.ChangePin
            else if (reply.code in HELD_BACK_CODES) phase = ended(reply.code)
            Load.Failed(reply.code)
        }
    }
}

/** Fetches when the screen opens, when `key` changes, after a save, and when `retry` is called. */
@Composable
fun <T> AppModel.load(key: Any?, fetch: () -> ApiResult<T>): Pair<Load<T>, () -> Unit> {
    var state by remember(key) { mutableStateOf<Load<T>>(Load.Loading) }
    var attempt by remember { mutableIntStateOf(0) }
    LaunchedEffect(key, attempt, dataVersion) {
        if (state !is Load.Ready) state = Load.Loading
        state = absorb(io(fetch))
    }
    return state to { attempt++ }
}
