'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createCanvas}=require('@napi-rs/canvas');
const head=require('../src/renderer/creator/head');
const {decodeProposals}=require('../src/vision/head-detector');

test('head proposals reverse letterbox padding and return a low-confidence fallback',()=>{
  const p=new Float32Array(2400).fill(-10);
  const j=10*20+9;
  [4,.25,-.25,Math.log(1.5),0,-4].forEach((v,k)=>p[k*400+j]=v);
  const area=decodeProposals(p,{width:800,height:400,left:0,top:40,rw:160,rh:80});
  assert.equal(area.body,'cat');
  assert.ok(Math.abs(area.box.x-220)<.01&&Math.abs(area.box.y-80)<.01);
  assert.ok(Math.abs(area.box.w-360)<.01&&Math.abs(area.box.h-240)<.01);
  assert.equal(decodeProposals(new Float32Array(2400).fill(-20),{width:32,height:20,left:0,top:30,rw:160,rh:100}),null);
  assert.equal(decodeProposals(p.fill(NaN),{width:32,height:32,left:0,top:0,rw:160,rh:160}),null);
});

test('manual head rectangles, zoom and a missing proposal always stay on the image',()=>{
  const w=51,h=80;
  for (const r of [{x:-20,y:-10,w:70,h:300},{x:50,y:70,w:33,h:32},{x:2,y:3,w:1,h:1}]){
    const b=head.clampBox(r,w,h);
    assert.ok(b.w>=8&&b.h>=8&&b.x>=0&&b.y>=0&&b.x+b.w<=w&&b.y+b.h<=h);
  }
  const b=head.propose(null,{x:10,y:5,w:30,h:72},w,h);
  assert.ok(b.w>=20&&b.h<=55&&b.y<14);
  const z=head.zoom(b,1.5,w,h);
  assert.ok(z.w<b.w&&z.h<b.h);
  assert.deepEqual(head.clampBox({x:0,y:0,w:1,h:1},1,1),{x:0,y:0,w:1,h:1});
});

test('head render preserves the working photo, maps manual eyes through rotation, clips the neck only',()=>{
  const canvas=createCanvas(200,240),g=canvas.getContext('2d');
  g.fillStyle='#d59a56';g.fillRect(0,0,200,240);
  const bytes=canvas.toBuffer('image/png');
  const a={x:0,y:0,w:200,h:200};
  const r=head.render(canvas,a,0,createCanvas);
  assert.deepEqual(canvas.toBuffer('image/png'),bytes);
  assert.equal(r.canvas.width,400);
  assert.equal(r.tone,'#d59a56');
  assert.ok(r.canvas.getContext('2d').getImageData(15,380,1,1).data[3]===0);
  assert.ok(r.canvas.getContext('2d').getImageData(200,200,1,1).data[3]>245);
  const eyes=[{x:64,y:103},{x:144,y:103}];
  const raw=head.mapEyes(r,eyes);
  assert.ok(raw[0].x<raw[1].x&&Math.abs(raw[0].y-raw[1].y)<.001);
  const rotated=head.mapEyes(head.render(canvas,a,17,createCanvas),eyes);
  assert.ok(rotated[0].y<rotated[1].y);
  assert.equal(head.mapEyes(r,[eyes[0],eyes[0]]),null);
  assert.equal(head.mapEyes(r,[eyes[0],{x:250,y:188}]),null);
  assert.equal(head.render(createCanvas(200,200),a,0,createCanvas),null);
});

test('ear margin follows the first foreground gap, never a second subject or the torso',()=>{
  const alpha=new Uint8Array(200*200);
  for(let y=27;y<188;y++)for(let x=39;x<151;x++)alpha[y*200+x]=255;
  for(let y=36;y<120;y++)for(let x=160;x<180;x++)alpha[y*200+x]=255;
  const box={x:50,y:39,w:95,h:110};
  const b=head.protectEars(box,alpha,200,200);
  assert.ok(b.x<39&&b.x+b.w>151&&b.x+b.w<160&&b.y<27);
  assert.equal(b.y+b.h,box.y+box.h);
  assert.deepEqual(head.protectEars(box,alpha.fill(255),200,200),box);
  assert.deepEqual(head.protectEars(box,null,200,200),box);
});

test('reflected head votes preserve left and right and never merge disjoint faces',()=>{
  const {combine}=require('../src/vision/head-detector');
  const a={box:{x:12,y:10,w:30,h:28},score:.72,probability:.08,body:'cat'};
  const b={...a,box:{...a.box,x:58}};
  assert.deepEqual(combine(a,b,100).box,a.box);
  assert.deepEqual(combine(null,b,100).box,a.box);
  assert.deepEqual(combine(a,{...a,score:.66},100),a);
  assert.equal(combine(null,null,100),null);
});

test('cat crop leaves space for the ears and cuts inside the shoulder below the cheek',()=>{
  const canvas=createCanvas(400,400),g=canvas.getContext('2d');
  g.fillStyle='#c59a47';g.fillRect(0,0,400,400);
  const a={x:0,y:0,w:400,h:400};
  const cat=head.render(canvas,a,0,createCanvas,'cat').pixels;
  const dog=head.render(canvas,a,0,createCanvas,'dog').pixels;
  const alpha=(pixels,x,y)=>pixels[(y*400+x)*4+3];
  for(const x of [32,367]){
    assert.equal(alpha(cat,x,65),255);
    assert.equal(alpha(cat,x,257),0);
    assert.equal(alpha(dog,x,257),255);
  }
  assert.ok(alpha(cat,200,390)>240);
});
