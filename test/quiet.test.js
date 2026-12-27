'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {blocks,presentationPause}=require('../src/main/quiet');
test('quiet-time reminders yield to a requested task, locked and full-screen states never do',()=>{
  for(const state of [1,2,3,4,7]){
    assert.equal(blocks(state),true);
    assert.equal(blocks(state,true),true);
  }
  assert.equal(blocks(6),true);
  assert.equal(blocks(6,true),false);
  assert.equal(blocks(5),false);
});
test('only a pet hidden by a full-screen transition is automatically returned',()=>{
  let active=true;
  const api=presentationPause(()=>active);
  const pet={shown:true,hidden:0,isVisible(){return this.shown;},isDestroyed:()=>false,
    hide(){this.hidden++;this.shown=false;}};
  let shows=0;
  const show=()=>{shows++;pet.shown=true;};
  api.sync(pet,show);api.sync(pet,show);
  assert.equal(pet.hidden,1);
  assert.ok(api.pending(pet));
  active=false;
  api.sync(pet,show);api.sync(pet,show);
  assert.equal(shows,1);
  active=true;
  api.sync(pet,show);
  api.cancel(pet);
  active=false;
  api.sync(pet,show);
  assert.equal(shows,1);
  // A user-hidden pet and a stale (destroyed) window stay hidden.
  active=true;
  api.sync(pet,show);
  assert.equal(api.pending(pet),false);
  assert.equal(api.defer(pet),true);
  pet.isDestroyed=()=>true;
  active=false;
  api.sync(pet,show);
  assert.equal(shows,1);
});
