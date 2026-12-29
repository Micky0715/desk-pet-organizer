'use strict';
// Real Electron windows, hidden from the personal desktop. This is not evidence
// of native Windows composition. That is checked separately in the guest.
const {app,BrowserWindow,screen,ipcMain,nativeTheme}=require('electron');
const fs=require('node:fs');
const path=require('node:path');
const os=require('node:os');
const assert=require('node:assert/strict');
const {FakeDesktop,view}=require('../test/helpers/desktop');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'TidyJump-'));
const desktop=path.join(root,'Desktop'),profile=path.join(root,'profile');
for(const [key,value] of [['desktop',desktop],['userData',profile]]){
  fs.mkdirSync(value);app.setPath(key,value);
}
const base=path.resolve(__dirname,process.argv.includes('--packed')?require('./packed-path')+'/src/main':'../src/main');
const fake=new FakeDesktop(desktop,view([]));
require(path.join(base,'desktop-shell')).DesktopShell=class{constructor(){return fake;}};
const config=()=>JSON.parse(fs.readFileSync(path.join(profile,'settings.json')));
const errors=[],steps=[],reports=[];
let settledAt,visibleAt;
let panel,pet,overlay,created=0;
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function until(test,what,timeout=15000){
  const end=Date.now()+timeout;
  while(Date.now()<end){
    const value=await test();
    if(value)return value;
    await delay(30);
  }
  throw Error('Timeout: '+what);
}
const js=src=>panel.webContents.executeJavaScript(src);
const element=selector=>'document.querySelector('+JSON.stringify(selector)+')';
const ready=selector=>until(()=>js('!!'+element(selector)+'?.getClientRects().length'),selector);
async function click(selector){
  await ready(selector);
  await js('(()=>{const el='+element(selector)+';if(el.disabled)throw Error("disabled "+el.id);el.click();return true;})()');
}
const inAir=()=>until(()=>js('document.querySelector(".pet-editor")?.dataset.jump==="air"'),'airborne');
const invoke=(name,arg)=>js('window.api.invoke('+JSON.stringify(name)+','+JSON.stringify(arg)+')');
const image=()=>js('document.getElementById("draw").toDataURL()');
const petStage=()=>pet.webContents.executeJavaScript('({...document.getElementById("stage").dataset})');
const live=w=>w&&!w.isDestroyed();
async function ink(points){
  const r=await js('document.getElementById("draw").getBoundingClientRect().toJSON()');
  for(const [i,[u,v]] of points.entries()){
    const last=i===points.length-1;
    panel.webContents.sendInputEvent({type:i===0?'mouseDown':last?'mouseUp':'mouseMove',
      modifiers:last?[]:['leftButtonDown'],button:'left',clickCount:1,
      x:Math.round(r.x+u*r.width),y:Math.round(r.y+v*r.height)});
    await delay(20);
  }
  await delay(100);
}

app.on('browser-window-created',(_e,w)=>{
  w.setBackgroundThrottling(false);
  w.show=w.showInactive=w.focus=()=>{};
  w.webContents.on('console-message',e=>{if(e.level==='error')errors.push(e.message);});
  w.webContents.on('did-finish-load',()=>{
    const url=w.webContents.getURL();
    if(/renderer\/(creator|panel)\//.test(url))panel=w;
    if(url.includes('/renderer/pet/'))pet=w;
    if(url.includes('/renderer/birth/')){overlay=w;created++;}
  });
});
ipcMain.on('birth:reply',(_e,r)=>{
  steps.push(r.step);
  if(r.step==='jump'){reports.push(r.value);settledAt=performance.now();}
  if(r.step==='arrived')visibleAt=performance.now();
});
process.argv.push('--draw-metrics');
require(path.join(base,'main'));

async function run(){
  await app.whenReady();
  await until(()=>live(panel),'creator',60000);
  // Test both reduced and full motion paths on CI hosts with animations off.
  if(nativeTheme.prefersReducedMotion){
    Object.defineProperty(nativeTheme,'prefersReducedMotion',{get(){return false;}});
    await panel.webContents.reload();
    await delay(850);
  }
  await click('[data-mode=draw]');
  assert.equal(await js('document.getElementById("go").disabled'),true);
  assert.equal(await js('document.getElementById("saveDrawing").disabled'),true);
  assert.equal(await js('document.getElementById("go").innerText.trim()'),'让它活过来');
  await ink([[.23,.21],[.23,.21]]);
  await click('#saveDrawing');
  await until(()=>js('document.getElementById("saveDrawing").textContent.includes("已保存")'),'save only');
  assert.equal(config().onboarded,false);
  assert.equal(config().pet.kind,'builtin');
  const first=await image();
  await click('#go');
  await inAir();
  assert.ok(live(overlay)&&live(pet));
  assert.equal(overlay.isFocusable(),false);
  assert.equal(await overlay.webContents.executeJavaScript('typeof window.api'),'undefined');
  const onGlass = await overlay.webContents.executeJavaScript(`(()=>{
    const canvas=document.getElementById('ink');
    const r=canvas.getBoundingClientRect();
    return {visible:getComputedStyle(canvas).visibility==='visible',
      onDisplay:r.right>0&&r.left<innerWidth&&r.bottom>0&&r.top<innerHeight,
      painted:canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height)
        .data.some((value,i)=>i%4===3&&value>16)};
  })()`);
  assert.deepEqual(onGlass,{visible:true,onDisplay:true,painted:true});
  assert.equal(await js('getComputedStyle(document.querySelector("#draw")).visibility'),'hidden');
  assert.equal(await image(),first);
  assert.equal(config().onboarded,false);
  await click('#stopJump');
  await until(()=>js('!document.getElementById("go").disabled'),'cancelled');
  assert.equal(live(overlay)||live(pet),false);
  assert.equal(await image(),first);
  assert.equal(await js('getComputedStyle(document.querySelector("#draw")).visibility'),'visible');
  console.log('PASS empty disabled, single point saved, first-run cancel removes both transparent surfaces and returns the exact canvas');

  await click('#clear');
  await ink([[.16,.27],[.72,.18],[.85,.74],[.37,.76],[.16,.27],[.16,.27]]);
  await click('[data-tool=fill]');
  await click('[data-c="#f4b860"]');
  await ink([[.48,.47],[.48,.47]]);
  const art=await image();
  steps.length=0;
  await js('document.querySelector("#go").click();document.querySelector("#go").click();true');
  await inAir();
  const previous=await invoke('pet:save',{kind:'builtin'});
  assert.equal(previous.ok,false);
  assert.equal((await invoke('organize:start',{workspace:'real'})).ok,false);
  assert.equal((await invoke('history:undo',{})).ok,false);
  assert.equal(await image(),art);
  await until(()=>reports.length,'complete clock');
  await until(()=>!live(overlay)&&config().onboarded,'commit');
  await until(()=>panel.webContents.getURL().includes('/renderer/panel/')&&!panel.webContents.isLoading(),'panel');
  await ready('#changePet');
  assert.deepEqual(steps.slice(steps.indexOf('present')),['present','yield','jump','arrived']);
  assert.equal(created,2);
  assert.equal(reports.length,1);
  assert.ok(reports[0].ms>=1980&&reports[0].frames>1);
  assert.ok(visibleAt-settledAt>=80,'keep the final flight pose until the pet can be composited');
  await until(async()=>(await petStage()).rig==='HAND_DRAWN'&&!(await petStage()).arriving,'released');
  const current=config().pet.file;
  assert.match(path.basename(current),/^pet-draw-/);
  const oldBounds=pet.getBounds();
  assert.ok(Math.abs(oldBounds.x-config().petPos.x)<=2&&Math.abs(oldBounds.y-config().petPos.y)<=2);
  assert.equal(BrowserWindow.getAllWindows().filter(w=>w.webContents.getURL().includes('/renderer/pet/')).length,1);
  await until(()=>fs.existsSync(path.join(profile,'draw-metrics.jsonl')),'opt-in frame report');
  console.log('PASS ordered transfer, double click ignored, files and avatar locked during flight, one interactive window at the stored point');

  await click('#changePet');
  await ready('#editDrawing');
  // Keep the primary gallery action reachable after many creations even
  // when a short window cannot show all the previous thumbnails at once.
  assert.equal(await js(`(()=>{
    const grid=document.getElementById('petChoices');
    const extra=Array.from({length:28},()=>grid.firstElementChild.cloneNode(true));
    grid.append(...extra);
    const shelf=grid.parentElement,button=document.getElementById('editDrawing');
    const a=button.getBoundingClientRect();
    const visible=shelf.scrollHeight>shelf.clientHeight&&shelf.clientHeight>40&&
      document.elementFromPoint(a.x+a.width/2,a.y+a.height/2)===button;
    extra.forEach(e=>e.remove());
    return visible;
  })()`),true);
  await click('#editDrawing');
  await ready('#draw');
  await until(()=>image().then(s=>s===art),'same pixels after re-edit');
  await click('[data-tool=fill]');
  await click('[data-c="#6aa6d8"]');
  await ink([[.48,.47],[.48,.47]]);
  assert.notEqual(await image(),art);
  await click('#undo');
  assert.equal(await image(),art);
  await click('#redo');
  const changed=await image();
  assert.notEqual(changed,art);
  console.log('PASS ink + fill reopen at original coordinates, undo and redo after re-edit');

  // Simulate failed resource preparation before the first visible frame.
  // The previous actor must remain usable, with the same unsaved pixels.
  let rejected=false;
  app.once('browser-window-created',(_e,w)=>{
    const load=w.loadFile.bind(w);
    w.loadFile=(file,...args)=>{
      if(path.basename(path.dirname(file))!=='birth')return load(file,...args);
      rejected=true;return Promise.reject(Error('asset unavailable'));
    };
  });
  await click('#go');
  await until(()=>rejected,'injected resource failure');
  await until(()=>js('!document.getElementById("go").disabled'),'retry enabled');
  assert.equal(await image(),changed);
  assert.equal(config().pet.file,current);
  assert.deepEqual(pet.getBounds(),oldBounds);
  assert.equal(BrowserWindow.getAllWindows().length,2);
  assert.equal(ipcMain.listenerCount('birth:reply'),1);
  console.log('PASS launch resource failure keeps both drawing and existing companion');

  for(const which of ['escape','move','display','renderer','blur']){
    await click('#go');await inAir();
    assert.ok(live(overlay));
    if(which==='escape')panel.webContents.sendInputEvent({type:'keyDown',keyCode:'Escape'});
    if(which==='move'){
      const r=panel.getBounds();
      panel.setBounds({...r,x:r.x+18});
    }
    if(which==='display')screen.emit('display-metrics-changed',{},screen.getPrimaryDisplay(),['scaleFactor']);
    if(which==='renderer')overlay.destroy();
    if(which==='blur')panel.emit('blur');
    await until(()=>!live(overlay),'dispose '+which,4000);
    await until(()=>js('!document.getElementById("go").disabled'),'input restored');
    assert.equal(await image(),changed);
    assert.equal(config().pet.file,current);
    assert.deepEqual(pet.getBounds(),oldBounds);
    assert.equal(ipcMain.listenerCount('birth:reply'),1);
  }
  console.log('PASS Escape, panel move, display change, overlay loss and focus change roll back to previous pet');
  const count=created;
  await invoke('settings:pet',{reduced:true});
  await click('#go');
  await until(()=>config().pet.file!==current,'motion disabled');
  assert.equal(created,count);
  assert.equal(config().drawMotion,true);
  assert.deepEqual(pet.getBounds(),oldBounds);
  assert.deepEqual(fs.readdirSync(desktop),[]);
  assert.equal(fake.writes.length,0);
  assert.deepEqual(errors,[]);
  console.log('PASS reduced motion applies artwork directly, no desktop writes or leaked listeners');

  const last=config().pet.file;
  await ready('#changePet');
  await invoke('settings:pet',{reduced:false});
  await click('#changePet');
  await click('#editDrawing');
  await ready('#draw');
  await until(()=>js('!document.getElementById("go").disabled'),'re-opened');
  await ink([[.32,.86],[.68,.87]]);
  await click('#go');await inAir();
  app.once('before-quit',()=>{
    assert.equal(live(overlay),false);
    assert.equal(ipcMain.listenerCount('birth:reply'),1);
    assert.equal(config().pet.file,last);
    assert.equal(fake.writes.length,0);
    console.log('PASS quitting in midair discards the temporary scene and keeps the previous active drawing');
  });
}
const timeout=setTimeout(()=>app.exit(2),170000);
run().then(()=>{clearTimeout(timeout);app.quit();}).catch(async err=>{
  console.error(err,steps,errors);
  if(live(panel))console.error(await js('document.querySelector("#editorError")?.textContent').catch(()=>null));
  app.exit(1);
});
