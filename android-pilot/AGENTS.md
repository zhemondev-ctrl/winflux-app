## Android folders

- `android/` (Kotlin foundation) and `android-pilot/` (Java launcher from GitHub) are separate Gradle projects built only by GitHub workflows; keep them apart, and never let either read the phone's call log — live call status comes from the Start/End call signal (`call_signal_report`).
