'use strict';
// Explicit opt-in. Only exclusive, synthetic files in two new scratch directories.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const assert=require('node:assert/strict');
const {Journal}=require('../src/core/journal');
const {proof}=require('../src/core/file-proof');
(async()=>{
  const second=process.argv[2];
  assert(second && path.isAbsolute(second) && fs.lstatSync(second).isDirectory(),'Supply an existing writable scratch directory on another volume');
  assert.notEqual(fs.statSync(second).dev,fs.statSync(os.tmpdir()).dev,'Use a separate volume');
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'TidyPet-source-'));
  const out=fs.mkdtempSync(path.join(second,'TidyPet-target-'));
  const log=path.join(dir,'history.json'), file=path.join(dir,'synthetic.bin');
  const data=Buffer.alloc(18*1024*1024+3,109);
  fs.writeFileSync(file,data,{flag:'wx'});
  const j=new Journal(log),b=await j.startBatch({scanDir:dir});
  const i=await j.move(b,{name:path.basename(file),path:file,size:data.length},out);
  assert.equal(i.status,'moved',i.error);
  assert.equal(i.intent.phase,'verified');
  assert.ok(!fs.existsSync(file)); assert.equal((await proof(i.dest,true)).sha256,i.intent.from.sha256);
  const reloaded=new Journal(log).load();
  const {results}=await reloaded.undo(b.id); assert.ok(results[0].ok,results[0].reason);
  assert.deepEqual(fs.readFileSync(file),data); assert.ok(!fs.existsSync(i.dest));
  assert.equal(reloaded.getBatch(b.id).items[0].intent.phase,'verified');
  fs.unlinkSync(file);fs.unlinkSync(log);fs.rmdirSync(dir);fs.rmdirSync(out);
  console.log('PASS two different volumes, streaming verification, restart and undo, bytes',data.length);
})().catch(e=>{console.error(e.message);process.exitCode=1;});
