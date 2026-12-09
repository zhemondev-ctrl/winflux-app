# WinFlux — Android app (in-house)

Started as the "Winstone Sales" launcher from the GitHub branch `android/agent-companion`. Since
version 2.0 it shows WinFlux inside the app instead of sending staff to the browser. It lives
beside `android/` (the Kotlin foundation) because both have their own Gradle settings.

What it does
- Opens https://trendflux.space in a built-in page view. Sign-in, leads, calls and every other
  workflow are the site's own, so the app holds no credentials or business rules of its own.
- Only pages of that site load inside the app. Any other address (links, file downloads, phone
  numbers, email) is handed to the phone's browser, dialler or mail app.
- Staff sign in with Employee ID + PIN. Google refuses sign-in inside an app's page view, so the
  site shows a note instead of the Google button when it sees the app's `WinFluxApp/` user-agent mark.
- File uploads use the phone's file picker. The sign-in session stays in the app's private storage
  (`allowBackup` is off).
- Only permission: internet. No call log, contacts, microphone, camera or location; it does not
  detect calls. Voice commands are unavailable here because the page view has no speech recognition.
- Text shared to the app (for example from ChatGPT) is matched against the fixed command list in
  `SalesCommand` and opens that page after a confirmation.

Build: `.github/workflows/android-agent-pilot.yml` builds a debug APK on GitHub when files here
change on `main` or an `apk/**` branch, or when the workflow is started by hand, then runs
`test/handset_smoke.py` on an emulator. Each GitHub build is signed with a fresh debug key, so a new
APK cannot install over an older one: uninstall the old app first. App id `space.trendflux.winflux`,
Java package still `bd.winstone.sales`.
