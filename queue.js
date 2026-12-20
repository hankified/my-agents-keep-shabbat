// SPDX-License-Identifier: MIT
// Single-host durable reference queue. External side effects require idempotency.
import {DatabaseSync} from 'node:sqlite';
import {openSync,closeSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {spaceStarts} from './planner.js';
import {decide,scheduledTime} from './guard.js';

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
      ) STRICT;`);
  }
  close(){this.db.close();}
  get(id){return this.db.prepare('SELECT * FROM tasks WHERE id=?').get(validId(id))??null;}
  list(){return this.db.prepare('SELECT * FROM tasks ORDER BY due,id').all();}
  enqueue({id,due,duration}) {
    validId(id);const t=time(due);
    if(!Number.isInteger(duration)||duration<1||duration>1440)throw Error('Invalid task duration');
    this.db.prepare("INSERT INTO tasks(id,due,duration,state) VALUES (?,?,?,'pending') ON CONFLICT(id) DO NOTHING").run(id,t,duration);
    const current=this.get(id);
    if(current.due!==t||current.duration!==duration)throw Error('Task ID collision: original schedule retained');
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
    if(result.decision!=='allow')return result;
    const token=randomUUID();
    const changed=this.db.prepare("UPDATE tasks SET state='claimed',token=? WHERE id=? AND state='pending'").run(token,id);
    if(changed.changes!==1)return {decision:'unknown',reason:'already-claimed'};
    return {...result,token,duration:row.duration};
  }
  finish(id,token,success,detail=''){
    validId(id);
    if(typeof success!=='boolean')throw Error('Task success must be boolean');
    const changed=this.db.prepare("UPDATE tasks SET state=?,result=? WHERE id=? AND state='claimed' AND token=?").run(success?'done':'review',String(detail).slice(0,1000),id,token);
    if(changed.changes!==1)throw Error('Invalid or stale claim token');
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
