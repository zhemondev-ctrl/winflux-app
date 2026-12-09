# WinFlux — Android pilot launcher (formerly "Winstone Sales")

Brought in from the GitHub branch `android/agent-companion` (9 Dec 2026). It lives beside `android/`
(the Kotlin foundation) because both have their own Gradle settings and cannot share a folder.

What it is: a small launcher app. Its buttons and typed or shared commands open WinFlux pages
(Today, Leads, Calls, Intelligence, Command Center) in the phone's browser. It asks for no phone
permissions, does not sign in, and does not read, detect or report calls.

Changed on import: the address it opens is the live site (https://trendflux.space) instead of the
editor preview, and paths in the build workflow point at `android-pilot/`.

Build: `.github/workflows/android-agent-pilot.yml` builds a debug APK on GitHub when files here
change on `main`. GitHub built it and passed its emulator check on 9 Dec 2026 (run 8); the APK is the run's "WinFlux-Android-Pilot" download (renamed to WinFlux afterwards; app id `space.trendflux.winflux`, Java package still `bd.winstone.sales`). Not yet tried on a real phone.
