// SPDX-License-Identifier: MIT
import {decide,iso} from './guard.js';
// Precompute only; arrange native one-shot triggers OUTSIDE the protected window.
// No periodic process is installed. An adapter must ensure the submitted job is durable.
export function planOccurrences(policy, occurrences) {
  if(!Array.isArray(occurrences))throw Error('Occurrences must be an array');
  const seen=new Set();
  return occurrences.map(o=>{
    if(!o || typeof o.id!=='string'||!o.id||seen.has(o.id))throw Error('Missing or duplicate occurrence ID');
    seen.add(o.id);
    const t=new Date(o.due);
    if(!Number.isFinite(t.getTime())||typeof o.due!=='string'||!/(Z|[+-]\d{2}:\d{2})$/.test(o.due))throw Error('Occurrence must have an explicit UTC offset');
    if(!Number.isInteger(o.duration)||o.duration<1||o.duration>1440)throw Error('Occurrence duration must be 1–1440 minutes');
    const result=decide(policy,t,o.duration);
    return {id:o.id,originalDue:iso(t.getTime()),duration:o.duration,...result,
      scheduledFor:result.decision==='allow'?iso(t.getTime()):result.decision==='defer'?result.nextAllowed:null};
  });
}
