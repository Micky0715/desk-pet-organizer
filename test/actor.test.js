'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createCanvas}=require('@napi-rs/canvas');
const {PetBehaviorController}=require('../src/core/pet-behavior');
const {pose,drawActor,blink,rigType}=require('../src/renderer/pet/actor');

test('no made up anatomy for an unknown, hand-drawn or photographic actor',()=>{
  assert.equal(rigType('builtin'),'RIGGED_CHARACTER');
  assert.equal(rigType('photo'),'PHOTO_CUTOUT');
  assert.equal(rigType('legacy'),'HAND_DRAWN');
  const image=createCanvas(400,400);
  const c=createCanvas(200,200).getContext('2d');
  const transforms=[];
  c.drawImage=()=>transforms.push(c.getTransform());
  for (const action of ['LOOKING','DRAGGING','CARRYING','LANDING','SUCCESS','SLEEPING','PETTED']) {
    const p=pose(action,740);
    drawActor(c,{x:100,y:160,size:145,source:'photo',image,pose:p,anchor:{x:.22,y:.72}});
  }
  assert.equal(transforms.length,7);
  for(const {a,b,c,d} of transforms) {
    assert.ok(a>0 && Math.abs(a-d)<.001 && Math.abs(b+c)<.001,'rigid orientation');
    assert.ok(Math.abs(b)<.17,'small tilt');
  }
});
test('stride, ear delay, blinking, preparation, contact & recovery are independent',()=>{
  const gaps=[];let open=true;
  for(let t=0;t<50000;t+=25) {
    const shut=blink(t,51)>.5;
    if (open&&shut) gaps.push(t);
    open=!shut;
  }
  assert.ok(gaps.length>=7 && new Set(gaps.slice(1).map((v,i)=>v-gaps[i])).size>4);
  const p=pose('RUNNING',385),q=pose('RUNNING',520);
  assert.notEqual(p.step,q.step);
  assert.notEqual(p.tail,q.tail);
  assert.notEqual(p.earL,p.earR);
  assert.ok(p.lift>=0);
  assert.ok(pose('LANDING',10).lift>pose('LANDING',220).lift);
  assert.ok(pose('LANDING',225).crouch>0);
  assert.ok(pose('PICKING_UP',165).reach>0);
  assert.equal(pose('SUCCESS',7000).lift,0);
  assert.equal(pose('SUCCESS',560).sweat,true);
  assert.ok(pose('SUCCESS',950).gaze<-.9);
  assert.equal(pose('SUCCESS',950).lift,0);
  assert.ok(pose('SUCCESS',1500).lift>30);
  assert.equal(pose('SUCCESS',2390).lift,0);
  for(const key of ['PARTIAL_SUCCESS','ERROR','WAITING_CONFIRMATION']){
    for(const t of [560,950,1500,2390]){
      assert.equal(pose(key,t).lift,0);
      assert.equal(pose(key,t).spark,0);
    }
  }
  assert.equal(pose('PARTIAL_SUCCESS',440).joy,0);
  assert.equal(pose('ERROR',320).prop,'alert');
  assert.equal(pose('WAITING_CONFIRMATION',220).prop,'ask');
  assert.equal(pose('CARRYING',600,{heavy:true}).sweat,true);
  assert.deepEqual(pose('IDLE',220,{still:true}),pose('IDLE',2860,{still:true}));
});
test('low frequency rest, reduced motion, quiet and reminder opt-out',()=>{
  const c=new PetBehaviorController({random:()=>.61});
  c.idle();
  assert.notEqual(c.state,'SLEEPING');
  c.setOptions({reduced:true,walk:true});
  assert.equal(c.state,'IDLE');
  assert.equal(c.idle(),false);
  c.setOptions({quiet:true});
  assert.ok(c.snapshot().quiet);
  assert.equal(c.suggest({kind:'count'}),false);
  c.begin('RESTORING');
  c.setOptions({quiet:false,reduced:false});
  assert.equal(c.state,'RESTORING');
  c.dispose();
});
test('custom prop stays at its configured anchor with no obstacles on the image layer',()=>{
  const ctx=createCanvas(480,480).getContext('2d');
  const base={x:230,y:330,size:160,image:createCanvas(400,400),source:'draw',pose:pose('IDLE',0,{still:true})};
  const left=drawActor(ctx,{...base,anchor:{x:.2,y:.85}});
  const right=drawActor(ctx,{...base,anchor:{x:.8,y:.25}});
  assert.ok(Math.abs(right.grip.x-left.grip.x-96)<.01);
  assert.ok(Math.abs(left.grip.y-right.grip.y-96)<.01);
});

test('facing left moves the question bubble without reversing its question mark',()=>{
  for(const direction of [1,-1]){
    const c=createCanvas(320,320).getContext('2d'),move=c.moveTo.bind(c);
    let readable;
    c.moveTo=(x,y)=>{
      if(x===-7&&y===-7)readable=c.getTransform().a>0;
      return move(x,y);
    };
    drawActor(c,{x:160,y:276,size:240,pose:pose('CURIOUS',680,{direction})});
    assert.equal(readable,true);
  }
});
