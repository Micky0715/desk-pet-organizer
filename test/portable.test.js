'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const os=require('node:os');
const {loadImage}=require('@napi-rs/canvas');
const {PetGallery}=require('../src/main/pet-gallery');
const {createPhoto,renderTrip}=require('../src/main/demo-smoke');
const kitten=path.join(__dirname,'../assets/examples/kitten.jpg');

test('portable proof rejects fallback, an empty mask or a full frame',async()=>{
 for(const [provider,opacity] of [['traditional',255],['u2netp',0],['u2netp',255]]){
  const vision={run:async()=>({ok:true,provider,width:64,height:64,
    data:new Uint8ClampedArray(4*64*64),alpha:new Uint8ClampedArray(64*64).fill(opacity)})};
  await assert.rejects(createPhoto(vision,null,kitten),/model|alpha/i);
 }
});

test('portable proof reads back a saved cutout and draws both directions from durable results',async t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'TidyDemoProof-'));
 t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 const gallery=new PetGallery(dir,kitten);
 const vision={async run({bytes,mode,locate}){
   assert.ok(bytes.equals(fs.readFileSync(kitten)));
   assert.equal(mode,'auto');assert.equal(locate,true);
   const data=new Uint8ClampedArray(4*64*64).fill(240),alpha=new Uint8ClampedArray(64*64);
   for(let y=6;y<58;y++)alpha.fill(255,y*64+15,y*64+52);
   return {ok:true,provider:'u2netp',width:64,height:64,data,alpha,
     head:{score:.92,box:{x:13,y:7,w:39,h:30},body:'cat'}};
 }};
 await assert.rejects(createPhoto({run:async input=>({...await vision.run(input),head:null})},gallery,kitten),/head detector/);
 const photo=await createPhoto(vision,gallery,kitten);
 assert.equal(photo.image.buddy.source,'buddy');assert.equal(photo.image.buddy.style.body,'cat');
 assert.equal(photo.image.photo.source,'photo');
 assert.match(photo.id,/^pet-photo-[a-f0-9]{64}\.png$/);
 const image=await loadImage(path.join(dir,photo.id));
 assert.equal(image.width,400);assert.equal(image.height,400);
 const batch={id:'one',scanDir:dir,items:[{id:'i',name:'demo.txt',status:'moved',src:path.join(dir,'demo.txt'),targetDir:path.join(dir,'out')}]};
 const forward=renderTrip(batch,false,photo.image,dir);
 assert.equal(forward,'ORGANIZATION_COMPLETED');
 assert.throws(()=>renderTrip(batch,true,photo.image,dir));
 batch.items[0].status='undone';
 assert.equal(renderTrip(batch,true,photo.image,dir),'UNDO_COMPLETED');
 assert.notDeepEqual(fs.readFileSync(path.join(dir,'move.png')),fs.readFileSync(path.join(dir,'undo.png')));
 const read=name=>fs.readFileSync(path.join(dir,name+'.png'));
 assert.notDeepEqual(read('buddy-move'),read('move'));
 assert.notDeepEqual(read('buddy-move'),read('buddy-undo'));
 batch.items[0].review=true;
 assert.throws(()=>renderTrip(batch,true,photo.image,dir));
 assert.throws(()=>renderTrip({...batch,items:[]},false,photo.image,dir));
});

test('bundled CPU head model locates a real pet from the example and rejects a changed model',async t=>{
 const {createHead}=require('../src/vision/head-detector');
 const {decode}=require('../src/vision/preprocessing');
 await assert.rejects(createHead(kitten),/头部模型校验失败/);
 const session=await createHead();
 t.after(()=>session.dispose());
 const result=await session.locate(await decode(fs.readFileSync(kitten)));
 assert.ok(result&&result.score>.3);
 const {x,y,w,h}=result.box;
 for(const [u,v] of [[710,197],[808,187],[764,251]]){
   assert.ok(u>=x&&u<x+w&&v>=y&&v<y+h,'both eyes and nose within suggestion');
 }
});
