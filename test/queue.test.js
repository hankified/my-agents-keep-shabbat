import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import test from 'node:test';
import assert from 'node:assert/strict';
import {Queue,reconcile} from '../queue.js';
import {planOccurrences} from '../planner.js';
import {mkdtempSync,rmSync,writeFileSync,existsSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
const policy={version:1,source:'manual',bufferBeforeMinutes:30,bufferAfterMinutes:15,
 coverageStart:'2027-10-01T00:00:00Z',coverageEnd:'2027-10-10T00:00:00Z',
 windows:[{start:'2027-10-01T22:00:00Z',end:'2027-10-04T00:00:00Z'},{start:'2027-10-08T22:00:00Z',end:'2027-10-10T00:00:00Z'}]};
const occurrences=[
 {id:'customer-intake:fixture-1',due:'2027-10-02T12:00:00Z',duration:10},
 {id:'daily-report:fixture-2',due:'2027-10-03T12:00:00Z',duration:15},
 {id:'error-review:fixture-3',due:'2027-10-01T21:25:00Z',duration:20},
 {id:'deployment:fixture-4',due:'2027-10-01T12:00:00Z',duration:15}
];
test('Synthetic scheduler plan suppresses blocked trigger times and preserves IDs',()=>{
 const out=planOccurrences(policy,occurrences);
 assert.deepEqual(out.slice(0,3).map(e=>e.scheduledFor),Array(3).fill('2027-10-04T00:15:00.000Z'));
 assert.equal(out[3].scheduledFor,'2027-10-01T12:00:00.000Z');
 assert.deepEqual(out.map(e=>e.id),occurrences.map(e=>e.id));
});
test('persistent queue survives restart, refuses Shabbat claims, deduplicates and requires ambiguity review',()=>{
 const dir=mkdtempSync(join(tmpdir(),'shabbat-queue-')),file=join(dir,'tasks.sqlite');
 try {
  let q=new Queue(file);
  occurrences.forEach(e=>q.enqueue(e));
  assert.equal(q.enqueue(occurrences[0]).state,'pending');
  assert.throws(()=>q.enqueue({...occurrences[0],duration:11}));
  q.close();q=new Queue(file);
  assert.equal(q.list().length,4);
  const during=new Date('2027-10-03T12:00:00Z');
  assert.equal(q.claim(occurrences[0].id,policy,during).decision,'defer');
  assert.equal(q.list().filter(x=>x.state==='pending').length,4);
  const after=new Date('2027-10-04T00:15:00Z');
  const competing=new Queue(file);
  const claim=q.claim(occurrences[0].id,policy,after);assert.equal(claim.decision,'allow');
  assert.equal(competing.claim(occurrences[0].id,policy,after).decision,'unknown');
  competing.close();
  q.finish(occurrences[0].id,claim.token,true,'simulated follow-up');
  assert.equal(q.claim(occurrences[0].id,policy,after).decision,'unknown');
  const second=q.claim(occurrences[1].id,policy,after);assert.equal(second.decision,'allow');
  q.close();q=new Queue(file);
  assert.equal(q.get(occurrences[1].id).state,'claimed');
  assert.equal(q.claim(occurrences[1].id,policy,after).decision,'unknown');
  q.resolve(occurrences[1].id,'retry');
  const retry=q.claim(occurrences[1].id,policy,after);assert.equal(retry.decision,'allow');
  assert.throws(()=>q.finish(occurrences[1].id,second.token,true));
  q.finish(occurrences[1].id,retry.token,true);
  for(const e of occurrences.slice(2)){const c=q.claim(e.id,policy,after);assert.equal(c.decision,'allow');q.finish(e.id,c.token,true);}
  assert.equal(q.list().filter(e=>e.state==='done').length,4);
  assert.equal(q.plan(policy,after).length,0);
  q.close();
 } finally{rmSync(dir,{recursive:true,force:true});}
});
test('unknown calendar cannot schedule any jobs; duplicate occurrence IDs rejected',()=>{
 assert.equal(planOccurrences({...policy,windows:[]},occurrences)[0].scheduledFor,null);
 assert.throws(()=>planOccurrences(policy,[occurrences[0],occurrences[0]]));
});

test('planner and queue reject impossible, ambiguous or absent times before storing work',()=>{
 const q=new Queue(':memory:');
 try {
  for(const due of ['2027-02-29T12:00:00Z','2027-04-31T12:00Z','2027-10-02T12:00:00',null]){
   const job={...occurrences[0],due};
   assert.throws(()=>planOccurrences(policy,[job]));
   assert.throws(()=>q.enqueue(job));
  }
  assert.equal(q.list().length,0);
  assert.equal(q.enqueue({...occurrences[0],due:'2027-10-02T17:45+05:45'}).due,Date.parse(occurrences[0].due));
 }finally{q.close();}
});

test('priority breaks ties, spacing preserves IDs and original due times',()=>{
 const jobs=occurrences.slice(0,3).map((o,i)=>({...o,priority:i}));
 const planned=planOccurrences(policy,jobs,{spacingMinutes:5});
 assert.deepEqual(planned.map(x=>x.scheduledFor),['25','20','15'].map(m=>'2027-10-04T00:'+m+':00.000Z'));
 assert.deepEqual(planned.map(x=>x.originalDue),jobs.map(o=>new Date(o.due).toISOString()));
 assert.throws(()=>planOccurrences(policy,jobs,{spacingMinutes:-1}));
 assert.throws(()=>planOccurrences(policy,[{...jobs[0],priority:'1'}],{spacingMinutes:1}));
 const q=new Queue(':memory:');
 try {
  jobs.forEach(job=>q.enqueue(job));
  const priorities=new Map(jobs.map(job=>[job.id,job.priority]));
  const entries=q.plan(policy,new Date('2027-10-01T12:00Z'),{spacingMinutes:5,priorities});
  for(const job of entries)assert.deepEqual(job,planned.find(o=>o.id===job.id));
 }finally{q.close();}
});

test('spacing rechecks duration at the next boundary and fails closed at expiry',()=>{
 for(const day of ['01','08']){
  const due='2027-10-'+day+'T21:10:00Z';
  const entries=planOccurrences(policy,['a','b'].map(id=>({id,due,duration:10})),{spacingMinutes:10});
  assert.equal(entries[1].scheduledFor,day==='01'?'2027-10-04T00:15:00.000Z':null);
  assert.equal(entries[1].decision,day==='01'?'defer':'unknown');
 }
});

test('a text status cannot turn an uncertain claim into completed work',()=>{
 const q=new Queue(':memory:');
 try {
  const job=occurrences[3];
  q.enqueue(job);
  const claim=q.claim(job.id,policy,new Date(job.due));
  assert.equal(claim.decision,'allow');
  assert.throws(()=>q.finish(job.id,claim.token,'false'),/boolean/);
  assert.equal(q.get(job.id).state,'claimed');
  assert.equal(q.finish(job.id,claim.token,false).state,'review');
 }finally{q.close();}
});

test('local reconciliation separates scheduled, observed and unknown across restart',t=>{
 const dir=mkdtempSync(join(tmpdir(),'summary-')),file=join(dir,'tasks.sqlite');
 const after=new Date('2027-10-04T00:15:00Z');
 t.mock.method(Date,'now',()=>+after);
 try {
  const q=new Queue(file);
  occurrences.forEach(e=>q.enqueue(e));
  const [a,b,c,d]=occurrences;
  q.enqueue(a);
  q.claim(c.id,policy,new Date(c.due));
  const claim=q.claim(a.id,policy,after);
  q.finish(a.id,claim.token,true,'private detail');
  q.claim(b.id,policy,after);
  q.recordExecution(a.id,after,after);
  q.recordExecution(b.id,b.due,b.due,'wrapper');
  q.recordExecution(d.id,'2027-10-01T21:29Z','2027-10-01T21:30Z');
  q.recordExecution(c.id,'2027-10-04T00:01Z','2027-10-04T00:02Z');
  q.close();
  const report=reconcile(file,policy,after);
  assert.equal(report.expectedFromSchedule.length,3);
  assert.deepEqual(report.workerCompletionsSinceStart,[{id:a.id,at:after.toISOString()}]);
  assert.equal(report.observance,'unverified');
  assert.deepEqual(report.queueSnapshot.completed,[a.id]);
  assert.deepEqual(report.manualReview,[b.id,c.id]);
  assert.equal(report.observedViolations[0].id,c.id);
  assert.equal(report.observedViolations.length,1);
  assert.equal(report.recordedDeferrals[0].id,c.id);
  assert.doesNotMatch(JSON.stringify(report),/private detail|token/);
 }finally{rmSync(dir,{recursive:true,force:true});}
});
test('blocked and uncovered reports fail before opening SQLite, empty legacy evidence stays unknown',()=>{
 const dir=mkdtempSync(join(tmpdir(),'legacy-')),file=join(dir,'tasks.sqlite');
 try{
  for(const t of ['2027-10-04T00:14Z','2028-01-01T00:00Z'])
    assert.throws(()=>reconcile(file,policy,new Date(t)),/outside observance/);
  const q=new Queue(file);
  q.db.exec('DROP TABLE observance_events');
  q.close();
  const r=reconcile(file,policy,new Date('2027-10-04T01:00Z'));
  assert.equal(r.eventHistory,'unavailable');
  assert.equal(r.observedViolations,'unverified');
  assert.equal(r.externalScheduler,'unverified');
 }finally{rmSync(dir,{recursive:true,force:true});}
});

test('reconcile CLI gates before storage and distinguishes duplicate intake from execution',()=>{
 const dir=mkdtempSync(join(tmpdir(),'report-'));
 const db=join(dir,'.shabbat-queue.sqlite');
 const call=()=>spawnSync(process.execPath,[fileURLToPath(new URL('../cli.js',import.meta.url)),'reconcile'],{cwd:dir,encoding:'utf8'});
 const now=Date.now(),at=m=>new Date(now+m*60000).toISOString();
 const configure=end=>writeFileSync(join(dir,'.shabbat-policy.json'),JSON.stringify({
  ...policy,coverageStart:at(-360),coverageEnd:at(360),windows:[{start:at(-180),end:at(end)}]
 }));
 try{
  configure(30);
  assert.equal(call().status,75);
  assert.equal(existsSync(db),false);
  configure(-30);
  const q=new Queue(db);
  const e={id:'opaque-1',due:at(-90),duration:5};
  q.enqueue(e);q.enqueue(e);q.close();
  const output=call();
  assert.equal(output.status,0);
  const report=JSON.parse(output.stdout);
  assert.equal(report.duplicateEnqueuesSinceStart[0].id,e.id);
  assert.equal(report.duplicateExecutionsPrevented,'unverified');
  assert.equal(report.observedViolations,'unverified');
  assert.deepEqual(report.recordedDeferrals,[]);
  assert.deepEqual(report.queueSnapshot.pending,[e.id]);
 }finally{rmSync(dir,{recursive:true,force:true});}
});

test('observations reject invalid, reversed, unrecognized and future intervals',()=>{
 const q=new Queue(':memory:');
 try{
  const {id}=q.enqueue(occurrences[0]);
  const now=Date.now();
  for(const args of [[now,now+86400000],[now+86400000,now+86400000],[-1,0],[now,now-1],
    [NaN,now],[new Date('invalid'),now],[null,now],['2024-02-31T12:00Z',now],[now,now,'guessed']]){
   assert.throws(()=>q.recordExecution(id,...args));
  }
  assert.throws(()=>q.recordExecution('absent',now,now));
  assert.equal(q.db.prepare('SELECT COUNT(*) AS n FROM observance_events').get().n,0);
 }finally{q.close();}
});
test('historical overlap excludes the release instant and distinguishes operator resolution',t=>{
 const dir=mkdtempSync(join(tmpdir(),'history-')),file=join(dir,'queue.sqlite');
 t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const historical=JSON.parse(JSON.stringify(policy).replaceAll('2027-','2020-'));
 const at=new Date('2020-10-04T00:16Z');
 const q=new Queue(file);
 const id='past';
 q.enqueue({id,due:'2020-10-01T12:00Z',duration:10});
 q.claim(id,historical,at);
 q.resolve(id,'done');
 q.recordExecution(id,'2020-10-01T21:30Z','2020-10-01T21:31Z');
 q.recordExecution(id,'2020-10-04T00:15Z',at);
 q.recordExecution(id,at,'2020-10-05T00:00Z');
 q.close();
 const r=reconcile(file,historical,at);
 assert.equal(r.observedViolations.length,1);
 assert.equal(r.observedExecutions.length,2);
 assert.deepEqual(r.workerCompletionsSinceStart,[]);
 assert.deepEqual(r.queueSnapshot.completed,[id]);
 assert.equal(r.observance,'unverified');
});
