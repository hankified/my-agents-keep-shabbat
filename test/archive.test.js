import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';

test('pack, compare every file, run the extracted CLI and load its SQLite API',t=>{
 const dir=mkdtempSync(join(tmpdir(),'archive-'));
 t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const [pkg]=JSON.parse(execFileSync(process.execPath,[process.env.npm_execpath,'pack','--ignore-scripts','--json','--pack-destination',dir]));
 assert.equal(pkg.files.length,38);
 execFileSync('tar',['-xzf',join(dir,pkg.filename),'-C',dir]);
 const root=join(dir,'package');
 for(const {path} of pkg.files)assert.ok(readFileSync(path).equals(readFileSync(join(root,path))),path);
 const run=args=>execFileSync(process.execPath,args,{cwd:root,encoding:'utf8'});
 assert.match(run(['cli.js','shalom']),/A day of rest/);
 assert.match(run(['cli.js','help']),/reconcile/);
 run(['--input-type=module','-e',"import {Queue} from './queue.js';new Queue(':memory:').close()"]);
});
