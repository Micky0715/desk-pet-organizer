'use strict';
(()=>{
const canvas=document.getElementById('layer');
const c=canvas.getContext('2d');
const bg=document.getElementById('stop').getContext('2d');
let trip,actor,id,start,frame,position,frames=0;

// A software-composited full desktop bitmap can cost tens of MiB per
// refresh. Reuse two small planes, with anchors on backing pixel boundaries.
function layer(ctx,width,height,baseline){
  const ratio=Math.min(devicePixelRatio,2), sheet=ctx.canvas;
  sheet.width=Math.round(width*ratio);sheet.height=Math.round(height*ratio);
  sheet.style.width=width+'px';sheet.style.height=height+'px';
  return at=>{
    const x=Math.round((at.x-width*.5)*ratio);
    const y=Math.round((at.y-baseline)*ratio);
    ctx.resetTransform();
    ctx.clearRect(0,0,sheet.width,sheet.height);
    ctx.setTransform(ratio,0,0,ratio,-x,-y);
    sheet.style.transform='translate3d('+x/ratio+'px,'+y/ratio+'px,0)';
  };
}
let ticks;
function stop(){cancelAnimationFrame(frame);window.trip.stop(id);}
function finish(ms){
  if(!ticks?.length)return stop();
  const gaps=ticks.map((n,i)=>(ticks[i+1]??ms)-n).sort((a,b)=>a-b);
  const q=p=>Math.round(gaps[Math.floor((gaps.length-1)*p)]*100)/100;
  window.trip.stop(id,{frames,ms:Math.round(ms*100)/100,p50:q(.5),p95:q(.95),worst:q(1)});
}
function draw(now){
  // Chromium's first frame timestamp can predate the IPC turn.
  const time=Math.max(0,now-start);
  const current=TidyJourney.drawJourney(c,trip,time,actor,position);
  if(!current)return finish(time);
  if(ticks)ticks.push(time);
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
  const first=TidyJourney.drawJourney(c,trip,0,actor,position);
  if(!first)return stop();
  requestAnimationFrame(()=>requestAnimationFrame(()=>window.trip.ready(id,true)));
});
window.trip.go(value=>{
  if(id!==value||!trip)return stop();
  start=performance.now();
  draw(start);
});
window.trip.init(async data=>{
  id=data.id;
  if(data.metrics)ticks=[];
  try{
    const area=data.rect;
    if(Math.abs(innerWidth-area.width)>3||Math.abs(innerHeight-area.height)>3){console.error('Viewport mismatch',innerWidth,innerHeight,area.width,area.height);return stop();}
    // Covers the cart, outstretched hand, full jump, bubbles and icon
    // interpolation at screen edges. Only one endpoint is shown at a time.
    const moveActor=layer(c,480,432,324);
    const moveIcon=layer(bg,168,168,84);
    position=(a,endpoint)=>{moveActor(a);moveIcon(endpoint);return bg;};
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
