import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,readFileSync,statSync,chmodSync,symlinkSync,existsSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';

function fixture(t){
 const root=mkdtempSync(join(tmpdir(),'advisory-'));
 t.after(()=>rmSync(root,{recursive:true,force:true}));
 const file=join(root,'AGENTS.md'),policy=join(root,'.shabbat-policy.json');
 const at=n=>new Date(Date.now()+n*60000).toISOString();
 writeFileSync(join(root,'calendar.json'),JSON.stringify({
   version:1,source:'manual',bufferBeforeMinutes:10,bufferAfterMinutes:5,
   coverageStart:at(-300),coverageEnd:at(300),windows:[{start:at(120),end:at(180)}]
 }));
 const call=(cmd='init',hook='')=>{
   const preload=join(root,'hook.cjs');
   writeFileSync(preload,hook);
   return spawnSync(process.execPath,['--require',preload,fileURLToPath(new URL('../cli.js',import.meta.url)),cmd,
     ...(cmd==='init'?['--calendar','calendar.json']:[])],{cwd:root}).status;
 };
 return {file,policy,call,root};
}
test('preserve the original inode, mode, owner, BOM and CRLF',t=>{
 const {file,call}=fixture(t);
 const content='\ufeffשבת\r\nwithout trailing newline';
 writeFileSync(file,content);
 chmodSync(file,0o640);
 const before=statSync(file);
 for(const cmd of ['init','uninstall']){
   assert.equal(call(cmd),0);
   const after=statSync(file);
   for(const field of ['ino','uid','gid','mode','birthtimeMs'])assert.equal(after[field],before[field]);
 }
 assert.equal(readFileSync(file,'utf8'),content);
});
test('refuse linked instruction targets without touching their contents',t=>{
 const {file,call,policy,root}=fixture(t);
 const target=join(root,'target');
 writeFileSync(target,'original');
 try{symlinkSync(target,file);}catch(e){if(e.code==='EPERM')return t.skip('Host disallows file symlinks');throw e;}
 assert.equal(call(),78);
 assert.equal(existsSync(policy),false);
 assert.equal(readFileSync(target,'utf8'),'original');
});
// Simulate an editor or process termination after exclusive policy creation.
const afterPolicy=code=>`
 const fs=require('node:fs'),write=fs.writeFileSync;
 fs.writeFileSync=function(path,...args){
   const result=write(path,...args);
   if(String(path).endsWith('.shabbat-policy.json')){${code}}
   return result;
 };
 require('node:module').syncBuiltinESMExports();
`;
test('concurrent editor wins and only the newly created policy rolls back',t=>{
 const {file,call,policy}=fixture(t);
 writeFileSync(file,'original');
 assert.equal(call('init',afterPolicy("fs.appendFileSync('AGENTS.md',' edited')")),78);
 assert.equal(readFileSync(file,'utf8'),'original edited');
 assert.equal(existsSync(policy),false);
});
test('interruption preserves user bytes and retry refuses overwrite',t=>{
 const {file,call,policy}=fixture(t);
 writeFileSync(file,'original');
 assert.equal(call('init',afterPolicy('process.exit(42)')),42);
 assert.equal(JSON.parse(readFileSync(policy)).version,1);
 assert.equal(call(),78);
 assert.equal(readFileSync(file,'utf8'),'original');
});
test('uninstall refuses to truncate later user edits',t=>{
 const {file,call}=fixture(t);
 writeFileSync(file,'original');
 assert.equal(call(),0);
 const edited=readFileSync(file,'utf8')+'new instructions';
 writeFileSync(file,edited);
 assert.equal(call('uninstall'),78);
 assert.equal(readFileSync(file,'utf8'),edited);
});
