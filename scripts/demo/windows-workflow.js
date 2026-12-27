'use strict';
// Shared UI and file checks only. Native recording is guarded and started
// separately in windows-live-driver.js. This module has no screen access.
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const assert=require('node:assert/strict');
const {inputs}=require('./fixtures');
const {coords,until,delay}=require('../isolated');
const {iconId}=require('../../src/core/layout');
const {guard,inventory,verifySource,placements}=require('./windows-safety');

function currentRoute(views,undo,mode) {
  const count=undo?2:1;
  if(views.length<count)return;
  assert.equal(views.length,count,'One visual journey per operation');
  const actual=views[count-1];
  assert.equal(actual.mode,mode);
  assert.equal(actual.undo,undo);
  return actual;
}

async function exercise({desktop,dir,before,pet,views,events,evidence,get,position,bin,
  forWindow,mode,begin,end,hold=1}){
  assert.equal(require('electron').app.getPath('desktop').toLowerCase(),desktop.toLowerCase());
  if(mode==='REAL_DESKTOP_ANIMATION'){
    assert.equal(guard(),desktop);
    assert.equal(hold,1);
  }else{
    assert.equal(mode,'SIMULATED_DESKTOP_ANIMATION');
    assert.equal(path.dirname(dir),os.tmpdir());
    assert.match(path.basename(dir),/^TidyIsolated-[a-zA-Z0-9]+$/);
    assert.equal(path.join(dir,'模拟桌面'),desktop);
    assert.equal(fs.realpathSync(desktop).toLowerCase(),desktop.toLowerCase());
  }
  verifySource(before);
  assert.deepEqual(inventory(desktop),before);
  const pause=ms=>delay(ms*hold);
  async function proofOfMotion(pet,undo){
    const w=await forWindow('trip');
    assert.ok(!w.win.isFocusable()&&!w.win.isAlwaysOnTop());
    // A loaded window has not yet acknowledged the route. Ignore the
    // previous forward journey until the renderer accepts the undo.
    const actual=await until(()=>currentRoute(views,undo,mode),'trip initialization',4500);
    const actions=new Set();
    const expiry=Date.now()+14500;
    while(!w.win.isDestroyed()&&Date.now()<expiry){
      const state=await w.js('({...document.querySelector("#layer").dataset})').catch(()=>null);
      if(!state)break;
      if(state.frames>0)actions.add(state.action+'-'+state.hold);
      await delay(28);
    }
    await until(async()=>!(await pet.snapshot()).traveling,'route completed',4000);
    assert.ok(actions.has('CARRYING-file')&&actions.has('CARRYING-cart')&&actions.has('DELIVERED-'));
    evidence.routes.push({mode:actual.mode,undo,count:actual.completed,actions:[...actions]});
  }
  const view=await until(async()=>{
    const v=await get();
    return Object.keys(before).filter(n=>!n.includes(path.sep)).every(n=>
      v.icons.some(i=>i.id===iconId(path.join(desktop,n))))&&v;
  },'Explorer initial refresh',20000);
  assert.ok(view.icons.some(i=>i.id===bin),'Enable Recycle Bin in the lab');
  const moves=placements(desktop,view);
  await position(view,moves);
  const scattered=await until(async()=>{
    const v=await get();
    return moves.every(p=>v.icons.some(i=>i.id===p.id&&p.x===i.x&&p.y===i.y))&&v;
  },'Explorer icon placement',14000);
  evidence.before=coords(scattered);
  fs.writeFileSync(path.join(dir,'before-icons.json'),JSON.stringify(evidence.before));
  await begin();
  // Short editorial holds for readability. Business steps wait for controls.
  await pause(1900);
  await pet.invoke('panel:open',{tab:'desktop'});
  const p=await forWindow('panel');
  await p.visible('#fileRows');await pause(1200);
  await p.click('[data-archive-mode=topics]');await p.visible('#newTopic');
  const groups=await p.js('document.querySelectorAll("[data-whole]").length');
  assert.ok(groups>=4);
  for(let i=0;i<groups;i++){
    const sel='[data-whole="'+i+'"]';
    await p.js('document.querySelector('+JSON.stringify(sel)+').scrollIntoView({block:"nearest"})');
    await p.click(sel);await pause(270);
  }
  await p.click('.topic-other summary');
  await p.js('document.querySelector(".topic-other").scrollIntoView({block:"end"})');
  await pause(1200);
  const count=await p.js('document.querySelectorAll("[data-member]:checked").length');
  assert.ok(count>20&&count<inputs.length);
  await p.click('#runBtn');
  await p.visible('#allowExisting');
  assert.ok(await p.js('document.querySelector("#moveYes").disabled'));
  assert.ok((await p.js('document.querySelector("#moveSummary").innerText')).includes('Resume (2).pdf'));
  await pause(1600);
  await p.js('document.querySelector("#allowExisting").scrollIntoView({block:"center"})');
  await p.click('#allowExisting');await pause(1100);
  assert.deepEqual(inventory(desktop),before);
  assert.deepEqual(coords(await get()),evidence.before);
  await p.click('#moveYes');p.win.hide();
  await p.visible('#resultStats');
  const batch=(await p.snapshot()).workspaces.real.latest;
  assert.equal(batch.count,count);assert.equal(batch.failures.length,0);
  let problem;
  // If the overlay isn't available, still complete and verify the undo.
  try{await proofOfMotion(pet,false);}catch(e){problem=e;}
  const archived=inventory(desktop);
  fs.writeFileSync(path.join(dir,'archived.json'),JSON.stringify(archived,null,2));
  await pause(2400);
  p.win.show();p.win.focus();await p.visible('#restoreBtn');await pause(1500);
  await p.click('#restoreBtn');await p.visible('#restoreDialog[open]');await pause(1300);
  await p.click('#restoreYes');p.win.hide();
  await until(()=>p.js('!document.querySelector("#restoreDialog").open'),'actual restore',65000);
  try{await proofOfMotion(pet,true);}catch(e){problem||=e;}
  await pause(1800);
  evidence.after=coords(await get());
  await end();
  if(problem)throw problem;
  const conflict=path.join('简历','Resume.pdf');
  assert.equal(archived[conflict],before[conflict]);
  assert.equal(archived[path.join('简历','Resume (2).pdf')],before['Resume.pdf']);
  assert.equal(archived['随手记.txt'],before['随手记.txt']);
  assert.deepEqual(inventory(desktop),before);
  assert.deepEqual(evidence.before,evidence.after);
  assert.equal(events.filter(e=>e.eventType==='FILE_MOVE_SUCCEEDED').length,count);
  assert.equal(events.filter(e=>e.eventType==='FILE_RESTORED').length,count);
  assert.equal(evidence.routes.length,2);
  assert.ok(evidence.routes.every(r=>r.mode===mode&&r.count===count));
}
module.exports={exercise,currentRoute};
