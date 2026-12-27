'use strict';
// All inputs live under a fresh directory. This script never samples the screen,
// reads the real user profile, controls the real cursor or calls Explorer.
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const assert=require('node:assert/strict');
const {spawnSync}=require('node:child_process');
const {performance}=require('node:perf_hooks');
const quick=process.argv.includes('--quick');
const buddy=process.argv.includes('--buddy');
const project=path.resolve(__dirname,'..');
const output=path.join(project,'dist','benchmark-v'+require('../package.json').version);
fs.mkdirSync(output,{recursive:true});
const resultFile=path.join(output,quick?'quick.json':'benchmark.json');
if(!process.versions.electron){
  const workspace=require('./test-workspace').testWorkspace();
  const env={...process.env,...workspace.env};
  delete env.ELECTRON_RUN_AS_NODE;
  const bin=require('electron');
  const begin=Date.now();
  const run=spawnSync(bin,[__filename,'--began='+begin,...process.argv.slice(2)],{
    cwd:project,windowsHide:true,env,stdio:'inherit',timeout:quick?300000:2700000
  });
  if(run.error) throw run.error;
  if(run.status!==0) process.exit(run.status||1);
  const result=JSON.parse(fs.readFileSync(resultFile,'utf8'));
  assert.equal(result.launch,begin);
  if(!quick){
    assert.ok(result.phases.at(-1).ms>=1800000);
    if(!process.argv.includes('--local-report'))require('./benchmark-report').save(result);
  }
  workspace.finish();
  process.exit(0);
}

const {app,screen,dialog,ipcMain,BrowserWindow}=require('electron');
const {isolated,until,delay}=require('./isolated');
const h=isolated({settings:{petOptions:{idle:false,walk:false,bubbles:true}}});
if(buddy){
  // Measure a returning photo buddy without including segmentation or editor
  // startup in the idle workload. Use only the repo's licensed sample.
  const {nativeImage}=require('electron');
  const {PetGallery}=require(path.join(h.base,'pet-gallery'));
  const example=path.join(project,'assets','examples','kitten-head.png');
  const gallery=new PetGallery(path.join(h.profile,'pets'),example);
  const head=nativeImage.createFromPath(example);
  assert.ok(!head.isEmpty());
  const pet=gallery.select({kind:'custom',source:'buddy',dataUrl:head.resize({width:400,height:400}).toDataURL()},
    bytes=>nativeImage.createFromBuffer(bytes).getSize().width===400);
  const config=JSON.parse(fs.readFileSync(h.config));
  const style=require('../assets/examples/kitten-style.json');
  const companions={[path.basename(pet.file)]:{style,size:92,name:'TidyPet'}};
  fs.writeFileSync(h.config,JSON.stringify({...config,pet,companions}));
}
// Keep a skipped sentinel in this temporary folder. A directory cleaner can
// otherwise invalidate a long run by removing an empty watched directory.
const sentinel='.tidy-benchmark.tmp';
const marker='Synthetic test input. Must remain unchanged.';
fs.writeFileSync(path.join(h.desktop,sentinel),marker,{flag:'wx'});
function verifyDesktop() {
  assert.deepEqual(fs.readdirSync(h.desktop),[sentinel]);
  assert.equal(fs.readFileSync(path.join(h.desktop,sentinel),'utf8'),marker);
}
const launch=Number(process.argv.find(x=>x.startsWith('--began=')).slice(8));
const now=()=>performance.now();
const round=n=>Math.round(n*1000)/1000;
const sum=a=>a.reduce((p,x)=>p+x,0);
const mean=a=>sum(a)/a.length;
const percentile=(a,p)=>a.slice().sort((x,y)=>x-y)[Math.max(0,Math.ceil(a.length*p)-1)];
const by=(list,k)=>list.map(o=>o[k]);
const listeners=()=>({
  ipc:sum(ipcMain.eventNames().map(k=>ipcMain.listenerCount(k))),
  display:sum(['display-added','display-removed','display-metrics-changed'].map(k=>screen.listenerCount(k))),
  windows:BrowserWindow.getAllWindows().length
});
const result={version:require('../package.json').version,launch,quick,source:buddy?'buddy':'builtin',phases:[],details:{}};
let paints=0,notifications=0;
function sample(t) {
  const rows=app.getAppMetrics();
  const mib=filter=>round(sum(rows.filter(filter).map(p=>p.memory.workingSetSize))/1024);
  const cpu=filter=>round(sum(rows.filter(filter).map(p=>p.cpu.percentCPUUsage)));
  const used=process.cpuUsage();
  return {s:round((now()-t)/1000),cpu:cpu(()=>true),
    cpuMain:cpu(p=>p.pid===process.pid),cpuRenderers:cpu(p=>p.type==='Tab'),
    mainUserMs:round(used.user/1000),mainSystemMs:round(used.system/1000),
    paints,notifications,freeMiB:Math.floor(os.freemem()/2**20),
    handles:process.getActiveResourcesInfo().length,
    main:mib(p=>p.pid===process.pid),renderers:mib(p=>p.type==='Tab'),
    total:mib(()=>true),processes:rows.length,windows:BrowserWindow.getAllWindows().length};
}
async function measure(name,operation,interval=400) {
  const t=now(),samples=[sample(t)];
  let lastMinute=0;
  function capture() {
    const x=sample(t);
    samples.push(x);
    if(name==='residence' && Math.floor(x.s/60)>lastMinute){
      lastMinute=Math.floor(x.s/60);
      console.log('[benchmark] idle '+lastMinute+' min, '+x.total+' MiB, '+x.windows+' window(s)');
    }
    if(name==='residence') fs.writeFileSync(path.join(output,quick?'quick-progress.json':'progress.json'),JSON.stringify({launch,samples}));
  }
  const timer=setInterval(capture,interval);
  let detail;
  try {detail=await operation(t);}
  finally {clearInterval(timer);}
  capture();
  const ms=round(now()-t);
  const cpu=round(sum(samples.slice(1).map((x,i)=>x.cpu*(x.s-samples[i].s)))/samples.at(-1).s);
  const stat={name,ms,cpu,samples:samples.length,first:samples[0].total,last:samples.at(-1).total};
  for(const key of ['main','renderers','total']) {
    stat[key]=round(mean(by(samples,key)));
    stat[key+'Max']=Math.max(...by(samples,key));
  }
  result.phases.push(stat);
  if(detail) result.details[name]=detail;
  if(name==='residence') result.series=samples;
  console.log('[benchmark]',name,JSON.stringify(stat));
}
function watchOCR(){
  const bridge=require(path.join(h.base,'ocr'));
  const init=bridge.createOcr;
  let engine,ended=0;
  bridge.createOcr=dir=>{
    assert.equal(dir,h.profile);
    engine=init(dir);
    return engine;
  };
  return async()=>{
    const tesseract=require('tesseract.js');
    const create=tesseract.createWorker;
    let starts=0,stops=0;
    const info={};
    tesseract.createWorker=async(...args)=>{
      starts++;
      const worker=await create(...args),terminate=worker.terminate.bind(worker);
      worker.worker.once('exit',()=>{info.exitMs=round(now()-ended);});
      worker.terminate=async(...args)=>{
        const value=await terminate(...args);
        stops++;
        result.details.worker=Object.assign(info,{starts,stops,releaseMs:round(now()-ended)});
        return value;
      };
      return worker;
    };
    const data=fs.readFileSync(path.join(project,'sample','desktop','IMG_0082.png'));
    const times=[],scores=[];
    for(let i=0;i<(quick?2:5);i++){
      const t=now();
      const x=await engine.recognize(data);
      times.push(round(now()-t));
      scores.push(round(x.confidence));
      assert.ok(x.text.trim().length>0&&x.confidence>0,'Local OCR returned no evidence');
    }
    ended=now();
    assert.equal(starts,1,'OCR should reuse the same worker');
    return {times,scores,cold:times[0],warmMean:round(mean(times.slice(1)))};
  };
}
function scanInput(dir,first,last) {
  for(let i=first;i<=last;i++){
    const ext=['txt','csv','md'][i%3];
    fs.writeFileSync(path.join(dir,'Note_'+String(i).padStart(4,'0')+'.'+ext),'Synthetic record '+i+'\nMeeting notes for project A102.\n',{flag:'wx'});
  }
}
async function run(){
  const surface=require(path.join(h.base,'pet-surface'));
  const create=surface.createPetSurface;
  const {DesktopObserver}=require(path.join(h.base,'desktop-observer'));
  const changed=DesktopObserver.prototype.changed;
  let observer;
  DesktopObserver.prototype.changed=function(...args) {
    observer=this;
    notifications++;
    return changed.apply(this,args);
  };
  surface.createPetSurface=bounds=>create(bounds,opts=>{
    opts.webPreferences.offscreen=true;
    opts.webPreferences.backgroundThrottling=false;
    const win=new BrowserWindow(opts);
    win.webContents.setFrameRate(60);
    win.webContents.on('paint',()=>{paints++;});
    return win;
  });
  const ocr=watchOCR();
  await h.start();
  const pet=await h.windowFor('pet');
  await until(()=>pet.js('document.getElementById("pet").naturalWidth>0'),'pet image');
  if(buddy){
    await until(()=>pet.js('document.getElementById("stage").dataset.rig==="PHOTO_PUPPET"'),'photo buddy first frame');
    const current=await pet.invoke('pet:get');
    assert.equal(current.source,'buddy');
    assert.equal(current.style.ratio,70);
    assert.equal(current.style.pack,true);
    console.log('[benchmark] photo buddy 70/30 with scarf and backpack');
  }
  const image=await pet.win.webContents.capturePage(undefined,{stayHidden:true});
  assert.ok(!image.isEmpty());
  result.details.startup=Date.now()-launch;
  const display=screen.getPrimaryDisplay();
  result.env={platform:os.platform(),release:os.release(),arch:os.arch(),processor:os.cpus()[0].model,cores:os.cpus().length,ramGiB:round(os.totalmem()/2**30),
    electron:process.versions.electron,node:process.versions.node,scale:display.scaleFactor,dip:display.workAreaSize};
  console.log('[benchmark] startup '+result.details.startup+' ms',result.env);
  assert.ok(sample(now()).renderers>0);
  const petSetting=async idle=>{
    const res=await pet.invoke('settings:pet',{idle,walk:false,bubbles:true});
    assert.ok(res.ok,res.error);
    await until(()=>pet.js('document.getElementById("stage").dataset.idle==='+JSON.stringify(String(idle))),'settings reflected');
  };
  await petSetting(false);
  await delay(quick?250:3000);
  const countPaints=async()=>{
    const initial=paints,t=now();
    await delay(quick?1500:20000);
    return {paints:paints-initial,rate:round((paints-initial)*1000/(now()-t))};
  };
  await measure('still',countPaints,1000);
  await petSetting(true);
  await measure('animated',countPaints,1000);
  await measure('frames',async()=>{
    const timings=await pet.js(`new Promise(resolve=>{
      const samples=[];function frame(t){samples.push(t); if(t-samples[0]>=${quick?1000:6000}) resolve(samples);else requestAnimationFrame(frame);}
      requestAnimationFrame(frame);
    })`);
    const gaps=timings.slice(1).map((t,i)=>t-timings[i]);
    assert.ok(gaps.length>0);
    console.log('[benchmark] frame clock',round(1000/mean(gaps)),'Hz. Draws',result.details.animated);
    return {frames:gaps.length,hz:round(1000/mean(gaps)),p50:round(percentile(gaps,.5)),p95:round(percentile(gaps,.95)),
      over34:gaps.filter(dt=>dt>34).length};
  });
  await measure('drag',async()=>{
    const before=pet.win.getBounds(), old=screen.getCursorScreenPoint;
    let cursor={x:before.x+100,y:before.y+135};
    screen.getCursorScreenPoint=()=>({...cursor});
    const steps=quick?40:300;
    const positions=[];
    try {
      await pet.js('window.api.send("pet:dragStart",{x:100,y:135})');
      await until(()=>pet.js('document.getElementById("stage").dataset.behavior==="DRAGGING"'),'dragging');
      for(let i=0;i<steps;i++){
        cursor={x:before.x+100-Math.round(84*(1-Math.cos(2*Math.PI*(i+1)/steps))),y:before.y+135};
        await pet.js('window.api.send("pet:dragMove")');
        await delay(16);
        positions.push(pet.win.getBounds());
      }
      await pet.js('window.api.send("pet:dragEnd")');
      await until(()=>pet.js('document.getElementById("stage").dataset.behavior!=="DRAGGING"'),'drag complete');
    } finally {screen.getCursorScreenPoint=old;}
    const span=Math.max(...by(positions,'x'))-Math.min(...by(positions,'x'));
    const drift=Math.max(...positions.map(b=>Math.abs(b.y-before.y)));
    assert.ok(span>=145&&drift<=1,'drag span '+span+', vertical deviation '+drift);
    return {steps,span,drift};
  });
  const counts=[listeners()];
  async function open(){
    const start=now(),events=[];
    const observe=(_e,w)=>{
      const note=(type)=>events.push([type,round(now()-start)]);
      note('created');
      for(const event of ['did-start-loading','dom-ready','did-finish-load','did-stop-loading','render-process-gone']) {
        w.webContents.once(event,()=>note(event));
      }
      w.webContents.once('did-fail-load',(_,code)=>note('did-fail-load '+code));
    };
    app.on('browser-window-created',observe);
    try {
      await pet.js('window.api.send("pet:click")');
      const p=await h.windowFor('panel');
      await p.visible('#fileRows');
      return p;
    } finally {
      app.removeListener('browser-window-created',observe);
      if (now()-start>4000) console.log('[benchmark] slow panel',events,
        {elapsed:round(now()-start),errors:h.errors.length,windows:BrowserWindow.getAllWindows().length});
    }
  }
  async function close(p){
    p.win.close();
    await until(()=>p.win.isDestroyed()&&BrowserWindow.getAllWindows().length===1,'panel released');
  }
  await measure('panelOpen',async()=>{
    const p=await open();
    await delay(quick?1000:7000);
    await close(p);
  });
  await measure('panelCycles',async()=>{
    const times=[];
    for (let n=0;n<(quick?2:10);n++){
      const t=now();
      const p=await open();
      times.push(round(now()-t));
      await delay(quick?150:450);
      await close(p);
      await delay(quick?150:450);
      counts.push(listeners());
    }
    assert.deepEqual(counts.at(-1),counts[0],'Unexpected main-process listener/window growth');
    return {times,median:round(percentile(times,.5)),counts};
  });
  await measure('panelClosed',()=>delay(quick?1300:10000),1000);
  const dir=path.join(h.root,'benchmark');
  fs.mkdirSync(dir);
  dialog.showOpenDialog=async()=>({canceled:false,filePaths:[dir]});
  const picked=await pet.invoke('workspace:pick');
  assert.ok(picked.ok,picked.error);
  assert.notEqual(picked.workspace,'real');
  let written=0;
  for(const count of [100,1000]){
    scanInput(dir,written+1,count);
    written=count;
    const times=[];
    await measure('scan'+count,async()=>{
      for (let i=0;i<(quick?1:3);i++){
        const t=now();
        const reply=await pet.invoke('scan:preview',{workspace:picked.workspace,archiveMode:'central'});
        times.push(round(now()-t));
        assert.ok(reply.ok,reply.error);
        assert.equal(reply.scanDir,dir);
        assert.equal(reply.rows.length,count);
        assert.equal(reply.skipped.length,0);
      }
      assert.equal(fs.readdirSync(dir).length,count);
      return {times,mean:round(mean(times)),count};
    },150);
  }
  const activate=await pet.invoke('workspace:activate',{workspace:'real'});
  assert.ok(activate.ok,activate.error);
  assert.equal(activate.workspace,'real');
  verifyDesktop();
  await measure('ocr',ocr,250);
  const liveWatch=observer?.watcher;
  assert.ok(liveWatch && observer.dir===h.desktop,'Desktop monitoring did not start');
  await measure('residence',async t=>{
    const duration=quick?3200:1800000;
    while (now()-t<duration) await delay(Math.max(1,duration-(now()-t)));
  },quick?1000:10000);
  if(!quick) {
    assert.equal(result.details.worker?.starts,1);
    assert.equal(result.details.worker.stops,1,'OCR idle release did not run');
    assert.ok(result.details.worker.exitMs>0,'No OCR thread exit observed');
  }
  result.details.finalListeners=listeners();
  assert.deepEqual(result.details.finalListeners,counts[0]);
  assert.deepEqual(h.errors,[]);
  verifyDesktop();
  assert.equal(observer.watcher,liveWatch,'Desktop watcher changed during residence');
  assert.equal(notifications,result.series[0].notifications,'Unexpected desktop changes during residence');
  result.finished=Date.now();
  fs.writeFileSync(resultFile,JSON.stringify(result,null,2)+'\n');
  console.log('[benchmark] PASS '+(quick?'quick harness check':'30-minute run')+'; '+result.series.length+' residence samples');
}
run().then(()=>app.quit(),e=>{console.error(e);app.exit(1);});
