'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {createCanvas}=require('@napi-rs/canvas');
const path=require('node:path'),fs=require('node:fs');
const {probe,decode,tensor,MAX_BYTES}=require('../src/vision/preprocessing');
const {refine,quality}=require('../src/vision/alpha');
const {segment,dispose}=require('../src/vision/provider');
const {create}=require('../src/vision/onnx-segmenter');
function fixture(alpha=false){
 const c=createCanvas(160,96),g=c.getContext('2d');
 if(!alpha){g.fillStyle='#e8f4f4';g.fillRect(0,0,160,96);}
 g.fillStyle='#2a5444';g.fillRect(10,10,60,60);
 return c;
}
function exif(data,angle){
 const marker=Buffer.from('ffe100224578696600004d4d002a00000008000101120003000000010001000000000000','hex');
 marker.writeUInt16BE(angle,28);
 return Buffer.concat([data.subarray(0,2),marker,data.subarray(2)]);
}
test('decode JPEG and honor all EXIF transforms without changing user bytes',async()=>{
 for(let a=1;a<=8;a++) {
   const input=exif(fixture().toBuffer('image/jpeg'),a),copy=Buffer.from(input);
   const d=await decode(input);
   assert.equal(probe(input).orientation,a);
   assert.equal(d.width,a>4?96:160);
   assert.equal(d.height,a>4?160:96);
   const [x,y]=[[25,25],[135,25],[135,71],[25,71],[25,25],[71,25],[71,135],[25,135]][a-1];
   assert.ok(d.data[4*(x+d.width*y)]<100,a);
   assert.deepEqual(input,copy);
 }
});
test('reject fake, corrupt, excessive and animated input before editing',async()=>{
 const png=fixture().toBuffer('image/png'),large=Buffer.from(png);
 large.writeUInt32BE(40000,16);
 for(const bad of [Buffer.alloc(0),Buffer.from('pretend.jpg'),png.slice(0,27),Buffer.from('ffd8ffda','hex'),large,Buffer.alloc(MAX_BYTES+1)])
  await assert.rejects(decode(bad));
});
test('transparent visual stays unchanged, blank images do not silently save an empty mask',async()=>{
 const file=fixture(true).toBuffer('image/png');
 const d=await decode(file),r=await segment({bytes:file,mode:'auto'});
 assert.equal(r.provider,'transparent');
 assert.deepEqual([...r.alpha],Array.from(d.data).filter((a,n)=>n%4===3));
 assert.equal(quality(new Uint8Array(30),6,5).valid,false);
 await assert.rejects(segment({bytes:createCanvas(30,30).toBuffer('image/png'),mode:'auto'}),/透明|内容/);
});
test('RGB letterbox, normalization, shape checks and soft edges',()=>{
 const data=Uint8ClampedArray.from([255,0,0,255,0,255,0,255]);
 const v=tensor({width:2,height:1,data});
 assert.equal(v.input.length,3*320*320);
 assert.equal(v.top,80);assert.equal(v.left,0);
 assert.ok(Math.abs(v.input[80*320]-(1-.485)/.229)<1e-4);
 assert.throws(()=>refine(new Float32Array(8),v,{width:2,height:1,data}));
 assert.throws(()=>refine(new Float32Array(320*320).fill(NaN),v,{width:2,height:1,data}));
 const img={width:24,height:24,data:new Uint8ClampedArray(24*24*4).fill(255)};
 const logits=Float32Array.from({length:320*320},(_,i)=>(i%320)/319);
 const a=refine(logits,tensor(img),img);
 assert.ok(a.some(x=>x>16&&x<230));assert.ok(a[3]<a[20]);
 assert.ok(!quality(a,24,24).empty);
});
test('real CPU session validates model, reuses, releases, and missing weights degrade to old algorithm',async()=>{
 const model=await create();
 try{
  const im=await decode(fixture().toBuffer('image/jpeg'));
  const out=await model.segment(im);
  assert.equal(out.alpha.length,160*96);
  assert.equal(out.provider,'u2netp');
  assert.ok(out.alpha.some(a=>a>128));
 }finally{await model.dispose();}
 await assert.rejects(create('u2netp',{file:__filename}),/校验/);
 const fallback=await segment({bytes:fixture().toBuffer('image/png'),mode:'auto'},async()=>{throw Error('missing');});
 assert.equal(fallback.provider,'traditional');
 assert.ok(fallback.warnings.length);
 assert.equal(fallback.alpha[0],0);
 await dispose();
});

test('unavailable native runtime offers a local alternative without leaking its file path',async()=>{
 const unavailable=async()=>{throw Object.assign(new Error('sensitive loader path'),{code:'ERR_DLOPEN_FAILED'});};
 const r=await segment({bytes:fixture().toBuffer('image/png'),mode:'auto'},unavailable);
 assert.equal(r.provider,'traditional');
 assert.match(r.warnings[0],/Visual C\+\+ x64/);
 assert.doesNotMatch(r.warnings.join(' '),/sensitive/);
});
