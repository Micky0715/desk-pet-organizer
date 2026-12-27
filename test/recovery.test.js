'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {spawnSync}=require('node:child_process');
const {Journal}=require('../src/core/journal');
const {realFs}=require('../src/core/fsops');
const {Store}=require('../src/main/store');
const {Scopes}=require('../src/main/scopes');
const exdev=async()=>{throw Object.assign(new Error('test boundary'),{code:'EXDEV'});};
const content='synthetic-0123456';
function make(t) {
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'TidyPet-crash-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const dir=path.join(root,'source'),file=path.join(dir,'note.txt'),out=path.join(root,'out');
  fs.mkdirSync(dir); fs.writeFileSync(file,content); fs.writeFileSync(path.join(root,'fixture'),'synthetic');
  const log=path.join(root,'history.json');
  return {root,dir,file,out,dest:path.join(out,'note.txt'),log,entry:{name:'note.txt',path:file,size:content.length}};
}
function crash(f,stage) {
  const p=spawnSync(process.execPath,[path.join(__dirname,'helpers/crash-process.js'),f.root,stage],{windowsHide:true,encoding:'utf8'});
  assert.equal(p.status,73,p.stderr||stage);
}
for (const [stage,expected] of Object.entries({beforeIntent:null,intent:'failed',copy:'review',
  verified:'review',removed:'moved',renamed:'moved',restoring:'moved',restored:'undone'})) {
  test('real process interruption at '+stage+' preserves verifiable contents',async t=>{
    const f=make(t);
    crash(f,stage);
    const j=new Journal(f.log).load();
    await j.recover();
    const b=j.batches()[0],it=b.items[0];
    assert.equal(it?.status??null,expected);
    if (expected==='review') {
      assert.equal(it.review.kind,stage==='copy'?'conflict':'duplicate');
      assert.equal(fs.readFileSync(f.dest,'utf8'),stage==='copy'?'part':content);
      assert.equal((await j.undo(b.id)).results.length,0);
      assert.ok(fs.existsSync(f.dest));
      fs.unlinkSync(f.dest); // a human resolved the conflict outside the application
      assert.equal((await j.recheck(b.id,it.id)).resolved,true);
      assert.equal(it.status,'failed');
      assert.equal(it.checks.length,1);
    }
    if (expected==='moved') {
      assert.ok(!fs.existsSync(f.file));
      assert.equal(fs.readFileSync(f.dest,'utf8'),content);
      assert.ok((await j.undo(b.id)).results[0].ok);
    }
    assert.equal(fs.readFileSync(f.file,'utf8'),content);
    assert.equal(await j.recover(),0);
  });
}
test('missing both ends and replaced destination require manual review',async t=>{
  for(const replace of [false,true]){
    const f=make(t); crash(f,'renamed'); fs.unlinkSync(f.dest);
    if(replace) fs.writeFileSync(f.dest,'unrelated file');
    const j=new Journal(f.log).load();await j.recover();
    const b=j.batches()[0],i=b.items[0];
    assert.equal(i.review.kind,replace?'identity':'missing');
    assert.equal((await j.undo(b.id)).results.length,0);
    assert.ok(!fs.existsSync(f.file));
    if(replace)assert.equal(fs.readFileSync(f.dest,'utf8'),'unrelated file');
  }
});
test('post-rename metadata error remains reviewable and reconciles on restart',async t=>{
  const f=make(t),j=new Journal(f.log,{...realFs,stat:async()=>{throw Error('unavailable');}});
  const b=await j.startBatch({scanDir:f.dir}),i=await j.move(b,f.entry,f.out);
  assert.equal(i.status,'review');assert.equal(i.review.kind,'verify');
  assert.ok(!fs.existsSync(f.file));
  const restarted=new Journal(f.log).load(); await restarted.recover();
  assert.equal(restarted.getBatch(b.id).items[0].status,'moved');
  assert.ok((await restarted.undo(b.id)).results[0].ok);
});
for (const fault of ['corrupt','sourceChanged','busy','lostCopy']) test('cross-volume '+fault+' never deletes unverified source',async t=>{
  const f=make(t);
  const impl={...realFs,rename:exdev,copyFile:async(a,d,flags)=>{
    await realFs.copyFile(a,d,flags);
    if(fault==='corrupt') fs.writeFileSync(d,'x'.repeat(content.length));
    if(fault==='sourceChanged') fs.writeFileSync(a,'y'.repeat(content.length));
    if(fault==='lostCopy') fs.unlinkSync(d);
  }};
  if(fault==='busy')impl.unlink=async()=>{throw Object.assign(Error(),{code:'EBUSY'});};
  const j=new Journal(f.log,impl),b=await j.startBatch({scanDir:f.dir}),i=await j.move(b,f.entry,f.out);
  assert.equal(i.status,'review');
  assert.equal(fs.readFileSync(f.file,'utf8'),fault==='sourceChanged'?'y'.repeat(content.length):content);
  if (fault!=='lostCopy') assert.ok(fs.existsSync(f.dest));
});
test('Windows copy guard, switching volumes and streaming verification also apply to undo',async t=>{
  const f=make(t),j=new Journal(f.log,{...realFs,rename:exdev}),b=await j.startBatch({scanDir:f.dir});
  const i=await j.move(b,f.entry,f.out,{strict:true});
  assert.equal(i.status,'moved',i.error);
  assert.match(i.intent.copy.sha256,/^[a-f0-9]{64}$/);assert.equal(i.intent.copy.sha256,i.sourceProof.sha256);
  assert.ok((await j.undo(b.id)).results[0].ok);assert.equal(i.restoredProof.sha256,i.sourceProof.sha256);
  assert.equal(fs.readFileSync(f.file,'utf8'),content);
});
test('cross-volume undo preserves creation and write times in the verified checkpoint',async t=>{
  if(process.platform!=='win32')return t.skip('Win32 handle metadata');
  const f=make(t),j=new Journal(f.log,{...realFs,rename:exdev});
  fs.utimesSync(f.file,1501234567.313,1571122334.551);
  const times=file=>{
    const {birthtimeNs,mtimeNs}=fs.statSync(file,{bigint:true});
    return [String(birthtimeNs),String(mtimeNs)];
  };
  const initial=times(f.file);
  await new Promise(resolve=>setTimeout(resolve,60));
  const b=await j.startBatch({scanDir:f.dir});
  const i=await j.move(b,f.entry,f.out,{strict:true});
  assert.equal(i.status,'moved',i.error);
  assert.deepEqual(times(i.dest),initial);
  assert.deepEqual([i.intent.copy.birthNs,i.intent.copy.mtimeNs],initial);
  const restarted=new Journal(f.log).load();
  assert.ok((await restarted.undo(b.id)).results[0].ok);
  assert.deepEqual(times(f.file),initial);
  assert.equal(fs.readFileSync(f.file,'utf8'),content);
});
test('an existing directory is pinned in the flushed intent and verified before rename',async t=>{
  const f=make(t);
  fs.mkdirSync(f.out);
  let intent;
  const j=new Journal(f.log,{...realFs,rename:async(src,dest)=>{
    intent=new Journal(f.log).load().batches()[0].items[0];
    return realFs.rename(src,dest);
  }});
  const b=await j.startBatch({scanDir:f.dir});
  const item=await j.move(b,f.entry,f.out);
  assert.equal(item.status,'moved',item.error);
  assert.equal(intent.status,'moving');
  assert.ok(intent.targetIdentity);
  assert.equal(intent.targetIdentity,item.targetIdentity);
  assert.deepEqual(intent.sourceProof,item.sourceProof);
  assert.equal(new Journal(f.log).load().getBatch(b.id).items[0].status,'moved');
  assert.ok((await j.undo(b.id)).results[0].ok);
  assert.ok(fs.statSync(f.out).isDirectory());
});

test('even a direct move cannot adopt a replacement after the first durable intent',async t=>{
  const f=make(t),j=new Journal(f.log);
  fs.mkdirSync(f.out);
  const b=await j.startBatch({scanDir:f.dir});
  const save=j.save.bind(j);
  let changed=false;
  j.save=async()=>{
    await save();
    if(!changed){
      changed=true;
      fs.renameSync(f.out,path.join(f.root,'first'));
      fs.mkdirSync(f.out);
    }
  };
  const item=await j.move(b,f.entry,f.out);
  assert.ok(changed);
  assert.equal(item.status,'failed');
  assert.match(item.error,/替换/);
  assert.equal(fs.readFileSync(f.file,'utf8'),content);
  for(const p of [f.out,path.join(f.root,'first')])assert.deepEqual(fs.readdirSync(p),[]);
});

test('a replaced destination during the cross-volume checkpoint receives no bytes',async t=>{
  const f=make(t),j=new Journal(f.log,{...realFs,rename:exdev});
  const b=await j.startBatch({scanDir:f.dir});
  const save=j.save.bind(j);
  let changed=false;
  j.save=async()=>{
    await save();
    if(!changed && b.items[0]?.intent?.phase==='copying') {
      changed=true;
      fs.renameSync(f.out,path.join(f.root,'original-destination'));
      fs.mkdirSync(f.out);
    }
  };
  const i=await j.move(b,f.entry,f.out);
  assert.ok(changed);
  assert.ok(i.status!=='moved');
  assert.equal(fs.readFileSync(f.file,'utf8'),content);
  assert.deepEqual(fs.readdirSync(f.out),[]);
  assert.deepEqual(fs.readdirSync(path.join(f.root,'original-destination')),[]);
});
test('same-size edited archive with original timestamp cannot be restored over a new file',async t=>{
  const f=make(t),j=new Journal(f.log),b=await j.startBatch({scanDir:f.dir});
  await j.move(b,f.entry,f.out);
  const st=fs.statSync(f.dest);
  fs.writeFileSync(f.dest,'x'.repeat(content.length));fs.utimesSync(f.dest,st.atime,st.mtime);
  assert.equal((await j.undo(b.id)).results[0].ok,false);
  assert.ok(!fs.existsSync(f.file));
});
test('corrupt journal is not replaced by an empty history on the next write',async t=>{
  const f=make(t);fs.writeFileSync(f.log,'unreadable');
  const j=new Journal(f.log).load();
  await assert.rejects(j.startBatch({scanDir:f.dir}),/保留原文件/);
  assert.equal(fs.readFileSync(f.log,'utf8'),'unreadable');
});
test('a legacy directory name alone never authorizes removal of an empty folder',async t=>{
  const f=make(t);
  fs.mkdirSync(f.out);
  fs.writeFileSync(f.log,JSON.stringify({version:1,batches:[
    {id:'old',scanDir:f.dir,createdDirs:[f.out],items:[]},
  ]}));
  const j=new Journal(f.log).load();
  await j.undo('old');
  assert.ok(fs.statSync(f.out).isDirectory());
});
test('same plan may run only once and cannot overlap a switch, confirm or undo',async t=>{
  const f=make(t);
  const store=new Store(f.root,{desktop:f.dir,sampleRoot:path.join(f.root,'sample')}).load();
  const s=new Scopes({store,journals:{real:new Journal(f.log)},extractorFactory:()=>null});
  const plan=await s.previewFiles('real');
  const run=()=>s.run('real',{previewId:plan.id,selectedIds:[0]});
  const promise=run();
  assert.throws(()=>s.activate('sample'),/正在处理/);
  await assert.rejects(run(),/正在处理/);await assert.rejects(s.undo('real','other'),/正在处理/);
  await assert.rejects(s.confirm({workspace:'real'}),/正在处理/);
  const r=await promise;
  assert.equal(r.moved.length,1);
  await assert.rejects(run(),/有效预览/);
  assert.ok((await s.undo('real',r.batch.id))[0].ok);
});

test('Windows exclusive handle prevents archive until the owning application closes', {skip:process.platform!=='win32'}, async t=>{
  const f=make(t);
  const api=require('koffi').load('kernel32.dll');
  const open=api.func('intptr_t __stdcall CreateFileW(const char16_t *,uint32_t,uint32_t,void *,uint32_t,uint32_t,void *)');
  const close=api.func('int __stdcall CloseHandle(intptr_t)');
  const h=open(f.file,0x80000000,0,null,3,0,null);
  assert.ok(h && h!==-1 && h!==-1n);
  const j=new Journal(f.log),b=await j.startBatch({scanDir:f.dir});
  try {
    const i=await j.move(b,f.entry,f.out);
    assert.equal(i.status,'failed');
    assert.ok(fs.existsSync(f.file)); assert.ok(!fs.existsSync(f.dest));
  } finally {close(h);}
  assert.equal((await j.move(b,f.entry,f.out)).status,'moved');
  assert.ok((await j.undo(b.id)).results[0].ok);
});

test('a previously absent destination added by somebody else cannot receive a batch',async t=>{
  const f=make(t);
  const store=new Store(f.root,{desktop:f.dir,sampleRoot:path.join(f.root,'sample')}).load();
  const s=new Scopes({store,journals:{real:new Journal(f.log)},extractorFactory:()=>null});
  const p=await s.previewFiles('real');
  const dir=path.dirname(p.rows[0].dest);
  fs.mkdirSync(dir,{recursive:true});
  const result=await s.run('real',{previewId:p.id,selectedIds:[0]});
  assert.equal(result.failed.length,1);
  assert.deepEqual(fs.readdirSync(dir),[]);
  assert.equal(fs.readFileSync(f.file,'utf8'),content);
});

test('retry reports cumulative restores without re-running previous successes',async t=>{
  const f=make(t), j=new Journal(f.log),b=await j.startBatch({scanDir:f.dir});
  const second=path.join(f.dir,'again.txt');
  fs.writeFileSync(second,'another synthetic file');
  await j.move(b,f.entry,f.out);
  await j.move(b,{name:path.basename(second),path:second},f.out);
  fs.writeFileSync(second,'newer namesake',{flag:'wx'});
  const first=await j.undo(b.id);
  assert.equal(first.batch.undo.restored,1);
  assert.equal(first.batch.undo.skipped,1);
  assert.equal(fs.readFileSync(second,'utf8'),'newer namesake');
  fs.renameSync(second,path.join(f.dir,'protected.txt'));
  const fresh=new Journal(f.log).load();
  await fresh.recover();
  const retry=await fresh.undo(b.id);
  assert.equal(retry.results.length,1);
  assert.equal(retry.batch.undo.restored,2);
  assert.equal(retry.batch.undo.skipped,0);
  assert.match(retry.batch.items[1].undoFailures[0].reason,/同名/);
  assert.equal(fs.readFileSync(second,'utf8'),'another synthetic file');
  assert.equal(fs.readFileSync(f.file,'utf8'),content);
});

test('exit after the last restored item persists is reconciled without replaying any move',async t=>{
  const f=make(t);
  crash(f,'beforeUndoSummary');
  const fresh=new Journal(f.log).load(),b=fresh.batches()[0];
  assert.equal(b.items[0].status,'undone');
  assert.equal(b.undo,null);
  await fresh.recover();
  assert.equal(b.undo?.restored,1);
  assert.equal(b.undo.skipped,0);
  assert.equal(fs.readFileSync(f.file,'utf8'),content);
  assert.equal(fs.existsSync(f.out),false);
  const saved=fs.readFileSync(f.log,'utf8');
  assert.equal(await new Journal(f.log).load().recover(),0);
  assert.equal(fs.readFileSync(f.log,'utf8'),saved);
});

test('interrupted undo keeps original archive count while reporting the partial restore',async t=>{
  const f=make(t), j=new Journal(f.log),b=await j.startBatch({scanDir:f.dir});
  await j.move(b,f.entry,f.out);
  b.summary={moved:1,failed:0};
  b.restoreStarted=true;
  const it=b.items[0];
  it.status='restoring';
  it.intent={direction:'undo',phase:'intent',from:it.archivedProof};
  await j.save();
  fs.renameSync(it.dest,it.src);
  const next=new Journal(f.log).load();
  await next.recover();
  const recovered=next.getBatch(b.id);
  assert.equal(recovered.undo.restored,1);
  assert.equal(recovered.summary.moved,1);
  assert.equal(recovered.items[0].status,'undone');
});

test('a rejected batch write cannot leave a phantom history entry',async t=>{
  const f=make(t), j=new Journal(f.log);
  await j.startBatch({scanDir:f.dir});
  const before=j.batches().map(x=>x.id);
  j.save=async()=>{throw Error('simulated disk full');};
  await assert.rejects(j.startBatch({scanDir:f.dir}),/disk full/);
  assert.deepEqual(j.batches().map(x=>x.id),before);
  assert.deepEqual(new Journal(f.log).load().batches().map(x=>x.id),before);
});

test('stopped batch records the partial result without moving unstarted files',async t=>{
  const f=make(t),j=new Journal(f.log);
  const b=await j.startBatch({scanDir:f.dir,planned:{scanned:2,skipped:0,excluded:0}});
  const other=path.join(f.dir,'not-yet.txt');
  fs.writeFileSync(other,'not moved');
  await j.move(b,f.entry,f.out);
  const reloaded=new Journal(f.log).load();
  await reloaded.recover();
  const recap=reloaded.getBatch(b.id).summary;
  assert.equal(recap.interrupted,true);
  assert.equal(recap.scanned,2);
  assert.equal(recap.moved,1);
  assert.equal(recap.elapsedMs,null);
  assert.equal(await reloaded.recover(),0);
  assert.equal(fs.readFileSync(other,'utf8'),'not moved');
  assert.equal((await reloaded.undo(b.id)).batch.undo.restored,1);
  assert.equal(fs.readFileSync(f.file,'utf8'),content);
});

test('successful manual item persisted just before summary updates pending count once',async t=>{
  const f=make(t),j=new Journal(f.log),b=await j.startBatch({scanDir:f.dir});
  b.summary={scanned:2,pending:2,moved:0};
  await j.move(b,f.entry,f.out,{decidedBy:'user'});
  const reloaded=new Journal(f.log).load();
  await reloaded.recover();
  assert.equal(reloaded.getBatch(b.id).summary.moved,1);
  assert.equal(reloaded.getBatch(b.id).summary.pending,1);
  assert.equal(await reloaded.recover(),0);
  assert.equal(reloaded.getBatch(b.id).summary.pending,1);
});
