## Native Android app

- `core/` is plain Kotlin with no Android imports so its tests run on any JVM; screens and device hand-offs live in `app/`.
- The app reaches WinFlux only through `/api/public/mobile/v1` (`src/lib/mobile-api.server.ts`), which runs every request as the caller; never add a key, a direct database address or a service-role path to the app.
- Report results and next actions use the server's wire values (`core/ReportRules.kt` mirrors `src/lib/call-report.ts`); change both together and keep `docs/android-integration-contract.md` current.
- The manifest asks for `INTERNET` only and the workflow fails on any other permission; dialling is `ACTION_DIAL`, dictation is the system speech screen on tap.
- `LiveApiTest` and `src/test/mobile-api.db.test.ts` run only against a draft's local backend with the people in `db/seed.sql`.
- Release builds are signed from `WINFLUX_KEYSTORE` / `WINFLUX_KEYSTORE_PASSWORD` in the environment; never commit a keystore or password, because one leaked key lets anyone ship an update.
