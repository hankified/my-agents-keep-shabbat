#!/usr/bin/env node
// SPDX-License-Identifier: MIT
import {constants,openSync,closeSync,fstatSync,ftruncateSync,fsyncSync,readFileSync,writeFileSync,existsSync,lstatSync,renameSync,unlinkSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {spawnSync} from 'node:child_process';
import {parseArgs} from 'node:util';
import {fileURLToPath} from 'node:url';
import {randomUUID} from 'node:crypto';
import {createInterface} from 'node:readline';
import {runWizard} from './wizard.js';
import {planOccurrences} from './planner.js';
import {decide,validate} from './guard.js';
import {fetchPolicy} from './calendar.js';
const help=`My Agents Keep Shabbat | Hankified
my-agents-keep-shabbat (interactive setup in a terminal)
shabbat-guard setup (same interactive setup)
shabbat-guard init --zip 10001 [--before 30 --after 15]
shabbat-guard init --geonameid 281184 --israel [--candles 40 --havdalah 72]
shabbat-guard init --calendar reviewed.json
shabbat-guard refresh --zip 10001 (explicitly replaces calendar only)
shabbat-guard check [--max-minutes 30]
shabbat-guard run --max-minutes 30 -- node task.js
shabbat-guard prompt
Options: --policy path (default .shabbat-policy.json); --agent-file path (default AGENTS.md)
Exit: 0 allowed/success; 75 deferred; 78 policy unknown or invalid; run propagates child exit.
Use refresh outside protected time. No scheduler is installed. Use plan to generate native one-shot triggers.
shabbat-guard plan --occurrences jobs.json [--spacing-minutes 5]
shabbat-guard queue-add --id job-1 --due 2027-01-01T12:00:00Z --max-minutes 10
shabbat-guard queue-plan [--spacing-minutes 5]
shabbat-guard queue-run --id job-1 -- node task.js
shabbat-guard queue-resolve --id job-1 --resolution retry|done
shabbat-guard reconcile [--queue path]
shabbat-guard queue-list
shabbat-guard shalom
shabbat-guard uninstall (remove managed agent instructions; retain policy and queue)`;
const legacyText=readFileSync(new URL('./SHABBAT.md',import.meta.url),'utf8');
const agentText=legacyText.replace('Made with purpose by [Hankified](https://hankified.com).','').trimEnd()+'\n';
function save(path,contents,replace=false) {
  if(!replace){writeFileSync(path,contents,{flag:'wx',mode:0o600});return;}
  const tmp=path+'.'+randomUUID()+'.tmp';
  try {writeFileSync(tmp,contents,{flag:'wx',mode:0o600});renameSync(tmp,path);} finally {if(existsSync(tmp))unlinkSync(tmp);}
}
const start='<!-- my-agents-keep-shabbat:v1:start -->\n';
const end='\n<!-- my-agents-keep-shabbat:v1:end -->\n';
const appended='\n\n<!-- my-agents-keep-shabbat:separator -->\n'+start+agentText+end;
const blocks=[appended,start+legacyText+end,start+agentText+end];
function identity(stat){
  return [stat.dev,stat.ino,stat.mode,stat.uid,stat.gid,stat.size,stat.mtimeMs,stat.ctimeMs].join('/');
}
function inspectAgent(path) {
  for(let parent=dirname(path);parent!==dirname(parent);parent=dirname(parent)){
    if(lstatSync(parent).isSymbolicLink())throw Error('Choose a real instruction directory');
  }
  const stat=lstatSync(path,{throwIfNoEntry:false});
  if(!stat)return {old:null,addition:start+agentText+end};
  if(!stat.isFile()||stat.nlink!==1||(stat.mode&0o6000))throw Error('Expected a regular instruction file');
  const bytes=readFileSync(path),old=bytes.toString();
  if(!Buffer.from(old).equals(bytes)||old.includes('\0'))throw Error('Expected UTF-8 instructions');
  const block=blocks.find(value=>old.includes(value));
  if(old.replace(block??'','').includes('my-agents-keep-shabbat:'))
    throw Error('Managed instructions edited or duplicated. Review manually.');
  return {old,stamp:identity(stat),block,addition:block?'':appended};
}
// Keep the original inode (owner, permissions, ACLs and extended attributes).
// Only append or trim our known suffix. Never rewrite unrelated instructions.
function editAgent(path,plan,remove=false){
  if(plan.old===null){save(path,plan.addition);return;}
  if(remove&&!plan.old.endsWith(plan.block))throw Error('Text follows managed instructions. Review manually.');
  const changed=()=>Error('Instructions changed during setup. Review before retrying.');
  const fresh=inspectAgent(path);
  if(fresh.stamp!==plan.stamp||fresh.old!==plan.old)throw changed();
  const fd=openSync(path,constants.O_RDWR|(remove?0:constants.O_APPEND)|(constants.O_NOFOLLOW??0));
  try{
    if(identity(fstatSync(fd))!==plan.stamp||readFileSync(fd,'utf8')!==plan.old||
       identity(lstatSync(path))!==plan.stamp)throw changed();
    if(remove)ftruncateSync(fd,Buffer.byteLength(plan.old)-Buffer.byteLength(plan.block));
    else writeFileSync(fd,plan.addition);
    fsyncSync(fd);
  }finally{closeSync(fd);}
}
function installPolicy(policy,path,agentFile,preview) {
  validate(policy);
  const outcome=decide(policy);
  if(outcome.decision!=='allow')throw Error('Installation blocked: '+outcome.reason);
  const agentPath=agentFile?resolve(agentFile):null;
  if(agentPath===path)throw Error('Policy path and agent instruction path must differ');
  const plan=agentPath?inspectAgent(agentPath):null;
  if(preview&&(plan.old!==preview.old||plan.stamp!==preview.stamp))throw Error('Instructions changed since preview. Restart setup.');
  const contents=JSON.stringify(policy,null,2)+'\n';
  save(path,contents);
  const created=identity(lstatSync(path));
  try {if(plan?.addition)editAgent(agentPath,plan);}
  catch(error){
    const current=lstatSync(path,{throwIfNoEntry:false});
    if(current&&identity(current)===created&&readFileSync(path,'utf8')===contents)unlinkSync(path);
    throw error;
  }
  return outcome;
}
function checkRefresh(path) {
  const current=JSON.parse(readFileSync(path,'utf8'));
  const {windows}=validate(current);
  // The last protected interval can extend beyond coverage. decide() returns
  // unknown there because it cannot promise a safe resumption time.
  const now=Date.now();
  if(windows.some(w=>w.start<=now&&now<w.end))throw Error('Refresh prohibited during protected window');
}
async function interactive() {
  if(!process.stdin.isTTY||!process.stdout.isTTY)throw Error('Interactive setup requires a terminal. Use init with explicit flags for scripts.');
  const path=resolve('.shabbat-policy.json');
  if(existsSync(path))throw Error('Calendar already exists. Review it or use refresh explicitly.');
  const rl=createInterface({input:process.stdin,output:process.stdout,terminal:true});
  const lines=rl[Symbol.asyncIterator]();
  rl.on('SIGINT',()=>rl.close());
  try {
    return await runWizard({ask:async prompt=>{process.stdout.write(prompt);const line=await lines.next();return line.done?null:line.value;},fetchPolicy,
      existingFiles:['AGENTS.md','CLAUDE.md','GEMINI.md','.github/copilot-instructions.md','SHABBAT.md','.cursor','.windsurf','.codex','.claude','.gemini','.continue','.aider.conf.yml','package.json','pyproject.toml','requirements.txt'].filter(f=>lstatSync(f,{throwIfNoEntry:false})),
      github:lstatSync('.github',{throwIfNoEntry:false})?.isDirectory(),
      preview:file=>inspectAgent(resolve(file)),
      install:(policy,agentFile,preview)=>installPolicy(policy,path,agentFile,preview)});
  }finally{rl.close();}
}
const number=v=>v===undefined?undefined:/^\d+$/.test(v)?Number(v):NaN;
const print=obj=>console.log(JSON.stringify(obj));
async function main(argv) {
  const [cmd,...rest]=argv;
  if((!cmd&&process.stdin.isTTY&&process.stdout.isTTY)||((cmd==='setup'||cmd==='init')&&!rest.length&&process.stdin.isTTY&&process.stdout.isTTY))return interactive();
  if(cmd==='setup') {if(rest.length)throw Error('setup takes no arguments');return interactive();}
  if(cmd==='--version'){console.log(JSON.parse(readFileSync(new URL('./package.json',import.meta.url),'utf8')).version);return 0;}
  if(!cmd||cmd==='--help'||cmd==='help'){console.log(help);return 0;}
  if(cmd==='shalom'){if(rest.length)throw Error('shalom takes no arguments');console.log('שבת שלום ומבורך | A day of rest, by design. — Hankified');return 0;}
  if(cmd==='prompt'){if(rest.length)throw Error('prompt takes no arguments');console.log(agentText);return 0;}
  const split=rest.indexOf('--');
  const raw=split<0?rest:rest.slice(0,split),child=split<0?[]:rest.slice(split+1);
  const strings=['zip','geonameid','calendar','before','after','candles','havdalah','policy','agent-file','max-minutes','occurrences','queue','id','due','resolution','spacing-minutes'];
  const {values}=parseArgs({args:raw,options:{...Object.fromEntries(strings.map(k=>[k,{type:'string'}])),israel:{type:'boolean'},diaspora:{type:'boolean'},'no-agent':{type:'boolean'}},strict:true});
  const path=resolve(values.policy||'.shabbat-policy.json');
  if(cmd==='init'||cmd==='refresh'){
    if(child.length||Object.keys(values).some(k=>!['zip','geonameid','calendar','before','after','candles','havdalah','policy','agent-file','israel','diaspora','no-agent'].includes(k)))throw Error('Invalid setup arguments');
    if(values.israel&&values.diaspora)throw Error('Choose Israel or Diaspora, not both');
    if(values.geonameid&&!values.israel&&!values.diaspora)throw Error('Explicitly choose --israel or --diaspora');
    if(cmd==='init'&&existsSync(path))throw Error('Calendar already exists. Review it or use refresh explicitly.');
    if(values['no-agent']&&values['agent-file'])throw Error('Choose either --no-agent or --agent-file');
    if(cmd==='refresh'&&(values['agent-file']||values['no-agent']))throw Error('refresh only updates calendar');
    if(cmd==='refresh'&&!existsSync(path))throw Error('No existing policy to refresh');
    if(values.calendar&&strings.filter(k=>!['calendar','policy','agent-file'].includes(k)).some(k=>values[k]!==undefined)||values.calendar&&(values.israel||values.diaspora))throw Error('Use either a reviewed calendar or provider options');
    if(cmd==='refresh')checkRefresh(path);
    const policy=values.calendar?JSON.parse(readFileSync(values.calendar,'utf8')):await fetchPolicy({
      zip:values.zip,geonameid:values.geonameid,israel:values.israel,before:number(values.before)??30,after:number(values.after)??15,candles:number(values.candles),havdalah:number(values.havdalah)});
    validate(policy);
    const outcome=decide(policy);
    if(outcome.decision!=='allow')throw Error('Do not install or refresh during a protected or uncovered window: '+outcome.reason);
    if(cmd==='init')installPolicy(policy,path,values['no-agent']?null:values['agent-file']||'AGENTS.md');
    else {
      checkRefresh(path);
      save(path,JSON.stringify(policy,null,2)+'\n',true);
    }
    print({status:'ready',policy:path,coverageEnd:policy.coverageEnd,decision:outcome.decision});return 0;
  }

  if(cmd==='uninstall'){
    if(child.length||Object.keys(values).some(k=>!['policy','agent-file'].includes(k)))throw Error('Invalid uninstall options');
    const outcome=decide(JSON.parse(readFileSync(path,'utf8')));
    if(outcome.decision!=='allow')throw Error('Uninstall only outside covered observance');
    const agentPath=resolve(values['agent-file']||'AGENTS.md');
    if(!existsSync(agentPath)){print({status:'no-instructions',policyRetained:true,queueRetained:true});return 0;}
    const plan=inspectAgent(agentPath);
    if(!plan.block){print({status:'no-instructions',policyRetained:true,queueRetained:true});return 0;}
    editAgent(agentPath,plan,true);
    print({status:'instructions-removed',policyRetained:true,queueRetained:true});return 0;
  }
  const spacingMinutes=number(values['spacing-minutes'])??0;
  if(cmd==='plan') {
    if(child.length||!values.occurrences||Object.keys(values).some(k=>!['occurrences','policy','spacing-minutes'].includes(k)))throw Error('plan needs --occurrences jobs.json');
    const policy=JSON.parse(readFileSync(path,'utf8'));
    if(decide(policy).decision!=='allow')throw Error('Planning must occur outside observance');
    const entries=planOccurrences(policy,JSON.parse(readFileSync(values.occurrences,'utf8')),{spacingMinutes});
    print(entries);return entries.some(e=>e.decision==='unknown')?78:0;
  }
  if(['reconcile','queue-add','queue-plan','queue-run','queue-list','queue-resolve'].includes(cmd)){
    const allowed={reconcile:[], 'queue-add':['id','due','max-minutes'],'queue-plan':['spacing-minutes'],'queue-run':['id'],'queue-list':[],'queue-resolve':['id','resolution']}[cmd];
    if(Object.keys(values).some(k=>!['policy','queue',...allowed].includes(k))||(!['queue-run'].includes(cmd)&&child.length))throw Error('Invalid queue options');
    const policy=JSON.parse(readFileSync(path,'utf8')),outcome=decide(policy);
    // No queue mutation or DB open during a protected or unknown window.
    if(outcome.decision!=='allow'){print(outcome);return outcome.decision==='defer'?75:78;}
    if(['queue-run','queue-resolve','queue-add'].includes(cmd)&&!values.id)throw Error('--id is required');
    if(cmd==='queue-run'&&!child.length)throw Error('queue-run needs a command after --');
    const {Queue,reconcile}=await import('./queue.js');
    if(cmd==='reconcile'){
      print(reconcile(resolve(values.queue||'.shabbat-queue.sqlite'),policy));
      return 0;
    }
    const q=new Queue(resolve(values.queue||'.shabbat-queue.sqlite'));
    try {
      if(cmd==='queue-add'){if(!values.due||!/(Z|[+-]\d{2}:\d{2})$/.test(values.due))throw Error('Due must have UTC offset');print(q.enqueue({id:values.id,due:values.due,duration:number(values['max-minutes'])}));return 0;}
      if(cmd==='queue-plan'){const p=q.plan(policy,new Date(),{spacingMinutes});print(p);return p.some(x=>x.decision==='unknown')?78:0;}
      if(cmd==='queue-list'){print(q.list());return 0;}
      if(cmd==='queue-resolve'){print(q.resolve(values.id,values.resolution));return 0;}
      const claim=q.claim(values.id,policy);
      if(claim.decision!=='allow'){print(claim);return claim.decision==='defer'?75:78;}
      // Recheck immediately before executing and never rerun ambiguous claims automatically.
      const again=decide(policy,new Date(),claim.duration);
      if(again.decision!=='allow'){q.finish(values.id,claim.token,false,'Window changed before launch; review');print(again);return 78;}
      const started=Date.now();
      const result=spawnSync(child[0],child.slice(1),{stdio:'inherit',shell:false,timeout:claim.duration*60000,killSignal:'SIGKILL',env:{...process.env,SHABBAT_TASK_ID:values.id}});
      if(result.pid>0)q.recordExecution(values.id,started,Date.now(),'wrapper');
      q.finish(values.id,claim.token,!result.error&&!result.signal&&result.status===0,result.error?.message||result.signal||String(result.status));
      return result.error||result.signal?1:result.status??1;
    } finally{q.close();}
  }
  if(!['check','run'].includes(cmd))throw Error('Unknown command');
  if(Object.keys(values).some(k=>!['policy','max-minutes'].includes(k)))throw Error('Unknown execution option');
  if(cmd==='check'&&child.length)throw Error('check does not take a child command');
  if(cmd==='run'&&(!child.length||!Number.isInteger(number(values['max-minutes']))||number(values['max-minutes'])<1))throw Error('run requires a positive --max-minutes and a command after --');
  const outcome=decide(JSON.parse(readFileSync(path,'utf8')),new Date(),number(values['max-minutes'])??0);
  if(outcome.decision!=='allow'||cmd==='check'){print(outcome);return {allow:0,defer:75,unknown:78}[outcome.decision];}
  // Admission only: caller must enforce the duration and checkpoint children.
  const result=spawnSync(child[0],child.slice(1),{stdio:'inherit',shell:false,timeout:number(values['max-minutes'])*60000,killSignal:'SIGKILL'});
  if(result.error||result.signal){console.error(result.error?.message||'Child terminated: '+result.signal);return 1;}
  return result.status??1;
}
try {process.exitCode=await main(process.argv.slice(2));}
catch(error){print({decision:'unknown',reason:error.message,nextAllowed:null});process.exitCode=78;}
