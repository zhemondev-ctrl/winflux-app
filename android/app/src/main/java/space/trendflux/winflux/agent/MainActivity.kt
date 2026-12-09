package space.trendflux.winflux.agent

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.graphics.Color

// WinFlux palette from the logo: cream, deep teal, emerald, a little lime.
private val Ink = Color(0xFF0B272B)
private val WinFluxColors = lightColorScheme(
    primary = Color(0xFF0E7A52), onPrimary = Color.White,
    primaryContainer = Color(0xFFC9F2DF), onPrimaryContainer = Ink,
    secondary = Ink, onSecondary = Color(0xFFF9F5EA),
    secondaryContainer = Color(0xFFE4EEDD), onSecondaryContainer = Ink,
    tertiary = Color(0xFF4E7A00), tertiaryContainer = Color(0xFFE2F7B8), onTertiaryContainer = Ink,
    background = Color(0xFFF9F5EA), onBackground = Ink,
    surface = Color(0xFFFFFDF7), onSurface = Ink,
    surfaceVariant = Color(0xFFEDE8DA), onSurfaceVariant = Color(0xFF41575A),
    surfaceContainer = Color(0xFFF3EFE3), surfaceContainerHigh = Color(0xFFEFEADC), surfaceContainerLow = Color(0xFFFBF8EF),
    outline = Color(0xFF8A9A98), outlineVariant = Color(0xFFD9D4C5),
    error = Color(0xFFB3261E), errorContainer = Color(0xFFF9DEDC), onErrorContainer = Color(0xFF410E0B),
)

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        val baseUrl = BuildConfig.WINFLUX_BASE_URL
        setContent {
            MaterialTheme(colorScheme = WinFluxColors) {
                Surface(color = MaterialTheme.colorScheme.background) {
                    if (baseUrl.isEmpty()) {
                        // Built without a server address: the offline training demo, clearly labelled.
                        DemoApp()
                    } else {
                        val app = remember { AppModel(applicationContext, baseUrl) }
                        CompositionLocalProvider(LocalLang provides app.lang) {
                            LaunchedEffect(Unit) { if (app.phase is Phase.Checking) app.check() }
                            WinFluxApp(app)
                        }
                    }
                }
            }
        }
    }
}
