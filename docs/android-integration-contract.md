# Native Android integration — mobile API v1

> Two Android apps exist side by side (9 Dec 2026). `android/` uses the mobile API described here. `android-direct/` is the app that was already in the project: it signs in through `/api/public/mobile/pin-sign-in`, gets AI guidance from `/api/public/mobile/call-brief` and reads everything else from the data service under the agent's own session — see `android-direct/README.md`. Its outcome names are the web app's own (`src/lib/call-report.ts`).

Implemented in a draft; **not on the live site until the draft is accepted and the site published.**
The Android app (`android/`) is a second client of the same WinFlux backend. It carries no key: each
request has the signed-in person's session token, the server builds a database client for that person,
and row-level security plus the same database functions as the website decide everything. The
service-role client is used only inside the existing ID + PIN check (`signInWithPin`).

Base path: `<site>/api/public/mobile/v1/`. JSON in, JSON out. Success is `{"ok":true,…}`; a refusal is
`{"ok":false,"code":"…"}` with the status shown. Server code: `src/lib/mobile-api.server.ts`.

| Route | Who | Does |
| --- | --- | --- |
| `POST session/sign-in` `{loginId,pin}` | anyone | `pin_login_verify`, then a normal session: `{accessToken,refreshToken,mustChange}`. 401 `invalid` (also for a malformed ID or PIN), 429 `locked`, 401 `expired` |
| `POST session/refresh` `{refreshToken}` | anyone | New token pair, or 401 `unauthorized` |
| `POST session/sign-out` | signed in | Ends this session on the server |
| `POST session/change-pin` `{current,next}` | signed in | `agent_login_change_pin`; 422 `weak_pin` / `invalid` / `expired`, 429 `locked` |
| `GET me` | signed in | `{userId,signInState,membership:{role,displayName,orgName}|null}` |
| `GET today` | active session | The caller's open assigned leads, soonest deadline first, and reports written today |
| `GET leads?q=&stage=` | active session | Leads the caller may see (agents: their own) |
| `GET leads/:id` | active session | Lead and its last 50 contacts; 404 `lead_not_found` for anyone else's |
| `POST leads/:id/report` | active session | After-call report via `lead_report_contact`; `{already:true}` when that `reportId` was saved before |
| `POST leads/:id/brief` `{language}` | active session | AI before-call brief from the lead's recorded facts; 503 `ai_busy` / `ai_unavailable` |
| `GET reports` | active session | Last 100 contacts the caller may see |
| `GET intelligence` | active session | `lead_summary` counts and the last 7 days' contacts |
| `GET team` | manager | Members; 403 `manager_only` |
| `POST leads/:id/assign` `{assigneeId,confirmed:true}` | manager | `lead_assign`; 403 `manager_only`; 422 `confirmation_required` without the flag |

"Active session" means `my_sign_in_state()` is `ok`. Otherwise every work route answers 403 with
`pin_change_required`, `pin_expired` or `session_ended`, and the database returns nothing to that
session anyway. Without a valid token every route except the first two answers 401 `unauthorized`.

## Report body

`reportId` (uuid, made once when the form opens), `channel` (`call|message|meeting|site_visit`),
`result` (`connected|no_answer|phone_off|callback|not_interested|wrong_number|do_not_contact`),
`progressed`, `summary`, `reason` (`price|location|size|timing|bought_elsewhere|other|unknown` or `""`),
`verified`, `stage`, `nextAction` (`call_back|send_details|site_visit|meeting|send_offer|collect_booking|other`
or `""`), `nextDueAt` (ISO time with offset, or null).

The Android enums use exactly these values. There is no "busy" result and nothing is mapped onto
another value. Refusal codes are the website's: `next_action_required`, `summary_required`,
`reason_required`, `wrong_number_unverified`, `do_not_contact`, `duplicate_report`, `lead_closed`,
`lead_not_found`, `invalid_activity`.

## Rules the app must keep

- Dial only with `ACTION_DIAL`, only for an open lead that is not "do not contact"; never treat
  opening the dialler as a call. No call log, phone state, recording, contacts or location.
- Dictation only from an explicit tap, into an editable note; no microphone permission.
- Never show a report as saved without the server's answer; a retry reuses the same `reportId`.
- The role comes from `GET me`; hiding a button is not protection — the server refuses the command.

## Not built yet

Offline outbox, on-device tests, release signing, stage changes and lead creation from the phone,
Start/End call status, profile photos, and a sign-in for managers (IDs are agent-only).
