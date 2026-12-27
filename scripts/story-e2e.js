'use strict';
// One story spanning two Electron processes. Never import the app's live Shell.
const fs=require('node:fs');
const path=require('node:path');
const os=require('node:os');
const assert=require('node:assert/strict');
const {spawnSync}=require('node:child_process');
if (!process.versions.electron) {
  const temp=fs.mkdtempSync(path.join(os.tmpdir(),'TidyStory-'));
  const env={...process.env};
  delete env.ELECTRON_RUN_AS_NODE;
  for (const phase of ['create','restore']) {
    const run=spawnSync(require('electron'),[__filename,phase,temp,...process.argv.slice(2)],{env,stdio:'inherit',windowsHide:true,timeout:240000});
    if (run.error) throw run.error;
    if (run.status!==0) process.exit(run.status||1);
  }
  process.exit(0);
}
const {app,dialog}=require('electron');
const {isolated,delay,until,coords}=require('./isolated');
const [phase,root]=process.argv.slice(2);
const h=isolated({root,first:true,settings:{awareness:{enabled:true,threshold:5}}});
const {fake,desktop,tree,read,save}=h;
const destination=path.join(desktop,'求职资料');
const settings=()=>JSON.parse(fs.readFileSync(h.config,'utf8'));
const count=async(p,n)=>until(async()=>(await p.snapshot()).workspaces.real.pending.length===n &&
  await p.js('document.querySelectorAll(".pending").length==='+n),'pending '+n);
const ready=async(p,s)=>until(()=>p.js('!!document.querySelector('+JSON.stringify(s+':enabled')+')'),'ready '+s);
const visibleState=(pet,b)=>until(()=>pet.js('document.querySelector("#stage").dataset.behavior==='+JSON.stringify(b)),b);

async function create() {
  fs.mkdirSync(destination);
  for (const name of ['面试复盘.txt','会议纪要.txt','项目 Q432.txt','行程计划.md','摘要.csv','面试题.bin','面试反馈.bin']) {
    fs.writeFileSync(path.join(desktop,name),'Synthetic '+name+' 2026',{flag:'wx'});
  }
  fs.writeFileSync(path.join(destination,'面试复盘.txt'),'existing');
  save('tree',tree());
  const original=h.scatter();
  save('view',original);
  await h.start();
  const c=await h.windowFor('creator');
  await c.click('[data-mode=draw]');
  await c.visible('#draw');
  await c.stroke([[.17,.5],[.25,.18],[.39,.31],[.6,.31],[.75,.18],[.83,.5],[.7,.8],[.3,.8],[.17,.5]]);
  await c.stroke([[.37,.44],[.37,.52],[.37,.52]]);
  await c.stroke([[.63,.44],[.63,.52],[.63,.52]]);
  await c.stroke([[.42,.60],[.5,.68],[.58,.60],[.58,.60]]);
  await ready(c,'#go');
  await c.click('#go');
  const pet=await h.windowFor('pet');
  const first=await h.windowFor('panel');
  await first.visible('#fileRows');
  assert.equal(settings().pet.kind,'custom');
  assert.ok(await pet.js('document.querySelector("#pet").naturalWidth===400'));
  assert.equal(await pet.js('document.getElementById("stage").dataset.rig'),'HAND_DRAWN');
  first.win.close();
  await visibleState(pet,'CURIOUS');
  assert.match(await pet.js('document.getElementById("bubbleText").textContent'),/7 个散文件/);
  assert.deepEqual(tree(),read('tree'));
  assert.equal(fake.writes.length,0);
  await pet.click('#check');
  const p=await h.windowFor('panel');
  await p.visible('#fileRows');
  await p.click('[data-file]');
  assert.equal(await p.js('document.querySelector("[data-filter=kept] b").innerText'),'1');
  await p.click('[data-filter=kept]');
  await p.click('[data-file]');
  await p.click('[data-filter=move]');
  await p.input('#query','面试复盘');
  await p.click('[data-home=only]');
  await p.click('#retarget'); // cancelled dialog
  await until(()=>p.js('!document.querySelector("#view").inert'),'picker cancellation');
  assert.deepEqual(tree(),read('tree'));
  dialog.showOpenDialog=async()=>({canceled:false,filePaths:[destination]});
  await p.click('#retarget');
  await until(()=>p.js('document.querySelector("#fileRows").innerText.includes("面试复盘 (2)")'),'retarget plus rename');
  assert.deepEqual(tree(),read('tree'));
  assert.equal(fake.writes.length,0);
  await p.click('#allFiles');
  assert.equal(await p.js('document.querySelectorAll("[data-file]:checked").length'),5);
  await p.click('#runBtn');
  await p.visible('#moveDialog[open]');
  await p.click('#moveCancel');
  assert.deepEqual(tree(),read('tree'));
  await p.click('#runBtn');
  await p.click('#moveYes');
  await p.visible('#resultStats');
  await count(p,2);
  await visibleState(pet,'WAITING_CONFIRMATION');
  assert.ok(fs.existsSync(path.join(destination,'面试复盘 (2).txt')));
  assert.equal(fs.readFileSync(path.join(destination,'面试复盘.txt'),'utf8'),'existing');
  assert.equal((await p.snapshot()).preferences.rules.length,0);
  for (const n of [1,0]) {
    await p.click('.pending [data-act=pick]');
    await until(()=>p.js('document.querySelector(".pending").innerText.includes("求职资料")'),'picked');
    await p.click('.pending [data-act=ok]');
    await count(p,n);
  }
  await visibleState(pet,'SUCCESS');
  await p.visible('[data-habit=accept]');
  assert.ok((await p.snapshot()).preferences.offers[0].count>=2);
  await p.click('[data-habit=accept]');
  await until(async()=>(await p.snapshot()).preferences.rules.length===1,'consent');
  await p.click('#viewDetails');
  await p.visible('[data-act=undo]');
  await p.click('[data-tab=settings]');
  await p.visible('[data-habit=edit]');
  await p.click('[data-habit=dictionary]');
  await p.click('#addTopic');
  const row='#dictionaryRows .dict-item:last-child';
  await p.input(row+' input','花园日记');
  await p.input(row+' input:nth-child(2)','园艺日记, garden diary');
  await p.click('#learnSave');
  await until(()=>p.js('!document.querySelector("#learningDialog").open'),'dictionary saved');
  await p.click('[data-pet-option=idle]');
  await until(()=>settings().petOptions?.idle===false,'pet setting');
  await p.click('#awarenessEnabled');
  await until(()=>settings().awareness.enabled===false,'observer off');
  const after=await fake.read(desktop);
  save('after',after);
  assert.notDeepEqual(coords(original),coords(after));
  assert.equal((await p.snapshot()).workspaces.real.latest.count,7);
  assert.deepEqual(h.errors,[]);
  console.log('PASS drawing, fs.watch prompt, scan, search, hold, retarget, cancel, 5 moves + 2 manual, consent and details');
}
async function restore() {
  fake.current=read('after');
  await h.start();
  const pet=await h.windowFor('pet');
  await pet.visible('#pet');
  await pet.js('window.api.send("pet:click")');
  const p=await h.windowFor('panel');
  await p.visible('[data-home=restore]');
  const snap=await p.snapshot();
  assert.equal(snap.petOptions.idle,false);
  assert.equal(snap.preferences.rules.length,1);
  assert.equal(snap.awareness.enabled,false);
  assert.equal((await p.invoke('settings:dictionary',{workspace:'real'})).rows.at(-1).name,'花园日记');
  await p.click('[data-home=restore]');
  await p.click('#restoreYes');
  await until(async()=>!!(await p.snapshot()).workspaces.real.latest.undo,'restart recovery');
  await until(()=>p.js('!document.getElementById("restoreDialog").open'),'restore checked');
  assert.deepEqual(tree(),read('tree'));
  assert.deepEqual(coords(await fake.read(desktop)),coords(read('view')));
  assert.equal((await p.snapshot()).workspaces.real.latest.undo.restored,7);
  assert.deepEqual(h.errors,[]);
  console.log('PASS second launch, remembered preference and appearance, 7 paths + file bytes and all simulated coordinates restored');
  await p.visible('#fileRows');
  await p.click('#runBtn');
  await p.visible('#moveYes');
  fs.appendFileSync(path.join(desktop,'行程计划.md'),' changed outside the app');
  const edited=tree();
  await p.click('#moveYes');
  await p.visible('#resultStats.attention');
  await visibleState(pet,'PARTIAL_SUCCESS');
  const latest=(await p.snapshot()).workspaces.real.latest;
  assert.equal(latest.failures.length,1);
  assert.match(await p.js('document.querySelector("#resultStats").innerText'),/核对/);
  assert.ok(fs.existsSync(path.join(desktop,'行程计划.md')));
  assert.equal(await pet.js('document.getElementById("stage").dataset.celebrating'),'false');
  await p.click('#restoreBtn');
  await p.click('#restoreYes');
  await until(()=>p.js('!document.getElementById("restoreDialog").open'),'undo partial success');
  assert.deepEqual(tree(),edited);
  assert.deepEqual(h.errors,[]);
  console.log('PASS changed file blocked, partial status, no celebration, undo preserves external edits');
}
const watchdog=setTimeout(()=>app.exit(2),220000);
(phase==='create'?create():restore()).then(()=>{clearTimeout(watchdog);app.quit();}).catch(e=>{console.error(e,h.errors);app.exit(1);});
