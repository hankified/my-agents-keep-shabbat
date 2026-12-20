// SPDX-License-Identifier: MIT
import {decide,iso,scheduledTime,stamp} from './guard.js';
// Precompute only; arrange native one-shot triggers OUTSIDE the protected window.
// No periodic process is installed. An adapter must ensure the submitted job is durable.
export function planOccurrences(policy, occurrences, {spacingMinutes=0}={}) {
  if(!Array.isArray(occurrences))throw Error('Occurrences must be an array');
  const seen=new Set();
  const priorities=new Map();
  const entries=occurrences.map(o=>{
    if(!o || typeof o.id!=='string'||!o.id||seen.has(o.id))throw Error('Missing or duplicate occurrence ID');
    seen.add(o.id);
    if(spacingMinutes)priorities.set(o.id,o.priority===undefined?0:o.priority);
    const t=new Date(scheduledTime(o.due));
    if(!Number.isInteger(o.duration)||o.duration<1||o.duration>1440)throw Error('Occurrence duration must be 1–1440 minutes');
    const result=decide(policy,t,o.duration);
    return {id:o.id,originalDue:iso(t.getTime()),duration:o.duration,...result,
      scheduledFor:result.decision==='allow'?iso(t.getTime()):result.decision==='defer'?result.nextAllowed:null};
  });
  return spaceStarts(policy,entries,spacingMinutes,priorities);
}

// Only move starts later. Preserve the caller's result order and original due times.
export function spaceStarts(policy,entries,spacingMinutes,priorities=new Map()) {
  if(!Number.isInteger(spacingMinutes)||spacingMinutes<0||spacingMinutes>1440)throw Error('Invalid spacing (0–1440 minutes)');
  if(!spacingMinutes)return entries;
  const order=[];
  for(const [index,entry] of entries.entries()){
    if(!entry.scheduledFor)continue;
    const priority=priorities.has(entry.id)?priorities.get(entry.id):0;
    if(!Number.isSafeInteger(priority))throw Error('Priority must be an integer');
    order.push({index,at:stamp(entry.scheduledFor),priority});
  }
  order.sort((a,b)=>a.at-b.at||b.priority-a.priority);
  const result=entries.slice();
  let earliest=-Infinity;
  for(const {index,at} of order){
    const entry=entries[index];
    if(at<earliest){
      const check=decide(policy,new Date(earliest),entry.duration);
      const {id,originalDue,duration}=entry;
      const scheduledFor=check.decision==='allow'?iso(earliest):check.nextAllowed;
      result[index]={id,originalDue,duration,scheduledFor,...(scheduledFor
        ? {decision:'defer',reason:'spaced-start',nextAllowed:scheduledFor}
        : check)};
    }
    if(result[index].scheduledFor)earliest=stamp(result[index].scheduledFor)+spacingMinutes*60000;
  }
  return result;
}
