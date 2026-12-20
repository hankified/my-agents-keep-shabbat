# Integration recipes

None of the cloud connectors is certified by this repository. Strict mode means no agent invocation, not merely no external tool calls. This repository intentionally installs no timer, service or background daemon.

## Native one-shot scheduler (preferred)

1. Export existing scheduler definitions and preserve occurrence IDs, time zone, recurrence, task payload and replay policy.
2. Expand recurrence into dated occurrences with explicit offsets. Run plan before observance using a reviewed calendar and enforceable maximum job duration.
3. Persist plans and payload references. Register only permitted native one-time triggers. Stop the old recurring trigger only after reconciliation and dry-run; don't leave both active.
4. Verify all trigger times and absence of other routes, including manual dispatch, webhook wakeups, retries and platform delays. Recheck policy at admission, with a supervisor to stop/checkpoint before blackout.
5. On resume, use the original task ID and idempotent external writes. Preserve original report windows and event IDs. Claimed-but-uncertain jobs require review. Never replay external side effects blindly.

For event-driven intake, preserve events in the source application if owner-approved. Process them after observance; do not wake the agent simply to defer.

## Coding agents

For Codex and tools that honor AGENTS.md, install in the project root. Claude Code or different instruction file conventions may use --agent-file after checking the platform's documentation. Instructions are advisory. Wrap each entry point with the guard and configure native trigger blackout separately.

## GitHub Actions

A cron invocation or push-triggered job is activity. For strict mode disable these triggers and provision dated allowed dispatches from a scheduler that supports precomputed one-shot jobs. Keep missed occurrence IDs durable. A manual workflow is provided for this repo; do not run it during observance. Do not claim that a skipped workflow job equals no invocation.

## Vercel Cron / n8n

Fixed-day cron syntax cannot express changing sunset/holiday windows. For strict mode replace fixed recurring triggers with an independently verified native one-shot scheduler. Configure the target endpoint to reject unauthorized dispatches, verify the clock, use a durable source of truth and idempotency. n8n jobs must be tested for retry and restart semantics. A guard inside a cron endpoint is admission-only.

## ChatGPT scheduled tasks

Copy the instruction policy into persistent guidance where supported; this does not prevent scheduler wake-ups. Current fixed weekly schedules may exclude Saturday but still overlap Yom Tov. Export upcoming occurrences, calculate their blackout-safe times and configure supported one-time schedules outside observance. Retain original date/range in report prompts so missed periods are not lost. If a scheduler cannot ensure no wakeups, mark it advisory only and do not market strict support.

## Local queue and process limitations

SQLite is a single-host reference, not a distributed scheduler. Store it in a trusted local directory with verified backups and private permissions. No arbitrary task payloads or secrets are persisted. The caller maps the ID to the intended command, with a verified full-duration limit. The CLI can stop a direct child, not a detached process tree or remote agent; use an OS/process supervisor. Failed or abandoned claims require explicit operator review, never automatic retry. Using retry requires confirming no original worker is active, verifying external state and providing a stable idempotency key at the destination.

## Rollback

Stop dispatch first outside observance. Reconcile confirmed and uncertain tasks. Preserve the queue, policy, external event source and baseline schedule backup. Restore the approved baseline configuration and use uninstall only to remove the managed instructions. Recheck schedule timing before enabling any replacement.
