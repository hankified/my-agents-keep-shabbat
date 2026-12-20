import test from 'node:test';
import assert from 'node:assert/strict';
import {decide,validate} from '../guard.js';
import {importHebcal,calendarURL,fetchPolicy} from '../calendar.js';
import {mkdtempSync,writeFileSync,readFileSync,existsSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const policy={version:1,source:'manual',bufferBeforeMinutes:15,bufferAfterMinutes:5,
 coverageStart:'2026-12-17T00:00:00Z',coverageEnd:'2026-12-27T00:00:00Z',
 windows:[{start:'2026-12-18T21:12:00Z',end:'2026-12-19T22:10:00Z'},
 {start:'2026-12-25T21:15:00Z',end:'2026-12-26T22:15:00Z'}]};
const at=(s,d=0,p=policy)=>decide(p,new Date(s),d);
const cases=[
 ['Thursday permits','2026-12-17T15:00:00Z',0,'allow'],
 ['before buffer permits','2026-12-18T20:56:59Z',0,'allow'],
 ['exact buffer starts','2026-12-18T20:57:00Z',0,'defer'],
 ['Friday candle lighting','2026-12-18T21:12:00Z',0,'defer'],
 ['Saturday midday','2026-12-19T17:00:00Z',0,'defer'],
 ['Havdalah buffer','2026-12-19T22:14:59Z',0,'defer'],
 ['exact resume','2026-12-19T22:15:00Z',0,'allow'],
 ['runtime overlaps','2026-12-18T20:50:00Z',8,'defer'],
 ['runtime fits','2026-12-18T20:50:00Z',6,'allow'],
 ['expired coverage','2026-12-27T00:00:00Z',0,'unknown'],
 ['before coverage','2026-12-16T00:00:00Z',0,'unknown'],
 ['runtime crosses coverage','2026-12-26T23:50:00Z',10,'unknown'],
 ['offset independent','2026-12-18T15:57:00-05:00',0,'defer'],
 ['invalid duration','2026-12-17T15:00:00Z',-1,'unknown']
];
for(const [name,time,duration,result] of cases)test(name,()=>assert.equal(at(time,duration).decision,result));
test('next allowed is buffered Havdalah',()=>assert.equal(at('2026-12-19T17:00:00Z').nextAllowed,'2026-12-19T22:15:00.000Z'));
test('missing and malformed fail closed',()=>{for(const p of [null,{}, {...policy,windows:[]},{...policy,version:2},{...policy,bufferBeforeMinutes:-1},{...policy,windows:[{start:'2026-12-18',end:'2026-12-19'}]}]) assert.equal(at('2026-12-18T00:00:00Z',0,p).decision,'unknown');});
test('missing week rejected',()=>assert.throws(()=>validate({...policy,coverageEnd:'2027-01-05T00:00:00Z'})));
test('consecutive holiday candles merge to final Havdalah',()=>{
 const dates=[['candles','2026-09-11T18:00:00-04:00'],['candles','2026-09-12T20:00:00-04:00'],['havdalah','2026-09-13T20:00:00-04:00'],['candles','2026-09-18T18:00:00-04:00'],['havdalah','2026-09-19T20:00:00-04:00']];
 const p=importHebcal({items:dates.map(([category,date])=>({category,date}))});
 assert.equal(p.windows.length,2);assert.equal(at('2026-09-13T10:00:00-04:00',0,p).decision,'defer');
});
test('provider URL respects custom minutes and Israel flag',()=>{
 const u=calendarURL({geonameid:'281184',israel:true,candles:40,havdalah:72});
 assert.equal(u.searchParams.get('i'),'on');assert.equal(u.searchParams.get('m'),'72');assert.equal(u.searchParams.get('b'),'40');assert.equal(u.searchParams.has('M'),false);
 assert.throws(()=>calendarURL({zip:'10001',geonameid:'281184'}));
});
test('provider failure or truncated calendar never opens a policy',async()=>{
 await assert.rejects(fetchPolicy({zip:'10001'},new Date(),async()=>({ok:false,status:503})));
 await assert.rejects(fetchPolicy({zip:'10001'},new Date(),async()=>({ok:true,json:async()=>({items:[]})})));
});
const cli=fileURLToPath(new URL('../cli.js',import.meta.url));
test('CLI fails closed, protects command, preserves preexisting instructions and propagates child exit',()=>{
 const dir=mkdtempSync(join(tmpdir(),'shabbat-'));
 const call=(...args)=>spawnSync(process.execPath,[cli,...args],{cwd:dir,encoding:'utf8'});
 try {
  const marker=join(dir,'ran');
  const command=[process.execPath,'-e',"require('fs').writeFileSync(process.argv[1],'yes')",marker];
  assert.equal(call('run','--max-minutes','1','--',...command).status,78);
  assert.equal(existsSync(marker),false);
  const now=Date.now(), h=3600000, fmt=x=>new Date(x).toISOString();
  const blocked={...policy,coverageStart:fmt(now-24*h),coverageEnd:fmt(now+24*h),windows:[{start:fmt(now-h),end:fmt(now+h)}]};
  writeFileSync(join(dir,'.shabbat-policy.json'),JSON.stringify(blocked));
  assert.equal(call('run','--max-minutes','1','--',...command).status,75);
  assert.equal(existsSync(marker),false);
  const open={...blocked,windows:[{start:fmt(now+3*h),end:fmt(now+4*h)}]};
  writeFileSync(join(dir,'.shabbat-policy.json'),JSON.stringify(open));
  assert.equal(call('run','--max-minutes','1','--',...command).status,0);
  assert.equal(readFileSync(marker,'utf8'),'yes');
  assert.equal(call('run','--max-minutes','1','--',process.execPath,'-e','process.exit(4)').status,4);
  rmSync(join(dir,'.shabbat-policy.json'));
  writeFileSync(join(dir,'reviewed.json'),JSON.stringify(open));
  writeFileSync(join(dir,'AGENTS.md'),'Existing instructions\n');
  assert.equal(call('init','--calendar','reviewed.json').status,0);
  assert.match(readFileSync(join(dir,'AGENTS.md'),'utf8'),/^Existing instructions\n/);
  assert.equal(call('init','--calendar','reviewed.json').status,78);
  assert.equal((readFileSync(join(dir,'AGENTS.md'),'utf8').match(/:v1:start/g)||[]).length,1);
 } finally{rmSync(dir,{recursive:true,force:true});}
});

test('invalid February date cannot normalize silently',()=>assert.throws(()=>validate({...policy,coverageStart:'2026-02-30T00:00:00Z'})));
test('DST offsets are absolute instants',()=>{
 const p={...policy,coverageStart:'2026-03-06T00:00:00-05:00',coverageEnd:'2026-03-15T23:00:00-04:00',windows:[{start:'2026-03-06T17:30:00-05:00',end:'2026-03-07T18:30:00-05:00'},{start:'2026-03-13T18:30:00-04:00',end:'2026-03-14T19:30:00-04:00'}]};
 assert.equal(at('2026-03-13T22:15:00Z',0,p).decision,'defer');
 assert.equal(at('2026-03-14T23:35:00Z',0,p).decision,'allow');
});

test('refresh respects the last window and its trailing buffer, even without a covered resume time',()=>{
 const dir=mkdtempSync(join(tmpdir(),'policy-'));
 try{
  const now=Date.now(),time=m=>new Date(now+m*60000).toISOString();
  const path=join(dir,'.shabbat-policy.json');
  const open={...policy,coverageStart:time(-240),coverageEnd:time(240),windows:[{start:time(60),end:time(120)}]};
  writeFileSync(join(dir,'new.json'),JSON.stringify(open));
  for(const minutes of [10,-1]){
   const old={...open,coverageEnd:time(minutes),windows:[{start:time(-120),end:time(minutes)}]};
   assert.equal(decide(old).decision,'unknown');
   writeFileSync(path,JSON.stringify(old));
   const r=spawnSync(process.execPath,[cli,'refresh','--calendar','new.json'],{cwd:dir,encoding:'utf8'});
   assert.equal(r.status,78);
   assert.match(r.stdout,/Refresh prohibited/);
   assert.deepEqual(JSON.parse(readFileSync(path)),old);
  }
 }finally{rmSync(dir,{recursive:true,force:true});}
});

test('edited instructions block installation safely, uninstall retains policy and queue',()=>{
 const dir=mkdtempSync(join(tmpdir(),'instructions-'));
 const call=(...args)=>spawnSync(process.execPath,[cli,...args],{cwd:dir,encoding:'utf8'}).status;
 const file=join(dir,'CLAUDE.md'),path=join(dir,'.shabbat-policy.json'),queue=join(dir,'.shabbat-queue.sqlite');
 const now=Date.now(),time=m=>new Date(now+m*60000).toISOString();
 const open={...policy,coverageStart:time(-240),coverageEnd:time(240),windows:[{start:time(60),end:time(120)}]};
 const init=['init','--calendar','new.json','--agent-file','CLAUDE.md'];
 try{
  writeFileSync(join(dir,'new.json'),JSON.stringify(open));
  const partial='<!-- my-agents-keep-shabbat:v1:start -->\nEdited';
  writeFileSync(file,partial);
  assert.equal(call(...init),78);
  assert.equal(existsSync(path),false);
  assert.equal(readFileSync(file,'utf8'),partial);
  writeFileSync(file,'Original instructions\r\n');
  writeFileSync(queue,'retained');
  assert.equal(call(...init),0);
  assert.equal(call(...init),78);
  for(let i=0;i<2;i++)assert.equal(call('uninstall','--agent-file','CLAUDE.md'),0);
  assert.equal(readFileSync(file,'utf8'),'Original instructions\r\n');
  assert.deepEqual(JSON.parse(readFileSync(path)),open);
  assert.equal(readFileSync(queue,'utf8'),'retained');
 }finally{rmSync(dir,{recursive:true,force:true});}
});

test('mismatched location is rejected before importing calendar data',async()=>{
 for(const options of [{zip:'10001'},{geonameid:'281184'}]){
  await assert.rejects(fetchPolicy(options,new Date(),async()=>({ok:true,json:async()=>({
   location:{tzid:'America/New_York',zip:'10002',geonameid:5128581}
  })})),/does not match/);
 }
});

test('preserve unseparated user text, reject duplicate blocks and support legacy rollback',()=>{
 const dir=mkdtempSync(join(tmpdir(),'managed-'));
 const file=join(dir,'GEMINI.md'),original='Existing text without final newline';
 const call=(...args)=>spawnSync(process.execPath,[cli,...args,'--agent-file','GEMINI.md'],{cwd:dir}).status;
 const time=m=>new Date(Date.now()+m*60000).toISOString();
 try{
  writeFileSync(join(dir,'open.json'),JSON.stringify({...policy,coverageStart:time(-240),coverageEnd:time(240),windows:[{start:time(60),end:time(120)}]}));
  writeFileSync(file,original);
  assert.equal(call('init','--calendar','open.json'),0);
  const installed=readFileSync(file,'utf8');
  assert.doesNotMatch(installed,/https:\/\/hankified.com/);
  writeFileSync(file,installed+installed);
  assert.equal(call('uninstall'),78);
  assert.equal(readFileSync(file,'utf8'),installed+installed);
  writeFileSync(file,installed);
  assert.equal(call('uninstall'),0);
  assert.equal(readFileSync(file,'utf8'),original);
  const legacy=readFileSync(new URL('../SHABBAT.md',import.meta.url),'utf8');
  writeFileSync(file,original+'\n<!-- my-agents-keep-shabbat:v1:start -->\n'+legacy+'\n<!-- my-agents-keep-shabbat:v1:end -->\n');
  assert.equal(call('uninstall'),0);
  assert.equal(readFileSync(file,'utf8'),original+'\n');
 }finally{rmSync(dir,{recursive:true,force:true});}
});
