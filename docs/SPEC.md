# Observance-window policy 1.0

An open operational proposal by Hankified, not a halachic ruling. MUST and SHOULD refer to software behavior.

## Calendar
See [schema](../policy.schema.json). All window boundaries MUST be absolute timestamps with explicit offsets. Calendar producers MUST know the owner's selected location, calendar regime, candle-lighting and end-of-observance convention. Shabbat and each work-prohibited Yom Tov MUST be represented. Consecutive protected days MUST be continuous. Chol Hamoed only overlaps protection if it coincides with Shabbat or another protected interval. Additional owner-approved dates can be merged into a reviewed manual policy.

The producer MUST only declare reviewed complete coverage. Preserve provenance privately. The provider generates approximate times, not observed ones. Confirm minhag and boundaries independently. UTC time, not server-local weekday, governs evaluation. The reference importer checks Hebcal's holiday markers and local Saturdays against completed windows; this is a sanity check, not independent confirmation.

Start inclusive, end exclusive. Apply buffers, merge overlaps, fail closed when window ordering, timestamps, coverage, data or clocks are uncertain. Covered job duration must finish strictly before the protected start. A gap above seven days fails validation. Missing upstream markers or wrong location may still produce incorrect decisions, so calendar review is mandatory.

## Admission and scheduling
- allow: deadline is the next protected start or coverage end.
- defer: nextAllowed is the earliest covered instant that fits the requested duration.
- unknown: no execution or speculative resume time.
- Scheduler MUST precompute native triggers outside protected windows, persist original IDs/times and reject duplicate claims. A planner output is not proof the scheduler obeys it.
- Scheduler MUST enforce actual maximum runtime and handle delays, retries, manual dispatch and other routes. Do not assume a direct child-process timeout terminates descendants or remote work.
- No periodic agent check during protected times in strict mode. Passive intake is a separately approved service, not an agent.
- Never silently discard tasks or represent a deferred task as completed. Preserve reporting ranges and source-event IDs.
- Delivery is not universally exactly once. A durable queue can ensure single active claims; downstream external writes must use stable idempotency keys. An interrupted or uncertain claim MUST require review, not automatic retry.

## Change management
After policy setup, verify all files and native scheduler configuration. Refresh before expiry outside observance. Travel and custom holidays require owner-reviewed coverage. Uninstall removes only managed instructions and keeps queue/calendar. Claim conformance only for tested boundaries, platforms, and integrations. The package is not a sandbox or security boundary.
