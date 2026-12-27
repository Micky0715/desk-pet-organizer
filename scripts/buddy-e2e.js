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
    const run=spawnSync(require('electron'),[__filename,phase,temp,...process.argv.slice(2)],{env,stdio:'inherit',windowsHide:true,timeout:350000});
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
const out=path.resolve(__dirname,'../dist/v0.8.0-checks',packed?'buddy-packed':'buddy-source');
app.commandLine.appendSwitch('force-color-profile','srgb');
app.commandLine.appendSwitch('force-device-scale-factor','1.25');
const h=isolated({root,first:true,animationTest:true});
const config=()=>JSON.parse(fs.readFileSync(h.config,'utf8'));
const hashAll=()=>Object.fromEntries(Object.keys(samples).map(k=>[k,digest(bytes(k))]));
let c,pet;
async function shot(n,driver=c){return capture(driver,out,n);}
const val=selector=>c.js('document.querySelector('+JSON.stringify(selector)+').value');
const visible=selector=>c.js('!!document.querySelector('+JSON.stringify(selector)+')?.getClientRects()?.length');
const image=()=>c.js('document.querySelector("#previewImg").src.split(",")[1]');
const pngHash=async()=>digest(Buffer.from(await image(),'base64'));
async function ready(label){
 await until(()=>c.js(`(()=>{
   const $=id=>document.getElementById(id);
   if(!$('headCanvas')||!$('editorError').hidden&&$('photoProgress').hidden)return false;
   return $('photoProgress').hidden&&$('headCanvas').offsetWidth&&!$('go').disabled&&
     $('rolePreview').dataset.source==='buddy'&&$('previewImg').naturalWidth===400;
 })()`),label,64000);
 await c.js('document.getElementById("previewImg").decode().then(()=>true)');
}
async function action(value){
 await c.input('#actionPreview',value,'change');
 await delay(130);
 const state=await c.js(`(()=>{
   const canvas=document.getElementById('rolePreview'),g=canvas.getContext('2d');
   const data=g.getImageData(0,0,400,400).data;let area=0,edge=0;
   for(let i=3;i<data.length;i+=4)if(data[i]>100){
     area++;const x=(i>>2)%400,y=Math.floor(i/1600);
     if(x<2||x>397||y<2||y>397)edge++;
   }
   return {name:canvas.dataset.action,grip:canvas.dataset.grip,area,edge};
 })()`);
 assert.equal(state.name,value);
 assert.ok(state.area>5500&&state.edge===0,'visible '+JSON.stringify(state));
 assert.equal(!!state.grip,['CARRYING','CART','PICKING_UP','DROPPING'].includes(value));
}
async function create(){
 fs.mkdirSync(out,{recursive:true});
 for(const name of ['Offer.txt','Interview.md','Report.csv'])fs.writeFileSync(path.join(h.desktop,name),'Seed '+name,{flag:'wx'});
 h.save('before',h.tree());h.save('inputs',hashAll());h.scatter();
 await h.start();c=await h.windowFor('creator');
 await c.visible('#tryKitten');await shot('00-welcome');
 assert.equal(await c.js('document.getElementById("startupEditor").dataset.mode'),'buddy');
 await c.click('#tryKitten');
 await ready('initial automatic suggestion');
 await shot('01-first-auto');
 console.log('Example loaded',await val('#bodyType'),await val('#bodyTone'),await c.js('document.getElementById("headTag").textContent'));
 assert.equal(await val('#headRatio'),'70');
 assert.match(await c.js('document.getElementById("headTag").textContent'),/微调/);
 const petStats={};
 for(const name of ['collie','black-cat','running','muddy','rufus','kitten']){
   await choose(c,name,name==='collie'?'drop':name==='running'?'paste':'select');
   await ready('local portrait '+name);
   const info=await stats(c);
   petStats[name]={...info,body:await val('#bodyType'),tone:await val('#bodyTone'),hint:await c.js('document.getElementById("headTag").textContent')};
   assert.equal(info.engine,'u2netp');assert.ok(info.clear>1000&&info.solid>1000);
   await shot('02-auto-'+name);
 }
 fs.writeFileSync(path.join(out,'portraits.json'),JSON.stringify(petStats,null,2));
 console.log('6 real inputs via file, paste and drop');
 const orig=await pngHash(),initial=(await stats(c)).sum;
 // Exercise the safe-preview path without relying on a particular model error.
 await c.click('[data-htool=erase]');
 await c.input('#headBrush',95);
 for(const v of [.405,.565])await gesture(c,[[.28,v],[.72,v]],'#headCanvas');
 assert.ok(await visible('#faceNotice'));
 assert.equal(await c.js('document.getElementById("go").disabled'),true);
 await shot('02-face-check');
 await c.click('#repairFace');await ready('restored centre');
 assert.equal(await visible('#faceNotice'),false);
 const repaired=await pngHash();
 await c.click('#headUndo');assert.ok(await visible('#showCut'));
 await c.click('#showCut');await ready('explicit preview');
 assert.notEqual(await pngHash(),repaired);
 await c.click('#headRedo');assert.equal(await pngHash(),repaired);
 await c.click('#headUndo');await c.click('[data-htool=restore]');
 await c.click('#repairBrush');assert.equal(await pngHash(),repaired);
 await c.click('#headUndo');await c.click('#headUndo');await c.click('#headUndo');
 assert.equal(await pngHash(),orig);
 assert.equal((await stats(c)).sum,initial);
 await c.input('#headBrush',20);await c.click('[data-htool=frame]');
 console.log('PASS missing face review, opt-in repair, original preview, undo and unchanged sticker');
 await c.click('#newFrame');
 await gesture(c,[[.55,.003],[.68,.24],[.858,.46]],'#headCanvas');
 const manually=await pngHash();assert.notEqual(orig,manually);
 await c.click('#headUndo');assert.equal(await pngHash(),orig);
 await c.click('#headRedo');assert.equal(await pngHash(),manually);
 await c.input('#bodyType','cat','change');
 const cat=await pngHash();
 await gesture(c,[[.70,.20],[.71,.19],[.74,.18]],'#headCanvas');assert.notEqual(await pngHash(),cat);
 await c.click('#headUndo');assert.equal(await pngHash(),cat);
 await c.input('#headZoom',128);assert.notEqual(await pngHash(),cat);
 await c.click('#headUndo');assert.equal(await pngHash(),cat);
 await c.input('#headRotation',-6);assert.notEqual(await pngHash(),cat);
 const rotated=await pngHash();
 await c.click('[data-htool=erase]');
 await gesture(c,[[.37,.48],[.5,.52],[.66,.58]],'#headCanvas');
 const erased=await pngHash();assert.notEqual(erased,rotated);
 await c.click('[data-htool=restore]');
 await gesture(c,[[.37,.48],[.5,.52],[.66,.58]],'#headCanvas');assert.notEqual(await pngHash(),erased);
 await c.click('#headUndo');assert.equal(await pngHash(),erased);
 await c.click('#headUndo');assert.equal(await pngHash(),rotated);
 await c.click('[data-htool=eyes]');
 await gesture(c,[[.467,.538],[.467,.538]],'#headCanvas');
 await gesture(c,[[.754,.505],[.754,.505]],'#headCanvas');
 assert.equal(await c.js('document.getElementById("expressions").disabled'),false);
 assert.equal(await c.js('document.getElementById("expressions").checked'),false);
 await c.click('#expressions');await action('WAVE');await shot('03-eyes');
 assert.equal(await pngHash(),rotated,'expressions must not change the face PNG');
 await c.click('#expressions');await c.click('#expressions');
 await c.click('[data-htool=frame]');
 for(const body of ['other','dog','cat'])await c.input('#bodyType',body,'change');
 for(const ratio of [65,75,70])await c.input('#headRatio',ratio,'change');
 for(const neck of ['none','bow','collar','scarf'])await c.click('[data-neck='+neck+']');
 const tone=await val('#bodyTone');await c.input('#bodyTone','#654321');assert.equal(await val('#bodyTone'),'#654321');
 await c.click('#autoTone');assert.equal(await val('#bodyTone'),tone);
 await c.click('#backpack');await c.input('#petName','小橘');await c.input('#petSize',94);
 for(const key of ['IDLE','WALKING','RUNNING','WAVE','PICKING_UP','CARRYING','CART','DROPPING','TIRED','CELEBRATING','DRAGGING','SLEEPING']){
   await action(key);
 }
 await action('CARRYING');await shot('04-carry');
 const size=c.win.getContentSize();
 for(const [width,height] of [[760,520],[680,408]]){
   c.win.setMinimumSize(620,370);c.win.setContentSize(width,height);await delay(180);
   await shot('05-'+width);
   const flow=await c.js(`(()=>{
     const a=document.getElementById('buddyArea'),b=document.getElementById('headCanvas').getBoundingClientRect();
     return [a.offsetWidth,a.scrollWidth,b.height,document.getElementById('go').getBoundingClientRect().bottom,window.innerHeight];
   })()`);
   assert.ok(flow[1]<=flow[0]+1&&flow[2]>54&&flow[3]<=flow[4]+1,'small editor '+flow.join(','));
 }
 c.win.setContentSize(...size);await delay(180);
 await c.click('.tabs [data-mode=photo]');await processed(c);
 assert.equal(await val('#petName'),'小橘');assert.equal((await stats(c)).sum,initial);
 await c.click('[data-ptool=erase]');await gesture(c,[[.68,.21],[.7,.25],[.74,.33]]);
 assert.ok((await stats(c)).sum<initial);
 await c.click('#pInitial');assert.equal((await stats(c)).sum,initial);
 await c.click('#pUndo');const full=(await stats(c)).sum;assert.ok(full<initial);
 await c.click('.tabs [data-mode=draw]');await c.visible('[data-tool=fill]');
 await c.click('.tabs [data-mode=buddy]');await ready('return to buddy');
 assert.equal(await pngHash(),rotated);
 assert.equal(await val('#petName'),'小橘');
 await c.click('#go');
 pet=await h.windowFor('pet');c=await h.windowFor('panel');await c.visible('#fileRows');
 await until(()=>pet.js('document.querySelector("#stage").dataset.rig==="PHOTO_PUPPET"'),'on desktop');
 const active=await pet.invoke('pet:get');
 assert.equal(active.source,'buddy');assert.equal(active.name,'小橘');assert.equal(active.size,94);
 assert.equal(active.style.body,'cat');assert.equal(active.style.neck,'scarf');
 assert.equal(active.style.ratio,70);assert.equal(active.style.pack,true);
 assert.equal(active.style.eyes.length,2);
 assert.equal(active.project,undefined);
 await shot('06-on-desk',pet);
 if(!await c.js('document.querySelectorAll("[data-file]:checked").length'))await c.click('#allFiles');
 await c.click('#runBtn');await c.visible('#moveYes');await c.click('#moveYes');await c.visible('#resultStats');
 await until(()=>pet.js(`(()=>{
   const {motion,travel,hold,rig}=document.querySelector('#stage').dataset;
   return motion==='CARRYING'&&travel==='FALLBACK_ANIMATION'&&hold==='file'&&rig==='PHOTO_PUPPET';
 })()`),'photo buddy carrying a real receipt locally',12000);
 assert.equal((await c.snapshot()).workspaces.real.latest.count,3);
 await shot('07-carry',pet);
 h.save('state',{view:h.fake.current,rotated,initial,full,active:active.style,id:path.basename(config().pet.file)});
 assert.deepEqual(hashAll(),h.read('inputs'));assert.deepEqual(h.errors,[]);
 console.log('PASS head editing, 3 ratios, 3 bodies, 4 collars, backpack, eyes, preview actions + 3 filesystem moves');
}
async function restore(){
 const state=h.read('state');h.fake.current=state.view;
 await h.start();pet=await h.windowFor('pet');await pet.visible('#pet');
 const active=await pet.invoke('pet:get');assert.equal(active.source,'buddy');
 assert.deepEqual(active.style,state.active);assert.equal(active.name,'小橘');
 await pet.invoke('panel:open',{tab:'home'});c=await h.windowFor('panel');await c.visible('[data-home=restore]');
 await c.click('#changePet');await c.visible('#editPhoto');
 await shot('08-gallery');
 assert.equal(await pet.invoke('creator:openProject',{id:state.id}).then(r=>!!r.ok,()=>false),false);
 // Hash the original in the editor. No path is exposed to the renderer.
 const source=await c.js(`(async()=>{
   const result=await window.api.invoke('creator:openProject',{id:${JSON.stringify(state.id)}});
   if(!result.ok)return null;
   const {draft:d}=result;
   const hash=await crypto.subtle.digest("SHA-256",d.bytes);
   return {sha:Array.from(new Uint8Array(hash),x=>x.toString(16).padStart(2,'0')).join(''),
           settings:d.settings,initial:d.initial.reduce((a,b)=>a+b),full:d.full.reduce((a,b)=>a+b)};
 })()`);
 assert.equal(source.sha,digest(bytes('kitten')));
 assert.equal(source.initial,state.initial);assert.equal(source.full,state.full);
 assert.equal(source.settings.rotation,-6);assert.equal(source.settings.expressions,true);
 await c.click('#editPhoto');await ready('edit after restart');
 assert.equal(await val('#petName'),'小橘');assert.equal(await val('#headRotation'),'-6');
 assert.equal(await pngHash(),state.rotated);
 await c.click('[data-htool=eyes]');
 assert.equal(await c.js('document.getElementById("expressions").checked'),true);
 await c.click('#expressions');await c.click('.tabs [data-mode=photo]');await processed(c,'original');
 assert.equal((await stats(c)).sum,state.full);
 await c.click('#pInitial');assert.equal((await stats(c)).sum,state.initial);
 await shot('09-initial');
 await c.click('#go');
 await until(async()=>(await pet.invoke('pet:get')).source==='photo','original full body');
 await until(()=>c.js('!document.querySelector("#appearanceDialog").open'),'close editor');
 await c.click('#changePet');await c.visible('#editPhoto');
 const saved=await c.invoke('pet:choices');assert.equal(saved.entries.length,3);
 assert.ok(saved.entries.find(e=>e.id===state.id).editable);
 await c.click('.tabs [data-mode=buddy]');await ready('direct tab from saved full body after restart');
 assert.equal(await pngHash(),state.rotated);
 await c.click('[data-htool=eyes]');
 assert.equal(await c.js('document.getElementById("expressions").checked'),false);
 await c.click('#cancelEditor');
 await c.click('#changePet');await c.visible('#editPhoto');
 await c.click('[data-pet="'+state.id+'"]');await c.click('#go');
 await until(async()=>(await pet.invoke('pet:get')).source==='buddy','switch back');
 assert.deepEqual((await pet.invoke('pet:get')).style,state.active);
 await c.click('[data-home=restore]');await c.click('#restoreYes');
 await until(()=>c.js('!document.querySelector("#restoreDialog").open'),'restored');
 assert.deepEqual(h.tree(),h.read('before'));assert.deepEqual(hashAll(),h.read('inputs'));
 assert.deepEqual(h.errors,[]);
 await shot('10-undo');
 console.log('PASS preserved source bytes + 3 masks, gallery switch, reopen, opt-out, file undo after restart');
}
(phase==='create'?create():restore()).then(()=>{fs.writeFileSync(path.join(root,phase+'.passed'),'ok',{flag:'wx'});app.quit();},async e=>{
 console.error(e);try{if(c)await shot('failure-'+phase);console.error('harness',h.errors);if(c)console.error((await c.js("document.body.innerText")).slice(0,500));}catch{}
 try{if(c)await c.invoke('creator:release');}catch{}
 process.exitCode=1;app.quit();setTimeout(()=>process.exit(1),2000);
});
