'use strict';
// Version 1 is the source-preview film. Preserve its own pickup and release
// times even when reviewing a capture in the same (0.8.0) checkout.
const assert=require('node:assert/strict');
const {planTrip}=require('../../src/renderer/pet/journey');
const motionRevision=2;

function verifyDuration(trip,revision){
  const {routes,config,duration}=trip;
  const active=planTrip(routes,config);
  if(revision===motionRevision){
    assert.equal(active.duration,duration);
    return;
  }
  assert.equal(revision,1,'Unknown movement revision. Re-record with this checkout.');
  // The preview recorder only generated regular, full desktop trips.
  assert.ok(!config.simple&&!config.near&&!config.fast);
  const preview={PICKING_UP:345,DROPPING:355};
  const total=active.frames.reduce((ms,f)=>ms+(preview[f.action]??f.duration),0);
  assert.equal(total/Math.max(1,total/8180),duration,'Preview trip timing mismatch');
}
// These recordings move many files into a few folders, then back to
// distinct icons. A loaded cart is valid only for one shared destination.
function verifyCargo(trip,actions,revision=motionRevision){
  assert.ok(actions.has('CARRYING-file'),'Missing single receipt');
  assert.ok(actions.has('DELIVERED-'),'Missing delivery');
  assert.ok(revision===1||revision===motionRevision);
  const routes=trip.routes;
  if(!trip.undo||revision===1){
    assert.ok(actions.has('CARRYING-cart'),'No observed cart');
    assert.ok(routes.some(r=>r.count>1),'Cart has no group');
    return;
  }
  assert.equal(routes.length,3,'Expected three independent returns');
  assert.ok(routes.every(r=>r.undo&&r.count===1&&r.taskId&&Number.isFinite(r.targetPosition?.x)&&Number.isFinite(r.targetPosition?.y)));
  assert.equal(new Set(routes.map(r=>r.taskId)).size,3);
  assert.equal(new Set(routes.map(r=>r.targetPosition.x+','+r.targetPosition.y)).size,3);
  assert.ok(!actions.has('CARRYING-cart'),'A cart cannot unload different originals at one icon');
}
module.exports={motionRevision,verifyDuration,verifyCargo};
