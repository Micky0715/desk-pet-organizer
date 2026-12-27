'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createCanvas}=require('@napi-rs/canvas');
const {floodFill}=require('../src/renderer/creator/fill');

function sheet(width=5,height=5){
  return {width,height,data:new Uint8ClampedArray(width*height*4)};
}
const at=(layer,x,y)=>[...layer.data.slice(4*(x+y*layer.width),4*(x+y*layer.width)+4)];
const set=(layer,x,y,rgba)=>layer.data.set(rgba,4*(x+y*layer.width));
const brown=[47,38,34,255], gold=[244,184,96,255];

test('bucket paints only the clicked region, including invisible RGB, without diagonal leaks',()=>{
  const ink=sheet(), paint=sheet();
  for(const p of [[1,2],[3,2],[2,1],[2,3]])set(ink,...p,brown);
  set(paint,2,2,[1,2,3,0]);
  const outline=ink.data.slice();
  assert.equal(floodFill(ink,paint,2.8,2.1,'#f4b860'),'paint');
  assert.deepEqual(at(paint,2,2),gold);
  assert.equal(paint.data.filter((c,i)=>i%4===3&&c>0).length,1);
  assert.deepEqual(ink.data,outline);
  assert.equal(floodFill(ink,paint,2,2,'#f4b860'),null);
  assert.equal(floodFill(ink,paint,2,2,'#ffffff'),'paint');
  assert.deepEqual(at(paint,2,2),[255,255,255,255]);
});

test('recolouring replaces the underpaint at soft boundaries and keeps separate linework intact',()=>{
  const ink=sheet(6,2),paint=sheet(6,2);
  for(let row=0;row<2;row++){
    set(ink,1,row,[47,38,34,128]);set(ink,2,row,brown);set(ink,5,row,brown);
  }
  floodFill(ink,paint,0,0,'#f4b860');
  assert.deepEqual(at(paint,1,1),gold);
  for(const x of [2,3,4,5])assert.equal(at(paint,x,1)[3],0);
  floodFill(ink,paint,0,1,'#0000ff');
  assert.deepEqual(at(paint,1,1),[0,0,255,255]);
  assert.deepEqual(at(ink,1,1),[47,38,34,128]);
  assert.equal(floodFill(ink,paint,2,0,'#f4b860'),'ink');
  assert.deepEqual(at(ink,2,1),gold);
  assert.deepEqual(at(ink,1,1),[244,184,96,128]);
  assert.deepEqual(at(ink,5,1),brown);
});

test('a real curved brush outline stays closed, isolated eyes and outer transparency survive',()=>{
  const g=createCanvas(480,480).getContext('2d');
  g.strokeStyle=g.fillStyle='#2f2622';g.lineWidth=2;
  g.beginPath();g.arc(239.6,240.8,182.2,0,2*Math.PI);g.stroke();
  g.fillRect(145,180,22,40);
  const ink=g.getImageData(0,0,480,480),paint=sheet(480,480);
  floodFill(ink,paint,230,240,'#f4b860');
  assert.deepEqual(at(paint,230,240),gold);
  assert.deepEqual(at(ink,154,186),brown);
  assert.equal(at(paint,0,0)[3],0);
  assert.equal(at(paint,425,240)[3],0);
  assert.ok(paint.data.filter((c,i)=>i%4===3&&c>0).length>100000);
});

test('the full transparent 480px canvas fills without recursion, row wrap or out-of-bounds taps',()=>{
  const ink=sheet(480,480),paint=sheet(480,480);
  for(const [x,y] of [[-1,2],[480,3],[3,480],[1,-.01],[NaN,1],[0,Infinity]]){
    assert.equal(floodFill(ink,paint,x,y,'#f4b860'),null);
  }
  assert.equal(floodFill(ink,paint,0,0,'invalid'),null);
  assert.equal(paint.data.some(Boolean),false);
  assert.equal(floodFill(ink,paint,479,479,'#f4b860'),'paint');
  assert.ok(paint.data.every((c,i)=>c===gold[i%4]));
  const a=sheet(3,2),b=sheet(3,2);
  set(a,1,0,brown);set(a,1,1,brown);
  floodFill(a,b,2,0,'#f4b860');
  assert.deepEqual(at(b,2,1),gold);
  assert.equal(at(b,0,1)[3],0);
});

test('separate existing paint colours stay separate even after an eraser opens a gap',()=>{
  const ink=sheet(5,1),paint=sheet(5,1);
  set(paint,1,0,brown);set(paint,2,0,brown);
  set(paint,3,0,[48,38,34,255]);
  floodFill(ink,paint,1,0,'#f4b860');
  assert.deepEqual(at(paint,2,0),gold);
  assert.deepEqual(at(paint,3,0),[48,38,34,255]);
  assert.equal(at(paint,0,0)[3],0);
});
