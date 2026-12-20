import test from 'node:test';
import assert from 'node:assert/strict';
import {Queue} from '../queue.js';
import {planOccurrences} from '../planner.js';
import {mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
const policy={version:1,source:'manual',bufferBeforeMinutes:30,bufferAfterMinutes:15,
 coverageStart:'2027-10-01T00:00:00Z',coverageEnd:'2027-10-10T00:00:00Z',
 windows:[{start:'2027-10-01T22:00:00Z',end:'2027-10-04T00:00:00Z'},{start:'2027-10-08T22:00:00Z',end:'2027-10-10T00:00:00Z'}]};
const occurrences=[
 {id:'kehilio-demo:fixture-1',due:'2027-10-02T12:00:00Z',duration:10},
 {id:'ella-report:fixture-2',due:'2027-10-03T12:00:00Z',duration:15},
 {id:'sentry-review:fixture-3',due:'2027-10-01T21:25:00Z',duration:20},
 {id:'github-deploy:fixture-4',due:'2027-10-01T12:00:00Z',duration:15}
];
test('Hankified synthetic scheduler plan suppresses blocked trigger times and preserves IDs',()=>{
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
