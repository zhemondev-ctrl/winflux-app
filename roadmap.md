# Roadmap

## Plan: Guided Sales Execution Engine and A–Z redesign (worked through in this order)

Done
- [x] 1. Bengali/English shell and phone-first Today.
- [x] 2. Voice actions on Today (push-to-talk, typed fallback, spoken replies, confirmed assignment for managers).
- [x] 3. Assistant (ChatGPT) lead assignment in two steps: preview, then confirm.
- [x] 4. My profile with photo; team roster with last recorded work; shared team photos.
- [x] 5. Employee ID + PIN sign-in with lockout, manager set/reset, change PIN.
- [x] 6. Smart Today: greeting, Assigned / Contacts today / Pending, Next best action.
- [x] 7. Before-call AI guidance from a lead's recorded history (name, phone, email not sent).

Next (each needs a database change; the owner approved applying them)
- [ ] 8. Quick after-call report: outcomes Connected, No answer, Phone off, Wrong number, Not interested (reason known/unknown), Callback (date and time), Do not contact; questions change with the outcome.
- [ ] 9. Mistake prevention with a short explanation: phone off is not wrong number, connected needs a note, callback needs a time, do-not-contact blocks outbound contact, the same report cannot be saved twice.
- [ ] 10. Qualification fields on a lead (budget, location, flat size, timing) filled from the report; brief and "still to find out" read them.
- [ ] 11. Bengali voice note → AI draft of the report, checked by the agent before saving.
- [ ] 12. Objection help during a call (AI, on request).
- [ ] 13. Agent-wise coaching from records only (missing reports, incomplete notes, wrong classification, consent handling) and short training tips.
- [ ] 14. Manager view: lead quality problems vs sales execution problems, shown separately.
- [ ] 15. Manager command → task for an agent (typed or voice, with confirmation).
- [ ] 16. Command Center: add and deactivate workspace members (only the owner is a member today; needs each person's sign-in email).
- [ ] 17. Redesign pass, screen by screen, in both languages: Leads, lead page, pipeline, Calls, Intelligence, Command Center, sign-in, home page (only the shell, Today, profile and roster are bilingual and redesigned so far).
- [ ] 18. Small database tidy-up: index for the sign-in ID table's workspace/member link.

## Waiting on someone or something else
- [ ] BLOCKED: permanent public links for call recordings and uploaded files — a workspace admin or owner must allow public file storage in Settings → Privacy & Security. Until then recording links are 7-day links.
- [ ] Native Android app (APK), reading the phone's call log, offline use: cannot be built in this project. The uploaded Android source and APK belong to the older DakJog app on a different database; WinFlux here is a web app that installs to the home screen. Live "on a call" status stays unknown until some device app reports it.
- [ ] Owner to confirm engine values: next action within 14 days, escalation 24 hours after the deadline.
- [ ] Owner to publish so the published app and ChatGPT get the new assistant tools and sign-in; not yet tried from ChatGPT itself, and never as a non-manager because no second member exists.
- [ ] Not yet checked on a real phone: microphone speech recognition and spoken replies (checked with a simulated microphone only).
