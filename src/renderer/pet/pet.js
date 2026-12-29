'use strict';
const stage = document.getElementById('stage');
const pet = document.getElementById('pet');
const wrap = document.getElementById('petWrap');
const bubble = document.getElementById('bubble');
const bubbleText = document.getElementById('bubbleText');
const progress = document.getElementById('progress');
const badge = document.getElementById('badge');

let status = { state: 'idle', text: '' };
let hintTimer = null;

function message(s) {
  if(!s.text)return '';
  if(!s.options?.english)return s.text;
  const tally=s.total?' '+s.completed+' / '+s.total:'';
  switch(s.behavior){
    case 'HAPPY':return s.welcome?'Hi! I think I’ll like it here.':'Here I am!';
    case 'CURIOUS':return s.reminder==='screenshots'?'New screenshots! Tidy them up?':'It’s a bit crowded. Want a hand?';
    case 'THINKING':case 'SCANNING':return 'Checking your files…';
    case 'WAITING_CONFIRMATION':return 'I need your help with '+s.count+' more.';
    case 'WORKING':case 'CARRYING':return 'Filed'+(tally||' files…');
    case 'RESTORING':return 'Putting things back…'+tally;
    case 'ERROR':case 'PARTIAL_SUCCESS':return 'Some items need a check. See history.';
    case 'SUCCESS':return s.restored?'Back in place · '+s.moved:s.moved?(s.moved>20?'Phew! ':'')+s.moved+' filed.':'All done!';
    default:return 'Ready when you are!';
  }
}
function render() {
  paint();
  if(arrival)return;
  stage.dataset.state=status.state;
  stage.dataset.behavior=status.behavior || 'IDLE';
  stage.dataset.quiet=String(!!status.quiet);
  stage.dataset.idle=String(status.options?.idle!==false);
  stage.style.setProperty('--dir',status.direction<0?'-1':'1');
  const text = message(status);
  document.getElementById('later').textContent=status.options?.english?'Later':'明天再说';
  document.getElementById('check').textContent=status.options?.english?'Preview':'看看建议';
  bubble.hidden = !text || status.quiet || status.options?.bubbles===false || status.behavior==='DRAGGING';
  bubbleText.textContent = text;
  document.getElementById('suggestion').hidden=status.behavior!=='CURIOUS';
  progress.hidden = status.state !== 'working' || !status.progress;
  progress.firstElementChild.style.width = `${Math.round((status.progress || 0) * 100)}%`;
  const showBadge = !status.quiet && (status.state === 'confirm' || status.state==='error') && status.count > 0;
  badge.hidden = !showBadge;
  badge.textContent = status.count > 99 ? '99+' : String(status.count || 0);
}

function flashHint(text) {
  if (status.options?.bubbles===false || status.quiet || status.text || status.behavior!=='IDLE') return;
  bubble.hidden = false;
  bubbleText.textContent = text;
  clearTimeout(hintTimer);
  hintTimer = setTimeout(render, 2200);
}

const actor=document.getElementById('actor');
const context=actor.getContext('2d');
const reduceQuery=matchMedia('(prefers-reduced-motion: reduce)');
const seed=Math.random()*997;
let tripData=null,traveling=false;
window.api.on('pet:traveling',value=>{
  traveling=value;
  if(!value&&active==='SUCCESS')epoch=performance.now();
  paint();
});
window.api.on('pet:trip',data=>{
  clearTimeout(frameTimer);
  const prior=tripData;
  tripData=data?{id:data.id,start:performance.now(),trip:data.config.near?
    TidyJourney.planTrip(data.routes,data.config):null}:null;
  stage.dataset.travel=data?.mode||'';
  stage.dataset.hold='';
  if(!data&&prior)epoch=performance.now();
  paint();
});
let costume,active,epoch=0,frameTimer,gesture,stopped=false;
// Hold the actual desktop renderer at the last pose until the glass has
// gone. The regular file-backed costume loads behind this already decoded
// frame. Do not use the old pet's idle clock to land the new drawing.
let arrival, covered=false;
function showStage(){
  stage.style.opacity=covered&&!arrival?'0':'';
}
window.api.on('pet:covered',value=>{covered=value;showStage();});
const nextPaint=()=>new Promise(requestAnimationFrame);
// A paint callback precedes presentation. On a busy Windows compositor
// the pet may still have transparent pixels when the next callback runs.
// Keep the flight surface at the identical final pose across several
// presentation opportunities. Both time and refresh count matter here.
async function holdLanding(id){
  const first=await nextPaint();
  for(let n=1;arrival?.id===id;n++){
    const tick=await nextPaint();
    if(n>=3&&tick-first>=96)return;
  }
}
window.api.on('birth:step',async({id,step,url,done,initial})=>{
  try{
    if(step==='pose'){
      const image=new Image();
      arrival={id,image};
      stage.style.visibility='hidden';
      showStage();
      image.src=url;
      await image.decode();
      if(arrival?.id!==id)return;
      clearTimeout(hintTimer);
      stage.dataset.arriving='true';
      stage.dataset.rig='HAND_DRAWN';
      bubble.hidden=badge.hidden=true;
      paint();
      if(!initial){await nextPaint();await nextPaint();}
    }else if(arrival?.id!==id)return;
    else if(step==='arrived'){
      stage.style.removeProperty('visibility');
      paint();
      await holdLanding(id);
      if(arrival?.id!==id)return;
    }else if(step==='release'){
      if(done){
        try{await pet.decode();}catch{}
        if(arrival?.id!==id)return;
        gesture=null;
        active=null;
      }
      arrival=null;
      if(done)covered=false;
      showStage();
      stage.style.removeProperty('visibility');
      delete stage.dataset.arriving;
      render();
      return;
    }else return;
    window.api.send('birth:reply',{id,step});
  }catch{window.api.send('birth:reply',{id,step,failed:true});}
});
function gestureFor(action,ms) {
  gesture={action,at:performance.now(),ms};
  paint();
}
function paint() {
  clearTimeout(frameTimer);
  if(stopped||!arrival&&!costume)return;
  if(arrival&&!arrival.image.naturalWidth)return;
  if(!arrival&&costume.source!=='builtin'&&(!pet.complete||!pet.naturalWidth))return;
  const clock=performance.now(),options=status.options||{};
  const behavior=status.behavior||'IDLE';
  if(active!==behavior){
    active=behavior;epoch=clock;
    if(!['IDLE','LOOKING','HAPPY'].includes(active))gesture=null;
  }
  if(gesture&&clock-gesture.at>=gesture.ms)gesture=null;
  const action=gesture?.action||active;
  const time=clock-(gesture?.at??epoch);
  const still=!!(status.quiet||options.reduced||reduceQuery.matches||(options.idle===false&&action==='IDLE'));
  const ratio=Math.min(devicePixelRatio,3);
  if(actor.width!==Math.round(220*ratio)||actor.height!==Math.round(212*ratio)){
    actor.width=Math.round(220*ratio);actor.height=Math.round(212*ratio);
  }
  context.setTransform(ratio,0,0,ratio,0,0);
  context.clearRect(0,0,220,212);
  if(arrival){
    TidyActor.drawActor(context,{x:110,y:204,size:150,source:'draw',image:arrival.image,
      pose:TidyActor.pose('IDLE',0,{still:true})});
    return;
  }
  if(tripData&&!still){
    const {trip,start,id}=tripData;
    // The panel and tray can skip a trip. Leave the empty home area click-through.
    stage.dataset.celebrating='false';
    if(!trip){stage.dataset.motion='OVERLAY';return;}
    const a=TidyJourney.drawJourney(context,trip,clock-start,{source:costume.source,style:costume.style,size:costume.size,image:pet,anchor:costume.anchor});
    if(!a){window.api.send('trip:stop',id);return;}
    stage.dataset.motion=a.action;stage.dataset.hold=a.hold||'';
    frameTimer=setTimeout(paint,25);
    return;
  }
  if(still&&tripData)window.api.send('trip:stop',tripData.id);
  const hasReceipt=traveling&&!still&&action==='CARRYING'&&status.completed>0;
  const waitForTrip=traveling&&action==='SUCCESS';
  const p=TidyActor.pose(waitForTrip?'NOTICE':action,time,{direction:status.direction,clock,seed,still});
  const size=costume.source==='buddy'?150*(costume.size||92)/100:150;
  TidyActor.drawActor(context,{x:110,y:204,size,source:costume.source,
    image:pet,pose:p,style:costume.style,anchor:costume.anchor,hold:hasReceipt?'file':null,
    drawProp:hasReceipt?(c,g)=>TidyJourney.paper(c,g,'document',size*TidyJourney.propScale(costume.source)/222,.05+.06*Math.sin(time*.014)):undefined});
  stage.dataset.hold=hasReceipt?'file':'';
  stage.dataset.rig=TidyActor.rigType(costume.source);
  stage.dataset.still=String(still);
  stage.dataset.celebrating=String(p.spark>0);
  stage.dataset.motion=waitForTrip?'NOTICE':action;
  if(still)return;
  const calm=action==='IDLE'||(time>2350&&['SUCCESS','HAPPY','SLEEPING','ERROR','PARTIAL_SUCCESS','WAITING_CONFIRMATION','CURIOUS'].includes(action));
  const interval=calm&&!p.close&&!TidyActor.blink(clock+115,seed)?125:33;
  frameTimer=setTimeout(paint,interval);
}
function imageChanged(r) {
  stage.dataset.kind=r.kind;
  costume={...r,source:r.source||(r.kind==='builtin'?'builtin':'draw')};
  pet.alt=r.name||'桌宠';
  pet.src=r.url;
  gesture=null;
  paint();
}
pet.addEventListener('load',paint);
reduceQuery.addEventListener('change',paint);
window.addEventListener('resize',paint);
window.addEventListener('pagehide',()=>{stopped=true;clearTimeout(frameTimer);});
window.api.invoke('pet:get').then(r=>{
  if(!costume)imageChanged(r);
  if(!status.behavior)status=r.status||status;
  render();
});
window.api.on('pet:image',imageChanged);
window.api.on('pet:gesture',({clicked})=>gestureFor(clicked?'PETTED':'LANDING',clicked?920:685));
window.api.on('pet:status', (s) => {
  clearTimeout(hintTimer);
  status = s;
  render();
});

// The main process owns both the cursor coordinates and click threshold.
let pointer = null;
wrap.addEventListener('pointerdown', (e) => {
  if (e.button !== 0 || !e.isPrimary || pointer !== null) return;
  wrap.setPointerCapture(e.pointerId);
  pointer = e.pointerId;
  // Capture the grip before IPC. A fast drag can finish before the main
  // process first reads the cursor. Only this initial local offset is used.
  window.api.send('pet:dragStart', {x:e.clientX, y:e.clientY});
});
function endDrag(id, cancelled) {
  if (pointer === null || id !== pointer) return;
  pointer = null;
  if (wrap.hasPointerCapture(id)) wrap.releasePointerCapture(id);
  window.api.send('pet:dragEnd', { cancelled });
}
wrap.addEventListener('pointermove', (e) => {
  if (e.pointerId !== pointer) return;
  if (!(e.buttons & 1)) return endDrag(e.pointerId, true);
  window.api.send('pet:dragMove');
});
wrap.addEventListener('pointerup', e => endDrag(e.pointerId, false));
wrap.addEventListener('pointercancel', e => endDrag(e.pointerId, true));
wrap.addEventListener('lostpointercapture', e => endDrag(e.pointerId, true));
window.addEventListener('blur', () => endDrag(pointer, true));
wrap.addEventListener('contextmenu', (e) => {
  e.preventDefault();
  window.api.send('pet:menu');
});
wrap.addEventListener('mouseenter', () => flashHint(status.options?.english?'Click to preview · Right-click for options':'点我预览 · 右键选文件夹'));
document.getElementById('later').onclick=e=>{
  e.stopPropagation();
  window.api.invoke('pet:dismiss');
};
bubble.addEventListener('click', () => {
  window.api.send('pet:click');
});
bubble.addEventListener('contextmenu', (e) => {
  e.preventDefault();
  window.api.send('pet:menu');
});
