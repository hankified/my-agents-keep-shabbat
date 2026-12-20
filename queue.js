// SPDX-License-Identifier: MIT
// Single-host durable reference queue. External side effects require idempotency.
import {DatabaseSync} from 'node:sqlite';
import {openSync,closeSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {spaceStarts} from './planner.js';
import {decide,scheduledTime,validate} from './guard.js';

const idPattern=/^[A-Za-z0-9][A-Za-z0-9_.:@/-]{0,199}$/;
const time=x=>{
  if(typeof x==='string')return scheduledTime(x);
  if(!(x instanceof Date)&&!Number.isSafeInteger(x))throw Error('Invalid time');
  const t=new Date(x).getTime();if(!Number.isFinite(t))throw Error('Invalid time');return t;};
const date=x=>new Date(x).toISOString();
function validId(id){if(typeof id!=='string'||!idPattern.test(id))throw Error('Invalid task ID');return id;}
export class Queue {
  constructor(path) {
    if(path!==':memory:'){try{closeSync(openSync(path,'wx',0o600));}catch(e){if(e.code!=='EEXIST')throw e;}}
    this.db=new DatabaseSync(path);
    this.db.exec(`PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL;
      CREATE TABLE IF NOT EXISTS tasks (
        id TEXT PRIMARY KEY, due INTEGER NOT NULL, duration INTEGER NOT NULL,
        state TEXT NOT NULL CHECK(state IN ('pending','claimed','done','review')),
        token TEXT, result TEXT
      ) STRICT;
      CREATE TABLE IF NOT EXISTS observance_events (
        id TEXT NOT NULL, kind TEXT NOT NULL, at INTEGER NOT NULL, until INTEGER
      ) STRICT;`);
  }
  #event(id,kind,at,until=null){
    this.db.prepare('INSERT INTO observance_events(id,kind,at,until) VALUES (?,?,?,?)').run(id,kind,at,until);
  }
  // Adapters can supply observed intervals after observance. Never infer them from claim time.
  recordExecution(id,start,end,source='observed'){
    const at=time(start),until=time(end);
    if(!this.get(id)||at<0||until<at||until>Date.now()||!['observed','wrapper'].includes(source))throw Error('Invalid execution evidence');
    this.#event(id,source,at,until);
  }
  close(){this.db.close();}
  get(id){return this.db.prepare('SELECT * FROM tasks WHERE id=?').get(validId(id))??null;}
  list(){return this.db.prepare('SELECT * FROM tasks ORDER BY due,id').all();}
  enqueue({id,due,duration}) {
    validId(id);const t=time(due);
    if(!Number.isInteger(duration)||duration<1||duration>1440)throw Error('Invalid task duration');
    const insert=this.db.prepare("INSERT INTO tasks(id,due,duration,state) VALUES (?,?,?,'pending') ON CONFLICT(id) DO NOTHING").run(id,t,duration);
    const current=this.get(id);
    if(current.due!==t||current.duration!==duration)throw Error('Task ID collision: original schedule retained');
    if(!insert.changes)this.#event(id,'duplicate-enqueue',Date.now());
    return current;
  }
  plan(policy,now=new Date(),{spacingMinutes=0,priorities}={}){
    const t=time(now);
    const entries=this.list().filter(row=>row.state==='pending').map(row=>{
      const at=Math.max(t,row.due),result=decide(policy,new Date(at),row.duration);
      return {id:row.id,originalDue:date(row.due),duration:row.duration,...result,
        scheduledFor:result.decision==='allow'?date(at):result.decision==='defer'?result.nextAllowed:null};
    });
    return spaceStarts(policy,entries,spacingMinutes,priorities);
  }
  claim(id,policy,now=new Date()){
    const row=this.get(id);
    if(!row)throw Error('Task not found');
    if(row.state!=='pending')return {decision:'unknown',reason:'task-'+row.state};
    if(row.due>time(now)){
      const future=decide(policy,new Date(row.due),row.duration);
      return future.decision==='allow'?{decision:'defer',reason:'not-due',nextAllowed:date(row.due)}:future;
    }
    const result=decide(policy,now,row.duration);
    if(result.decision==='defer'&&decide(policy,now).decision==='allow')this.#event(id,'deferred',time(now),time(result.nextAllowed));
    if(result.decision!=='allow')return result;
    const token=randomUUID();
    const changed=this.db.prepare("UPDATE tasks SET state='claimed',token=? WHERE id=? AND state='pending'").run(token,id);
    if(changed.changes!==1)return {decision:'unknown',reason:'already-claimed'};
    return {...result,token,duration:row.duration};
  }
  finish(id,token,success,detail=''){
    validId(id);
    if(typeof success!=='boolean')throw Error('Task success must be boolean');
    this.db.exec('BEGIN IMMEDIATE');
    try{
      const changed=this.db.prepare("UPDATE tasks SET state=?,result=? WHERE id=? AND state='claimed' AND token=?").run(success?'done':'review',String(detail).slice(0,1000),id,token);
      if(changed.changes!==1)throw Error('Invalid or stale claim token');
      this.#event(id,success?'worker-success':'worker-failure',Date.now());
      this.db.exec('COMMIT');
    }catch(error){this.db.exec('ROLLBACK');throw error;}
    return this.get(id);
  }
  resolve(id,decision) {
    validId(id);
    if(!['done','retry'].includes(decision))throw Error('Resolution must be done or retry');
    const changed=this.db.prepare("UPDATE tasks SET state=?,token=NULL,result='operator-reviewed' WHERE id=? AND state IN ('claimed','review')").run(decision==='done'?'done':'pending',id);
    if(changed.changes!==1)throw Error('No unresolved task');
    return this.get(id);
  }
}

// Most recent completed buffered window, assessed against the supplied policy.
// Read a consistent snapshot without migrating pre-event queues or replaying work.
export function reconcile(path,policy,now=new Date()){
  if(decide(policy,now).decision!=='allow')throw Error('Reconciliation requires covered time outside observance');
  const window=validate(policy).windows.findLast(w=>w.end<=time(now));
  if(!window)throw Error('No completed protected window in this policy');
  const {start,end}=window;
  const db=new DatabaseSync(path,{readOnly:true});
  try{
    db.exec('BEGIN');
    const tasks=db.prepare('SELECT id,due,duration,state FROM tasks ORDER BY due,id').all();
    const available=db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='observance_events'").get();
    const events=available?db.prepare('SELECT id,kind,at,until FROM observance_events WHERE at<=? ORDER BY at,rowid').all(time(now)):[];
    const known=new Set(tasks.map(t=>validId(t.id)));
    const executions=events.filter(e=>['observed','wrapper'].includes(e.kind));
    for(const e of executions){
      if(!known.has(e.id)||!Number.isSafeInteger(e.at)||!Number.isSafeInteger(e.until)||
        e.at<0||e.until<e.at||e.until>Date.now())throw Error('Invalid stored execution evidence');
    }
    const receipts=events.filter(e=>e.at>=start&&e.kind==='worker-success');
    const expected=tasks.filter(t=>t.due<end&&t.due+t.duration*60000>=start);
    const overlaps=events.filter(e=>(e.kind==='deferred'||e.until<=time(now))&&e.at<end&&(e.at>=start||e.until>start));
    const intervals=kind=>overlaps.filter(e=>e.kind===kind).map(e=>({id:e.id,start:date(e.at),end:date(e.until)}));
    const violations=intervals('observed'),possible=intervals('wrapper');
    const ids=rows=>rows.map(r=>r.id);
    const uncertain=ids(tasks.filter(t=>['claimed','review'].includes(t.state)));
    return {
      asOf:date(now),window:{start:date(start),end:date(end)},externalScheduler:'unverified',
      observance:'unverified',executionCoverage:'unverified',
      workerCompletionsSinceStart:receipts.map(e=>({id:e.id,at:date(e.at)})),
      observedExecutions:executions.filter(e=>e.kind==='observed'&&e.until<=time(now)&&
        (e.at>=start||e.until>start)).map(e=>({id:e.id,start:date(e.at),end:date(e.until)})),
      snapshotScope:'current queue, including operator resolutions',
      eventHistory:available?'partial':'unavailable',
      expectedFromSchedule:expected.map(t=>({id:t.id,due:date(t.due),duration:t.duration})),
      recordedDeferrals:overlaps.filter(e=>e.kind==='deferred').map(e=>({id:e.id,at:date(e.at),until:date(e.until)})),
      queueSnapshot:{completed:ids(tasks.filter(t=>t.state==='done')),pending:ids(tasks.filter(t=>t.state==='pending'))},
      duplicateEnqueuesSinceStart:events.filter(e=>e.kind==='duplicate-enqueue'&&e.at>=start).map(e=>({id:e.id,at:date(e.at)})),
      duplicateExecutionsPrevented:'unverified',
      observedViolations:violations.length?violations:'unverified',
      possibleWrapperOverlaps:possible,
      manualReview:[...new Set([...uncertain,...ids(possible),...ids(violations)])]
    };
  }finally{db.close();}
}
