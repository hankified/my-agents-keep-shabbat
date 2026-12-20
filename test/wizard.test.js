import test from 'node:test';
import assert from 'node:assert/strict';
import {runWizard} from '../wizard.js';
import {searchCities} from '../cities.js';
const now=()=>new Date('2026-12-20T12:00:00Z');
const policy={version:1,source:'manual',bufferBeforeMinutes:30,bufferAfterMinutes:15,coverageStart:'2026-12-18T20:00:00Z',coverageEnd:'2026-12-27T00:00:00Z',windows:[{start:'2026-12-18T21:00:00Z',end:'2026-12-19T22:00:00Z'},{start:'2026-12-25T21:00:00Z',end:'2026-12-26T22:00:00Z'}]};
async function wizard(answers,overrides={}) {
  const log=[],calls=[];
  const result=await runWizard({ask:async()=>answers.shift(),write:s=>log.push(s),fetchPolicy:async p=>{calls.push(['fetch',p]);return policy;},install:async(p,f)=>calls.push(['install',f]),now,...overrides});
  return {result,log:log.join('\n'),calls};
}
test('offline search disambiguates globally, accents work',()=>{
 for(const [q,code] of [['Jerusalem','IL'],['London','GB'],['São Paulo','BR'],['Sydney','AU'],['Brooklyn New York','US']])assert.ok(searchCities(q).some(c=>c.code===code),q);
 assert.deepEqual(searchCities('zzzzzzinvalid'),[]);
});
test('wizard city selection, Israel, custom minhag, Claude instructions, explicit confirmation',async()=>{
 const r=await wizard(['Jerusalem','1','2','2','40','2','','','2','y','y']);
 assert.equal(r.calls[0][1].israel,true);assert.equal(r.calls[0][1].candles,40);assert.equal(r.calls[0][1].havdalah,72);
 assert.deepEqual(r.calls[1],['install','CLAUDE.md']);assert.match(r.log,/Next blackout/);assert.match(r.log,/Existing schedules and tasks: unchanged/);
});
test('wizard cancellation before network request makes no changes',async()=>{
 const r=await wizard(['10001','1','','','','','3','n']);assert.deepEqual(r.calls,[]);assert.match(r.log,/cancelled/);
});
test('wizard cancellation after preview makes no changes',async()=>{
 const r=await wizard(['10001','1','','','','','3','y','n']);assert.equal(r.calls.length,1);
});
test('wizard retries invalid choices, supports policy only',async()=>{
 const r=await wizard(['10001','2','1','','','','','3','y','y']);assert.deepEqual(r.calls[1],['install',null]);assert.match(r.log,/Please choose/);
});
test('wizard refuses installation during protected time',async()=>{
 await assert.rejects(wizard(['10001','1','','','','','3','y'],{now:()=>new Date('2026-12-19T12:00:00Z')}),/Setup blocked/);
});
test('wizard quits on EOF',async()=>{const r=await wizard([]);assert.deepEqual(r.calls,[]);assert.match(r.log,/cancelled/);});
