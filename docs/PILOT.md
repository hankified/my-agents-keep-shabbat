# Pre-promotion pilot

Status: not yet production-validated. Local tests include synthetic jobs, real public Hebcal fixtures and a local queue; no production task changes are included.

1. Inventory agents, native schedulers, webhooks, recurring workflows, timezone, job duration, observance windows, queue behavior and notification side effects.
2. Review one approved calendar with a trusted independent source, including a standard week, DST, consecutive Yom Tov, and Israel/Diaspora cases. Record any differences and resolve before deployment.
3. Run shadow simulation with fixed timestamps: normal weekday, buffer start, Friday candle lighting, Saturday, Havdalah buffer, exact release, invalid calendar, expired calendar, consecutive protected days, time-zone offsets and long job overlap.
4. Choose an isolated non-production agent with a simulated notification and a persistent queue. Demonstrate no launches or external side effects during blackout, then exactly one replay per intended task ID. Restart between enqueue and release. Exercise a duplicate event and expired task.
5. For strict no-activity mode, confirm no scheduler or agent invocation during protected periods, not merely zero tool calls.
6. After owner approval, stage read-only reporting tasks first; treat sales/demo intake and critical system alerts separately. Keep incoming leads durable without waking an agent. Never change critical or safety services automatically.
7. Verify two full observance cycles and a replay/restart scenario. Attach timestamped evidence, integration versions, failure/rollback results and owner sign-off. Keep promotion on hold until complete.

Promotion gate: tests pass locally and in CI; pinned one-line install tested from fresh directory; Hebcal live fetch verified; platform matrix accurate; native blackout and recovery verified on pilot; independent calendar review; no religious certification claims.
