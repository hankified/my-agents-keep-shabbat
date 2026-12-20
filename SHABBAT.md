# My Agents Keep Shabbat / שבתות וימים טובים

Owner preference: protect Shabbat and all work-prohibited Jewish holidays, with the owner's approved calendar, Israel/Diaspora schedule and minhag. This is an operational preference, not a halachic ruling.

- Before each substantive action, consult the approved local observance policy and verify the full expected runtime fits before the next blackout.
- During protected time do not initiate agent executions, research, reports, reminders, deployments, communications or substantive tool calls. Configure native triggers beforehand; don't wake up merely to check.
- Before observance checkpoint or finish active work. Preserve original task IDs, intended times and reporting windows in a durable queue. Do not start unbounded jobs.
- After observance and its configured buffer, recheck eligibility, recover pending work in order of approved priority, deduplicate, and reconcile uncertain claims with the source of truth before replaying.
- On missing, expired or uncertain calendar/clock data, fail closed. Resolve outside observance. Do not claim instruction-only support as hard enforcement.
- Do not change existing schedules, instructions, or essential and life-safety infrastructure without the owner's prior approval. Separately approved passive intake may continue retaining source events for post-observance processing.

Made with purpose by [Hankified](https://hankified.com).
