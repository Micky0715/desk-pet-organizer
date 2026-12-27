'use strict';
// Complement the unchanged 30 minute residence workload with real transfers,
// compositor timing and runs of the actual photo editor. All data is isolated.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const assert=require('node:assert/strict');
const {spawnSync}=require('node:child_process');
const root=path.resolve(__dirname,'..');
const version=require('../package.json').version;
const target=path.join(root,'dist','benchmark-v'+version);
const name=process.argv.find(a=>a.startsWith('--case='))?.slice(7);
fs.mkdirSync(target,{recursive:true});
if(!process.versions.electron){
 const env={...process.env};delete env.ELECTRON_RUN_AS_NODE;
 for(const test of name?[name]:['photos','overlays','folders']){
   assert.ok(['folders','photos','overlays','compare'].includes(test));
   const launch=Date.now();
   const run=spawnSync(require('electron'),[__filename,'--case='+test,'--start='+launch],{
      cwd:root,env,stdio:'inherit',windowsHide:true,timeout:3600000
   });
   if(run.error)throw run.error;
   if(run.status!==0)process.exit(run.status||1);
   const data=JSON.parse(fs.readFileSync(path.join(target,test+'.json'),'utf8'));
   assert.equal(data.launch,launch);
   assert.ok(data.finished);
 }
 process.exit(0);
}
const {app,screen,BrowserWindow,dialog,ipcMain}=require('electron');
const {isolated,until,delay}=require('./isolated');
const {samples,choose,processed,stats,digest}=require('./photo-driver');
const h=isolated({settings:{awareness:{enabled:false}}});
const env=require(path.join(h.base,'carry-surface')).environment;
const trips=[];
Object.assign(env,{record:r=>trips.push({duration:r.duration,mode:r.mode,counts:r.routes.map(x=>x.count),n:r.completed,undo:r.undo})});
const report={name,version,launch:Number(process.argv.find(a=>a.startsWith('--start=')).slice(8)),stages:[]};
const save=()=>fs.writeFileSync(path.join(target,name+'.json'),JSON.stringify(report,null,2)+'\n');
let pet,paints=[],clock=()=>performance.now();
const round=x=>Math.round(x*100)/100;
function statsOf(a){
 const sorted=a.slice().sort((a,b)=>a-b);
 return !a.length?null:{n:a.length,min:round(sorted[0]),median:round(sorted[Math.ceil(a.length*.5)-1]),
    p95:round(sorted[Math.ceil(a.length*.95)-1]),max:round(sorted.at(-1)),mean:round(a.reduce((sum,x)=>sum+x,0)/a.length)};
}
function read(){
 const data=app.getAppMetrics();
 return {time:clock(),windows:BrowserWindow.getAllWindows().length,processes:data.length,
  rss:round(data.reduce((s,p)=>s+p.memory.workingSetSize,0)/1024),
  cpu:round(data.reduce((s,p)=>s+p.cpu.percentCPUUsage,0)),
  worker:round(data.filter(p=>p.name?.includes('本地照片处理')).reduce((s,p)=>s+p.memory.workingSetSize,0)/1024)};
}
function listeners(){
 return {ipc:ipcMain.eventNames().reduce((s,x)=>s+ipcMain.listenerCount(x),0),windows:BrowserWindow.getAllWindows().length,
   monitor:screen.listenerCount('display-metrics-changed')};
}
async function measure(label,op,interval=120){
 paints=[];
 const start=clock(),series=[read()];
 let tick=0;
 const timer=setInterval(()=>{
   series.push(read());
   if(clock()-start>30000*(tick+1)){tick++;console.log('[perf]',label,tick*30+'s');}
 },interval);
 let details;
 try{details=await op();}finally{clearInterval(timer);}
 series.push(read());
 const ms=clock()-start;
 const meanCPU=series.slice(1).reduce((s,x,i)=>s+x.cpu*(x.time-series[i].time),0)/(series.at(-1).time-series[0].time);
 const frameMs=paints.slice(1).map((x,i)=>x-paints[i]);
 const result={label,ms:round(ms),n:series.length,cpu:round(meanCPU),peakCPU:Math.max(...series.slice(1).map(x=>x.cpu)),
  rss:statsOf(series.map(x=>x.rss)),begin:series[0].rss,end:series.at(-1).rss,
  peakWorker:Math.max(...series.map(x=>x.worker)),processes:Math.max(...series.map(x=>x.processes)),
  windows:Math.max(...series.map(x=>x.windows)),petFps:round(paints.length*1000/ms),frameMs:statsOf(frameMs),details};
 report.stages.push(result);save();
 console.log('[perf]',label,result.ms+'ms',result.cpu+'%',result.rss.max+' MiB',result.petFps,'pet paints/s');
}
async function prep(){
 const surface=require(path.join(h.base,'pet-surface'));
 const create=surface.createPetSurface;
 surface.createPetSurface=bounds=>create(bounds,opts=>{
   opts.webPreferences.offscreen=true;opts.webPreferences.backgroundThrottling=false;
   const w=new BrowserWindow(opts);w.webContents.setFrameRate(60);w.webContents.on('paint',()=>paints.push(clock()));
   return w;
 });
 await h.start();
 pet=await h.windowFor('pet');
 await until(()=>pet.js('document.querySelector("#stage").dataset.rig==="RIGGED_CHARACTER"'),'online');
 report.launchMs=Date.now()-report.launch;
 report.machine={cpu:os.cpus()[0].model,cores:os.cpus().length,release:os.release(),electron:process.versions.electron,
   scale:screen.getPrimaryDisplay().scaleFactor,ram:round(os.totalmem()/2**30)};
 report.before=listeners();
}
async function action(workspace,count){
 const p=await pet.invoke('scan:preview',{workspace});
 assert.ok(p.ok,p.error);assert.equal(p.rows.length,count);
 const req={workspace,previewId:p.id,selectedIds:p.rows.filter(r=>r.dest).map(r=>r.id)};
 assert.equal(req.selectedIds.length,count);
 return req;
}
async function runFolder(){
 const folder=path.join(h.root,'Source');
 fs.mkdirSync(folder);
 dialog.showOpenDialog=async()=>({canceled:false,filePaths:[folder]});
 const r=await pet.invoke('workspace:pick');
 assert.ok(r.ok,r.error);assert.ok(r.workspace.startsWith('folder-'));
 const workspace=r.workspace;
 const before=new Map();
 const bus=require(path.join(h.base,'task-events'));
 for(const count of [100,1000]){
   const times={moved:[],restored:[]};
   const off=bus.subscribe(p=>{if(times[p.phase])times[p.phase].push(clock());});
   for(let i=before.size;i<count;i++){
     const file='Note-'+String(i).padStart(4,'0')+'.'+['md','txt','csv'][i%3];
     const data=Buffer.from('Sample '+i+'\n'+String(i).repeat(420));
     fs.writeFileSync(path.join(folder,file),data,{flag:'wx'});
     before.set(file,digest(data));
   }
   let plan;
   await measure('preview'+count,async()=>{plan=await action(workspace,count);});
   function timings(phase,n){
     const a=times[phase];assert.equal(a.length,n);
     return {files:n,betweenReceipts:statsOf(a.slice(1).map((t,i)=>t-a[i]))};
   }
   await measure('move'+count,async()=>{
     const commit=pet.invoke('organize:start',plan);
     const liveHold=await until(()=>pet.js('(()=>{const s=document.querySelector("#stage").dataset;return !s.travel&&s.motion==="CARRYING"&&s.hold==="file"&&s.state==="working";})()'),'live progress after first receipt',25000);
     const x=await commit;
     assert.ok(x.ok,x.error);
     assert.equal(x.moved,count);assert.equal(x.failed,0);
     return {...timings('moved',count),liveHold};
   },320);
   const latest=(await pet.snapshot()).workspaces[workspace].latest;
   assert.equal(latest.count,count);assert.ok(fs.readdirSync(folder).length===1);
   await until(()=>trips.at(-1)?.n===count,'bounded real-batch routes');
   await measure('undo'+count,async()=>{
     const r=await pet.invoke('history:undo',{workspace,batchId:latest.id});
     assert.ok(r.ok,r.error);assert.equal(r.results.filter(x=>x.ok).length,count);
     return timings('restored',count);
   },320);
   assert.deepEqual(fs.readdirSync(folder).sort(),[...before.keys()].sort());
   for(const [file,hash] of before)assert.equal(digest(fs.readFileSync(path.join(folder,file))),hash);
   await pet.invoke('pet:skip');
   off();
   report.verified=count;
   console.log('[perf]',count,'paths, SHA-256 and receipts checked, no extra files');
 }
 report.trips=trips;
}
async function runPhotos(){
 const records=[],times=[],compute=[];
 let editor;
 await measure('editor',async()=>{
   await pet.invoke('creator:open');
   editor=await h.windowFor('panel');await editor.visible('#changePet');
   await editor.visible('[data-mode=photo]');await editor.click('[data-mode=photo]');
   await delay(1200);
 });
 await measure('photos',async()=>{
   const keys=Object.keys(samples);
   for(let i=0;i<20;i++){
     const key=i===19?'kitten':keys[i%keys.length];
     const t=clock();
     await choose(editor,key);
     await processed(editor);
     const wall=round(clock()-t);
     const r=await stats(editor);
     assert.ok(r.clear>0&&r.solid>5000&&r.ms>0,r.engine);
     records.push({key,ms:wall,modelMs:r.ms,workingSet:read().rss});
     times.push(wall);compute.push(r.ms);
   }
   return {records,cold:times[0],warm:statsOf(times.slice(1)),modelCold:compute[0],modelWarm:statsOf(compute.slice(1))};
 },85);
 assert.ok(report.workers===1);
 await measure('unload',async()=>{
   await until(()=>!!report.workerExit,'vision utility exited naturally',48000);
   await delay(1200);
   return {elapsedAfterLastResult:report.workerExit-report.lastResult};
 },500);
 await measure('saveAndClose',async()=>{
   await editor.click('#go');
   await until(()=>pet.js('document.querySelector("#stage").dataset.rig==="PHOTO_CUTOUT"'),'new photo');
   editor.win.close();
   await until(()=>editor.win.isDestroyed()&&BrowserWindow.getAllWindows().length===1,'editor released');
   await delay(2200);
 });
 const active=(await pet.invoke('pet:choices')).current;
 assert.ok(active.startsWith('pet-photo-'));
 await measure('photoAnimated',()=>delay(12000),500);
 await measure('photoGesture',async()=>{
   await pet.js('window.api.send("pet:dragStart",{x:112,y:172})');
   await delay(5200);
   await pet.js('window.api.send("pet:dragEnd",{cancelled:true})');
   await delay(650);
 });
 await measure('switch',async()=>{
   const timings=[];
   for(let i=0;i<30;i++){
     const selection=i%2?{kind:'saved',id:active}:{kind:'builtin'};
     const t=clock();
     const r=await pet.invoke('pet:save',selection);
     assert.ok(r.ok,r.error);
     const kind=i%2?'PHOTO_CUTOUT':'RIGGED_CHARACTER';
     await until(()=>pet.js('document.querySelector("#stage").dataset.rig==='+JSON.stringify(kind)+'&&document.querySelector("#pet").complete'),'switched');
     timings.push(clock()-t);
     await delay(100);
   }
   assert.equal((await pet.invoke('pet:choices')).entries.length,2);
   return {timings:statsOf(timings)};
 });
 await measure('afterSwitch',()=>delay(5500),500);
}
async function runOverlays(){
 Object.assign(env,{simulated:true,offscreen:true,foreground:()=>true,home:{x:915,y:526},
   screens:()=>({screenToDipPoint:p=>({x:p.x*.55,y:p.y*.55}),getAllDisplays:()=>[{id:1,workArea:{x:0,y:0,width:1080,height:648}}]})});
 for(let i=0;i<5;i++)fs.writeFileSync(path.join(h.desktop,'Text '+i+'.txt'),'demo page '+i,{flag:'wx'});
 h.scatter();h.fake.current.origin={x:0,y:0};
 const before=h.tree(),rates=[],frames=[],latencies=[],after=[];
 const locate=()=>BrowserWindow.getAllWindows().find(w=>!w.isDestroyed()&&w.webContents.getURL().includes('/renderer/trip/'));
 const replay=async()=>{
   const t=clock();
   const w=await until(locate,'overlay',5000);
   const paint=[];
   w.webContents.on('paint',()=>paint.push(clock()));
   await until(()=>w.webContents.executeJavaScript('Number(document.querySelector("#layer")?.dataset.frames)>1'),'painted');
   latencies.push(clock()-t);
   await until(()=>w.isDestroyed(),'overlay ended',7000);
   assert.ok(paint.length>10);
   const intervals=paint.slice(1).map((t,i)=>t-paint[i]);
   rates.push(1000*(paint.length-1)/(paint.at(-1)-paint[0]));
   frames.push(...intervals);
   after.push(read().rss);
   assert.deepEqual(listeners(),report.before);
 };
 await measure('overlayCycles',async()=>{
   const s=await pet.invoke('settings:pet',{fast:true});
   assert.ok(s.ok);
   for(let i=0;i<5;i++){
     const plan=await action('real',5);
     const r=await pet.invoke('organize:start',plan);
     assert.ok(r.ok&&r.moved===5,r.error);await replay();
     const batchId=(await pet.snapshot()).workspaces.real.latest.id;
     const back=await pet.invoke('history:undo',{workspace:'real',batchId});
     assert.equal(back.results.filter(i=>i.ok).length,5);
     await replay();
     assert.deepEqual(h.tree(),before);
   }
   assert.equal(trips.length,10);assert.ok(trips.every(t=>t.mode==='SIMULATED_DESKTOP_ANIMATION'));
   return {fps:statsOf(rates),overlayFrameMs:statsOf(frames),startupMs:statsOf(latencies),after};
 },180);
 await measure('noOverlay',()=>delay(5500),500);
}
async function runPaired(){
 const {utilityProcess}=require('electron');
 const {VisionService}=require(path.join(h.base,'vision-service'));
 const run=VisionService.prototype.run;
 let label;
 VisionService.prototype.run=function(...args){
   this.spawn=()=>utilityProcess.fork(path.join(__dirname,'vision-bench-worker.js'),label.split('-'),{
     serviceName:'TidyPet · 本地照片处理',stdio:'ignore'
   });
   return run.apply(this,args);
 };
 await pet.invoke('creator:open');
 const editor=await h.windowFor('panel');
 await editor.visible('[data-mode=photo]');await editor.click('[data-mode=photo]');
 const reference=new Map();
 for(const mode of ['arena','disabled','disabled','arena','arena-dynamic','disabled-dynamic']){
   label=mode;
   const times=[],inference=[];
   await measure(mode,async()=>{
     for(const key of [...Object.keys(samples),...Object.keys(samples)]){
       const t=clock();
       await choose(editor,key);await processed(editor);
       times.push(round(clock()-t));
       const data=await stats(editor);
       const output=await editor.js('document.querySelector("#photo").toDataURL()');
       const id=digest(output);
       if(reference.has(key))assert.equal(id,reference.get(key));
       else reference.set(key,id);
       inference.push(data.ms);
     }
     return {times,inference,cold:times[0],warm:statsOf(times.slice(1))};
   },80);
   await editor.invoke('creator:release');await delay(1000);
 }
 editor.win.close();
 await until(()=>editor.win.isDestroyed()&&BrowserWindow.getAllWindows().length===1,'panel released');
}
async function main(){
 if(name==='photos'){
   const {VisionService}=require(path.join(h.base,'vision-service'));
   const original=VisionService.prototype.run;
   let last;
   report.workers=0;
   VisionService.prototype.run=function(...args){
     const response=original.apply(this,args);
     if(this.worker&&last!==this.worker){
       last=this.worker;report.workers++;
       last.once('exit',()=>{report.workerExit=Date.now();});
     }
     return response.then(value=>{report.lastResult=Date.now();return value;});
   };
 }
 await prep();
 await ({folders:runFolder,photos:runPhotos,overlays:runOverlays,compare:runPaired})[name]();
 report.after=listeners();
 assert.deepEqual(report.after,report.before);
 assert.deepEqual(h.errors,[]);
 report.finished=Date.now();
 save();
 console.log('[perf] PASS',name);
}
main().then(()=>app.quit()).catch(e=>{console.error(e,h.errors);app.exit(1);});
