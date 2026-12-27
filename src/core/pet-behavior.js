'use strict';

// One active business state, one temporary idle action and a drag override.
// Durations never block the executor. A new user task explicitly acknowledges
// the previous result. Random events and reminders cannot do that.
const priorities=Object.freeze({
  IDLE:0,LOOKING:1,SLEEPING:1,WAKING:1,WALKING:1,YAWN:1,STRETCH:1,CURIOUS:2,
  HAPPY:3,SUCCESS:3,THINKING:4,SCANNING:4,WORKING:4,CARRYING:4,RESTORING:4,
  WAITING_CONFIRMATION:5,PARTIAL_SUCCESS:6,ERROR:6,DRAGGING:7,
});
const durations={HAPPY:4600,SUCCESS:7200,LOOKING:3100,SLEEPING:15600,WAKING:2300,WALKING:4700,YAWN:2900,STRETCH:2700,CURIOUS:18000};
const defaults={idle:true,walk:false,bubbles:true,english:false,rare:false,quiet:false,reduced:false,carry:true,fast:false,simple:false};
function displayState(b) {
  if (priorities[b]===4) return 'working';
  if (b==='WAITING_CONFIRMATION') return 'confirm';
  if (b==='SUCCESS' || b==='HAPPY') return 'done';
  if (priorities[b]===6) return 'error';
  return 'idle';
}
class PetBehaviorController {
  constructor({change=()=>{},quiet=()=>false,direction=()=>1,random=Math.random,
    clock={now:Date.now,set:setTimeout,clear:clearTimeout},options={}}={}) {
    this.clock=clock;
    this.options={...defaults,...options};
    this.change=change;
    this.quiet=()=>this.options.quiet||quiet(!!this.traveling||priorities[this.state]>=3);
    this.lastActive=this.clock.now();
    this.direction=direction;
    this.random=random;
    this.base={behavior:'IDLE'};
    this.visible=true;
    this.last=-Infinity;
    this.arm();
  }
  get state() {return this.dragging?'DRAGGING':this.base.behavior;}
  snapshot() {
    const behavior=this.state;
    const quiet=this.quiet();
    return {...this.base,state:displayState(behavior),behavior,quiet,
      options:{...this.options},text:this.base.text||''};
  }
  emit() {
    const snapshot=this.snapshot();
    this.last=this.clock.now();
    this.change(snapshot);
    return snapshot;
  }
  setOptions(patch) {
    for (const k of Object.keys(defaults)) if (typeof patch?.[k]==='boolean') this.options[k]=patch[k];
    const b=this.base.behavior;
    if (((!this.options.idle||this.options.reduced||this.options.quiet) && priorities[b]===1) ||
        (!this.options.walk && b==='WALKING') || ((!this.options.bubbles||this.options.quiet) && b==='CURIOUS')) this.base={behavior:'IDLE'};
    this.arm();
    this.emit();
  }
  visibleChanged(value) {
    this.visible=value;
    if (!value && priorities[this.base.behavior]===1) this.base={behavior:'IDLE'};
    this.arm();
    if (value) this.emit();
  }
  // The journal and the result text are immediate. Give the one-shot salute
  // its own time after a longer route, without holding any file operation.
  travel(value) {
    if(this.traveling===value)return;
    this.traveling=value;
    if(this.base.behavior!=='SUCCESS')return;
    if(!value)this.expires=this.clock.now()+durations.SUCCESS;
    this.arm();
  }
  arm() {
    const rev=this.revision=(this.revision||0)+1;
    this.clock.clear(this.timer);
    this.timer=null;
    if (this.stopped) return;
    const b=this.base.behavior;
    if (this.traveling && b==='SUCCESS') return;
    let ms;
    if (this.expires && (durations[b] || b==='IDLE' && this.base.text)) ms=Math.max(0,this.expires-this.clock.now());
    else if (b==='IDLE' && this.visible && !this.dragging && this.options.idle && !this.options.reduced && !this.options.quiet) ms=12000+this.random()*22000;
    else return;
    this.timer=this.clock.set(()=>{
      if (rev!==this.revision || this.stopped || this.base.behavior!==b) return;
      if (b==='SLEEPING' && !this.quiet()) this.enter('WAKING');
      else if (b!=='IDLE' || this.base.text) this.enter('IDLE');
      else this.idle();
    },ms);
    this.timer?.unref?.();
  }
  enter(behavior,props={}) {
    if (!Object.hasOwn(priorities,behavior)) throw Error('Unknown pet behavior');
    if(priorities[behavior]>=2)this.lastActive=this.clock.now();
    this.base={...props,behavior};
    const duration=durations[behavior] || (behavior==='IDLE' && props.text?3800:0);
    this.expires=duration?this.clock.now()+duration:0;
    this.arm();
    if (!this.dragging) this.emit();
    return true;
  }
  idle() {
    if (this.state!=='IDLE' || !this.visible || !this.options.idle || this.options.reduced || this.options.quiet) return false;
    if (this.quiet()) {this.emit();this.arm();return false;}
    const inactive=this.clock.now()-this.lastActive;
    const pool=['LOOKING','STRETCH',...(inactive>=75000?['YAWN']:[]),...(inactive>=180000?['SLEEPING']:[]),...(this.options.walk?['WALKING']:[])].filter(b=>b!==this.previous);
    const b=pool[Math.floor(this.random()*pool.length)]||'LOOKING';
    this.previous=b;
    return this.enter(b,{direction:b==='LOOKING'?this.direction():(this.random()<0.5?-1:1)});
  }
  drag(value) {
    if (this.dragging===value) return;
    if (priorities[this.base.behavior]===1) this.base={behavior:'IDLE'};
    this.lastActive=this.clock.now();
    this.dragging=value;
    this.arm();
    this.emit();
  }
  suggest(s) {
    if (!this.options.bubbles || !this.visible || this.quiet() || priorities[this.state]>=2) return false;
    return this.enter('CURIOUS',{text:s.text,reminder:s.kind});
  }
  reset(count=0,text='') {
    this.enter(count?'WAITING_CONFIRMATION':'IDLE',{count,text:count?(text || '还有 '+count+' 个需要你确认'):text});
  }
  begin(behavior,text) { return this.enter(behavior,{text,progress:0}); }
  progress(p) {
    if (priorities[this.base.behavior]!==4 || !p || p.phase==='done') return;
    const phases={scan:'SCANNING',read:'THINKING',topics:'THINKING',move:'WORKING',
      moved:'CARRYING',moveFailed:'WORKING',layout:'WORKING',restored:'RESTORING',restoreFailed:'RESTORING'};
    const behavior=phases[p.phase];
    if (!behavior) return;
    if (this.base.behavior==='CARRYING' && p.phase==='move') return;
    const now=this.clock.now();
    const sameGroup=['WORKING','CARRYING'].includes(behavior) && ['WORKING','CARRYING'].includes(this.base.behavior);
    if ((this.base.behavior===behavior || sameGroup && this.base.completed!==undefined) &&
        now-this.last<110 && p.index!==1 && p.index!==p.total && !p.phase.endsWith('Failed')) return;
    const restored=p.phase==='restored'||p.phase==='restoreFailed';
    const completed=p.completed ?? (p.phase==='move'?Math.max(0,p.index-1):p.index);
    const progress=p.total ? Math.min(1,Math.max(0,completed/p.total)) : 0;
    const text=p.text || (restored?'已恢复 ':'已归档 ')+(completed||0)+' / '+p.total+
      (p.phase.endsWith('Failed')?' · 有文件需核对':'');
    this.enter(behavior,{text,progress,completed,total:p.total});
  }
  finish({failed=0,pending=0,moved=0,warning=false,success=false,...data}={}) {
    let state='IDLE';
    if (failed || warning) state=moved?'PARTIAL_SUCCESS':'ERROR';
    else if (pending) state='WAITING_CONFIRMATION';
    else if (moved || success) state='SUCCESS';
    return this.enter(state,{...data,failed,count:pending,moved});
  }
  dispose() {
    this.stopped=true;
    this.clock.clear(this.timer);
    this.timer=null;
  }
}
module.exports={PetBehaviorController,priorities,defaults,durations};
