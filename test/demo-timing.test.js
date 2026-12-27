'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {planTrip}=require('../src/renderer/pet/journey');
const {verifyDuration,motionRevision}=require('../scripts/demo/timing');

test('old exports and new recordings must each match their own action times',()=>{
  const config={area:{width:1600,height:900},home:{x:120,y:340}};
  const routes=[{sourcePosition:{x:310,y:322},targetPosition:{x:513,y:510},count:1}];
  const current={config,routes,duration:planTrip(routes,config).duration};
  const preview={...current,duration:190+150+425+345+610+355+202+335};
  verifyDuration(current,motionRevision);
  verifyDuration(preview,1);
  assert.throws(()=>verifyDuration(current,1));
  assert.throws(()=>verifyDuration(preview,motionRevision));
  assert.throws(()=>verifyDuration(current,0));
  assert.throws(()=>verifyDuration({...preview,config:{...config,fast:true}},1));
  assert.throws(()=>verifyDuration({...current,duration:current.duration+.1},motionRevision));
});

test('a recording must show the actual cart on delivery and distinct single returns on undo',()=>{
  const {verifyCargo}=require('../scripts/demo/timing');
  const delivered=new Set(['CARRYING-file','DELIVERED-']);
  const cart=new Set([...delivered,'CARRYING-cart']);
  const forward={undo:false,routes:[{count:1},{count:5}]};
  const back={undo:true,routes:[1,2,3].map(taskId=>({undo:true,count:1,taskId,targetPosition:{x:10*taskId,y:60}}))};
  verifyCargo(forward,cart);
  verifyCargo(back,delivered);
  verifyCargo({...forward,undo:true},cart,1);
  assert.throws(()=>verifyCargo({...forward,undo:true},delivered,1));
  assert.throws(()=>verifyCargo(forward,delivered));
  assert.throws(()=>verifyCargo(back,cart));
  assert.throws(()=>verifyCargo(back,new Set(['CARRYING-file'])));
  back.routes[0].targetPosition=back.routes[1].targetPosition;
  assert.throws(()=>verifyCargo(back,delivered));
});
