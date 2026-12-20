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
test('ZIP calendar uses provider timezone and prints exact private refresh command',async()=>{
 const r=await wizard(['10001','1','2','18','2','45','20','3','y','y'],{fetchPolicy:async (options,now,fetcher,onLocation)=>{
   onLocation({name:'New York, NY',timezone:'America/New_York'});
   return {...policy,bufferBeforeMinutes:45,bufferAfterMinutes:20};
 }});
 assert.match(r.log,/Next blackout \(America\/New_York\)/);
 assert.match(r.log,/3:15 PM/); // 21:00 UTC minus 45 minutes, EST
 assert.match(r.log,/refresh --zip 10001 --before 45 --after 20 --candles 18 --havdalah 72/);
});

test('preview shows the next three buffered windows before approval',async()=>{
 const windows=[...policy.windows,...['01','08','15'].map(day=>({
  start:'2027-01-'+day+'T21:00:00Z',end:'2027-01-'+String(+day+1).padStart(2,'0')+'T22:00:00Z'
 }))];
 const r=await wizard(['10001','1','','','','','3','y','n'],{
  fetchPolicy:async()=>({...policy,windows,coverageEnd:windows.at(-1).end})
 });
 assert.equal((r.log.match(/Following blackout/g)||[]).length,2);
 assert.match(r.log,/January 8/);
 assert.doesNotMatch(r.log,/January 15/);
 assert.match(r.log,/cancelled/);
});
test('workspace hints are advisory and preview only the chosen file',async()=>{
 for(const [key,file] of [['1','AGENTS.md'],['4','GEMINI.md'],['5','.github/copilot-instructions.md']]){
  const r=await wizard(['10001','1','','','','',key,'y','y'],{
    github:true,existingFiles:['.codex','.cursor','.windsurf','package.json','pyproject.toml'],
    preview:f=>{assert.equal(f,file);return {old:'mine',addition:'\nExample block'};}
  });
  assert.match(r.log,/Codex, Cursor, Windsurf/);
  assert.ok(r.log.includes('Append to '+file+'\nExample block'));
  assert.deepEqual(r.calls[1],['install',file]);
 }
});
test('ambiguous SHABBAT.md defaults to stop before fetching',async()=>{
 const r=await wizard(['10001','1','','','','',''],{existingFiles:['SHABBAT.md']});
 assert.deepEqual(r.calls,[]);
 assert.match(r.log,/left untouched/);
});
