'use strict';
// Invoked only by --demo, with the fresh profile created by main.js. The
// launcher proof uses the bundled example and never opens a user file.
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const {createCanvas,loadImage}=require('@napi-rs/canvas');
const {CarryOperation}=require('./carry-events');
const {planTrip,drawJourney}=require('../renderer/pet/journey');

async function createPhoto(vision,gallery,example) {
  const r=await vision.run({id:'demo-kitten',mode:'auto',locate:true,bytes:fs.readFileSync(example)});
  assert.ok(r.ok&&r.provider==='u2netp','Bundled CPU model failed or fell back: '+(r.provider||r.code||r.error));
  const {width:w,height:h,data,alpha}=r;
  assert.equal(alpha.length,w*h);
  assert.equal(data.length,w*h*4);
  const src=createCanvas(w,h),c=src.getContext('2d'),frame=c.createImageData(w,h);
  frame.data.set(data);
  let opaque=0,clear=0,x0=w,x1=-1,y0=h,y1=-1;
  for(let p=0;p<alpha.length;p++){
    frame.data[4*p+3]=alpha[p];
    if(alpha[p]<16)clear++;
    if(alpha[p]>224)opaque++;
    if(alpha[p]<=16)continue;
    const x=p%w,y=Math.floor(p/w);
    x0=Math.min(x,x0);x1=Math.max(x,x1);y0=Math.min(y,y0);y1=Math.max(y,y1);
  }
  assert.ok(clear>w*h/50&&opaque>w*h/50,'Unexpected model alpha coverage');
  c.putImageData(frame,0,0);
  const out=createCanvas(400,400),bw=x1-x0+1,bh=y1-y0+1,k=364/Math.max(bw,bh);
  out.getContext('2d').drawImage(src,x0,y0,bw,bh,200-bw*k/2,396-bh*k,bw*k,bh*k);
  const pet=gallery.select({kind:'custom',source:'photo',dataUrl:out.toDataURL('image/png')},
    bytes=>bytes.equals(out.toBuffer('image/png')));
  const id=gallery.list(pet).current;
  assert.match(id,/^pet-photo-[a-f0-9]{64}\.png$/);
  const file=gallery.select({kind:'saved',id}).file;
  const image=await loadImage(fs.readFileSync(file));
  assert.ok(image.width===400&&image.height===400);
  const head=require('../renderer/creator/head');
  assert.ok(r.head?.box&&r.head.score>=.3,'Packaged head detector returned no proposal');
  const proposed=head.propose(r.head,null,w,h,alpha);
  const result=head.render(src,proposed,0,createCanvas,r.head.body);
  assert.ok(result?.bounds?.w>.2&&result.bounds.h>.2);
  const cut=head.outline(result.canvas,5,createCanvas);
  const buddy={source:'buddy',image:cut,style:{body:r.head.body,neck:'scarf',pack:true,
    ratio:70,bounds:result.bounds,tone:result.tone},size:92};
  return {id,provider:r.provider,clear,opaque,pixels:w*h,proposal:r.head,
    image:{photo:{source:'photo',image},buddy}};
}

function renderTrip(batch,undo,images,dir) {
  const event=renderStrip(batch,undo,images.buddy,dir,'buddy-');
  assert.equal(renderStrip(batch,undo,images.photo,dir,''),event);
  return event;
}

function renderStrip(batch,undo,costume,dir,prefix) {
  const done=new CarryOperation({undo}).finish({batch,items:batch.items});
  assert.equal(done.routes.length,1);
  const trip=planTrip(done.routes,{near:true});
  const actions=['RUNNING','PICKING_UP','CARRYING','DROPPING','DELIVERED','RETURNING'];
  const strip=createCanvas(220*actions.length,212);
  const ctx=strip.getContext('2d');
  for(const [i,action] of actions.entries()){
    const f=trip.frames.find(f=>f.action===action);
    const sprite=createCanvas(220,212);
    const a=drawJourney(sprite.getContext('2d'),trip,(f.start+f.duration*.55)/trip.speed,costume);
    assert.equal(a.action,action);
    assert.equal(a.f.r.undo,undo);
    if(action==='CARRYING')assert.equal(a.hold,'file');
    if(action==='DELIVERED'||action==='RETURNING')assert.equal(a.hold,null);
    ctx.drawImage(sprite,i*220,0);
  }
  assert.equal(drawJourney(ctx,trip,trip.duration),null);
  fs.writeFileSync(path.join(dir,prefix+(undo?'undo.png':'move.png')),strip.toBuffer('image/png'),{flag:'wx'});
  return done.eventType;
}

module.exports={createPhoto,renderTrip};
