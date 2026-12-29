'use strict';
const path=require('node:path');
const fs=require('node:fs');
const {BrowserWindow,ipcMain,screen}=require('electron');
const flight=require('../renderer/birth/flight');
const {SIZE}=require('./pet-position');
const live=w=>w&&!w.isDestroyed()&&!w.webContents.isDestroyed()&&!w.webContents.isCrashed();
const same=(a,b)=>['x','y','width','height'].every(k=>a[k]===b[k]);
let sequence=0;

function makeGlass(bounds) {
  const w=new BrowserWindow({
    ...bounds,transparent:true,show:false,frame:false,thickFrame:false,resizable:false,movable:false,
    minimizable:false,maximizable:false,fullscreenable:false,focusable:false,
    skipTaskbar:true,hasShadow:false,backgroundColor:'#00000000',
    webPreferences:{preload:path.join(__dirname,'birth-preload.js'),sandbox:true,
      contextIsolation:true,nodeIntegration:false,backgroundThrottling:false}
  });
  try {
    // Set the layered surface up while hidden. Never focus it, even for
    // the very first drawing when the normal pet does not exist yet.
    w.setAlwaysOnTop(true,process.platform==='win32'?'pop-up-menu':'floating');
    w.setIgnoreMouseEvents(true);
    w.webContents.setWindowOpenHandler(()=>({action:'deny'}));
    w.webContents.on('will-navigate',e=>e.preventDefault());
    return w;
  } catch(e){w.destroy();throw e;}
}

// One session per application. Each request expects a specific acknowledgment
// from a specific window. A late IPC from an earlier edit cannot start a jump.
class Birth {
  constructor({panel,pet,prepare,show,commit,metrics,occupied}) {
    Object.assign(this,{panel,previous:pet,prepare,show,commit,metrics,occupied});
    this.id=++sequence;
    this.cleanup=[];
    this.pending=new Map();
  }
  watch(emitter,key,fn){
    emitter.on(key,fn);
    this.cleanup.push(()=>emitter.removeListener(key,fn));
  }
  watchWindow(w){
    const cancel=()=>this.cancel();
    for(const key of ['closed','unresponsive'])this.watch(w,key,cancel);
    for(const key of ['render-process-gone','did-start-navigation'])this.watch(w.webContents,key,cancel);
  }
  check(){
    if(this.finished||!live(this.panel)||this.panel.isMinimized())throw Error('Interrupted');
    if(this.origin&&!same(this.origin,this.panel.getContentBounds()))throw Error('Moved');
  }
  request(w,step,data={}){
    this.check();
    return new Promise((resolve,reject)=>{
      const sender=w.webContents;
      this.pending.set(step,{sender,resolve,reject});
      sender.send('birth:step',{id:this.id,step,...data});
    });
  }
  timeout(ms){
    clearTimeout(this.timer);
    this.timer=setTimeout(()=>this.cancel(),ms);
  }
  async framePanel(place){
    const w=this.panel;
    const area=this.area=screen.getDisplayMatching(w.getBounds()).workArea;
    const icons=place==='keep'&&this.occupied?
      Promise.resolve().then(this.occupied).catch(()=>[]):[];
    this.restore={bounds:w.getNormalBounds(),min:w.getMinimumSize(),max:w.isMaximized(),full:w.isFullScreen()};
    if(this.restore.full)w.setFullScreen(false);
    if(this.restore.max)w.unmaximize();
    // At 200% scale a very small display can be narrower than the
    // usual editor plus the landing strip. Temporarily collapse its inspector.
    const {panel,dir}=flight.stage(area,w.getBounds(),place);
    this.dir=dir;
    if(!same(panel,w.getBounds())){
      const [width,height]=this.restore.min;
      if(width>panel.width||height>panel.height){
        w.setMinimumSize(Math.min(width,panel.width),Math.min(height,panel.height));
        this.compact=true;
      }
      w.setBounds(panel);
    }
    let measure;
    for(let i=0;i<4;i++){
      const before=w.getContentBounds();
      measure=await this.request(w,'measure');
      this.check();
      const now=w.getContentBounds();
      if(same(before,now)&&Math.abs(now.width-measure.viewport.width*w.webContents.getZoomFactor())<=2&&
          Math.abs(now.height-measure.viewport.height*w.webContents.getZoomFactor())<=2){
        this.origin=now;
        break;
      }
    }
    if(!this.origin)throw Error('Unstable panel');
    const moved=()=>{if(live(w)&&!same(this.origin,w.getContentBounds())){
      this.userMoved=true;this.cancel();
    }};
    this.watch(w,'move',moved);
    this.watch(w,'resize',moved);
    this.watch(w.webContents,'zoom-changed',()=>this.cancel());
    const start=flight.sourceRect(measure,this.origin,w.webContents.getZoomFactor(),area);
    const pos=flight.landing(area,w.getBounds(),dir,start,place,await icons);
    this.check();
    return {pos,start,box:measure.box};
  }
  async run({place,profile,dataUrl,drawing}) {
    const w=this.panel;
    try {
      this.watch(ipcMain,'birth:reply',(e,r)=>{
        if(r?.id!==this.id||e.senderFrame!==e.sender.mainFrame)return;
        const item=this.pending.get(r.step);
        if(!item||e.sender!==item.sender)return;
        this.pending.delete(r.step);
        if(r.failed)item.reject(Error('Drawing unavailable'));
        else item.resolve(r.value);
      });
      this.watchWindow(w);
      this.watch(w,'close',()=>this.cancel());
      this.watch(w,'minimize',()=>this.cancel());
      this.watch(w,'blur',()=>this.cancel());
      this.watch(w.webContents,'before-input-event',(e,input)=>{
        if(input.type==='keyDown'&&input.key==='Escape'){e.preventDefault();this.cancel();}
      });
      for(const event of ['display-metrics-changed','display-added','display-removed'])
        this.watch(screen,event,()=>{this.displayChanged=true;this.cancel();});
      this.timeout(9000);
      if(!live(this.previous))this.previous=null;
      if(this.previous){
        this.oldBounds=this.previous.getBounds();
        this.wasVisible=this.previous.isVisible();
        // Leave the live HWND in place. Repeatedly hiding and showing a
        // non-activating layered window can lose pointer-down on Win10.
        this.watchWindow(this.previous);
        await this.request(this.previous,'pose',{url:dataUrl,initial:!this.wasVisible});
        this.check();
      }
      const {pos,start,box}=await this.framePanel(place);
      this.check();
      const {win,loaded}=this.prepare(pos);
      this.pet=win;
      // The hidden stage has zero alpha on Windows. Only the temporary
      // flight window changes the OS click-through style.
      win.setBounds({...pos,...SIZE});
      const pathData=flight.plan(this.area,start,win.getContentBounds(),box,profile.size);
      const bounds=flight.scene(pathData);
      const glass=this.glass=makeGlass(bounds);
      const ready=glass.loadFile(path.join(__dirname,'../renderer/birth/index.html'));
      await Promise.all([loaded,ready]);
      this.check();
      if(!this.previous)this.watchWindow(win);
      this.watchWindow(glass);
      glass.setBounds(bounds);
      const measured=flight.plan(this.area,start,win.getContentBounds(),box,profile.size);
      // Prime both transparent surfaces before either takes ownership.
      // Some Windows compositors animate even a frameless window on show.
      // Keep the original picture on the canvas throughout that interval.
      glass.showInactive();
      const shown=performance.now();
      await Promise.all([
        this.previous?null:this.request(win,'pose',{url:dataUrl,initial:true}),
        this.request(glass,'load',{path:measured,box,drawing,url:dataUrl,bounds:glass.getContentBounds()})
      ]);
      this.check();
      // Leave the ink untouched until a composited frame exists at the same
      // size and location. Only one window moves for the entire arc.
      if(!win.isVisible())win.showInactive();
      await this.request(glass,'present',{warmup:Math.max(0,240-(performance.now()-shown))});
      await this.request(w,'yield');
      this.timeout(5600);
      const report=await this.request(glass,'jump');
      this.check();
      await this.request(win,'arrived');
      this.check();
      const result=this.commit(pos);
      this.done=true;
      if(this.metrics&&report){
        // Opt-in lab stats only. No pixels, names, pet IDs or desktop data.
        const {frames,ms,p50,p95,worst,stages,heapStart,heapEnd,pixelRatio}=report;
        const line=JSON.stringify({frames,ms,p50,p95,worst,stages,heapStart,heapEnd,pixelRatio});
        fs.appendFile(this.metrics,line+'\n',()=>{});
      }
      return result;
    } catch {
      return {ok:false,error:this.cancelled?'已取消，画稿已保存在形象库':'没能起跳，画稿已保存。请重试或关闭起跳动画'};
    } finally { this.finish(); }
  }
  cancel(){
    if(this.finished)return;
    this.cancelled=true;
    this.finish();
  }
  finish(){
    if(this.finished)return;
    this.finished=true;
    clearTimeout(this.timer);
    for(const f of this.cleanup.splice(0))f();
    for(const item of this.pending.values())item.reject(Error('Cancelled'));
    this.pending.clear();
    const safe=fn=>{try{fn();}catch{}};
    if(this.glass&&!this.glass.isDestroyed())safe(()=>this.glass.destroy());
    const pet=this.pet||this.previous;
    if(pet&&!pet.isDestroyed()){
      if(!this.done&&!this.wasVisible)safe(()=>pet.hide());
      if(!this.done&&!this.previous)safe(()=>pet.destroy());
      else {
        // getBounds rounds both edges outward on fractional DPI. Reusing
        // the reported width/height would grow the pet on every cancellation.
        if(!this.done&&this.oldBounds)safe(()=>pet.setBounds({...this.oldBounds,...SIZE}));
        safe(()=>pet.webContents.send('birth:step',{id:this.id,step:'release',done:!!this.done}));
        if(this.done||this.wasVisible)safe(()=>this.show());
      }
    }
    const r=this.restore,w=this.panel;
    if(r&&live(w)){
      if(this.compact)safe(()=>w.setMinimumSize(...r.min));
      if(w.isMinimized())return;
      if(this.compact||!this.done&&!this.userMoved){
        if(!same(w.getBounds(),r.bounds))safe(()=>w.setBounds(r.bounds));
        if(r.max)safe(()=>w.maximize());
        if(r.full)safe(()=>w.setFullScreen(true));
      }
    }
  }
}
module.exports={Birth};
