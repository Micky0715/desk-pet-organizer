'use strict';
const {spawnSync}=require('node:child_process');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const assert=require('node:assert/strict');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'TidyDemo-'));
const env={...process.env,TIDYPET_DEMO_ROOT:dir};
delete env.ELECTRON_RUN_AS_NODE;
let r;
try{
  r=spawnSync(require('electron'),[path.join(__dirname,'scenes.js')],{stdio:'inherit',windowsHide:true,env,timeout:650000});
  if(r.error)throw r.error;
}finally{
  assert.equal(path.dirname(fs.realpathSync(dir)),fs.realpathSync(os.tmpdir()));
  assert.ok(/^TidyDemo-[a-zA-Z0-9]+$/.test(path.basename(dir))&&!fs.lstatSync(dir).isSymbolicLink());
  fs.rmSync(dir,{recursive:true,maxRetries:6,retryDelay:350});
}
if(r.status!==0)process.exit(r.status||1);
if(!process.argv.includes('--record-only'))require('./export').render().catch(error=>{console.error(error);process.exitCode=1;});
