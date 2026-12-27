'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {review,restore}=require('../src/renderer/creator/face-repair');

test('a sparse centre triggers review, native transparency and a removed background do not',()=>{
  const w=160,h=112,box={x:16,y:18,w:92,h:84};
  const original=new Uint8ClampedArray(w*h).fill(255);
  const mask=new Uint8ClampedArray(w*h);
  assert.deepEqual(review(original,mask,w,h,box),{missing:true,partial:true});
  assert.deepEqual(review(mask.slice(),mask,w,h,box),{missing:false,partial:false});
  for(let y=30;y<95;y++)for(let x=25;x<102;x++)mask[y*w+x]=255;
  assert.deepEqual(review(original,mask,w,h,box),{missing:false,partial:false});
  for(let y=40;y<60;y++)for(let x=39;x<60;x++)mask[y*w+x]=0;
  assert.deepEqual(review(original,mask,w,h,box),{missing:false,partial:true});
});
test('restore is additive, feathered, undoable and limited to the current unrotated selection',()=>{
  const w=120,h=100,b={x:10,y:15,w:100,h:70};
  const original=new Uint8ClampedArray(w*h).fill(255);
  original[50*w+52]=108;
  original[50*w+55]=0;
  const cut=new Uint8ClampedArray(w*h);
  cut[50*w+13]=252;cut[0]=234;
  const start=cut.slice(),source=original.slice();
  const next=restore(original,cut,w,h,b);
  assert.deepEqual(cut,start);assert.deepEqual(original,source);
  assert.equal(next[50*w+52],108);assert.equal(next[50*w+55],0);
  assert.equal(next[50*w+60],255);assert.equal(next[50*w+13],252);
  assert.ok(next[50*w+15]>0&&next[50*w+15]<255);
  assert.equal(next[0],234);assert.equal(next[12*w+57],0);
  assert.equal(next[15*w+10],0);
  assert.deepEqual(review(original,next,w,h,b),{missing:false,partial:false});
  assert.equal(restore(original,next,w,h,b),null);
  assert.throws(()=>restore(original,cut,w,h,{...b,x:-1}),RangeError);
  assert.throws(()=>review(original,cut,w,9,b),RangeError);
});
test('a partial repair fills an enclosed gap while leaving background between the ears clear',()=>{
  const w=120,h=128,b={x:14,y:15,w:96,h:92};
  const raw=new Uint8ClampedArray(w*h).fill(255),mask=raw.slice();
  for(let y=0;y<46;y++)for(let x=52;x<70;x++)mask[y*w+x]=0;
  for(let y=54;y<62;y++)for(let x=38;x<46;x++)mask[y*w+x]=0;
  const next=restore(raw,mask,w,h,b);
  assert.equal(next[57*w+41],255);
  assert.equal(next[45*w+56],0);
  assert.equal(restore(raw,next,w,h,b),null);
});
