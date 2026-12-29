'use strict';
// Real Electron windows, real moves and real journals. Never invoke a native
// Shell command or show any test surface on the user's desktop.
const {app,BrowserWindow,screen}=require('electron');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const assert=require('node:assert/strict');
const {isolated,driver,until,delay,coords}=require('./isolated');
const {fresh}=require('./fresh-frame');
const h=isolated({settings:{awareness:{enabled:false}},animationTest:true});
const nativeWindow=process.argv.includes('--native-window');
const out=path.join(__dirname,'../dist/v0.9.0-checks',(nativeWindow?'native-window':'carry')+(process.argv.includes('--packed')?'-packed':'-source'));
// Inspect only the HWND belonging to this hidden test window. Never query
// another app, inject system input or access Explorer. A style check does
// not replace a visible end-to-end mouse test on an isolated Windows host.
function checkPetWindow(w) {
 assert.equal(w.isVisible(),false,'No visible UI on the development desktop');
 assert.equal(w.isFocusable(),false);
 assert.ok(app.commandLine.getSwitchValue('disable-features').split(',').includes('RemoveRedirectionBitmap'));
 const user=require('koffi').load('user32.dll');
 const style=user.func('uint32_t __stdcall GetWindowLongW(uintptr_t, int32_t)');
 const hwnd=w.getNativeWindowHandle().readBigUInt64LE();
 const ex=style(hwnd,-20);
 assert.ok(ex&0x08000000,'Pet must not take focus');
 assert.equal(ex&0x00200000,0,'WS_EX_NOREDIRECTIONBITMAP prevents per-pixel clicks on Windows 11');
 assert.equal(ex&0x20,0,'The pet body must remain interactive');
 console.log('PASS hidden pet window supports per-pixel input, ex=0x'+ex.toString(16));
}
function checkNativeWindow(w) {
 assert.equal(process.platform,'win32');
 assert.equal(process.arch,'x64');
 const hwnd=w.getNativeWindowHandle().readBigUInt64LE();
 const user=require('koffi').load('user32.dll');
 const style=user.func('uint32_t __stdcall GetWindowLongW(uintptr_t, int32_t)');
 const base=style(hwnd,-16),ex=style(hwnd,-20);
 assert.equal(base & 0x10000000,0,'Test window must stay hidden');
 assert.ok(ex & 0x20,'WS_EX_TRANSPARENT');
 assert.ok(ex & 0x80000,'WS_EX_LAYERED');
 assert.ok(ex & 0x8000000,'WS_EX_NOACTIVATE');
 assert.equal(ex & 0x8,0,'WS_EX_TOPMOST is not allowed');
 assert.equal(w.isFocused(),false);
 const result={visible:w.isVisible(),focused:w.isFocused(),ex:'0x'+ex.toString(16),
    base:'0x'+base.toString(16),desktop:'simulated',nativeWindow:true};
 fs.writeFileSync(path.join(out,'style.json'),JSON.stringify(result,null,2));
 console.log('PASS own hidden overlay HWND '+result.ex+' layered, mouse-transparent, non-activating, no topmost flag');
}
fs.mkdirSync(out,{recursive:true});
const log=[],records=[];
const world=require(path.join(h.base,'carry-surface')).environment;
let foreground=true;
Object.assign(world,{simulated:true,offscreen:!nativeWindow,foreground:()=>foreground,home:{x:950,y:575},
  screens:()=>({screenToDipPoint:({x,y})=>({x:Math.round(x*.58),y:Math.round(y*.58)}),
      getAllDisplays:()=>[{id:7,workArea:{x:0,y:0,width:1120,height:670}}]}),
  event:e=>log.push(e),record:e=>records.push(e)});
let blockInit=false;
const lifecycle=[];
function note(event){lifecycle.push([Math.round(performance.now()),event]);if(lifecycle.length>40)lifecycle.shift();}
app.on('browser-window-created',(_,w)=>{
 const id=w.id;
 if(blockInit){
   const original=w.webContents.send.bind(w.webContents);
   w.webContents.send=(channel,...args)=>{if(channel!=='trip:init')original(channel,...args);};
 }
 for(const name of ['did-start-loading','did-finish-load','did-fail-load','render-process-gone']){
   w.webContents.on(name,()=>note(id+' '+name));
 }
 w.once('closed',()=>note(id+' closed'));
 note(id+' created');
});
const layer=()=>BrowserWindow.getAllWindows().find(w=>!w.isDestroyed()&&w.webContents.getURL().includes('/renderer/trip/'));
const done=async()=>until(async()=>!layer()&&!(await pet.snapshot()).traveling,'visual cleanup',13000);
const shot=async(p,n)=>fs.writeFileSync(path.join(out,n+'.png'),(await fresh(p,5)).toPNG());
async function layerShot(d,n){
 const data=await d.js('document.querySelector("#layer").toDataURL().split(",")[1]');
 assert.ok(data.length>4000);
 fs.writeFileSync(path.join(out,n+'.png'),Buffer.from(data,'base64'));
}
const getStage=()=>pet.js('({...document.querySelector("#stage").dataset})');
let pet;
async function active(){
 note("waiting for overlay");
 const w=await until(layer,'new overlay',6500);
 const d=driver(w);
 if(nativeWindow){
   // Minimized/hidden HWNDs receive very few compositor ticks. Capture a
   // single pixel of this window's own surface to keep it drawing without
   // calling show() or activating the window.
   const pulse=async()=>{
     if(w.isDestroyed())return;
     try{await w.webContents.capturePage({x:0,y:0,width:1,height:1},{stayAwake:true});}catch{}
     if(!w.isDestroyed())setTimeout(pulse,24);
   };
   pulse();
 }
 await until(()=>d.js('document.querySelector("#layer")?.dataset.frames>0'),'active trip',5500);
 return d;
}
const opts=async patch=>assert.ok((await pet.invoke('settings:pet',patch)).ok);
async function move({modify=false,rapid=false}={}){
 const p=await pet.invoke('scan:preview',{workspace:'real'});
 assert.ok(p.ok,p.error);
 const req={workspace:'real',previewId:p.id,selectedIds:p.rows.filter(r=>r.dest).map(r=>r.id)};
 assert.equal(req.selectedIds.length,12);
 if(modify)fs.appendFileSync(path.join(h.desktop,p.rows[0].name),' external edit');
 const response=pet.invoke('organize:start',req);
 if(rapid){
   const [again,swap]=await Promise.all([
     pet.invoke('organize:start',req),pet.invoke('pet:save',{kind:'builtin'})
   ]);
   assert.equal(again.ok,false,'reject second commit');
   assert.equal(swap.ok,false,'no pet replacement during real file I/O');
   assert.match(swap.error,/忙/);
 }
 const r=await response;
 assert.ok(r.ok,r.error);
 assert.equal(r.moved,modify?11:12);
 return (await pet.snapshot()).workspaces.real.latest.id;
}
async function undo(batchId,{skip=true,partial=false}={}){
 const back=await pet.invoke('history:undo',{workspace:'real',batchId});
 assert.ok(back.ok,back.error);
 assert.equal(back.results.filter(r=>r.ok).length,partial?11:12);
 assert.equal(back.skipped,0);
 if(skip)await pet.invoke('pet:skip');
}
async function verify(){
 assert.deepEqual(h.tree(),h.read('tree'));
 assert.deepEqual(coords(h.fake.current),coords(h.read('screen')));
}
async function run(){
 for(let i=0;i<12;i++)fs.writeFileSync(path.join(h.desktop,'Folder test '+i+'.txt'),'Test '+i,{flag:'wx'});
 fs.writeFileSync(path.join(h.desktop,'Example.lnk'),'inert',{flag:'wx'});
 h.scatter(43);h.fake.current.origin={x:0,y:0};
 h.save('tree',h.tree());h.save('screen',h.fake.current);
 await h.start();pet=await h.windowFor('pet');
 await until(async()=>(await getStage()).rig==='RIGGED_CHARACTER','actor');
 await shot(pet,'01-idle');
 if(process.platform==='win32')checkPetWindow(pet.win);
 const id=await move({rapid:true});
 const d=await active();
 assert.ok(!d.win.isFocusable()&&!d.win.isAlwaysOnTop());
 if(nativeWindow)checkNativeWindow(d.win);
 assert.equal(await d.js('typeof window.api'),'undefined');
 assert.equal((await getStage()).motion,'OVERLAY');
 assert.equal(records.at(-1).mode,'SIMULATED_DESKTOP_ANIMATION');
 assert.equal(records.at(-1).routes[1].count,11);
 assert.equal(log.filter(e=>e.eventType==='FILE_MOVE_SUCCEEDED').length,12);
 assert.equal(log.at(-1).completedCount,12);
 assert.ok(!JSON.stringify(log).includes('Folder test'));
 const folder=h.fake.current.icons.find(i=>i.kind==='folder');
 assert.ok(folder);
 folder.x=17+7*95;folder.y=2+3*123;
 const states=new Set();let lastFrame=0;
 let calibrated=false;
 while(!d.win.isDestroyed()){
   const info=await d.js('({...document.querySelector("#layer").dataset})').catch(()=>null);
   if(!info)break;
   if(info.calibrated)calibrated=true;
   lastFrame=Number(info.frames);
   const key=info.action+(info.hold?'-'+info.hold:'');
   if(!states.has(key)&&['RUNNING','PICKING_UP-file','CARRYING-file','CARRYING-cart','DROPPING-file','DELIVERED'].includes(key)){
     await layerShot(d,'02-'+key);
   }

   states.add(key);await delay(17);
 }
 await done();
 assert.ok(calibrated,'destination rechecked while travelling');
 if(nativeWindow)console.log('Observed '+lastFrame+' actual frames in hidden native window');
 assert.ok(states.has('CARRYING-file')&&states.has('CARRYING-cart')&&states.has('DELIVERED'),JSON.stringify({lastFrame,states:Array.from(states)}));
 await until(async()=>(await getStage()).celebrating==='true','post-delivery celebration',3500);
 await delay(295);await shot(pet,'03-celebration');
 console.log('PASS real 12 moves, duplicated commit blocked, ordered receipts, protected overlay and complete single/cart journeys');
 await undo(id,{skip:false});
 const reverse=await active();await layerShot(reverse,'04-restore');
 assert.ok(records.at(-1).undo&&records.at(-1).routes[0].sourcePosition);
 await pet.invoke('pet:skip');await done();await verify();
 if(process.platform==='win32')checkPetWindow(pet.win);
 console.log('PASS reverse trip, skipped visuals, file hashes and simulated icon positions recovered');
 const interrupt=async(reason,fn)=>{
   const batchId=await move();
   const d=await active();
   await fn(d);
   await done();
   assert.equal((await pet.snapshot()).workspaces.real.latest.count,12);
   await undo(batchId);await verify();
   console.log('PASS interrupted by '+reason+'; 12 restored once');
 };
 await interrupt('drag',async()=>{
   await pet.js('window.api.send("pet:dragStart",{x:110,y:160})');
   await until(async()=>(await getStage()).behavior==='DRAGGING','drag');
   await pet.js('window.api.send("pet:dragEnd",{cancelled:true})');
 });
 await interrupt('change of foreground',async()=>{foreground=false;});foreground=true;
 await interrupt('DPI',async()=>{screen.emit('display-metrics-changed',{},screen.getPrimaryDisplay(),['scaleFactor']);});
 await interrupt('screen removal',async()=>{screen.emit('display-removed',{},screen.getPrimaryDisplay());});
 await interrupt('animation off',async()=>opts({carry:false}));await opts({carry:true});
 await interrupt('costume change',async()=>{
   const r=await pet.invoke('pet:save',{kind:'builtin'});
   assert.ok(r.ok,r.error);
 });
 await interrupt('overlay renderer loss',async trip=>{
   trip.win.webContents.forcefullyCrashRenderer();
   await until(()=>trip.win.isDestroyed(),'crashed overlay destroyed');
   assert.ok(['crashed','killed','abnormal-exit'].includes(h.errors.pop()));
 });
 await interrupt('pet renderer loss',async()=>{
   pet.win.webContents.forcefullyCrashRenderer();
   await until(()=>!pet.win.webContents.isCrashed()&&!pet.win.webContents.isLoading()&&h.errors.length>0,'pet reload',10000);
   pet=await h.windowFor('pet');
   await until(async()=>(await getStage()).rig==='RIGGED_CHARACTER','pet rebuilt');
   assert.ok(['crashed','killed','abnormal-exit'].includes(h.errors.pop()));
 });
 await opts({reduced:true});
 const old=records.length,batch=await move();
 await done();
 assert.equal(records.length,old);
 await undo(batch);await verify();
 await opts({reduced:false,simple:true,fast:true});
 const one=await move();
 await until(async()=>(await getStage()).travel==='FALLBACK_ANIMATION','near mode');
 assert.ok(records.at(-1).duration<1500);
 await done();await undo(one);await verify();await opts({simple:false,fast:false});
 console.log('PASS reduced, fast, simple and local rendering');
 const n=records.length;
 blockInit=true;world.launchTimeout=300;
 const delayed=await move();
 await until(async()=>(await getStage()).travel==='FALLBACK_ANIMATION','startup fallback',4300);
 assert.equal(records.length,n+1,'only one trip for one set of receipts');
 assert.equal(records.at(-1).mode,'FALLBACK_ANIMATION');
 assert.equal(records.at(-1).completed,12);
 assert.ok(!layer());
 assert.ok(records.at(-1).routes.every(r=>!r.targetPosition&&!r.sourcePosition));
 assert.equal((await pet.snapshot()).workspaces.real.latest.count,12);
 blockInit=false;delete world.launchTimeout;
 await pet.invoke('pet:skip');await done();await undo(delayed);await verify();
 console.log('PASS unresponsive startup falls back locally, no stale overlay and 12 restored once');
 const bad=await move({modify:true});
 await done();
 assert.equal(log.at(-1).actualStatus,'partial');
 assert.equal((await getStage()).behavior,'PARTIAL_SUCCESS');
 assert.equal((await getStage()).celebrating,'false');
 await shot(pet,'05-warning');
 await undo(bad,{partial:true});
 assert.ok(h.tree().some(entry=>entry[1]&&Buffer.from(entry[1],'base64').toString().includes('external edit')));
 assert.deepEqual(h.errors,[]);
 fs.writeFileSync(path.join(out,'events.json'),JSON.stringify({log,records},null,2));
 console.log('PASS failed movement produces no delivery, no celebration, original retained');
}
const timer=setTimeout(()=>{console.error('carry suite timed out');app.exit(2);},240000);
run().then(()=>{
 clearTimeout(timer);
 app.once('quit',()=>{if(path.dirname(h.root)===os.tmpdir()&&/^TidyIsolated-[a-zA-Z0-9]+$/.test(path.basename(h.root)))try{fs.rmSync(h.root,{recursive:true,force:true});}catch{}});
 app.quit();
}).catch(async e=>{
 console.error(e,h.errors,records.at(-1),log.at(-1));
 console.error('Window lifecycle',lifecycle);
 try{if(pet){console.error(await getStage());await shot(pet,'failure');}}catch{}
 app.exit(1);
});
