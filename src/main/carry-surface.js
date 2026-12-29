'use strict';
const path=require('node:path');
const {BrowserWindow,screen,ipcMain,nativeTheme}=require('electron');
const {CarryOperation,project}=require('./carry-events');
const {planTrip,viewport}=require('../renderer/pet/journey');
const {isQuiet}=require('./quiet');
const {startTypeIcons}=require('./type-icons');

const REAL='REAL_DESKTOP_ANIMATION',SIM='SIMULATED_DESKTOP_ANIMATION',LOCAL='FALLBACK_ANIMATION';
let shellApi;
// Do not inspect titles, screenshots or the contents of any external window.
// A foreground change ends a screen-wide performance even mid-flight.
function desktopInFront(pet,panel,folded){
  if(process.platform!=='win32')return false;
  try{
    if(!shellApi){
      const user=require('koffi').load('user32.dll');
      shellApi={active:user.func('void * __stdcall GetForegroundWindow()'),
        // A POINT is passed by value in one 64-bit register on Win64.
        hit:user.func('void * __stdcall WindowFromPoint(int64_t)'),
        root:user.func('void * __stdcall GetAncestor(void *, unsigned int)'),
        name:user.func('int __stdcall GetClassNameW(void *, void *, int)')};
    }
    const name=Buffer.alloc(256);
    const windowClass=h=>{
      const n=h&&shellApi.name(h,name,name.length/2);
      return n?name.toString('utf16le',0,n*2):'';
    };
    const desktop=kind=>kind==='WorkerW'||kind==='Progman';
    const active=windowClass(shellApi.active());
    if(desktop(active))return true;
    // On minimize Windows sometimes leaves the taskbar active. Accept that
    // only for the explicit one-shot option on an exposed desktop. No focus
    // changes, titles, screenshots, file names or retained window handles.
    if(!folded||!panel?.isMinimized()||!['Shell_TrayWnd','Shell_SecondaryTrayWnd'].includes(active))return false;
    const area=screen.getDisplayMatching(pet.getBounds()).workArea;
    const mascot=pet.getNativeWindowHandle().readBigUInt64LE();
    return [[.5,.5],[.25,.25],[.25,.75],[.75,.25],[.75,.75]].every(([u,v])=>{
      const p=screen.dipToScreenPoint({x:area.x+Math.floor(area.width*u),y:area.y+Math.floor(area.height*v)});
      const point=BigInt(p.y)<<32n|BigInt(p.x>>>0);
      const root=shellApi.root(shellApi.hit(point),2);
      return root&&(desktop(windowClass(root))||BigInt(require('koffi').address(root))===mascot);
    });
  }catch{return false;}
}

const environment={
  screens:()=>screen,simulated:false,
  foreground:(pet,panel,folded)=>{
    const f=BrowserWindow.getFocusedWindow();
    return f?f===pet||f===panel:desktopInFront(pet,panel,folded);
  },
  // Test and recording harnesses install observers in the main process.
  // No progress publisher or replay interface is exposed via renderer IPC.
  event:()=>{},record:()=>{},
};
const live=w=>!!w&&!w.isDestroyed()&&!w.webContents.isDestroyed()&&!w.webContents.isCrashed();
const send=(w,key,value)=>{try{if(live(w))w.webContents.send(key,value);}catch{}};
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));

function place(routes,pet,world){
  const stage=world.screens();
  const mapped=routes.map(r=>({...r,sourcePosition:project(r.sourcePosition,stage),targetPosition:project(r.targetPosition,stage)}));
  const id=mapped[0]?.sourcePosition?.display;
  if(id==null||mapped.some(r=>r.sourcePosition?.display!==id||r.targetPosition?.display!==id))return null;
  const display=stage.getAllDisplays().find(d=>d.id===id);
  const bounds=display?.workArea;
  if(!bounds||bounds.width<420||bounds.height<300)return null;
  const relative=({x,y})=>({x:x-bounds.x,y:y-bounds.y});
  const home=world.home||relative({x:pet.x+Math.round(pet.width/2),y:pet.y+pet.height-8});
  if(home.x<70||home.y<147||home.x>bounds.width-70||home.y>bounds.height+2)return null;
  return {bounds,home,scale:display.scaleFactor||1,routes:mapped.map(r=>({...r,sourcePosition:relative(r.sourcePosition),targetPosition:relative(r.targetPosition)}))};
}

class CarrySurface {
  constructor({pet,panel,costume,options,visible,read,changed=()=>{},metrics},world=environment){
    Object.assign(this,{pet,panel,costume,options,visible,read,changed,world});
    this.metrics=metrics;
    this.onStop=(e,id,timing)=>{
      if(this.session?.op.id!==id||![this.overlay?.webContents,this.pet()?.webContents].includes(e.sender))return;
      if(metrics&&this.session?.started&&e.sender===this.overlay?.webContents&&timing){
        const {frames,ms,p50,p95,worst}=timing;
        if([frames,ms,p50,p95,worst].every(n=>Number.isFinite(n)&&n>=0&&n<60000)){
          // The lab switch collects timings only. File data stays out of the log.
          const line=JSON.stringify({frames,ms,p50,p95,worst});
          require('node:fs').appendFile(metrics,line+'\n',()=>{});
        }
      }
      this.cancel();
    };
    this.onReady=async(e,id,primed=false)=>{
      const s=this.session;
      if(!s||s.op.id!==id||s.started||!live(this.overlay)||e.sender!==this.overlay.webContents)return;
      try{
        if(!this.enabled()||!this.allowed()){this.cancel();return;}
        if(!primed){
          if(s.warming)return;
          s.warming=true;
          this.overlay.showInactive();
          // Windows can animate a new layered window even without a frame.
          // Leave the home pet and the real receipt visible until the first
          // overlay pose is on screen, including on a slow compositor.
          if(process.platform==='win32'&&!this.world.offscreen)await delay(265);
          if(this.session!==s||!live(this.overlay)||s.started)return;
          if(!this.enabled()||!this.allowed())return this.cancel();
          send(this.overlay,'trip:prime',id);
          return;
        }
        if(!s.warming)return;
        s.started=true;
        this.start(s);
      }catch{this.cancel();}
    };
    ipcMain.on('trip:stop',this.onStop);
    ipcMain.on('trip:ready',this.onReady);
  }
  enabled(){
    const opt=this.options();
    return this.visible()&&live(this.pet())&&opt.carry!==false&&!opt.quiet&&!opt.reduced&&!isQuiet(true)&&
      !(nativeTheme.prefersReducedMotion&&!this.world.simulated);
  }
  folded(){if(this.session)this.session.folded=true;}
  allowed(){return this.world.foreground(this.pet(),this.panel(),this.session?.folded);}
  get busy(){return !!this.session;}
  begin({undo=false,before}={}){
    this.cancel();
    if(!this.enabled())return;
    const op=new CarryOperation({undo,notify:this.world.event});
    const s=this.session={op};
    if(before?.layout?.before)s.before=this.lookup(before);
    this.changed(true);
  }
  progress(p,meta){
    try{this.session?.op.progress(p,meta);}catch{this.cancel();}
  }
  async lookup(batch){
    if(!batch.layout?.before)return null;
    try{
      return await Promise.race([
        Promise.resolve(this.read(batch.scanDir)).catch(()=>null),delay(850).then(()=>null)
      ]);
    }catch{return null;}
  }
  finish(data) {
    const s=this.session;
    if(!s)return;
    // File transactions are already durable. Never await the display here.
    this.prepare(s,data).catch(()=>{if(this.session===s)this.cancel();});
  }
  async prepare(s,data){
    const {batch,items,failed,warning}=data;
    if(!batch||!items?.length||!this.enabled()){
      if(batch)s.op.finish(data);
      this.cancel();return;
    }
    const options=this.options();
    let folderView,fileView;
    if(batch.layout?.before&&!failed&&!warning&&!options.simple){
      if(s.op.undo){
        folderView=await s.before;
        fileView=await this.lookup(batch);
      }else{
        fileView=await s.before||batch.layout.before;
        folderView=await this.lookup(batch);
        // Newly created folders may not be visible in the first Shell read.
        if(folderView&&items.some(item=>!s.op.metadata(batch,item,fileView,folderView).targetPosition)){
          await delay(155);
          if(this.session!==s)return;
          folderView=await this.lookup(batch);
        }
      }
    }
    if(s!==this.session)return;
    const result=s.op.finish({...data,folderView,fileView});
    if(!result?.routes.length||!this.enabled())return this.cancel();
    const view=!options.simple&&this.allowed()&&place(result.routes,this.pet().getBounds(),this.world);
    const mode=view?(this.world.simulated?SIM:REAL):LOCAL;
    const routes=view?view.routes:result.routes.map(r=>({...r,sourcePosition:null,targetPosition:null}));
    const config={near:!view,area:view?.bounds,home:view?.home,drawn:this.costume().source==='draw',simple:!!options.simple,fast:!!options.fast};
    const trip=planTrip(routes,config);
    if(!trip.duration)return this.cancel();
    const message=s.message={mode,id:s.op.id,routes,config,duration:trip.duration,
      completed:result.completedCount,total:result.totalCount,undo:s.op.undo};
    if(!view){this.start(s);return;}
    const rect=viewport(trip);
    const bounds={...view.bounds,...rect};
    s.monitor={batch,items,bounds:view.bounds,reduced:rect.width<view.bounds.width||rect.height<view.bounds.height};
    const typeIcons=process.platform==='win32'&&mode===REAL?
      startTypeIcons(routes,items,process.resourcesPath,(...args)=>require('electron').app.getFileIcon(...args)):{};
    const iconSize=fileView?.size/view.scale;
    const w=this.overlay=new BrowserWindow({
      ...bounds,frame:false,thickFrame:false,show:false,transparent:true,resizable:false,movable:false,
      minimizable:false,maximizable:false,fullscreenable:false,focusable:false,
      hasShadow:false,skipTaskbar:true,alwaysOnTop:false,backgroundColor:'#00000000',
      webPreferences:{preload:path.join(__dirname,'trip-preload.js'),sandbox:true,contextIsolation:true,
        nodeIntegration:false,backgroundThrottling:false,offscreen:!!this.world.offscreen}
    });
    // Electron 45 software composition on Windows can return transparent
    // capturePage pixels but paint an opaque white HWND. An initial Z-order
    // transition while HIDDEN fixes the native surface. The visible overlay
    // must never be topmost or active. Give up the trip if this is not true.
    if(process.platform==='win32'&&!this.world.offscreen){
      try{
        w.setAlwaysOnTop(true);
        w.setAlwaysOnTop(false);
        if(w.isAlwaysOnTop())return this.startNearby(s,w);
      }catch{return this.startNearby(s,w);}
    }
    w.setIgnoreMouseEvents(true);
    w.webContents.setWindowOpenHandler(()=>({action:'deny'}));
    w.webContents.on('will-navigate',e=>e.preventDefault());
    const gone=()=>{
      if(this.session!==s||this.overlay!==w)return;
      if(s.started)this.cancel();
      else this.startNearby(s,w);
    };
    this.timer=setTimeout(gone,this.world.launchTimeout??3200);
    w.once('closed',gone);
    w.webContents.once('render-process-gone',gone);
    w.once('unresponsive',gone);
    try{await w.loadFile(path.join(__dirname,'../renderer/trip/index.html'));}
    catch{gone();return;}
    if(s!==this.session||this.overlay!==w||!live(w))return;
    w.setBounds(bounds);
    send(w,'trip:init',{...message,rect,costume:this.costume(),typeIcons,iconSize,metrics:!!this.metrics});
  }
  // A busy Windows desktop can take seconds to allocate a renderer. Keep
  // the completed transaction and reuse its receipts for ONE local trip.
  // Once the large trip has actually started, a crash only cancels it.
  startNearby(s,w){
    if(s!==this.session||s.started||w!==this.overlay)return;
    try{
      if(!this.enabled())return this.cancel();
      this.overlay=null;s.started=true;
      if(!w.isDestroyed())w.destroy();
      const config={near:true,simple:true,drawn:s.message.config.drawn,fast:s.message.config.fast};
      const routes=s.message.routes.map(r=>({...r,sourcePosition:null,targetPosition:null}));
      const {duration}=planTrip(routes,config);
      if(!duration)return this.cancel();
      s.message={...s.message,mode:LOCAL,config,routes,duration};
      this.start(s);
    }catch{this.cancel();}
  }
  async recalibrate(s){
    const {batch,items,bounds}=s.monitor;
    const view=await this.lookup(batch);
    if(this.session!==s||!view||!live(this.overlay))return;
    for(const r of s.message.routes){
      const item=items[Number(r.taskId.slice(1))-1];
      if(!item)continue;
      const meta=s.op.metadata(batch,item,view,view);
      const target=project(meta.targetPosition,this.world.screens());
      if(!target)return this.cancel();
      const next={x:target.x-bounds.x,y:target.y-bounds.y};
      if(next.x<0||next.y<0||next.x>=bounds.width||next.y>=bounds.height)return this.cancel();
      if(r.targetPosition.x===next.x&&r.targetPosition.y===next.y)continue;
      // Explorer can move a newly created folder to any cell. Expand
      // once, without changing the coordinate origin or restarting travel.
      if(s.monitor.reduced){
        try{this.overlay.setBounds(bounds);}catch{return this.cancel();}
        s.monitor.reduced=false;
      }
      r.targetPosition=next;
      send(this.overlay,'trip:adjust',{id:s.op.id,taskId:r.taskId,target:next});
    }
  }
  start(s){
    this.world.record(s.message);
    send(this.pet(),'pet:trip',s.message);
    if(this.overlay)send(this.overlay,'trip:go',s.op.id);
    if(this.overlay){
      let pending=false;
      this.recheck=setInterval(()=>{
        if(pending||s!==this.session)return;
        pending=true;
        this.recalibrate(s).catch(()=>{}).finally(()=>{pending=false;});
      },900);
    }
    this.guard=setInterval(()=>{
      try{
        if(!this.enabled()||this.overlay&&!this.allowed())this.cancel();
      }catch{this.cancel();}
    },170);
    clearTimeout(this.timer);
    this.timer=setTimeout(()=>this.cancel(),s.message.duration+500);
  }
  cancel(){
    const current=this.session;
    const w=this.overlay;
    this.session=this.overlay=null;
    clearTimeout(this.timer);clearInterval(this.guard);clearInterval(this.recheck);
    if(!current)return;
    current.op.cancel();
    send(this.pet(),'pet:trip',null);
    try{if(w&&!w.isDestroyed())w.destroy();}catch{}
    this.changed(false);
  }
  dispose(){
    this.cancel();
    ipcMain.removeListener('trip:stop',this.onStop);
    ipcMain.removeListener('trip:ready',this.onReady);
  }
}

module.exports={CarrySurface,environment,place,REAL,SIM,LOCAL};
