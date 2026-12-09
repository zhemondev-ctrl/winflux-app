# Native Android integration

> Status (9 Dec 2026): the first working slice is implemented in `android/` — see `android/README.md` for what it does and what is left. The text below is the original proposal; its outcome names were replaced by the web app's own (`src/lib/call-report.ts`), which the app now uses unchanged.

## Original proposal

Android is a second client of the new WinFlux/DakJog system. The GitHub main branch currently has src/lib/next-action.ts, with call/message/meeting/site_visit channels and spoke/no_answer outcomes; it requires a valid next action and due date for open leads. The Android practice enum is deliberately richer, **not wire-compatible yet**. Never silently map phone_off, busy, wrong_number, or callback to no_answer or a lead stage.

## Backend work through Lovable

Versioned authenticated mobile API contract (route paths to be confirmed by backend owner):
- Session: provision agent accounts server-side, access and refresh token rotation, short-lived session, secure device storage; PIN is local unlock or server-verified with throttling, never plaintext or an authorization substitute.
- Today: caller-scoped assigned leads, due actions and current consent.
- Lead detail: authorized history, known vs unknown qualification facts and manager task.
- Activity report: lead id, client-generated idempotency key, channel, call outcome, separately captured consent/interest, actual note, next action/due, optional business-call metadata provenance. Server derives actor/org, rejects unauthorized assignments, validates transitions and atomically logs activity/history. Explicit refusal is a hard contact block, clears outbound tasks. Do not allow generic clients to bypass RLS or direct-write to lead tables.
- Manager commands: role-checked task assignment, explicit approval before consequential bulk changes; clear audit trail.
- AI: generate draft suggestions from verified facts only, agent reviews before save, no unsupported personality scores; keep AI credentials server-side.

The app must not invent customer answers or treat an unanswered call as an unqualified lead. Prefer user-initiated system dialer ACTION_DIAL for assigned business leads, and manual wrap-up on return. No device-wide call logs, recording, or location collection. Keep private files and recordings private.

## Next PRs
1. Agree and test API schema with Lovable, including richer outcomes and consent/next-action rules. No changes to live database.
2. Authenticated API client and encrypted session storage; staging-only fake leads.
3. Durable Room outbox, idempotent server sync, conflict handling and offline consent safety.
4. Voice reporting as explicit agent dictation and editable AI draft (no call recording).
5. Automated Android build, emulator and handset acceptance; protected signing and explicit release gate.

Acceptance: cross-agent access denied, logged-out requests rejected, repeated submission persists once, refusal blocks new outbound task, wrong number requires verified reason, and app clearly displays queued/error/synced state. Nothing is ready for production until actual tests and handset acceptance pass.
