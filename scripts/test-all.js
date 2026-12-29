'use strict';
const fs=require('node:fs');
const path=require('node:path');
const {spawnSync}=require('node:child_process');
const root=path.resolve(__dirname,'..');
const packed=process.argv.includes('--packed');
const electron=require('electron');
const workspace=require('./test-workspace').testWorkspace();
const env={...process.env,...workspace.env};
delete env.ELECTRON_RUN_AS_NODE;
if(packed&&!fs.existsSync(path.join(__dirname,require('./packed-path')))) throw Error('Build the x64 app with npm run dist first.');
const times=[];
function run(name,bin,args){
  console.log('\n[TidyPet]',name,packed?'(ASAR suite)':'(source suite)');
  const start=performance.now();
  const r=spawnSync(bin,args,{cwd:root,env,stdio:'inherit',windowsHide:true,timeout:720000});
  if(r.error) throw r.error;
  if(r.status!==0) throw Error(name+' failed, status '+r.status);
  times.push({name,seconds:Math.round(performance.now()-start)/1000});
}
run('unit',process.execPath,['--test','--test-concurrency=3','test/*.test.js']);
const scenarios=['sample','scan','scope','pet','appearance','draw','photo','buddy','carry','topics','layout','legacy-layout','story','recovery','viewport'];
for(const name of scenarios){
  const bin=['photo','buddy','layout','story','recovery','viewport'].includes(name)?process.execPath:electron;
  run(name,bin,[path.join(__dirname,name+'-e2e.js'),'--quiet',...(packed?['--packed']:[])]);
}
workspace.finish();
console.table(times);
console.log('[TidyPet] PASS unit tests (source) and '+scenarios.length+' isolated Electron scenarios ('+(packed?'ASAR':'source')+').');
