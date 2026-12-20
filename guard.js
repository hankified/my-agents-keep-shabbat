// SPDX-License-Identifier: MIT
const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
export const stamp = value => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/.test(value)) throw Error('Timestamp must include seconds and an explicit UTC offset');
  const [year,month,day]=value.slice(0,10).split('-').map(Number);
  const [hour,minute,second]=value.slice(11,19).split(':').map(Number);
  const days=new Date(Date.UTC(year,month,0)).getUTCDate();
  if(year<1000||month<1||month>12||day<1||day>days||hour>23||minute>59||second>59)throw Error('Invalid calendar fields');
  const ms = Date.parse(value);
  if (!Number.isFinite(ms)) throw Error('Invalid timestamp');
  return ms;
};
// Inputs from scheduling APIs may omit seconds, but never the UTC offset.
export function scheduledTime(value) {
  if (typeof value === 'string') value=value.replace(/(T\d{2}:\d{2})(Z|[+-]\d{2}:\d{2})$/, '$1:00$2');
  return stamp(value);
}
const integer = (n, min, max) => Number.isInteger(n) && n >= min && n <= max;
export const iso = ms => new Date(ms).toISOString();
export function validate(policy) {
  if (!policy || policy.version !== 1 || !['hebcal','manual'].includes(policy.source)) throw Error('Unknown policy version or source');
  if (!integer(policy.bufferBeforeMinutes,0,180) || !integer(policy.bufferAfterMinutes,0,180)) throw Error('Invalid buffers (0–180 minutes)');
  const from = stamp(policy.coverageStart), until = stamp(policy.coverageEnd);
  if (from >= until || !Array.isArray(policy.windows) || !policy.windows.length) throw Error('Missing calendar coverage');
  let prev = from;
  const windows = [];
  for (const item of policy.windows) {
    const start = stamp(item.start), end = stamp(item.end);
    if (start < prev || start >= end || end > until || end - start > 4*DAY || end-start < 20*MINUTE) throw Error('Invalid or overlapping observance windows');
    if (start-prev > 7*DAY) throw Error('Unexplained calendar gap exceeds seven days');
    prev = end;
    let left = start-policy.bufferBeforeMinutes*MINUTE, right = end+policy.bufferAfterMinutes*MINUTE;
    if (windows.length && left <= windows.at(-1).end) windows[windows.length-1].end = right;
    else windows.push({start:left,end:right});
  }
  if (until-prev > 7*DAY) throw Error('Unexplained calendar gap at end');
  return {from,until,windows};
}
export function decide(policy, now = new Date(), durationMinutes = 0) {
  try {
    const {from,until,windows} = validate(policy);
    const t = now instanceof Date ? now.getTime() : NaN;
    if (!Number.isFinite(t) || !integer(durationMinutes,0,1440)) throw Error('Invalid clock or duration');
    if (t < from || t >= until || t + durationMinutes*MINUTE >= until) throw Error('Calendar coverage unavailable or expired');
    let candidate=t;
    for (const w of windows) {
      if (candidate >= w.end) continue;
      if (candidate < w.start && candidate + durationMinutes*MINUTE < w.start) break;
      candidate=w.end;
    }
    if (candidate + durationMinutes*MINUTE >= until) throw Error('No covered execution window remains');
    if (candidate !== t) return {decision:'defer',reason:'protected-window-or-insufficient-runtime',nextAllowed:iso(candidate)};
    const next=windows.find(w=>w.start>t);
    return {decision:'allow',reason:'outside-protected-window',deadline:iso(Math.min(next?.start??until,until))};
  } catch (error) {
    return {decision:'unknown',reason:error.message,nextAllowed:null};
  }
}
