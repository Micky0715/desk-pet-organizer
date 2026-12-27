'use strict';
// Interrupt the real Electron process after its durable copy checkpoint. Only
// the EXDEV boundary, shell coordinates and window visibility are simulated.
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const assert=require('node:assert/strict');
const {spawn,spawnSync}=require('node:child_process');
if (!process.versions.electron) {
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'TidyStory-'));
  const env={...process.env};
  delete env.ELECTRON_RUN_AS_NODE;
  for (const phase of ['interrupt','recover']) {
    const child=spawnSync(require('electron'),[__filename,phase,root,...process.argv.slice(2)],{
      env,stdio:'inherit',windowsHide:true,timeout:160000
    });
    if(child.error)throw child.error;
    assert.equal(child.status,phase==='interrupt'?73:0,phase);
  }
  process.exit(0);
}
const {app}=require('electron');
const {isolated,until}=require('./isolated');
const [phase,root]=process.argv.slice(2);
const h=isolated({root,settings:{awareness:{enabled:false}}});
const name='notes.txt',body='Synthetic original';
const file=path.join(h.desktop,name);
const journal=path.join(h.profile,'history-real.json');
const batch=()=>JSON.parse(fs.readFileSync(journal,'utf8')).batches.at(-1);
const write=(f,s)=>fs.writeFileSync(f,s,{flag:'wx'});
const read=f=>fs.readFileSync(f,'utf8');
async function panel(){
  h.scatter();
  await h.start();
  const pet=await h.windowFor('pet');
  await pet.js('window.api.send("pet:click")');
  const p=await h.windowFor('panel');
  return {p,pet};
}
async function archive(p,n) {
  await until(()=>p.js('document.querySelectorAll("[data-file]:checked").length==='+n),'confirmed preview '+n);
  await p.click('#runBtn');
  await p.click('#moveYes');
}
async function checkSingleInstance(){
  const before=h.tree(),record=read(journal);
  let delivered=false;
  app.once('second-instance',(_event,args)=>{
    delivered=args.includes('contender') && args.includes(root);
  });
  // The process receiving second-instance must keep pumping Electron events.
  const other=spawn(process.execPath,[__filename,'contender',root,...process.argv.slice(4)],{
    windowsHide:true,stdio:'inherit',timeout:40000
  });
  const result=await new Promise((resolve,reject)=>{
    other.once('error',reject);
    other.once('exit',resolve);
  });
  assert.equal(result,0,'The second process should exit at the single-instance gate');
  await until(()=>delivered,'primary received the second-instance event',15000);
  assert.equal(read(journal),record);
  assert.deepEqual(h.tree(),before);
  console.log('PASS second Electron process yielded to the original instance during a pending write');
}
async function contend(){
  await h.start();
  throw Error('A second instance opened the same profile during a write');
}
async function interrupt(){
  write(file,body);
  const {realFs}=require(path.join(h.base,'../core/fsops'));
  const {Journal}=require(path.join(h.base,'../core/journal'));
  const save=Journal.prototype.save;
  realFs.rename=async()=>{throw Object.assign(Error('simulated volume boundary'),{code:'EXDEV'});};
  Journal.prototype.save=async function(...args) {
    await save.apply(this,args);
    const item=this.batches().at(-1)?.items.at(-1);
    if (item?.intent?.phase!=='verified')return;
    assert.equal(this.file,journal);
    assert.equal(read(file),body);
    assert.equal(read(item.dest),body);
    assert.equal(batch().items[0].intent.phase,'verified');
    await checkSingleInstance();
    app.exit(73);
    await new Promise(()=>{}); // never resume the copy after requesting exit
  };
  const {p}=await panel();
  await archive(p,1);
  await until(()=>false,'copy interruption',15000);
}
async function recover(){
  const original=batch().items[0];
  assert.equal(original.status,'moving');
  assert.equal(original.src,file);
  assert.ok(original.dest.startsWith(h.desktop+path.sep));
  const {p,pet}=await panel();
  const latest=async()=>(await p.snapshot()).workspaces.real.latest;
  await p.click('[data-tab=history]');
  await p.visible('[data-act=recheck]');
  assert.equal(batch().items[0].review.kind,'duplicate');
  assert.equal((await latest()).count,0);
  assert.match(await p.js('document.querySelector(".batch").innerText'),/重复副本/);
  await p.click('[data-act=recheck]');
  await until(()=>batch().items[0].checks.length===2,'both copies still under review');
  assert.equal(read(file),body);
  assert.equal(read(original.dest),body);
  // The user takes a verified duplicate out of the way. Recheck is read-only.
  const saved=path.join(root,'verified-duplicate.txt');
  fs.renameSync(original.dest,saved);
  await until(()=>p.js('!!document.querySelector("[data-act=recheck]:enabled")'),'review enabled');
  await p.click('[data-act=recheck]');
  await until(()=>p.js('!document.querySelector("[data-act=recheck]")'),'review resolved');
  assert.equal(batch().items[0].status,'failed');
  assert.equal(read(file),body);
  assert.equal(read(saved),body);
  console.log('PASS process exit after copy, duplicate review after restart and manual resolution');

  write(path.join(h.desktop,'meeting.md'),'Synthetic report');
  write(path.join(h.desktop,'records.csv'),'one,two');
  const before=h.tree();
  await p.click('[data-tab=home]');
  await p.visible('#fileRows');
  await p.click('[data-home=reload]');
  await archive(p,3);
  await p.visible('#resultStats');
  assert.equal((await latest()).count,3);
  assert.equal(fs.existsSync(file),false);
  write(file,'New external file');
  await p.click('#restoreBtn');
  await p.click('#restoreYes');
  await until(()=>p.js('!document.getElementById("restoreDialog").open'),'restore conflict');
  const partial=await latest();
  assert.equal(partial.undo.restored,2);
  assert.equal(partial.undo.skipped,1);
  assert.equal(read(file),'New external file');
  assert.equal(await pet.js('document.getElementById("stage").dataset.behavior'),'PARTIAL_SUCCESS');
  await p.click('[data-tab=home]');
  await p.visible('[data-home=restore]');
  assert.match(await p.js('document.querySelector(".recent-summary").innerText'),/1 项未恢复/);
  const collision=path.join(root,'new-file.txt');
  fs.renameSync(file,collision);
  await p.click('[data-home=restore]');
  await p.click('#restoreYes');
  await until(()=>p.js('!document.getElementById("restoreDialog").open'),'retry checked');
  const complete=await latest();
  assert.equal(complete.undo.restored,3);
  assert.equal(complete.undo.skipped,0);
  await p.click('[data-tab=home]');
  await p.visible('.recent-summary');
  assert.match(await p.js('document.querySelector(".recent-summary").innerText'),/已恢复 3 个文件/);
  assert.equal(read(collision),'New external file');
  assert.deepEqual(h.tree(),before);
  assert.equal(batch().items.filter(i=>i.undoFailures?.length).length,1);
  assert.deepEqual(h.errors,[]);
  console.log('PASS name conflict protected, home shows one unresolved item, retry returns 3/3 original paths and bytes');
}
const watchdog=setTimeout(()=>app.exit(2),130000);
const exercise={interrupt,recover,contender:contend}[phase];
exercise().then(()=>{clearTimeout(watchdog);app.quit();},e=>{console.error(e,h.errors);app.exit(1);});
