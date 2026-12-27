'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const path=require('node:path');
const {iconId}=require('../src/core/layout');
const {CarryOperation,project,selectRoutes,iconPoint,groupName}=require('../src/main/carry-events');
const {planTrip,sample,reaim}=require('../src/renderer/pet/journey');
const {at,view}=require('./helpers/desktop');
const dir=path.resolve('example');
const home={x:620,y:440},area={width:900,height:520};
function fixture(count=1,undo=false) {
  const items=Array.from({length:count},(_,i)=>{
    const name='private account '+i+'.png';
    return {id:'i'+i,name,src:path.join(dir,name),size:i===0?10000000:44,targetDir:path.join(dir,'private data','child'),
      status:undo?'undone':'moved'};
  });
  const origin={x:-1920,y:-75};
  const before=view(items.map((it,i)=>at(iconId(it.src),i+1,2)),{origin});
  const folder=view([at(iconId(path.join(dir,'private data')),8,3,'folder')],{origin});
  const batch={id:'batch',items,scanDir:dir,layout:{before}};
  const events=[];
  const op=new CarryOperation({undo,notify:e=>events.push(e),id:'op'});
  const emit=(index,phase=undo?'restored':'moved')=>op.progress({phase,index,total:count,completed:index},{batch,item:items[index-1]});
  const settle=(extra={})=>op.finish({batch,items,folderView:folder,fileView:before,...extra});
  return {items,folder,before,batch,op,events,emit,settle};
}
test('business ledger ignores duplicates, late starts and other batches, reconciles a missing receipt',()=>{
  const f=fixture(3);
  f.emit(2);f.emit(2);f.emit(1);f.emit(1,'move');
  assert.equal(f.events.filter(e=>e.eventType==='FILE_MOVE_SUCCEEDED').length,2);
  const delivery=f.settle();
  assert.equal(delivery.completedCount,3);
  assert.deepEqual(delivery.routes.map(t=>t.count),[1,1,1]);
  assert.equal(f.events.at(-1).actualStatus,'completed');
  const length=f.events.length;
  f.emit(3);
  assert.equal(f.events.length,length);
  assert.equal(f.settle(),null);
  assert.ok(!JSON.stringify([delivery,f.events]).includes('private'));
  for(const e of f.events) for(const key of ['batchId','taskId','operationId','timestamp','completedCount','totalCount','actualStatus','fileType','groupId','errorCode','sourcePosition','targetPosition','fileSizeCategory'])assert.ok(key in e,key);
});
test('a failed transfer, review flag or layout warning can never produce success effects',()=>{
  for(const field of ['failed','warning','review']){
    const f=fixture(2);f.emit(1,'move');f.emit(1);f.emit(2,'moveFailed');
    if(field==='review')f.items[1].review={kind:'external'};
    if(field==='failed')f.items[1].status='failed';
    assert.equal(f.settle({[field]:1}).routes.length,0);
    assert.equal(f.events.at(-1).actualStatus,'partial');
  }
  const f=fixture();
  f.op.cancel();f.emit(1);
  assert.equal(f.settle(),null);assert.equal(f.events.length,0);
});
test('hidden Explorer positions remain available for recovery but never anchor a journey',()=>{
  const {before}=fixture();
  const id=before.icons[0].id;
  assert.ok(iconPoint(before,id));
  assert.equal(iconPoint({...before,hidden:true},id),null);
  assert.ok(iconPoint({...before,hidden:false},id));
});

test('exact coordinate direction changes for undo, heavy documents and sentinels',()=>{
  const a=fixture(),b=fixture(1,true);a.emit(1);b.emit(1);
  const r=a.settle().routes[0],u=b.settle().routes[0];
  assert.deepEqual(r.sourcePosition,u.targetPosition);
  assert.deepEqual(r.targetPosition,u.sourcePosition);
  assert.equal(r.fileSizeCategory,'heavy');assert.equal(r.fileType,'image');
  assert.equal(u.undo,true);
  assert.ok(u.targetPosition.x<0);
  assert.equal(r.targetPosition.x,-1920+17+8*95+25);
  assert.equal(groupName(dir,path.dirname(dir)),null);
  assert.equal(iconPoint(view(),r.taskId),null);
});
test('1000 receipts form at most three true groups, one single action, cart and no invented counts',()=>{
  const f=fixture(1000);
  for(let i=1;i<=1000;i++)f.emit(i);
  const {routes,completedCount}=f.settle();
  assert.equal(completedCount,1000);
  assert.ok(routes.length<=3 && routes[0].count===1);
  assert.equal(routes[1].count,999);
  const unique=Array.from({length:35},(_,k)=>({...routes[0],groupId:String(k)}));
  assert.ok(selectRoutes(unique).every(t=>t.count===1));
  assert.equal(selectRoutes([]).length,0);
});
test('heavy files receive a separate trip without double counting or grouping different undo targets',()=>{
  const items=Array.from({length:9},(_,n)=>({taskId:n,groupId:'g1',fileSizeCategory:n===7?'heavy':'normal'}));
  const batch=selectRoutes(items);
  assert.deepEqual(batch.map(i=>[i.taskId,i.count]),[[0,1],[7,1],[1,7]]);
  assert.ok(selectRoutes(items.map(i=>({...i,undo:true}))).every(i=>i.count===1));
  assert.ok(selectRoutes(items.map(i=>({...i,groupId:'unknown'}))).every(i=>i.count===1));
  assert.equal(items.length,9);
});
test('projection preserves negative desktop origin and mixed DPI, rejects off-screen coordinates',()=>{
  const displays=[{id:1,workArea:{x:-1280,y:-30,width:1280,height:700}},{id:2,workArea:{x:0,y:0,width:1920,height:1000}}];
  const screen={screenToDipPoint:p=>p.x<0?{x:p.x/1.5,y:p.y/1.5}:p,getAllDisplays:()=>displays};
  assert.deepEqual(project({x:-1500,y:90},screen),{x:-1000,y:60,display:1});
  assert.equal(project({x:20,y:90},screen).display,2);
  assert.equal(project({x:22,y:1030},screen),null);
  assert.equal(project(null,screen),null);
  assert.equal(project({x:22,y:50},{...screen,screenToDipPoint:()=>{throw Error('monitor lost');}}),null);
});
test('full, fast, simplified and near-pet routes respect bounds, easing and cleanup',()=>{
  const f=fixture(12);const result=f.settle();
  const routes=result.routes.map(r=>({...r,sourcePosition:{x:15,y:32},targetPosition:{x:838,y:491}}));
  const trip=planTrip(routes,{home,area});
  const states=new Set();
  for(let i=0;i<trip.duration;i+=12){
    const a=sample(trip,i);
    states.add(a.action);
    assert.ok(a.x>=0&&a.x<=area.width&&a.y>=0&&a.y<=area.height);
    if(a.action==='CARRYING')assert.ok(a.hold==='file'||a.hold==='cart');
  }
  for(const key of ['NOTICE','PREPARE','RUNNING','PICKING_UP','CARRYING','DROPPING','DELIVERED','RETURNING'])assert.ok(states.has(key),key);
  assert.equal(sample(trip,trip.duration),null);
  assert.ok(trip.duration<=8600);
  const fast=planTrip(routes,{home,area,fast:true});
  assert.ok(fast.duration<trip.duration*.7);
  const simple=planTrip(routes,{home,area,simple:true});
  assert.ok(simple.duration<2600);
  const local=planTrip(result.routes,{near:true});
  assert.ok(local.duration<5200);
  for(let i=0;i<local.duration;i+=8){
    const a=sample(local,i);
    assert.ok(a.x>=39&&a.x<=181&&a.y<=209&&a.y>=94);
  }
});

test('a moved destination steers only the unfinished leg of the current trip',()=>{
  const r={taskId:'t5',targetPosition:{x:675,y:204},sourcePosition:{x:115,y:343},count:1};
  const trip=planTrip([r],{home,area});
  const segment=trip.frames.find(f=>f.action==='CARRYING');
  const halfway=(segment.start+.5*segment.duration)/trip.speed;
  const initial=sample(trip,halfway);
  assert.equal(reaim(trip,'t5',{x:520,y:335},halfway),true);
  const adjusted=sample(trip,halfway);
  assert.ok(Math.abs(adjusted.x-initial.x)<.01&&Math.abs(adjusted.y-initial.y)<.01);
  const delivered=trip.frames.find(f=>f.action==='DELIVERED');
  assert.equal(delivered.target.x,520);
  assert.equal(reaim(trip,'t5',{x:400,y:330},delivered.start/trip.speed),false);
  assert.equal(reaim(trip,'t8',{x:420,y:412},0),false);
});

test('top-row travel keeps a full square photo and a loaded cart inside the work area',()=>{
  // Include both top corners of a completely filled square at 100% size.
  // A foot inside the work area alone says nothing about clipping at the ears.
  for(const w of [420,900,1920])for(const count of [1,15])for(const undo of [true,false]){
    const h=w===420?300:520;
    const start={x:13,y:24},end={x:w-9,y:21};
    const trip=planTrip([{taskId:'top',count,undo,sourcePosition:undo?end:start,
      targetPosition:undo?start:end}],{area:{width:w,height:h},home:{x:w/2,y:h-50}});
    for(let ms=0;ms<trip.duration;ms+=7){
      const {x,y,pose:p,size,hold,f,action}=sample(trip,ms);
      const tilt=Math.min(.09,Math.abs(p.angle+p.head*.28))*.75;
      const top=y-size*((p.lift+1.4+1.4*p.breath)/240+Math.cos(tilt)+.5*Math.sin(tilt));
      const half=size*(.5*Math.cos(tilt)+Math.sin(tilt));
      assert.ok(top>=0&&x>=half&&x+half<=w,JSON.stringify({w,count,undo,action,top,x,half}));
      if(hold==='cart'){
        const nose=x+f.dir*size*195.25/240;
        assert.ok(nose>=0&&nose<=w,'cart crossed edge '+nose);
      }
    }
  }
});

test('re-aiming across the pet updates facing, releases old pixels and turns home',()=>{
  const {createCanvas}=require('@napi-rs/canvas');
  const {drawJourney,clearRegions}=require('../src/renderer/pet/journey');
  const r={taskId:'t',sourcePosition:{x:43,y:35},targetPosition:{x:832,y:44},count:1};
  const trip=planTrip([r],{home,area});
  const leg=trip.frames.find(f=>f.action==='CARRYING');
  const when=(leg.start+.5*leg.duration)/trip.speed;
  const c=createCanvas(area.width,area.height).getContext('2d');
  const frame=drawJourney(c,trip,when);
  assert.ok(c.getImageData(830,44,1,1).data[3]>0);
  const clear=clearRegions(frame);
  assert.ok(reaim(trip,'t',{x:62,y:235},when));
  assert.equal(leg.direction,-1);
  assert.equal(leg.dir,-1);
  assert.equal(sample(trip,when+25).pose.dir,-1);
  assert.equal(trip.frames.at(-1).direction,1);
  for(const rect of clear)c.clearRect(...rect);
  assert.ok(!c.getImageData(0,0,area.width,area.height).data.some(v=>v),'previous icon or actor left pixels behind');
  assert.ok(leg.to.x>62&&leg.to.x<frame.x);
});

test('a cart can reverse near a corner without losing its front wheel',()=>{
  const route={taskId:'cart',sourcePosition:{x:27,y:23},targetPosition:{x:818,y:12},count:9};
  const trip=planTrip([route],{home,area});
  const f=trip.frames.find(f=>f.action==='CARRYING');
  const t=(f.start+5)/trip.speed;
  assert.ok(reaim(trip,'cart',{x:23,y:245},t));
  const a=sample(trip,t+1);
  assert.equal(a.f.dir,-1);
  assert.ok(a.x>=a.size*195.25/240);
});
