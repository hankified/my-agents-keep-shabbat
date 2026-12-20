# Changelog

## 1.3.0

- Preview one advisory instruction change and detect common workspace markers. Keep existing file permissions and reject unsafe targets, conflicting edits and ambiguous rollback.
- Add local `reconcile` reporting for the last completed buffered window. Separate scheduled work, queue state, worker receipts, reported execution intervals and unknown external activity.
- Preserve the policy format, offline calendar checks and zero runtime dependencies. Existing queues gain an event table on writable open. Historical evidence may be incomplete.

## 1.2.0

- Cross-check requested Hebrew holidays, consecutive days and the final refresh buffer. Refresh requires a valid existing policy.
- Reject impossible provider and job dates, offset-free job strings and non-boolean queue completion results.
- Preview up to three protected periods and explain data sent during setup.
- Add optional batch spacing and priority tie-breaking. Default scheduling and policy format remain unchanged.
- Narrow package contents to public documentation and city data files.

## 1.1.1 (2026-12-19)

- First npm registry release candidate. Canonical npx quickstart, local-time review for ZIP/GeoNames, and a private reproducible refresh command.
- Public package discovery metadata and explicit registry publishing configuration.

## 1.1.0 (2026-12-19)

- Interactive setup with offline worldwide city search, explicit calendar tradition, minhag and buffer selection, and review before installation.
- Canonical command `my-agents-keep-shabbat` plus compatible `shabbat-guard` alias.
- AGENTS.md, CLAUDE.md or policy-only setup. No automatic scheduler changes.
- GeoNames response ID verification and rollback of newly created policy if instructions cannot be appended.

## 1.0.0 (2026-12-19)

- Shabbat and full work-prohibited Yom Tov protection by default; explicit Israel/Diaspora choice for GeoNames.
- Configurable 30-minute pre- and 15-minute post-observance buffers and continuous holiday windows.
- Cached, bounded calendar coverage, missing-marker cross-check, offset-aware scheduling and fail-closed admission.
- Precomputed one-shot occurrence planner, durable local SQLite queue, atomic claim, explicit ambiguous state review and stable task IDs.
- CLI, reusable JS APIs, bilingual agent policy, integration guides, rollback and manual CI workflow.
- Local tests and public-calendar cross-checks; scheduler-specific live pilot is not complete. No production schedules are modified by installation.
