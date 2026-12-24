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
