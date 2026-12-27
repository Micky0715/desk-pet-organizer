'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createCanvas}=require('@napi-rs/canvas');
const {pose,drawActor,rigType}=require('../src/renderer/pet/actor');
const {planTrip,drawJourney}=require('../src/renderer/pet/journey');
const image=createCanvas(400,400);
const g=image.getContext('2d');
g.fillStyle='#eea642';g.beginPath();g.ellipse(200,200,184,171,0,0,Math.PI*2);g.fill();
g.fillStyle='#202c33';g.fillRect(94,181,35,34);
const style={body:'cat',ratio:70,tone:'#d69c64',neck:'scarf',pack:true,bounds:{x:.04,y:.07,w:.92,h:.86}};
function frame(action,t,options={}){
 const ctx=createCanvas(410,360).getContext('2d'),transforms=[];
 const draw=ctx.drawImage.bind(ctx);
 ctx.drawImage=(img,...args)=>{if(img===image)transforms.push(ctx.getTransform());draw(img,...args);};
 const p=pose(action,t,{direction:options.dir,still:options.still});
 const result=drawActor(ctx,{source:'buddy',image,x:205,y:332,size:240,pose:p,style:{...style,...options.style},hold:options.hold});
 return {result,pixels:ctx.canvas.toBuffer('image/png'),transforms,p};
}
test('photo puppet has an independent head joint and does not reflect or shear a real face',()=>{
 assert.equal(rigType('buddy'),'PHOTO_PUPPET');
 for(const action of ['IDLE','RUNNING','CARRYING','PICKING_UP','DROPPING','SUCCESS','DRAGGING','SLEEPING','WAVE','PETTED']){
  for(const dir of [1,-1]){
   const {transforms:[m],result}=frame(action,460,{dir});
   assert.ok(m&&m.a>0&&m.d>0,action);
   assert.ok(Math.abs(m.a-m.d)<.001&&Math.abs(m.b+m.c)<.001,action);
   assert.ok(Number.isFinite(result.grip.x)&&Number.isFinite(result.grip.y));
  }
 }
});
test('three body silhouettes, accessories and head ratios change the actual drawing',()=>{
 const pixels=o=>frame('IDLE',0,{style:o,still:true}).pixels;
 for(const body of ['cat','dog','other'])assert.ok(pixels({body}).length>600);
 const hashes=items=>new Set(items.map(s=>require('crypto').createHash('sha256').update(pixels(s)).digest('hex'))).size;
 assert.equal(hashes(['cat','dog','other'].map(body=>({body}))),3);
 assert.equal(hashes(['scarf','bow','collar','none'].map(neck=>({neck}))),4);
 assert.equal(hashes([{pack:false},{pack:true}]),2);
 assert.equal(hashes([65,70,75].map(ratio=>({ratio}))),3);
 assert.ok(frame('SLEEPING',2500).transforms[0].f>frame('IDLE',0).transforms[0].f+20);
 assert.ok(frame('PETTED',390).p.wave>0);
 assert.notDeepEqual(frame('DRAGGING',320).pixels,frame('DRAGGING',850).pixels);
});
test('expression is independently opt-in and does not rewrite the face',()=>{
 const eyes=[{x:.3,y:.49},{x:.65,y:.49}], original=image.toBuffer('image/png');
 const render=(action,t,eyes,still=false)=>frame(action,t,{style:{eyes},still}).pixels;
 assert.deepEqual(render('IDLE',0,null),render('IDLE',0,eyes));
 const blinking=Array.from({length:100},(_,i)=>50*i).find(t=>pose('IDLE',t).close>.8);
 assert.ok(Number.isFinite(blinking));
 assert.notDeepEqual(render('IDLE',blinking,null),render('IDLE',blinking,eyes));
 assert.deepEqual(render('IDLE',blinking+350,null),render('IDLE',blinking+350,eyes));
 assert.notDeepEqual(render('SLEEPING',2300,null),render('SLEEPING',2300,eyes));
 assert.notDeepEqual(render('PETTED',430,null),render('PETTED',430,eyes));
 assert.deepEqual(render('PETTED',430,null,true),render('PETTED',430,eyes,true));
 assert.deepEqual(original,image.toBuffer('image/png'));
});
test('the same photo puppet carries a paper or a cart, in both directions, and exits',()=>{
 const ctx=createCanvas(750,420).getContext('2d');
 for(const count of [1,6])for(const undo of [true,false]){
  const trip=planTrip([{count,undo,fileType:'image',sourcePosition:{x:123,y:163},targetPosition:{x:570,y:210}}],
    {area:{width:750,height:420},home:{x:355,y:300}});
  const stage=trip.frames.find(f=>f.action==='CARRYING');
  const costume={source:'buddy',style,image};
  const a=drawJourney(ctx,trip,(stage.start+.5*stage.duration)/trip.speed,costume);
  assert.equal(a.hold,count===1?'file':'cart');
  assert.ok(a.grip.x>0&&a.grip.x<750);
  assert.equal(drawJourney(ctx,trip,trip.duration,costume),null);
 }
});

test('shoulders, backpack and hanging feet clear the bottom of the desktop surface',()=>{
 const c=createCanvas(220,212),g=c.getContext('2d');
 for(const action of ['DRAGGING','SLEEPING'])for(const t of [0,40,400,560,790,960,1220])for(const ratio of [65,75]){
  g.clearRect(0,0,220,212);
  drawActor(g,{source:'buddy',image,x:110,y:204,size:150,pose:pose(action,t,{direction:-1}),style:{...style,ratio}});
  const row=g.getImageData(0,211,220,1).data;
  for(let i=3;i<row.length;i+=4)assert.ok(row[i]<=96,action+' at '+t+' ms, ratio '+ratio);
 }
});
