# DakJog — Android foundation (development only)

New native Android client for the **winflux-app** repository, independent of the legacy Winstone Connect app. Package com.trendflux.dakjog is provisional; debug uses a separate package. Kotlin / Compose / Material 3, Android API 26+.

## Build

JDK 17, Gradle 8.9, Android SDK 35 (install via Android Studio). From android/:

    gradle :app:testDebugUnitTest :app:assembleDebug

A Gradle wrapper is not committed yet. Debug APK output: app/build/outputs/apk/debug/app-debug.apk. No release signing configuration is included. Never use this debug app as a production release.

## Implemented

Five-tab Bangla-first training/demo UI, sample lead briefing, guided quick reporting, consent and classification validation and unit test sources. Demo data only; practice counter is UI state, not durable storage or synced reports. No real calling, auth, network access, background collection, or customer data.

## Integration gates

Use the existing Lovable-owned backend, not the legacy CRM. Read AGENTS.md. Do not modify generated files, migrations or Drizzle by hand. See docs/android-integration-contract.md. API endpoints, user-session exchange, Room outbox, server-side validation, AI gateway and native dialer launch need follow-up implementation and staging verification. Never embed service role keys or request personal call history. Do not publish without approval.
