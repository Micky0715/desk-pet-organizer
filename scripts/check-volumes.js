'use strict';
// Explicit Windows-only integration check. Both locations are generated
// afresh. There is no argument that accepts an existing folder or a file.
const path=require('node:path'),fs=require('node:fs'),os=require('node:os');
const crypto=require('node:crypto'),assert=require('node:assert/strict');
const drive=process.argv.find(a=>a.startsWith('--drive='))?.slice(8).toUpperCase();
const packed=process.argv.includes('--packed'),localOnly=process.argv.includes('--local');
const emulate=process.argv.includes('--emulate');
const app=process.versions.electron&&require('electron').app;
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const check=(f,b)=>assert.equal(sha(fs.readFileSync(f)),sha(b),path.basename(f));
const write=(f,b)=>fs.writeFileSync(f,b,{flag:'wx'});
const absent=f=>assert.equal(fs.existsSync(f),false,path.basename(f));
const locations=[];
let profile;
function createRoot(parent){
  const expected=fs.realpathSync(parent);
  const root=path.join(expected,'TidyPetVolumes-'+crypto.randomBytes(10).toString('hex'));
  fs.mkdirSync(root,{recursive:false});
  assert.equal(path.dirname(fs.realpathSync(root)),expected);
  assert.match(path.basename(root),/^TidyPetVolumes-[a-f0-9]{20}$/);
  locations.push(root);
  return root;
}
function removeFixture(file,bytes){
  const root=path.dirname(file);
  assert.ok(locations.includes(root)&&fs.realpathSync(root)===root);
  assert.ok(fs.lstatSync(file).isFile());
  check(file,bytes);
  fs.unlinkSync(file);
}
async function run(){
  assert.equal(process.platform,'win32');
  assert.ok((Number(localOnly)+Number(emulate)+Number(!!drive))===1&&(!drive||/^[A-Z]$/.test(drive)),
    'Use --local, --emulate or choose a second fixed test volume with --drive=D');
  const other=drive+':\\';
  const temp=fs.realpathSync(os.tmpdir());
  if(drive)assert.notEqual(path.parse(temp).root.toUpperCase(),other);
  const api=require('koffi').load('kernel32.dll');
  const type=api.func('uint32_t __stdcall GetDriveTypeW(const char16_t*)');
  if(drive)assert.equal(type(other),3,'A fixed local volume is required');
  const open=api.func('intptr_t __stdcall CreateFileW(const char16_t*,uint32_t,uint32_t,void*,uint32_t,uint32_t,void*)');
  const close=api.func('int __stdcall CloseHandle(intptr_t)');
  const locked=async(file,fn)=>{
    // Allow readers, but deny writing, deletion and renaming.
    const h=open(path.toNamespacedPath(file),0x80000000,1,null,3,0x00200000,null);
    assert.ok(h&&h!==-1n&&h!==-1);
    try{return await fn();}finally{assert.ok(close(h));}
  };
  if(app){
    app.disableHardwareAcceleration();
    profile=fs.mkdtempSync(path.join(temp,'TidyVolumeProfile-'));
    app.setPath('userData',profile);
    app.setPath('desktop',profile);
    app.once('quit',()=>{
      // This is a private Electron profile, separate from the file fixtures.
      if(path.dirname(profile)===temp&&/^TidyVolumeProfile-[a-zA-Z0-9]{6}$/.test(path.basename(profile))&&
         fs.realpathSync(profile)===profile&&!fs.lstatSync(profile).isSymbolicLink()){
        try{fs.rmSync(profile,{recursive:true,maxRetries:3});}catch{}
      }
    });
    await app.whenReady();
  }
  if(packed)assert.ok(app,'Use Electron to open the ASAR');
  const base=packed?path.join(__dirname,require('./packed-path')):path.resolve(__dirname,'..');
  const {Journal}=require(path.join(base,'src/core/journal'));
  const out=localOnly?null:createRoot(emulate?temp:other),src=createRoot(temp),local=createRoot(temp);
  if(drive)assert.notEqual(fs.statSync(src,{bigint:true}).dev,fs.statSync(out,{bigint:true}).dev,'Distinct volumes required');
  const log=path.join(local,'history.json');
  const {realFs}=require(path.join(base,'src/core/fsops'));
  // Inject only the OS rename boundary. Copies, locks, hashes, durable
  // writes, failures, retries and deletion checks use the real code.
  const impl=emulate?{...realFs,rename:async(a,b)=>{
    if(path.dirname(a)===out||path.dirname(b)===out)throw Object.assign(new Error('simulated volume boundary'),{code:'EXDEV'});
    return realFs.rename(a,b);
  }}:realFs;
  let j=new Journal(log,impl).load();
  const restart=async()=>{j=new Journal(log,impl).load();await j.recover();};
  const start=targetRoot=>j.startBatch({scanDir:src,targetRoot});
  function fixture(name,size){
    const bytes=crypto.randomBytes(size),file=path.join(src,name);
    write(file,bytes);
    return {file,bytes,entry:{path:file,name,size}};
  }
  if(out){
    const f=fixture('资料 01.txt',256001),g=fixture('测试 🐈.csv',1024*1024+117);
    const b=await start(out),old=path.join(out,f.entry.name),older=Buffer.from('reserved name');
    write(old,older);
    for(const it of [f,g]){
      const record=await j.move(b,it.entry,out,{strict:true});
      assert.equal(record.status,'moved',record.error);
      assert.equal(record.intent.copy.sha256,sha(it.bytes),'Expected copy checkpoint');
      it.dest=record.dest;
      check(it.dest,it.bytes);absent(it.file);
    }
    assert.notEqual(f.dest,old);check(old,older);
    const collision=Buffer.from('created after filing');
    write(f.file,collision);
    await restart();
    const first=await j.undo(b.id);
    assert.equal(first.results.length,2);
    assert.equal(first.results.filter(r=>r.ok).length,1);
    check(g.file,g.bytes);absent(g.dest);check(f.dest,f.bytes);check(f.file,collision);
    removeFixture(f.file,collision);
    await restart();
    const retry=await j.undo(b.id);
    assert.equal(retry.results.length,1);assert.ok(retry.results[0].ok,retry.results[0].reason);
    check(f.file,f.bytes);absent(f.dest);check(old,older);
    for(const i of retry.batch.items){
      assert.equal(i.status,'undone');
      assert.equal(i.restoredProof.sha256,i.sourceProof.sha256);
    }
    console.log('PASS '+(emulate?'simulated EXDEV':'two distinct Windows volumes')+', two real verified copies, old and new names safe, reload and retry restored 2/2');
    removeFixture(old,older);
    for(const it of [f,g])removeFixture(it.file,it.bytes);
  }
  const a=fixture('held.txt',3127),fail=await start(local);
  const blocked=await locked(a.file,()=>j.move(fail,a.entry,local,{strict:true}));
  assert.equal(blocked.status,'failed');check(a.file,a.bytes);absent(blocked.dest);
  const localBatch=await start(local),ok=await j.move(localBatch,a.entry,local,{strict:true});
  assert.equal(ok.status,'moved',ok.error);
  const busy=await locked(ok.dest,()=>j.undo(localBatch.id));
  assert.equal(busy.results[0].ok,false);check(ok.dest,a.bytes);absent(a.file);
  await restart();
  assert.ok((await j.undo(localBatch.id)).results[0].ok);
  check(a.file,a.bytes);absent(ok.dest);
  console.log('PASS real Windows sharing violation protected both move and undo, then retry restored the original');
  if(out){
    const copyBatch=await start(out);
    const both=await locked(a.file,()=>j.move(copyBatch,a.entry,out,{strict:true}));
    check(a.file,a.bytes);check(both.dest,a.bytes);
    assert.equal(both.review?.kind,'duplicate');
    await restart();
    assert.equal(j.getBatch(copyBatch.id).items[0].review.kind,'duplicate');
    assert.equal((await j.undo(copyBatch.id)).results.length,0);
    check(a.file,a.bytes);check(both.dest,a.bytes);
    console.log('PASS locked original prevented cross-volume deletion, two copies held for review after reload');
    removeFixture(both.dest,a.bytes);
  }
  // Never sweep a directory. Remove exclusively generated, verified test
  // bytes by name, then require that each dedicated root is already empty.
  removeFixture(a.file,a.bytes);
  const marker=fs.readFileSync(log);
  assert.deepEqual(JSON.parse(marker),JSON.parse(JSON.stringify(j.data)));
  removeFixture(log,marker);
  for(const root of locations){
    assert.equal(fs.realpathSync(root),root);
    assert.deepEqual(fs.readdirSync(root),[]);
    fs.rmdirSync(root);
  }
  console.log('PASS fixture directories removed, '+(packed?'ASAR':'source')+' checks complete');
}
run().then(()=>{if(app)app.quit();}).catch(error=>{
  console.error(error,'Check generated fixtures only',locations);
  if(app)app.exit(1);else process.exitCode=1;
});
