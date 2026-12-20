<div align="center">

# My Agents Keep Shabbat

### שבתות וימים טובים

**Technology should adapt to Jewish life, not the other way around.**

Open observance-window policy, execution guard and durable scheduling reference for AI agents.

Made with purpose by [Hankified](https://hankified.com) · [Jewish Life](https://jewish.hankified.com) · [Shabbat7](https://shabbat7.com)

![MIT License](https://img.shields.io/badge/license-MIT-blue) [![npm](https://img.shields.io/npm/v/my-agents-keep-shabbat)](https://www.npmjs.com/package/my-agents-keep-shabbat) ![Runtime dependencies](https://img.shields.io/badge/runtime%20dependencies-0-brightgreen)

</div>

## What this does

Agents should respect the boundaries of the people they serve. My Agents Keep Shabbat helps you precompute Shabbat and Yom Tov observance windows, keep tasks from starting during them, persist deferred jobs, and resume them with the original task identifiers. No account, subscription or analytics.

From your project directory, with Node.js 22.13+ and npm, run

```sh
npx my-agents-keep-shabbat
```

Choose a city, observance calendar, local conventions and buffers. Review the times before saving a local policy and optional agent instructions. **Setup leaves your schedules unchanged.** To prevent wake-ups, register only permitted triggers in your scheduler. Use the guard before launching work and a durable queue to retain deferred tasks.

The command installs the latest public release. See the [changelog](CHANGELOG.md) for version history.

### Protected observances

| Observance | Diaspora | Israel |
|---|---:|---:|
| Shabbat | Every week | Every week |
| Rosh Hashanah | 2 days | 2 days |
| Yom Kippur | 1 day | 1 day |
| Sukkot opening | 2 days | 1 day |
| Shemini Atzeret / Simchat Torah | 2 days | 1 day |
| Pesach opening | 2 days | 1 day |
| Pesach closing | 2 days | 1 day |
| Shavuot | 2 days | 1 day |

Chol Hamoed, Chanukah, Purim, Rosh Chodesh and fast days other than Yom Kippur do not create a blackout by default. If they coincide with Shabbat or a protected Yom Tov, protection still applies. Consecutive protected days form a continuous window.

This is a voluntary operational preference, not a halachic ruling or certification. Consult your rabbi regarding local customs, travel and the treatment of automated activity. Essential infrastructure or life-safety services must not be disabled by this project.

## Quick start

Requires Node.js 22.13+ (Node 24 recommended) and npm. Run from your project directory outside protected time. Inspect the source before running executable code.

### Interactive setup

```sh
npx my-agents-keep-shabbat
```

One command, one guided setup. npm may prompt you to approve the initial package download. For a reproducible install, pin the version: `npx my-agents-keep-shabbat@1.2.0`. The package requires a compatible Node.js runtime and a terminal for the wizard.

The wizard walks through:

1. Search for a city worldwide (34,298 bundled GeoNames entries), or enter a US ZIP or GeoNames ID. No address required.
2. Explicitly choose Israel or Diaspora observance.
3. Confirm candle lighting, Havdalah custom and extra safety buffers.
4. Review workspace hints. Choose one advisory file (`AGENTS.md`, `CLAUDE.md`, `GEMINI.md` or Copilot instructions in an existing `.github` directory) or policy only.
5. Review the exact addition, up to three upcoming protected windows and calendar coverage, then confirm. Cancel at any prompt with `q`.

The city search is offline. After approval, Hebcal receives the selected ZIP or GeoNames ID, calendar regime, date range and time conventions for approximately 13 months of calendar data. Extra buffers stay local. The resulting policy is stored in `.shabbat-policy.json` and the chosen instruction file gets a labeled, appended block. Existing policy is never silently overwritten. No account, telemetry, scheduler changes or agent runs.

After setup, **connect your native scheduler** using the [integration guide](docs/INTEGRATIONS.md). An instructions file alone does not guarantee zero invocations. For a terminal-less agent or automated provisioning, use explicit CLI arguments:

```sh
npx my-agents-keep-shabbat init --zip 10001
npx my-agents-keep-shabbat init --zip 10001 --no-agent
```

`shabbat-guard` is also available as a shorter command alias if you install the package locally or globally. For a strict scheduler, install and pin the reviewed package ahead of observance, rather than fetching executable code on demand. The ZIP is illustrative, not required by the interactive wizard.

For users outside the US, use a GeoNames ID and **explicitly** choose the Israel or Diaspora schedule:

```sh
npx my-agents-keep-shabbat init --geonameid 281184 --israel --candles 40 --havdalah 72
npx my-agents-keep-shabbat init --geonameid 2643743 --diaspora
```

Illustrative locations and minhagim, not recommendations. Default provider: local candle lighting and nightfall (8.5°). Additional buffers: 30 minutes before candle lighting, 15 minutes after the configured end. Change with `--before` and `--after`. For custom calendar rules, additional protected days, high-latitude locations or travel, import a reviewed policy:

```sh
npx my-agents-keep-shabbat init --calendar reviewed-policy.json
```

The calendar file stores timestamps and source, not the ZIP or city ID. Timing data can still reveal approximate location; keep local policy and queue files out of public repositories. The bundled city index is derived from [GeoNames](https://www.geonames.org/) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). See [data attribution and rebuild instructions](data/README.md). Calendar lookup during setup and refresh contacts Hebcal. Checks and planning use the local file. If holiday dates conflict with the chosen calendar, setup stops. Verify your location and use a reviewed manual policy if needed. Review the approved times with your trusted community/rabbi and refresh outside observance before expiration. See [calendar spec](docs/SPEC.md).

## Enforce, don't just instruct

```sh
npx my-agents-keep-shabbat check --max-minutes 30
npx my-agents-keep-shabbat run --max-minutes 30 -- node task.js
```

| Decision | Exit | Meaning |
|---|---:|---|
| allow | 0 | Job fits before the next blackout. |
| defer | 75 | Preserve the same job and schedule at or after nextAllowed. |
| unknown | 78 | Fail closed; resolve outside observance. |

The wrapper applies a declared timeout to its direct child, not a process tree or an external agent. Do not run detached descendants or unbounded jobs. An OS supervisor must enforce timeouts, cancellation, fencing and a verified clock for production. Child exit codes are propagated and may collide with 75/78; evaluate check separately before dispatch.

### Strict zero-agent-activity mode

Generate intended occurrences in advance, with unique IDs, original time and job duration (minutes). Example fictional date:

```json
[{"id":"report-2027-01-02","due":"2027-01-02T12:00:00Z","duration":15}]
```

```sh
npx my-agents-keep-shabbat plan --occurrences jobs.json
```

**Optional in 1.2.0.** Add `--spacing-minutes 5` to `plan` or `queue-plan` to leave five minutes between planned starts in one batch. For `plan`, an optional integer `priority` on each occurrence breaks ties at the same eligible instant, highest first. Default priority is zero. Results stay in input order. Use `scheduledFor` to register each trigger. Enforce concurrency and actual start limits in your scheduler.

The JSON response preserves original IDs and provides `scheduledFor` only when a covered window is available. Schedule **native one-time triggers** for those instants in advance. Do not invoke the agent or a guard on a polling timer during Shabbat or Yom Tov. A guard alone cannot disable a cloud scheduler. If the platform cannot guarantee zero invocations and bounded runtime, it is not strict-mode compatible.

### Durable queue reference (local, single host)

```sh
npx my-agents-keep-shabbat queue-add --id report-2027-01-02 --due 2027-01-02T12:00:00Z --max-minutes 15
npx my-agents-keep-shabbat queue-plan
npx my-agents-keep-shabbat queue-list
npx my-agents-keep-shabbat queue-run --id report-2027-01-02 -- node report.js
```

SQLite (Node built-in) stores original IDs, due times, durations and state. A transactionally atomic claim prevents concurrent workers from claiming the same job. A successful child is marked done; failure or crash leaves an item requiring review. Never blindly replay uncertain external side effects.

After checking the external system and ensuring the original worker cannot still act:

```sh
npx my-agents-keep-shabbat queue-resolve --id report-2027-01-02 --resolution done
# OR, only if safe and idempotent:
npx my-agents-keep-shabbat queue-resolve --id report-2027-01-02 --resolution retry
```

The child receives `SHABBAT_TASK_ID` for downstream idempotency (use it at the external destination). Commands/credentials are not persisted. The consumer must supply the matching job implementation. Queue operations must be performed outside observance; existing passive intake systems can retain customer submissions for later processing if the owner approves. The queue is not distributed or a replacement for business-critical backups and source-of-truth data.

### Multiple agents, refresh and rollback

Share an approved absolute policy path with `--policy` across agents. Use a private directory, permissions, and backups for queue storage. Explicitly pass `--queue` to share the same local queue across workers. Do not place private files in a public repository. Add `.shabbat-policy.json` and `.shabbat-queue.sqlite*` to project ignore rules.

```sh
npx my-agents-keep-shabbat refresh --zip 10001
npx my-agents-keep-shabbat uninstall
```

The wizard prints an exact refresh command for your settings. Save it privately. Refresh reuses no hidden settings: specify the same approved custom buffers, location and calendar regime each time. It validates both policies and rejects refresh during a known protected window, including the final buffer. If the existing file is damaged, preserve it and prepare a reviewed replacement at a separate path outside observance. On travel, update before departure and verify both locations as appropriate. If coverage expires, execution refuses to run. Uninstall removes only the exact managed instruction block and preserves policy/queue data. Stop dispatch, reconcile pending work, and restore prior native schedules before retiring the integration. No calendar/queue deletion or third-party schedule changes happen automatically.

## For agents without a shell

Copy [SHABBAT.md](SHABBAT.md) into persistent agent instructions, or output it via `npx my-agents-keep-shabbat prompt`. Set a separate scheduler-level blackout. A prompt is **advisory**, not a security boundary.

| Platform | Verified level |
|---|---|
| Node / shell | Local CLI, planner and durable queue tests |
| Python/custom agents | JSON interchange and CLI integration recipe |
| Codex, Claude Code, Cursor | Instruction recipe; execution guard requires integration |
| GitHub Actions, Vercel Cron, n8n | Planner recipe, native scheduling not certified |
| ChatGPT scheduled tasks | Instruction and calendar planning recipe only; dynamic blackout not installed |

See [integrations](docs/INTEGRATIONS.md), [specification](docs/SPEC.md), [pilot criteria](docs/PILOT.md), [release notes](CHANGELOG.md), and [Hebrew / עברית](docs/HE.md).

## Verification

```sh
npm test
npm pack --dry-run
```

Tests cover both Israeli and Diaspora full-year public examples (730 daytime samples), DST, every interior calendar boundary, continuous Yom Tov, missing periods, timeout admission, queue restart, concurrent claims, ambiguous outcomes and duplicate prevention. These tests are evidence about software behavior, not religious approval or a guarantee about unrelated schedulers. Calendar fixtures and upstream calculations: [Hebcal](https://www.hebcal.com/home/developer-apis), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Independently verify local time and high-latitude exceptions.

## Contribute

Open-source under [MIT](LICENSE). See [CONTRIBUTING](CONTRIBUTING.md) and [SECURITY](SECURITY.md). No account, telemetry, advertisements or forced backlinks.

For a small surprise: `npx my-agents-keep-shabbat shalom`.

### After a protected period

Run `npx my-agents-keep-shabbat reconcile` manually outside observance with an existing local queue and policy. Optional `--queue` and `--policy` select paths. JSON describes the latest completed buffered window in the supplied calendar. It never starts work, retries claims or contacts a scheduler.

- Expected IDs and original due times come from the current queue and declared durations, including jobs that would touch the boundary. This is an inference. A scheduled time alone cannot prove dispatch or deferral.
- Recorded deferrals are actual due claim refusals before the boundary. Planning and protected CLI refusals do not write queue events. Pending and completed are current queue states across all dates, including operator resolutions. Verify claimed and review IDs before any retry.
- Repeated matching enqueues since the window began show duplicate intake. They cannot prove a duplicate external execution was prevented.
- The wrapper records a local time bracket around queue-run children. An overlap needs review. An adapter can supply actual execution intervals outside observance using `queue.recordExecution(id, start, end)` with offset timestamps. Only those observations support recorded violations. External coverage stays unverified, even with no overlaps.

The queue adds a local event table on writable open. Use opaque IDs only. Events contain ID, kind and timestamps. The report excludes claim tokens, result text and commands. Older queues, crashes, clock changes, replaced policies and activity outside this queue can leave gaps. Preserve the original policy for comparisons. Protect and retain the database according to your local audit requirements.

Execution evidence requires a known task, explicit timestamps with offsets (or Date objects or integer epoch milliseconds) and an ordered interval ending no later than the local clock. Use a trusted clock. A point observation at the buffered start counts as inside. The release instant is outside. Historical reports exclude observations ending after the cutoff. Queue state is always a current snapshot.

Worker completions since the selected start record successful finish calls. They exclude manual resolutions and cannot attest to downstream effects. Observed intervals come from the adapter. The report never certifies observance or scheduler coverage.
