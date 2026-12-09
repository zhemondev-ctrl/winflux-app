# WinFlux Operational Intelligence — phase 1

A read-only plan on the Intelligence page, worked out by fixed rules (no AI model) from the lead
rows the signed-in person may already read. It replaces GitHub PR #3 (`a54f6f4`), which was a
reference only.

- Rules: `src/lib/operating-plan.ts` (`buildOperationalPlan`). It reuses `nextActionStatus`,
  `ESCALATE_AFTER_HOURS` and `isNextAction` from `src/lib/next-action.ts`; do not copy deadline rules.
- Panel: `src/components/leads/operating-plan-panel.tsx`, text under `ops.*` in `src/lib/i18n.ts`.
- Data: the existing `leadsQuery` (browser, caller's session, row-level security). No server
  function, no service role, no new table, nothing written.

Steps: observe (rows read, coverage) → diagnose (one issue per lead) → prioritize → plan (suggested
review time) → service → solution (a link to the lead page, where the existing report and
assignment rules apply).

Rules that must hold:
- Closed leads are left out; "do not contact" leads get no recommendation.
- Unreadable records (unknown stage or next action, missing name, bad dates) are flagged, not guessed.
- An agent's plan holds only leads assigned to them, even if other rows were passed in.
- Assignment fixes are marked "needs manager approval"; the plan never assigns.
- A review time is a suggestion and is never saved as the lead's deadline.
- When fewer leads were read than exist, the panel says so.

Not in phase 1: saved plans, AI wording, instructions from documents, device or call monitoring,
checking whether a recommendation was followed.
