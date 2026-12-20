# Integration recipes

None of the cloud connectors is certified by this repository. Strict mode means no agent invocation, not merely no external tool calls. This repository intentionally installs no timer, service or background daemon.

## What has been tested

| Environment | Evidence and limits |
|---|---|
| Node.js and local scripts | Local execution admission tested on Linux, including refusal before child launch. |
| Codex and Claude Code | Advisory project instructions. Tests cover file handling. Agent behavior depends on the host. |
| Cursor | Advisory only where project instructions are supported. No native integration verified. |
| Python and other process runners | Untested recipe. Invoke the installed CLI with an argument array such as `["shabbat-guard", "run", "--max-minutes", "5", "--", "python", "job.py"]`. Preserve pending work on refusal. |
| ChatGPT scheduled tasks | Strict scheduling unverified. Guidance alone cannot prevent invocation. |
| GitHub Actions, Vercel Cron, n8n | Untested recipes below. A check inside a triggered job leaves the trigger active. |

No third-party scheduler has verified native enforcement here.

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

### Workspace hints and rollback

Setup checks known names in the current project only. A marker is a hint, never proof of installation or instruction loading. Select one target. Existing text is preserved, with the proposed addition shown before confirmation. Use `uninstall --agent-file <same path>` outside observance to remove an intact block. Newly created files remain empty. Legacy separator whitespace is retained where ownership is uncertain. Keep a backup and avoid concurrent edits. Policy and queue stay local. Scripted init flags authorize writes directly.

|Environment and official reference|Suggested choice and limits|
|---|---|
|[Codex](https://developers.openai.com/codex/guides/agents-md/), [Cursor](https://cursor.com/docs/context/rules), [Windsurf](https://docs.windsurf.com/windsurf/cascade/agents-md)|Share AGENTS.md where supported. The latter two documentation links now redirect to successor products. Check installed version and scope.|
|[Claude Code](https://code.claude.com/docs/en/memory), [Gemini CLI](https://geminicli.com/docs/cli/gemini-md/)|CLAUDE.md or GEMINI.md respectively. Check existing imports first.|
|[Copilot](https://docs.github.com/en/copilot/reference/custom-instructions-support)|.github/copilot-instructions.md when .github exists. Support varies by surface.|
|[Continue](https://docs.continue.dev/customize/deep-dives/rules), [Aider](https://aider.chat/docs/usage/conventions.html)|Manually review .continue/rules or use aider --read AGENTS.md. No automatic tool configuration.|
|Node or Python project|Manifest presence alone says nothing about an agent. Choose policy only and wrap the trusted executable with run.|

These are advisory file choices or manual recipes, without certification of third-party agents. Admission, native one-shot triggers and durable recovery require separate integration.

### SHABBAT.md

[ShabbatMD](https://github.com/mitchellbernstein/shabbat.md) illustrates repository-local discovery. A filename or prose rule cannot establish time-bounded coverage, buffers, a complete holiday regime or whether read-only work is covered. Even this package ships its own advisory SHABBAT.md. Setup detects the name only and stops by default. Review conflicts with the owner before choosing independent setup. No automatic import or export. A future adapter would need explicit conventions, location, validity, complete intervals and lossless round-trip checks. Use the existing reviewed policy format today.

#### Editing safely

Use a trusted workspace and one writer. Setup checks file identity and contents again before writing. An existing regular file keeps its inode, ownership and ordinary permissions. Modification and change times reflect the edits. Symlinks, hard-linked instructions and special mode bits are refused. Uninstall trims only a recognized suffix. If text follows it, preserve the later edits and remove the block manually after review.

The two files do not share a filesystem transaction. An interruption can leave a policy without complete instructions. Outside observance, review both files and compare against your backup. Run check on the policy. For an intact policy, review the output of prompt and add the advisory text manually if needed. Stop on a partial block or invalid policy. Never assume setup configured the scheduler.
