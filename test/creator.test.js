'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {MaskHistory,stroke}=require('../src/renderer/creator/mask');
const {profile,identity,attributes,home}=require('../src/main/companion');
test('brush edits only alpha, feather controls intermediate alpha, original bounds restoration',()=>{
 const original=new Uint8ClampedArray(32*32).fill(220);
 original[16*32+16]=80;
 const s=new MaskHistory(original,original);
 s.push();const p={x:16,y:16};
 stroke(s.alpha,s.original,32,32,p,p,12,.75,false);
 assert.equal(s.alpha[16*32+16],0);
 assert.ok(s.alpha[16*32+20]>0&&s.alpha[16*32+20]<220);
 assert.equal(s.alpha[0],220);
 assert.equal(original[16*32+16],80);
 s.push();stroke(s.alpha,s.original,32,32,p,{x:25,y:25},12,.75,true);
 assert.equal(s.alpha[16*32+16],80);
 s.back();assert.equal(s.alpha[16*32+16],0);s.forward();assert.equal(s.alpha[16*32+16],80);
 s.back();s.push();s.crop={x:4,y:5,w:10,h:10};
 assert.equal(s.redo.length,0);
 s.back();assert.equal(s.crop,null);s.forward();assert.equal(s.crop.x,4);
 for(let i=0;i<50;i++)s.push();
 assert.ok(s.undo.length<=20);
});
test('companion profile counts certified real items once and shows net after undo',()=>{
 const item={status:'moved',id:'1'};
 const batch={id:'x',createdAt:'2026-01-02T00:00:00.000Z',items:[item,item,{id:'2',status:'undone'},{id:'3',status:'failed'},{id:'4',status:'moved',review:{}}]};
 const p=profile([batch,batch],Date.parse('2026-01-01'),Date.parse('2026-01-03'));
 assert.equal(p.days,3);assert.equal(p.moved,2);assert.equal(p.current,1);assert.equal(p.batches,1);
 assert.equal(p.last,batch.createdAt);
 assert.equal(attributes({name:'  Kitty  ',size:200,anchor:{x:-2,y:.9}}).name,'Kitty');
 assert.equal(attributes({size:200}).size,100);
 assert.equal(attributes({anchor:{x:-2,y:.9}}).anchor.x,.15);
 assert.equal(identity({kind:'builtin'}),'builtin');
 assert.equal(home('keep',{}),null);
 assert.ok(home('bl',{x:-1200,y:0,width:1200,height:760}).x<0);
});

test('selection retry changes only the specified alpha rectangle and can be undone',()=>{
 const {MaskHistory}=require('../src/renderer/creator/mask');
 const h=new MaskHistory(new Uint8ClampedArray(16).fill(255),new Uint8ClampedArray(16).fill(10));
 h.crop={x:1,y:1,w:2,h:2};
 h.replaceRegion(4,new Uint8ClampedArray([100,120,160,250]),h.crop);
 assert.deepEqual([...h.alpha],[10,10,10,10,10,100,120,10,10,160,250,10,10,10,10,10]);
 h.back();assert.ok(h.alpha.every(v=>v===10));
 h.forward();assert.equal(h.alpha[10],250);
 assert.throws(()=>h.replaceRegion(4,new Uint8ClampedArray(3),h.crop));
 assert.throws(()=>h.replaceRegion(4,new Uint8ClampedArray(4),{x:3,y:3,w:2,h:2}));
});
