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
    if (run.status!==0||!fs.existsSync(path.join(temp,phase+'.passed')))process.exit(run.status||1);
  }
  process.exit(0);
}
const {app,nativeImage,screen}=require('electron');
const {isolated,delay,until}=require('./isolated');
const {samples,bytes,digest,choose,processed,stats,gesture,capture}=require('./photo-driver');
const [phase,root]=process.argv.slice(2);
const packed=process.argv.includes('--packed');
const out=path.resolve(__dirname,'../dist/v0.9.0-checks',packed?'photo-packed':'photo-source');
app.commandLine.appendSwitch('force-color-profile','srgb');
app.commandLine.appendSwitch('force-device-scale-factor','1.25');
const h=isolated({root,first:true,animationTest:true});
const config=()=>JSON.parse(fs.readFileSync(h.config,'utf8'));
const hashAll=()=>Object.fromEntries(Object.keys(samples).map(k=>[k,digest(bytes(k))]));
let c,pet;
async function shot(n,driver=c){return capture(driver,out,n);}
async function create(){
 fs.mkdirSync(out,{recursive:true});
 for(const name of ['Offer.txt','Interview.md','Report.csv'])fs.writeFileSync(path.join(h.desktop,name),'Seed '+name,{flag:'wx'});
 h.save('before',h.tree());h.save('inputs',hashAll());h.scatter();
 await h.start();c=await h.windowFor('creator');
 await c.click('[data-mode=photo]');await shot('01-select');
 await choose(c,'collie');await c.visible('#stopPhoto');await c.click('#stopPhoto');
 await until(()=>c.js('document.querySelector("#photoProgress").hidden'),'cancel');
 await choose(c,'bad','drop',Buffer.from('fake.JPG'));
 await until(()=>c.js('!document.querySelector("#editorError").hidden && document.querySelector("#photoProgress").hidden'),'corrupt');
 await choose(c,'collie');await choose(c,'kitten','drop');
 const logs={};
 for(const [n,key] of ['kitten','collie','muddy','rufus','running','black-cat'].entries()){
  if(n)await choose(c,key,n===1?'paste':'select');
  await processed(c);
  const r=logs[key]=await stats(c);
  const area=r.width*r.height;
  assert.ok(r.clear>.03*area&&r.solid>.035*area&&r.soft>100,key+JSON.stringify(r));
  assert.ok(r.box.w>=r.width*.24&&r.box.h>=r.height*.35,key+' visible bounds');
  if(!n)assert.deepEqual([r.width,r.height],[1024,768],'newer kitten must win over portrait collie');
  await shot('02-'+key);
  if(key==='collie'){
   await c.click('[data-ptool=crop]');
   await gesture(c,[[.10,.08],[.83,.91]]);
   assert.equal(await c.js('document.querySelector("#pRetry").textContent'),'框内重试');
   await c.click('#pRetry');await processed(c);
   assert.notEqual((await stats(c)).sum,r.sum);
   await shot('02-retry-selection');
   await c.click('#pUndo');assert.equal((await stats(c)).sum,r.sum);
   await c.click('#pReset');
   assert.equal((await stats(c)).clear,0,'restore original');
   await c.click('#pUndo');assert.equal((await stats(c)).sum,r.sum);
  }
 }
 await c.click('[data-view=slider]');await c.input('#slideCompare','38');
 await c.click('[data-mat=ink]');await shot('03-compare');
 await c.click('[data-view=edit]');await c.input('#pZoom',145);
 await c.click('[data-ptool=move]');await gesture(c,[[.45,.4],[.45,.42],[.39,.48]]);
 await c.click('#pHome');await c.click('[data-mat=paper]');
 await c.click('[data-ptool=erase]');
 const prior=await stats(c);
 await gesture(c,[[.48,.45],[.5,.5],[.58,.6]]);
 const erased=await stats(c);assert.ok(erased.sum<prior.sum,'brush erased');
 await c.click('#pUndo');assert.equal((await stats(c)).sum,prior.sum);
 await c.click('#pRedo');assert.equal((await stats(c)).sum,erased.sum);
 await c.click('[data-ptool=restore]');await gesture(c,[[.48,.45],[.5,.5],[.58,.6]]);
 assert.ok((await stats(c)).sum>erased.sum);
 await shot('04-restore-brush');
 const png=await c.js('document.querySelector("#photo").toDataURL().split(",")[1]');
 await choose(c,'clear.png','paste',Buffer.from(png,'base64'));
 await processed(c,'transparent');logs.transparent=await stats(c);
 assert.ok(logs.transparent.clear>0&&logs.transparent.solid>0);
 await shot('05-alpha');
 await c.input('#petName','黑芝麻');await c.click('#go');
 pet=await h.windowFor('pet');c=await h.windowFor('panel');await c.visible('#fileRows');
 await c.click('#changePet');await c.visible('[data-pet=builtin]');
 await c.click('[data-mode=photo]');await choose(c,'kitten');await processed(c);
 await c.input('#petName','奶盖');await c.input('#petSize',84);await c.input('#startPlace','bl');
 await c.click('[data-s=working]');await c.input('#carryX',62);
 await delay(180);
 const prop=await c.js('JSON.parse(document.querySelector("#rolePreview").dataset.grip)');
 assert.ok(prop.x>191&&prop.x<279&&prop.y>204&&prop.y<305,'drawn prop is near requested anchor '+JSON.stringify(prop));
 await shot('06-name');await c.click('#go');
 await until(()=>config().companions[path.basename(config().pet.file)]?.name==='奶盖','named');
 const saved=config().pet.file;
 assert.notEqual(path.basename(saved),path.basename(Object.keys(samples)[0]));
 const bitmap=nativeImage.createFromPath(saved);
 assert.deepEqual(bitmap.getSize(),{width:400,height:400});
 const alpha=bitmap.toBitmap().filter((v,i)=>i%4===3);
 assert.ok(alpha.filter(v=>!v).length>20000&&alpha.filter(v=>v>220).length>12000);
 await until(()=>pet.js('document.querySelector("#pet").naturalWidth===400'),'active image');
 await shot('07-desktop',pet);
 const original=screen.getCursorScreenPoint;
 const bounds=pet.win.getBounds();
 let cursor={x:bounds.x+110,y:bounds.y+159};screen.getCursorScreenPoint=()=>cursor;
 await pet.js('window.api.send("pet:dragStart",{x:110,y:159})');
 await delay(70);cursor={x:cursor.x+65,y:cursor.y-18};
 await pet.js('window.api.send("pet:dragMove");window.api.send("pet:dragEnd",{cancelled:false})');
 await delay(200);screen.getCursorScreenPoint=original;
 const moved=pet.win.getBounds(),work=screen.getDisplayMatching(moved).workArea;
 assert.ok(moved.x>bounds.x+35&&moved.y>=work.y&&moved.y+moved.height<=work.y+work.height+2);
 await c.visible('#runBtn');
 if(!await c.js('document.querySelectorAll("[data-file]:checked").length'))await c.click('#allFiles');
 await c.click('#runBtn');await c.visible('#moveYes');await c.click('#moveYes');
 await c.visible('#resultStats');await shot('08-tidy');
 await until(()=>pet.js('document.querySelector("#stage").dataset.motion==="CARRYING"&&document.querySelector("#stage").dataset.travel==="FALLBACK_ANIMATION"'),'photo actually holds a file',9500);
 const pixels=await pet.js(`(()=>{
   const stage=document.querySelector('#stage'),canvas=document.querySelector('#actor');
   const data=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;
   let area=0,edge=0;
   for(let i=3;i<data.length;i+=4)if(data[i]>180){
     area++;const x=Math.floor(i/4)%canvas.width;
     if(x<2||x>=canvas.width-2)edge++;
   }
   return {area,edge,mode:stage.dataset.travel,rig:stage.dataset.rig,hold:stage.dataset.hold};
 })()`);
 assert.equal(pixels.rig,'PHOTO_CUTOUT');assert.equal(pixels.hold,'file');
 assert.equal(pixels.mode,'FALLBACK_ANIMATION');
 assert.ok(pixels.area>500&&pixels.edge<=5,'actual uncut actor and prop '+JSON.stringify(pixels));
 await shot('08-carry',pet);
 const latest=(await c.snapshot()).workspaces.real.latest;
 assert.equal(latest.count,3);
 h.save('state',{digest:digest(fs.readFileSync(saved)),name:path.basename(saved),position:moved,view:h.fake.current});
 fs.writeFileSync(path.join(out,'photos.json'),JSON.stringify(logs,null,2));
 assert.deepEqual(hashAll(),h.read('inputs'));assert.deepEqual(h.errors,[]);
 assert.equal(await pet.js('document.querySelector("#stage").dataset.travel'),'FALLBACK_ANIMATION','quit while carrying, recover on restart');
 console.log('PASS 6 CC photos + alpha PNG, name, placement, brush, drag, 3 actual file moves');
}
async function restore(){
 const state=h.read('state');h.fake.current=state.view;
 await h.start();pet=await h.windowFor('pet');await pet.visible('#pet');
 const active=await pet.invoke('pet:get');
 assert.equal(active.name,'奶盖');assert.equal(active.size,84);assert.equal(active.anchor.x,.62);
 assert.equal(digest(fs.readFileSync(config().pet.file)),state.digest);
 assert.equal(path.basename(config().pet.file),state.name);
 await pet.invoke('panel:open',{tab:'home'});c=await h.windowFor('panel');await c.visible('[data-home=restore]');
 await c.click('#changePet');await c.visible('[data-pet=builtin]');
 const saved=await c.invoke('pet:choices');
 assert.equal(saved.entries.length,3);
 assert.equal(saved.entries.find(e=>e.name==='奶盖').size,84);
 await shot('09-reopened');
 const old=saved.entries.find(e=>e.name==='黑芝麻');
 assert.equal((await c.invoke('creator:remove',{id:saved.current,confirmed:true})).ok,false);
 assert.equal((await c.invoke('creator:remove',{id:'../inaccessible.png',confirmed:true})).ok,false);
 await c.click('[data-pet="'+old.id+'"]');await c.click('#removePet');await c.click('#cancelRemove');
 assert.equal((await c.invoke('pet:choices')).entries.length,3);
 await c.click('#removePet');await c.click('#confirmRemove');
 await until(async()=>(await c.invoke('pet:choices')).entries.length===2,'removed saved test image');
 await c.click('#cancelEditor');await c.click('[data-home=restore]');await c.click('#restoreYes');
 await until(()=>c.js('!document.querySelector("#restoreDialog").open'),'restored');
 assert.deepEqual(h.tree(),h.read('before'));
 assert.deepEqual(hashAll(),h.read('inputs'));
 await shot('10-restored');
 assert.deepEqual(h.errors,[]);
 console.log('PASS restarted with the same 400x400 PNG, alpha, name, size, carry point, selected deletion, undo');
}
(phase==='create'?create():restore()).then(()=>{fs.writeFileSync(path.join(root,phase+'.passed'),'ok',{flag:'wx'});app.quit();},async e=>{
 console.error(e);try{if(c)await shot('failure-'+phase);console.error('harness',h.errors);}catch{}
 try{if(c)await c.invoke('creator:release');}catch{}
 process.exitCode=1;app.quit();setTimeout(()=>process.exit(1),2000);
});
