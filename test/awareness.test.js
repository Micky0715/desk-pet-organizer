'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {EventEmitter}=require('node:events');
const fs=require('node:fs/promises');
const path=require('node:path');
const os=require('node:os');
const {propose,mark,cooldown,normalize}=require('../src/core/awareness');
const {DesktopObserver}=require('../src/main/desktop-observer');
const {scanDesktop}=require('../src/core/scanner');
const now=Date.parse('2026-04-16T12:00:00');
const hour=3600000;
const names=(n,p='notes ',ext='txt')=>Array.from({length:n},(_,i)=>({name:p+i+'.'+ext}));
function hint(files,overrides={}) {
  return propose({files,added:new Set(),now,...overrides});
}
test('configurable threshold, project, inactivity and recent-operation suppression',()=>{
  assert.equal(hint(names(27)),undefined);
  assert.equal(hint(names(28)).kind,'count');
  assert.equal(hint(names(10),{options:{threshold:10}}).kind,'count');
  assert.equal(hint(names(30),{options:{enabled:false}}),undefined);
  assert.equal(hint(names(30),{lastBatch:now-10000}),undefined);
  assert.equal(hint(names(9),{lastBatch:now-15*24*hour}).kind,'overdue');
  assert.equal(hint(names(4,'A102 meeting ')).kind,'project');
  assert.equal(hint(names(6,'IMG_500','jpg')),undefined);
  assert.equal(hint(names(4,'A102 B205 ')),undefined);
  assert.equal(normalize({threshold:-1}).threshold,28);
});
test('screenshot and new-file thresholds only include new files',()=>{
  const files=names(5,'Screenshot_','png');
  assert.equal(hint(files),undefined);
  const added=new Set(files.map(f=>f.name.toLowerCase()));
  assert.equal(hint(files,{added}).kind,'screenshots');
  const mixed=names(7);
  assert.equal(hint(mixed,{added:new Set(mixed.map(f=>f.name))}).kind,'new');
});
test('one hint per category per local day, one hour global gap, 24 hour refusal',()=>{
  const record=JSON.parse(JSON.stringify(mark({},'count',now)));
  assert.equal(hint(names(31),{now:now+2*hour,record}),undefined);
  assert.equal(hint(names(4,'A102 '),{now:now+hour-1,record}),undefined);
  assert.equal(hint(names(4,'A102 '),{now:now+hour,record}).kind,'project');
  const later=cooldown(record,now+hour);
  assert.equal(hint(names(30),{now:now+24*hour,record:later}),undefined);
  assert.equal(hint(names(30),{now:now+25*hour,record:later}).kind,'count');
  assert.ok(!JSON.stringify(later).includes('A102'));
});
test('debounced watcher rejects stale scans and closes cleanly on disable',async()=>{
  let enabled=true,fn,closed=0,scans=0,notified=0,resolve;
  const registered=new Map();
  const observer=new DesktopObserver({dir:'simulation',config:()=>({enabled}),
    clock:{now:()=>now,set:(fn,ms)=>{registered.set(fn,ms);return fn;},clear:fn=>registered.delete(fn)},
    watch:(_dir,opts,callback)=>{
      assert.equal(opts.recursive,false);
      fn=callback;
      return Object.assign(new EventEmitter(),{close:()=>closed++});
    },
    scan:(_dir,opts)=>{
      assert.equal(opts.checkAttributes,true);
      scans++;
      return new Promise(r=>{resolve=r;});
    },lastBatch:()=>0,notify:()=>notified++,save:()=>assert.fail()});
  observer.enable(true);
  for(let i=0;i<500;i++) fn();
  assert.equal(registered.size,1);
  const reading=observer.timer();
  assert.equal(scans,1);
  enabled=false;
  observer.enable(true);
  resolve({files:names(55)});
  await reading;
  assert.equal(notified,0);
  assert.equal(registered.size,0);
  assert.equal(closed,1);
});
test('real directory event, metadata-only scan, skipped shortcuts, no moves or persisted names',async t=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'TidyWatch-'));
  const obs=[],records=[];
  let ready,done;
  const initial=new Promise(r=>{ready=r;});
  const shown=new Promise(r=>{done=r;});
  const observer=new DesktopObserver({
    dir,config:()=>({enabled:true}),lastBatch:()=>0,settleMs:120,
    scan:async(...args)=>{const result=await scanDesktop(...args);ready();return result;},
    save:s=>{records.push(s);done();},notify:s=>{obs.push(s);return true;},
  });
  t.after(async()=>{
    observer.stop();
    if(path.dirname(dir)===os.tmpdir() && path.basename(dir).startsWith('TidyWatch-')) await fs.rm(dir,{recursive:true,force:true});
  });
  const guard=setTimeout(()=>{},15000);
  t.after(()=>clearTimeout(guard));
  await fs.mkdir(path.join(dir,'subfolder'));
  await fs.writeFile(path.join(dir,'shortcut.lnk'),'skip');
  observer.enable(true);
  await initial;
  const files=names(5,'Screenshot_','png');
  for (const f of files) await fs.writeFile(path.join(dir,f.name),'unread synthetic');
  await shown;
  assert.equal(obs.length,1);
  assert.equal(obs[0].kind,'screenshots');
  assert.equal(obs[0].count,5);
  observer.dismiss();
  assert.ok(records[1].until>Date.now());
  assert.ok(!JSON.stringify(records).includes('Screenshot'));
  assert.equal((await fs.readdir(dir)).length,7);
  for (const f of files) assert.equal(await fs.readFile(path.join(dir,f.name),'utf8'),'unread synthetic');
});

test('losing a watched Windows folder detaches the handle even under a rename storm',
  {skip:process.platform!=='win32',timeout:10000},async t=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'TidyLostDirectory-'));
  const observer=new DesktopObserver({
    dir,config:()=>({enabled:true}),lastBatch:()=>0,notify:()=>assert.fail(),save:()=>assert.fail(),
  });
  const guard=setTimeout(()=>{},9000);
  t.after(async()=>{
    clearTimeout(guard);
    observer.stop();
    await fs.rmdir(dir).catch(e=>{if(e.code!=='ENOENT') throw e;});
  });
  observer.enable(true);
  const old=observer.watcher;
  const closed=new Promise(resolve=>old.once('close',resolve));
  // Losing the root right after a normal rename must also break the debounce.
  const file=path.join(dir,'synthetic.tmp');
  await fs.writeFile(file,'x',{flag:'wx'});
  await fs.unlink(file);
  await fs.rmdir(dir);
  await closed;
  assert.equal(observer.watcher,null);
  assert.equal(observer.timer,null);
  await fs.mkdir(dir);
  observer.enable(true);
  assert.ok(observer.watcher && observer.watcher!==old);
  observer.stop();
});
