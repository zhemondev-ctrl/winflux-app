# WinFlux operating intelligence — phase 1

Operating cycle: Understand → Observe → Diagnose → Plan → Serve → Solve → Verify → Improve.

This increment uses existing RLS-scoped lead records as knowledge nodes. The pure operating planner observes the loaded snapshot, classifies each open lead, proposes one prioritized service/solution and a review deadline. Intelligence displays these recommendations and links to existing authorized workflows. No data mutation, AI model call, background worker, or employee device observation is introduced.

Existing lead RPCs remain the authority for any actions. Manager assignment requires existing confirmation. A suggested review deadline is not a persisted task deadline. The snapshot is capped by the existing query; the UI labels partial coverage and limits display to 20 recommendations. No claims of complete monitoring.

Next increments: authenticated server orchestration; approved organizational instruction ingestion; persisted knowledge graph and plan lifecycle via Lovable-managed schema; AI gateway with structured outputs and evidence checks; Android integration; outcome verification. Test and review before merge. No live schema changes in this branch.
