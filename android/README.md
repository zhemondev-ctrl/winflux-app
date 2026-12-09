# WinFlux — native Android app (development build)

Kotlin, Jetpack Compose, Material 3, Android 8.0+ (API 26). Bangla first, English second.
It is a second client of the same WinFlux backend as the website: no second database, no key of its
own, and no route around the access rules. `android-pilot/` (the older in-app-page launcher) is a
separate project and is left as it is.

## Layout

| Path | What it is |
| --- | --- |
| `core/` | Plain Kotlin (no Android): API client, session renewal, after-call report rules, and their tests |
| `app/` | The Android app: encrypted session storage, screens, dialler and dictation hand-offs |
| `../src/lib/mobile-api.server.ts` | The server side: `/api/public/mobile/v1/*` on the WinFlux site |
| `../src/test/mobile-api.db.test.ts` | Server tests as real example agents |
| `../docs/android-integration-contract.md` | The API contract |

## Build

JDK 17, Gradle 8.9, Android SDK platform 35 and build-tools 35.0.0. No Gradle wrapper is committed.
From `android/`, with `ANDROID_HOME` set:

    gradle --no-daemon :core:test :app:lintDebug :app:assembleDebug

Output: `app/build/outputs/apk/debug/app-debug.apk` (app id `space.trendflux.winflux.agent.debug`).

Verify it the way the GitHub workflow does:

    $ANDROID_HOME/build-tools/35.0.0/apksigner verify --verbose --print-certs app/build/outputs/apk/debug/app-debug.apk
    $ANDROID_HOME/build-tools/35.0.0/aapt2 dump badging app/build/outputs/apk/debug/app-debug.apk | grep uses-permission
    sha256sum app/build/outputs/apk/debug/app-debug.apk

### Which server it talks to

`gradle.properties` sets `winflux.baseUrl=https://trendflux.space`. Override with
`-Pwinflux.baseUrl=https://…` (https only; the build refuses anything else). With an empty value
(`-Pwinflux.baseUrl=`) the app is built as the offline training demo, which says so on screen and
sends nothing.

## Tests

- `gradle :core:test` — 25 tests of the report rules and of the client against a scripted server
  (session renewal, sign-out, refusals, one id per report, https only). Seven more run the same
  client against a real backend and are **skipped** unless you point them at a draft's own dev server:

      WINFLUX_TEST_BASE_URL=http://localhost:8080 gradle --no-daemon :core:test

  They use the invented people in `db/seed.sql` (`rima01`, `tanvir01`, `testb1`, `testnew`) and refuse
  any address that is not on the same machine, so they cannot touch company data.
- `bunx vitest run src/test/mobile-api.db.test.ts` — the server routes: sign-in, sessions, access
  between agents and organizations, manager-only commands, one save per report, next action required,
  "do not contact". Also local-database only.
- There are no on-device (instrumented) tests yet.

## What the app does

- Sign-in with Employee ID + PIN, checked by the same database function as the website. The PIN is
  never stored; the session is kept encrypted with an Android Keystore key, renewed when it runs out,
  and ended on the server at sign-out. A starting PIN opens only the change-PIN screen.
- Today (assigned open leads, most urgent first), Leads (search), lead page, Calls (your own
  reports), Intelligence (counts from saved reports), Profile (language, change PIN, sign out).
- "Open number in dialler" uses `ACTION_DIAL`: the agent presses Call. The app does not place,
  detect, time, log or record calls, and never assumes a call happened.
- After-call report with the website's results and rules; an open lead cannot be saved without a
  next action and a due time within 14 days. One id per opened form means a retry is saved once.
- Dictation opens the phone's own speech screen only when the microphone button is tapped and puts
  the words in the editable note. The app holds no microphone permission.
- AI brief before a call comes from the server's existing feature, on request, and says so when it
  is unavailable.
- The only permission is `INTERNET`. Manager commands (team list, reassigning a lead after a
  confirmation) appear only when the server says the person is a manager, and the server refuses
  them for anyone else.

## Limitations

- **The live site does not have the app's service until the draft is accepted and the site is
  published.** Until then sign-in on a phone answers "service not offered yet".
- Not run on a phone or emulator yet: the screens compile and pass lint, but nobody has tapped them.
- Managers and the owner have no PIN (IDs are agent-only), so in practice only agents can sign in
  and the manager commands cannot be reached yet.
- No offline queue: without a connection the report stays on screen with "Send again"; it is lost
  if the app is closed first.
- Stage changes, new leads, profile photos, the team roster, Start/End call status and voice
  commands are website-only for now.
- Debug builds are signed with whatever debug key the build machine has, so a build from another
  machine cannot install over an older one. No release signing is set up.
- "Today" on the server counts reports from midnight Bangladesh time.

## Signed release build

The company signing key is never in the repository. Point the build at it through the environment:

    WINFLUX_KEYSTORE=/path/winflux-release.jks WINFLUX_KEYSTORE_PASSWORD=… gradle --no-daemon :app:assembleRelease

Without those variables `assembleRelease` produces an unsigned APK. Every release must use the same
key, or phones refuse the update. The release package is `space.trendflux.winflux.agent` (no `.debug`).
