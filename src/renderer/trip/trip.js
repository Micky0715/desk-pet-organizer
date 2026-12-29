'use strict';
(()=>{
const canvas=document.getElementById('layer');
const c=canvas.getContext('2d');
let trip,actor,id,start,frame,previous,frames=0;
function stop(){cancelAnimationFrame(frame);window.trip.stop(id);}
function draw(now){
  // Chromium's first frame timestamp can predate the IPC turn.
  const time=Math.max(0,now-start);
  // Clear only the last actor and two icon regions, never the whole desktop.
  if(previous)for(const rect of previous)c.clearRect(...rect);
  const current=TidyJourney.drawJourney(c,trip,time,actor);
  if(!current)return stop();
  previous=TidyJourney.clearRegions(current);
  canvas.dataset.action=current.action;
  canvas.dataset.hold=current.hold||'';
  canvas.dataset.frames=++frames;
  frame=requestAnimationFrame(draw);
}
window.addEventListener('error',stop);
window.trip.adjust(change=>{
  if(!trip||!start||change.id!==id)return;
  if(TidyJourney.reaim(trip,change.taskId,change.target,performance.now()-start))canvas.dataset.calibrated='true';
});
window.trip.prime(value=>{
  if(id!==value||!trip)return stop();
  const first=TidyJourney.drawJourney(c,trip,0,actor);
  if(!first)return stop();
  previous=TidyJourney.clearRegions(first);
  requestAnimationFrame(()=>requestAnimationFrame(()=>window.trip.ready(id,true)));
});
window.trip.go(value=>{
  if(id!==value||!trip)return stop();
  start=performance.now();
  draw(start);
});
window.trip.init(async data=>{
  id=data.id;
  try{
    const {area}=data.config;
    if(Math.abs(innerWidth-area.width)>3||Math.abs(innerHeight-area.height)>3){console.error('Viewport mismatch',innerWidth,innerHeight,area.width,area.height);return stop();}
    const ratio=Math.min(devicePixelRatio,2,Math.sqrt(12500000/(innerWidth*innerHeight)));
    canvas.width=Math.round(innerWidth*ratio);canvas.height=Math.round(innerHeight*ratio);
    canvas.style.width=innerWidth+'px';canvas.style.height=innerHeight+'px';
    c.setTransform(ratio,0,0,ratio,0,0);
    // Decoding happens alongside the pet. Use the drawn paper if Windows
    // has no association or the image isn't ready before this trip starts.
    const icons=[];
    for(const route of data.routes){
      const url=data.typeIcons?.[route.taskId];
      if(!url?.startsWith('data:image/png;base64,'))continue;
      const icon=new Image();
      icon.src=url;
      icons.push(icon.decode().catch(()=>{}));
      route.icon=icon;
      route.iconSize=data.iconSize;
    }
    trip=TidyJourney.planTrip(data.routes,data.config);
    actor=data.costume;
    if(actor.source!=='builtin'){
      actor.image=new Image();
      actor.image.src=actor.url;
      await actor.image.decode();
    }
    if(icons.length)await Promise.race([Promise.all(icons),new Promise(ready=>setTimeout(ready,100))]);
    for(const r of data.routes)if(!r.icon?.complete||!r.icon.naturalWidth)delete r.icon;
    canvas.dataset.mode=data.mode;
    window.trip.ready(id);
  }catch(e){console.error('Trip initialization failed',e.name,e.message);stop();}
});
})();
