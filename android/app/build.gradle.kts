plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("org.jetbrains.kotlin.plugin.compose")
}
// The site this app talks to. Empty builds the offline training demo.
val baseUrl = providers.gradleProperty("winflux.baseUrl").orElse("").get().trim()
require(baseUrl.isEmpty() || baseUrl.startsWith("https://")) { "winflux.baseUrl must be an https address or empty" }

android {
    namespace = "space.trendflux.winflux.agent"
    compileSdk = 35
    buildToolsVersion = "35.0.0"
    defaultConfig {
        applicationId = "space.trendflux.winflux.agent"
        minSdk = 26
        targetSdk = 35
        versionCode = 3
        versionName = "3.0.0"
        buildConfigField("String", "WINFLUX_BASE_URL", "\"$baseUrl\"")
    }
    // The company signing key stays outside the repository; its location and passwords come
    // from the environment. Without them the release build is left unsigned.
    val keyFile = System.getenv("WINFLUX_KEYSTORE")
    signingConfigs {
        if (keyFile != null) create("company") {
            storeFile = file(keyFile)
            storePassword = System.getenv("WINFLUX_KEYSTORE_PASSWORD")
            keyAlias = System.getenv("WINFLUX_KEY_ALIAS") ?: "winflux"
            keyPassword = System.getenv("WINFLUX_KEYSTORE_PASSWORD")
        }
    }
    buildTypes {
        debug { applicationIdSuffix = ".debug" }
        release {
            isMinifyEnabled = false
            if (keyFile != null) signingConfig = signingConfigs.getByName("company")
        }
    }
    buildFeatures {
        compose = true
        buildConfig = true
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
}
dependencies {
    implementation(project(":core"))
    implementation(platform("androidx.compose:compose-bom:2024.12.01"))
    implementation("androidx.activity:activity-compose:1.9.3")
    implementation("androidx.compose.material3:material3")
    implementation("androidx.compose.material:material-icons-core")
    implementation("androidx.compose.foundation:foundation")
    implementation("androidx.compose.ui:ui")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.9.0")
}
