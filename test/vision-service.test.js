'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {EventEmitter}=require('node:events');
const {VisionService}=require('../src/main/vision-service');
function setup(timeout=5000){
 const workers=[];
 const s=new VisionService({timeout,idle:15,spawn:()=>{
  const child=new EventEmitter();
  child.kill=()=>{child.killed=true;};
  child.postMessage=v=>{child.last=v;};
  workers.push(child);return child;
 }});
 return {s,workers};
}
const req=id=>({id,bytes:new Uint8Array(42),mode:'auto'});
test('last request wins, late replies ignored, worker released after idle',async()=>{
 const {s,workers}=setup();
 const a=s.run(req('one'));
 const b=s.run(req('two'));
 assert.equal((await a).cancelled,true);assert.ok(workers[0].killed);
 workers[0].emit('message',{id:'one',ok:true});
 workers[1].emit('message',{id:'one',ok:true});
 s.cancel('one');
 workers[1].emit('message',{id:'two',ok:true,data:'current'});
 assert.equal((await b).data,'current');
 const c=s.run(req('three'));assert.equal(workers.length,2);
 workers[1].emit('message',{id:'three',ok:true});await c;
 await new Promise(resolve=>setTimeout(resolve,50));
 assert.equal(workers[1].killed,true);assert.equal(s.active,false);
});
test('timeout, cancellation, crash and close settle exactly once',async()=>{
 const {s,workers}=setup(30);
 const timed=await s.run(req('a'));assert.equal(timed.code,'timeout');
 const cancel=s.run(req('b'));s.cancel('b');assert.ok((await cancel).cancelled);
 const failed=s.run(req('c'));workers.at(-1).emit('exit',3);assert.equal((await failed).code,'exit');
 const fresh=s.run(req('d'));s.close();assert.ok((await fresh).cancelled);
 assert.ok(!(await s.run(req('e'))).ok);
});
test('bad messages do not start a worker',async()=>{
 const {s,workers}=setup();
 for(const v of [null,{}, {...req('a'),mode:'remote'}, {...req('a'),bytes:'hello'}]) assert.equal((await s.run(v)).ok,false);
 assert.equal(workers.length,0);
});
