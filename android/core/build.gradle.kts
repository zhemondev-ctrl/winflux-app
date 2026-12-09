// Everything that does not need an Android device: the API client, session handling and the
// after-call report rules. Plain JVM so its tests run anywhere, including against a real backend.
plugins { id("org.jetbrains.kotlin.jvm") }
kotlin { jvmToolchain(17) }
dependencies {
    implementation("org.jetbrains.kotlinx:kotlinx-serialization-json:1.7.3")
    testImplementation("junit:junit:4.13.2")
}
tasks.test {
    // The live test only runs when these are given; see android/README.md.
    listOf("WINFLUX_TEST_BASE_URL").forEach { name ->
        System.getenv(name)?.let { environment(name, it) }
    }
    testLogging { events("passed", "skipped", "failed"); showStandardStreams = true }
    outputs.upToDateWhen { false }
}
