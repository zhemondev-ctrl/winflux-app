# Roadmap

## Selected security fixes (13 Dec 2026)
- [x] Validate backup file bytes, type and size before Drive and GitHub copies; 11 focused tests pass. Supported backups: PDF, PNG, JPEG, WebP, UTF-8 text and CSV; unsupported files stay uploaded but are not copied.
- [x] Stop teammate avatar access when the photo owner's membership is disabled; live Operator/test-agent check passed for active access, immediate fresh-download denial, and no roster image after disabling. Temporary photo and membership removed. Existing downloaded copies cannot be recalled.
- [ ] Sign-in lockout targeting: needs owner approval for changing account-wide lockout to caller-scoped protection.
- [ ] Operator impersonation through starting PINs: needs owner choice of independent agent verification; ID + PIN alone cannot distinguish an agent from an Operator who knows that PIN.

## Plan: Guided Sales Execution Engine and A–Z redesign (worked through in this order)

Done
- [x] 1. Bengali/English shell and phone-first Today.
- [x] 2. Voice actions on Today (push-to-talk, typed fallback, spoken replies, confirmed assignment for managers).
- [x] 3. Assistant (ChatGPT) lead assignment in two steps: preview, then confirm.
- [x] 4. My profile with photo; team roster with last recorded work; shared team photos.
- [x] 5. Employee ID + PIN sign-in with lockout, manager set/reset, change PIN.
- [x] 6. Smart Today: greeting, Assigned / Contacts today / Pending, Next best action.
- [x] 7. Before-call AI guidance from a lead's recorded history (name, phone, email not sent).
- [x] 8. Quick after-call report in Bengali and English: Connected, No answer, Phone off, Callback, Not interested (reason), Wrong number, Do not contact; questions change with the result.
- [x] 9. Mistake prevention in the report: connected needs a note, callback needs a time, wrong number must be confirmed, do-not-contact blocks contact until a manager lifts it, the same report is never saved twice.

Next (each needs a database change; the owner approved applying them)
- [ ] 10. Qualification fields on a lead (budget, location, flat size, timing) filled from the report; brief and "still to find out" read them.
- [ ] 11. Bengali voice note → AI draft of the report, checked by the agent before saving.
- [ ] 12. Objection help during a call (AI, on request).
- [ ] 12b. Let assistants (ChatGPT) use the full report results; today they can only log "spoke" or "no answer". Remaining mistake check: a phone call recorded as an in-person meeting.
- [ ] 13. Agent-wise coaching from records only (missing reports, incomplete notes, wrong classification, consent handling) and short training tips.
- [ ] 14. Manager view: lead quality problems vs sales execution problems, shown separately.
- [ ] 15. Manager command → task for an agent (typed or voice, with confirmation).
- [ ] 16. Team: Debbroto Chakroborty, Monisha Biswas, Saiful Islam Munna and Soniya are added as agents with photos; add/deactivate is in Command Center. Waiting on the owner: set each person's sign-in ID and PIN in Command Center; to confirm the AI-edited navy-blazer photos look right (originals are in Files, team-photos). A manager cannot yet set another member's photo from the app. `Winflux-Foundation-v0.8.0.zip` was uploaded without instructions and is not reviewed.
- [ ] 16c. Deep security scan (9 Dec) findings, not fixed yet, owner to decide: call-log team access trusts an email that may be unverified (critical); recording links outliving removal (fixed 9 Dec: links now need team sign-in); playback and photo links (fixed 9 Dec: loaded under sign-in, no links); any signed-in user can check whether an account is an admin.
- [ ] 16d. Colours now follow the logo (cream, deep teal, emerald). The logo image itself is not yet used in the app header or as the browser-tab icon.
- [x] 16b. Sign-in hardening (9 Dec, owner's rules): sign-in IDs for agents only, starting PIN expires at 24 hours, a starting-PIN session can only change the PIN (enforced in the database), a reset ends earlier sessions. Not done, owner has not asked: longer locks after repeated lockouts.
- [ ] 17. Redesign pass, screen by screen, in both languages: Leads, lead page, pipeline, Calls, Intelligence, Command Center, sign-in, home page (only the shell, Today, profile and roster are bilingual and redesigned so far).

## Waiting on someone or something else
- [ ] BLOCKED: permanent public links for call recordings and uploaded files — a workspace admin or owner must allow public file storage in Settings → Privacy & Security. Until then a recording link opens only for signed-in team members.
- [ ] An Android project (`android/`, `docs/android-integration-contract.md`) was pushed to the code repository from outside on 9 Dec 2026; not reviewed or wired to this app yet.
- [ ] Native Android app (APK), reading the phone's call log, offline use: cannot be built in this project. The uploaded Android source and APK belong to the older DakJog app on a different database; WinFlux here is a web app that installs to the home screen. Live "on a call" status stays unknown until some device app reports it.
- [ ] Owner to confirm engine values: next action within 14 days, escalation 24 hours after the deadline.
- [ ] Owner to publish so the published app and ChatGPT get the new assistant tools and sign-in; not yet tried from ChatGPT itself, and never as a non-manager because no second member exists.
- [ ] Not yet checked on a real phone: microphone speech recognition and spoken replies (checked with a simulated microphone only).

## Asked on 9 Dec (security list pasted back by the owner)
- [x] Call log team access: a team-list email counts only when the sign-in confirmed the mailbox (owner path checked; not tried as an impostor)
- [x] Recording links: owner first kept 7-day links, then asked for the security finding to be fixed (9 Dec) — copied links now open the call log and need team sign-in
- [ ] Playback (10 min) and team photo (1 h) links outlive removal
- [x] `has_role` answers only for the caller's own account
- [ ] PIN sign-in: managers resetting other managers; starting PINs never expire
- [x] Email addresses hidden until tapped (profile, lead page, call-log team list)
- [x] Logo in the header, home page, browser tab and app icon
- [x] Owner's photo (white background, AI edit to confirm) and photos in the Command Center team list
- [x] Show "Operator" instead of the manager label on the Command Center team list
- [x] Call log: team-list email needs a confirmed account email and a provider-verified identity; checked with `db/test-call-access.sh` (throwaway database)
- [x] 16e. Back button (owner's picture, 9 Dec; owner chose "everywhere, sign-in too"): a "← Back" button at the top of every signed-in page and on the sign-in page.

- [x] 16f. Design audit: smarter, friendlier look on every page (home, sign-in, five modules and inner pages) — owner confirmed "Every page".
- [x] 16g. Footer on every page: "© 2026 TrendFlux Digital. All Rights Reserved." / "Developed & Powered by Zahid Hasan Emon." (name links to https://trendflux.digital/founder). Phone-first restyle from home to all pages.
- [x] 16h. One page listing every after-call report, sortable/filterable for the operator (owner: only if not already available).
- [x] 16i. Live call status: agent taps Start call / End call in WinFlux (owner chose this over a helper app); roster and Command Center show who is on a call.
- [x] 16j. Brought the Android pilot launcher from GitHub branch `android/agent-companion` into `android-pilot/` (opens WinFlux pages; no call detection). Built by GitHub on 9 Dec 2026 and passed its emulator check; APK saved to Files. Not tried on a real phone.
- [x] 16l. Android app renamed to WinFlux (app id `space.trendflux.winflux`); GitHub run 10 built it and passed the emulator check; saved to Files as android/WinFlux-pilot.apk. Not tried on a real phone.
- [x] 16k. Operational Intelligence phase 1 (draft only, not accepted): rule-based operational plan panel on Intelligence, rebuilt on current code from GitHub PR #3 as a reference; see `docs/winflux-operating-intelligence.md`. Open: the PR on GitHub is still open and should be closed by the owner; the plan reads at most the 300 most recently changed leads.
- [x] 16m. Android app 2.0 shows WinFlux inside the app (built-in page view, site-only, ID + PIN sign-in, file picker). GitHub run 11 built it and its emulator check saw the sign-in page inside the app; saved to Files as android/WinFlux-2.0.apk. Not tried on a real phone; signing in was not exercised in the app. Open: Google sign-in cannot work inside the app, so the owner and Operators (no PIN) still use the browser; the in-app note replacing the Google button shows only after the site is published; each build has a new signing key, so the old app must be uninstalled first.
- [x] 16n-direct. Native Android app 3.0.0, now in `android-direct/` (moved from `android/` on 9 Dec so both apps are kept) (Kotlin, Compose; app id `space.trendflux.winflux.agent`): ID + PIN sign-in, forced starting-PIN change, Today/Leads/Calls/Intelligence/Profile in Bengali and English, assigned leads, lead details, system dialler, after-call report with next action, Start/End call, dictation, AI guide, sync and error states. Internet permission only. Web app gained `/api/public/mobile/pin-sign-in` and `/api/public/mobile/call-brief`. 27 unit tests pass; the app's real client passed a 16-step live check against the preview server and the live database as a temporary test agent (test data removed). Not yet run on a phone or emulator.
- [ ] 16o-direct. Waiting on the owner (for the `android-direct/` app): (1) publish the website so the app's sign-in address exists on trendflux.space; (2) give each agent an ID + PIN in Command Center (none exist); (3) add the four `WINFLUX_KEY…` GitHub secrets for a permanent signing key; (4) try the APK on one company phone.
- [ ] 16p-direct. Later for the `android-direct/` app: offline queue for reports, sign-in for the owner and Operators, on-phone (emulator) test in GitHub.
- [x] P0-A (draft "P0 — Unified call and CRM access boundary", not accepted): calls, recordings and call signals scoped by active workspace membership — agents their own, managers their workspace; migration `0013_call_access_by_org_membership`; 13 local database tests in `src/test/call-access.db.test.ts`.
- [ ] P0-A follow-ups waiting on the owner: (1) the roster and Command Center now show an agent only their own call status and call activity; (2) the Team email-list page no longer opens the call log and could be retired; (3) the older `db/test-*.sh` checks cannot start in this draft's sandbox (its throwaway-database tool is missing a library).
- [x] 16n. Native Android client (draft only, 9 Dec): `android/` now signs in with ID + PIN and works with real leads through the site's own `/api/public/mobile/v1` routes — Today, Leads, lead page with dialler hand-off, after-call report, Calls, Intelligence, Profile; internet permission only. Server tests (10), client tests (25 + 7 against this draft's server), lint and a debug APK build all ran here. Not run on a phone or emulator.
- [ ] 16o. Waiting on the owner: accept this draft and publish, or the app's sign-in answers "service not offered yet" on the live site. Then try on one phone.
- [ ] 16p. Native app follow-ups: offline queue for reports, on-device tests, a fixed signing key so updates install over each other, a sign-in for Operators (IDs are agent-only today).
- [ ] 16q. Waiting on the owner: two native Android apps with the same app id now exist — `android/` (through the site's mobile API, with manager team list and reassignment) and `android-direct/` (reads the data service directly, has Start/End call). Choose one to keep and retire the other; a phone can hold only one of them.
