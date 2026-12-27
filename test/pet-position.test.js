'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { SIZE, startDrag, dragPosition, visiblePosition } = require('../src/main/pet-position');
const primary = { workArea: { x:0, y:0, width:1536, height:912 }, scaleFactor:1.25 };
const secondary = { workArea: { x:-1280, y:-50, width:1280, height:680 }, scaleFactor:1.5 };
const screen = {
  getPrimaryDisplay: () => primary,
  getDisplayMatching: rect => rect.x < -110 ? secondary : primary,
  getDisplayNearestPoint: cursor => cursor.x < 0 ? secondary : primary,
};
test('drag has a click threshold and never compounds window movement', () => {
  const drag = startDrag({x:200, y:210}, {x:311, y:380});
  assert.equal(dragPosition(drag, {x:313,y:382},screen), null);
  assert.equal(drag.moved, false);
  const end = {x:580,y:382};
  assert.deepEqual(dragPosition(drag, end, screen), {x:469,y:212});
  assert.equal(drag.moved,true);
  for (let frame = 0; frame < 300; frame++) assert.equal(dragPosition(drag, {...end},screen), null);
  assert.deepEqual(dragPosition(drag, drag.start, screen), {x:200,y:210});
  assert.equal(drag.moved,true);
});
test('rapid horizontal flicks preserve the original vertical coordinate at fractional DPI', () => {
  let bounds={x:92,y:105};
  for(let i=0;i<100;i++) {
    const grip={x:bounds.x+109,y:bounds.y+176};
    const delayed={x:grip.x+(i%2?-83:83),y:grip.y-1};
    const drag=startDrag(bounds,delayed,grip);
    bounds=dragPosition(drag,delayed,screen);
    assert.deepEqual(bounds,{x:i%2?92:175,y:105});
  }
});
test('the entire window stays inside work areas at edges and across mixed-DPI monitors', () => {
  const drag = startDrag({x:300,y:0},{x:400,y:150});
  assert.deepEqual(dragPosition(drag,{x:0,y:0},screen), {x:0,y:0});
  assert.deepEqual(dragPosition(drag,{x:1535,y:960},screen), {x:1316,y:662});
  assert.deepEqual(dragPosition(drag,{x:700,y:180},screen), {x:600,y:30});
  assert.deepEqual(dragPosition(drag,{x:-260,y:260},screen), {x:-360,y:110});
  assert.deepEqual(dragPosition(drag,{x:-1,y:750},screen), {x:-220,y:380});
  assert.deepEqual(dragPosition(drag,{x:-1279,y:-50},screen), {x:-1280,y:-50});
  assert.deepEqual(dragPosition(drag,{x:500,y:420},screen,{width:221,height:251}), {x:400,y:270});
});
test('symmetric drags at 175% do not accumulate coordinate rounding across gestures',()=>{
  for(const factor of [1.25,1.5,1.75]){
    let pos={x:611,y:317};
    const point=(x,y)=>({x:Math.round(x/factor),y:Math.round(y/factor),
      physical:{x,y,id:1,scale:factor}});
    for(const axis of ['x','y'])for(const amount of [2,13,64,85,91,140]){
      for(let i=0;i<32;i++){
        const x=Math.round((pos.x+110)*factor),y=Math.round((pos.y+166)*factor);
        const delta=amount*(i%2===0?-1:1);
        const d=startDrag(pos,point(x,y));
        const move=dragPosition(d,point(x+(axis==='x'?delta:0),y+(axis==='y'?delta:0)),screen);
        if(amount===2)assert.equal(move,null);
        else pos=move;
      }
      assert.deepEqual(pos,{x:611,y:317});
    }
  }
});

test('unrelated samples, a late pointer-down and monitor transitions retain DIP clamping',()=>{
  const src={x:411,y:283,physical:{x:700,y:440,id:1,scale:1.75}};
  for(const p of [
    {...src.physical,x:0}, {...src.physical,x:712,id:2}, {...src.physical,x:715,scale:1.25},
  ]){
    const d=startDrag({x:301,y:117},src);
    assert.deepEqual(dragPosition(d,{x:422,y:283,physical:p},screen),{x:312,y:117});
  }
  const delayed=startDrag({x:301,y:117},src,{x:333,y:283});
  assert.deepEqual(dragPosition(delayed,src,screen),{x:379,y:117});
});

test('resume clamps saved positions and recovers disconnected or corrupt coordinates', () => {
  assert.deepEqual(visiblePosition(screen,{x:485,y:-178}), {x:485,y:0});
  assert.deepEqual(visiblePosition(screen,{x:-600,y:25}), {x:-600,y:25});
  assert.deepEqual(visiblePosition(screen,{x:1500,y:900}), {x:1316,y:662});
  const home = visiblePosition(screen,null);
  for (const bad of [{x:4,y:50000},{x:-3e10,y:42},{x:NaN,y:1},{x:'9',y:null}]) {
    assert.deepEqual(visiblePosition(screen,bad),home);
  }
  assert.deepEqual(visiblePosition({...screen,getDisplayMatching:()=>primary},{x:-600,y:25}),home);
  assert.deepEqual(visiblePosition(screen,null,{...SIZE,width:2000,height:1000}),{x:0,y:0});
});
