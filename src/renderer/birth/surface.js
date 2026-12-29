'use strict';
const canvas=document.getElementById('effects');
const actor=document.getElementById('ink');
const ctx=canvas.getContext('2d');
const frame=()=>new Promise(requestAnimationFrame);
const heap=()=>performance.memory?.usedJSHeapSize||null;
const round=n=>Math.round(n*100)/100;
let route,origin,crop,portrait,ratio,settling=false;

async function decode(url,size){
  const image=new Image();
  image.src=url;
  await image.decode();
  if(image.naturalWidth!==size||image.naturalHeight!==size)throw Error('Invalid image');
  return image;
}
async function load(data){
  route=data.path;
  origin=data.bounds;
  crop=data.box;
  const [background,lines,pet]=await Promise.all([
    decode(data.drawing.paint,480),decode(data.drawing.ink,480),decode(data.url,400)
  ]);
  // Only the small effect sheet changes each frame. Keep the actual ink
  // in one compositor layer and animate its transform. A 4K monitor no
  // longer requires re-uploading a scene-sized canvas at every tick.
  actor.width=crop.w;actor.height=crop.h;
  const layers=actor.getContext('2d');
  layers.drawImage(background,-crop.x,-crop.y);
  layers.drawImage(lines,-crop.x,-crop.y);
  portrait=pet;
  ratio=Math.min(devicePixelRatio,2);
  canvas.width=canvas.height=Math.round(256*ratio);
  ctx.lineJoin=ctx.lineCap='round';
}

function moveInk(p){
  const b=route.end;
  if(!settling&&p.t>=880){
    // Swap the backing pixels once, during descent, on the same canvas.
    // Match the exported portrait's 4 px inset at the handoff.
    actor.width=actor.height=400;
    actor.getContext('2d').drawImage(portrait,0,0);
    settling=true;
  }
  const sx=settling ? .375*p.width/b.width:p.width/crop.w;
  const sy=settling ? .375*p.height/b.height:p.height/crop.h;
  const tx=p.x-origin.x,ty=p.y-origin.y;
  const anchor=settling?396:crop.h;
  actor.style.visibility='visible';
  actor.style.transform='translate3d('+tx+'px,'+ty+'px,0) rotate('+p.rotation+
    'rad) scale('+sx+','+sy+') translate('+(-actor.width/2)+'px,'+(-anchor)+'px)';
}

function ellipse(x,y,rx,ry,fill){
  ctx.beginPath();
  ctx.ellipse(x,y,rx,ry,0,0,Math.PI*2);
  ctx.fillStyle=fill;
  ctx.fill();
}
function glint(x,y,s){
  if(s<.01)return;
  ctx.save();
  ctx.translate(x,y);
  ctx.scale(s,s);
  ctx.beginPath();
  ctx.moveTo(0,-12);
  for(let i=0;i<4;i++){
    ctx.quadraticCurveTo(1,-1,12,0);
    ctx.rotate(Math.PI/2);
  }
  ctx.closePath();
  ctx.fillStyle='#ffcb55';ctx.fill();
  ctx.lineWidth=2;ctx.strokeStyle='#fffdf4';ctx.stroke();
  ctx.restore();
}
function reaction(p){
  const k=Math.max(p.heart,p.ask);
  if(k<.001)return;
  const heart=p.heart>p.ask;
  ctx.save();
  ctx.translate(p.x-(heart?-1:1)*p.dir*Math.max(36,.34*p.width),p.y-Math.max(48,p.height)-20-7*k);
  ctx.scale(Math.min(1.06,k*1.9),Math.min(1.06,k*1.9));
  ctx.rotate((heart?.15:-.17)*p.dir);
  if(heart){
    ctx.beginPath();
    ctx.moveTo(0,16);
    ctx.bezierCurveTo(-36,-5,-10,-27,0,-10);
    ctx.bezierCurveTo(10,-27,36,-5,0,16);
    ctx.fillStyle='#f67471';ctx.fill();
    ctx.strokeStyle='#fffdf4';ctx.lineWidth=3;ctx.stroke();
  }else{
    ellipse(0,1,19,19,'#49372726');
    ellipse(0,-1,18,18,'#fff7d9');
    ctx.strokeStyle='#53392b';ctx.lineWidth=2;ctx.stroke();
    ctx.beginPath();ctx.moveTo(-5.5,-6);
    ctx.bezierCurveTo(-4,-15,11,-10,4,-3);
    ctx.quadraticCurveTo(0,0,0,2);
    ctx.lineWidth=3.5;ctx.stroke();
    ellipse(0,8,2.1,2.1,'#53392b');
  }
  ctx.restore();
}
function paint(time){
  const p=TidyBirth.sample(route,time);
  const {x,y,width:w,height:h,shadow,dust,wake}=p;
  const b=route.end;
  moveInk(p);
  if(!shadow&&!wake&&time!==0){
    canvas.style.visibility='hidden';
    return p.phase;
  }
  // The ground shadow stays pinned to the destination during descent.
  // Clear it independently of the moving figure so alpha never builds up.
  const x0=Math.floor(shadow?b.x-128:x+p.dir*w*.42-128);
  const y0=Math.floor(shadow?b.y-225:y-h-85);
  canvas.style.visibility='visible';
  canvas.style.transform='translate3d('+(x0-origin.x)+'px,'+(y0-origin.y)+'px,0)';
  ctx.setTransform(canvas.width/256,0,0,canvas.height/256,0,0);
  ctx.clearRect(0,0,256,256);
  ctx.translate(-x0,-y0);
  if(shadow>0){
    ellipse(b.x,b.y+2.125,45*(.68+.32*shadow),5,'rgba(41,37,34,'+(.17*shadow)+')');
  }
  if(dust>0&&dust<1){
    for(const d of [-1,1]){
      const lead=1-(1-dust)**2;
      const edge=b.x+d*(b.width*.29+lead*33);
      ellipse(edge,b.y-9*lead,7*(1-dust),4*(1-dust),'#fffdf0e0');
      ellipse(edge+8*d,b.y-21*lead,4*(1-dust),4*(1-dust),'#ffe7b8');
    }
  }
  glint(x+p.dir*w*.42,y-h-14,wake*.93);
  glint(x+p.dir*(w*.42+19),y-h+1,wake*.49);
  reaction(p);
  return p.phase;
}
async function jump(){
  const heapStart=heap();
  const dt=[],stages={};
  let prev=await frame(),start=prev;
  for(;;){
    const now=await frame();
    const t=now-start;
    const phase=paint(t);
    stages[phase]=(stages[phase]||0)+1;
    dt.push(now-prev);
    prev=now;
    if(t>=TidyBirth.duration)break;
  }
  dt.sort((a,b)=>a-b);
  const q=u=>round(dt[Math.ceil(dt.length*u)-1]);
  return {frames:dt.length,ms:round(prev-start),p50:q(.5),p95:q(.95),worst:q(1),
    stages,heapStart,heapEnd:heap(),pixelRatio:round(ratio)};
}
window.handoff.onStep(async data=>{
  const {id,step}=data;
  try{
    let value;
    if(step==='load')await load(data);
    else if(step==='present'){
      await frame();
      if(data.warmup>0)await new Promise(resolve=>setTimeout(resolve,data.warmup));
      paint(0);await frame();await frame();
    }
    else if(step==='jump')value=await jump();
    else return;
    window.handoff.reply({id,step,value});
  }catch{window.handoff.reply({id,step,failed:true});}
});
