'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {PetBehaviorController,priorities,durations}=require('../src/core/pet-behavior');
const events=require('../src/main/task-events');

function fixture(params={}) {
  const states=[],queue=new Map();
  let t=0,id=0;
  const clock={
    now:()=>t,set:(fn,ms)=>{queue.set(++id,{fn,at:t+ms});return id;},clear:key=>queue.delete(key),
    tick(ms) {
      const until=t+ms;
      for (;;) {
        const first=[...queue].sort((a,b)=>a[1].at-b[1].at)[0];
        if (!first || first[1].at>until) break;
        t=first[1].at;
        queue.delete(first[0]);
        first[1].fn();
      }
      t=until;
    },
  };
  const pet=new PetBehaviorController({change:s=>states.push(s),clock,random:()=>0,...params});
  return {pet,clock,states,queue};
}

test('one idle timer, varied short actions and occasional cursor direction',()=>{
  const {pet,clock,queue}=fixture({direction:()=>-1});
  assert.equal(queue.size,1);
  clock.tick(12000);
  assert.equal(pet.state,'LOOKING');
  assert.equal(pet.snapshot().direction,-1);
  clock.tick(durations.LOOKING);
  assert.equal(pet.state,'IDLE');
  clock.tick(12000);
  assert.equal(pet.state,'STRETCH');
  pet.visibleChanged(false);
  assert.equal(queue.size,0);
  pet.visibleChanged(true);
  assert.equal(queue.size,1);
  pet.dispose();
  assert.equal(queue.size,0);
});
test('no random sleep, walk or reminders during work / prompts / error',()=>{
  const {pet,clock,queue}=fixture();
  for (const state of Object.keys(priorities).filter(s=>priorities[s]>=4 && s!=='DRAGGING')) {
    pet.enter(state);
    assert.equal(pet.idle(),false);
    assert.equal(pet.suggest({text:'hint'}),false);
    clock.tick(100000);
    assert.equal(queue.size,0);
    assert.equal(pet.state,state);
  }
  assert.throws(()=>pet.enter('NONE'));
});
test('drag always wins, cancels autonomous movement, defers task changes and preserves failure',()=>{
  const {pet,clock,states}=fixture({options:{walk:true},random:()=>.99});
  pet.idle();
  assert.equal(pet.state,'WALKING');
  pet.drag(true);
  clock.tick(60000);
  assert.equal(pet.state,'DRAGGING');
  pet.drag(false);
  assert.equal(pet.state,'IDLE');
  pet.begin('WORKING','start');
  pet.drag(true);
  pet.progress({phase:'moved',index:1,total:2,completed:1});
  assert.equal(pet.state,'DRAGGING');
  pet.finish({failed:1,moved:1,text:'incomplete'});
  assert.equal(states.at(-1).behavior,'DRAGGING');
  pet.drag(false);
  assert.equal(pet.state,'PARTIAL_SUCCESS');
  assert.equal(pet.snapshot().state,'error');
  assert.equal(pet.snapshot().text,'incomplete');
});
test('progress counts only successful moves and restores, late events cannot erase result',()=>{
  const {pet}=fixture();
  pet.begin('SCANNING');
  pet.progress({phase:'read',text:'extract',index:1,total:2});
  assert.equal(pet.state,'THINKING');
  pet.begin('WORKING');
  pet.progress({phase:'moved',index:1,total:2,completed:1});
  assert.equal(pet.state,'CARRYING');
  pet.progress({phase:'moveFailed',index:2,total:2,completed:1});
  assert.equal(pet.snapshot().progress,.5);
  pet.finish({moved:1,pending:3});
  pet.progress({phase:'moved',index:2,total:2,completed:2});
  assert.equal(pet.state,'WAITING_CONFIRMATION');
  pet.begin('RESTORING');
  pet.progress({phase:'restored',index:1,total:12,completed:1});
  assert.match(pet.snapshot().text,/已恢复 1 \/ 12/);
  pet.progress({phase:'restoreFailed',index:1,total:1,completed:0});
  assert.equal(pet.snapshot().progress,0);
  pet.finish({warning:true});
  assert.equal(pet.state,'ERROR');
  pet.finish({pending:2,moved:1,failed:1});
  assert.equal(pet.state,'PARTIAL_SUCCESS');
  pet.finish({failed:1});
  assert.equal(pet.state,'ERROR');
});
test('large batches aggregate changes, final success expires while dragged',()=>{
  const {pet,clock,states}=fixture();
  pet.begin('WORKING');
  for (let i=1;i<=1000;i++) {
    pet.progress({phase:'move',index:i,total:1000});
    pet.progress({phase:'moved',index:i,total:1000,completed:i});
    clock.tick(1);
  }
  assert.ok(states.length<16);
  assert.equal(pet.snapshot().completed,1000);
  pet.finish({moved:1000});
  assert.equal(pet.state,'SUCCESS');
  pet.drag(true);
  clock.tick(durations.SUCCESS+1);
  assert.equal(pet.state,'DRAGGING');
  pet.drag(false);
  assert.equal(pet.state,'IDLE');
});
test('quiet, hidden, idle-off and bubble-off modes suppress unsolicited activity',()=>{
  let quiet=true;
  const {pet,clock,queue}=fixture({quiet:()=>quiet});
  clock.tick(12000);
  assert.equal(pet.state,'IDLE');
  assert.equal(pet.suggest({}),false);
  quiet=false;
  pet.visibleChanged(false);
  assert.equal(pet.suggest({}),false);
  pet.visibleChanged(true);
  pet.setOptions({idle:false,unknown:true});
  assert.equal(queue.size,0);
  assert.equal(pet.options.unknown,undefined);
  assert.equal(pet.suggest({kind:'count',text:'tidy?'}),true);
  pet.setOptions({bubbles:false});
  assert.equal(pet.state,'IDLE');
  assert.equal(pet.suggest({}),false);
  pet.reset(0,'short hint');
  clock.tick(4000);
  assert.equal(pet.snapshot().text,'');
  assert.equal(queue.size,0);
});
test('progress bus unsubscribes and cannot mutate producer data',()=>{
  const seen=[];
  const off=events.subscribe(e=>seen.push(e));
  const event={phase:'moved',completed:1};
  events.publish(event);
  event.completed++;
  off();
  events.publish(event);
  assert.equal(seen.length,1);
  assert.equal(seen[0].completed,1);
  assert.ok(Object.isFrozen(seen[0]));
});

test('business result is immediate but its one-shot feedback survives a long delivery',()=>{
  const {pet,clock,queue}=fixture();
  pet.travel(true);
  pet.finish({moved:33});
  assert.equal(pet.snapshot().moved,33);
  assert.equal(queue.size,0);
  clock.tick(10500);
  assert.equal(pet.state,'SUCCESS');
  pet.travel(false);
  clock.tick(durations.SUCCESS-1);
  assert.equal(pet.state,'SUCCESS');
  clock.tick(2);
  assert.equal(pet.state,'IDLE');
  pet.travel(true);
  pet.finish({moved:3,failed:1});
  pet.travel(false);
  clock.tick(12000);
  assert.equal(pet.state,'PARTIAL_SUCCESS');
});
