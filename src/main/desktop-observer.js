'use strict';
const fs=require('node:fs');
const {scanDesktop}=require('../core/scanner');
const {directoryIdentity}=require('../core/locations');
const {normalize,propose,mark,cooldown}=require('../core/awareness');

// On Windows a removed watch root can emit a continuous stream of rename
// events instead of an error. A trailing debounce alone will never fire.
// Check the directory itself on a separate, bounded leading schedule. No
// file enumeration, recurring timer or fallback polling while idle.
function watchDirectory(dir,options,changed) {
  const watcher=fs.watch(dir,options);
  const original=directoryIdentity(dir).catch(()=>null);
  let closed=false,checking=false,again=false,cooldown;
  watcher.once('close',()=>{
    closed=true;
    clearTimeout(cooldown);
  });
  async function check() {
    if (closed) return;
    checking=true;
    again=false;
    const id=await original;
    const current=await directoryIdentity(dir).catch(()=>null);
    if (closed) return;
    if (!id || id!==current) {
      watcher.close();
      return;
    }
    cooldown=setTimeout(()=>{
      checking=false;
      if (again) check();
    },250);
    cooldown.unref();
  }
  watcher.on('change',type=>{
    if (closed) return;
    if (type==='rename') {
      if (checking) again=true;
      else check();
    }
    changed();
  });
  return watcher;
}

class DesktopObserver {
  constructor({dir,config,record,save,lastBatch,notify,watch=watchDirectory,scan=scanDesktop,
    clock={now:Date.now,set:setTimeout,clear:clearTimeout},settleMs=4200}) {
    Object.assign(this,{dir,config,record:record||{},save,lastBatch,notify,watch,scan,clock,settleMs});
    this.generation=0;
  }
  enable(value) {
    if (!value || !normalize(this.config()).enabled) return this.stop();
    if (this.watcher) return;
    this.recent=new Map();
    try {
      const watcher=this.watch(this.dir,{persistent:false,recursive:false},()=>{
        if (this.watcher===watcher) this.changed();
      });
      this.watcher=watcher;
      const detach=()=>{if(this.watcher===watcher) this.stop();};
      watcher.once('error',detach);
      watcher.once('close',detach);
      this.changed();
    } catch {
      // Remote or unavailable desktop. Do not fall back to background polling.
      this.stop();
    }
  }
  stop() {
    this.generation++;
    this.clock.clear(this.timer);
    const watcher=this.watcher;
    this.timer=this.watcher=this.known=this.recent=null;
    watcher?.close();
  }
  changed(delay=this.settleMs,retries=2) {
    if (!this.watcher) return;
    this.clock.clear(this.timer);
    const ticket=++this.generation;
    this.timer=this.clock.set(()=>this.collect(ticket,retries).catch(()=>{}),delay);
    this.timer?.unref?.();
  }
  async collect(ticket,retries) {
    if (ticket!==this.generation || !this.watcher) return;
    const {files}=await this.scan(this.dir,{checkAttributes:true});
    if (ticket!==this.generation || !this.watcher) return;
    const now=this.clock.now();
    const current=new Set(files.map(f=>f.name.toLowerCase()));
    if (this.known) for (const name of current) if (!this.known.has(name)) this.recent.set(name,now);
    this.known=current;
    for (const [name,at] of this.recent) if (now-at>10*60000 || !current.has(name)) this.recent.delete(name);
    const hint=propose({files,added:this.recent,lastBatch:this.lastBatch(),record:this.record,now,options:this.config()});
    if (!hint) return;
    if (this.notify(hint)) {
      this.record=mark(this.record,hint.kind,now);
      this.save(this.record);
    } else if (retries>0) this.changed(12000,retries-1);
  }
  dismiss() {
    this.record=cooldown(this.record,this.clock.now());
    this.save(this.record);
  }
}
module.exports={DesktopObserver};
