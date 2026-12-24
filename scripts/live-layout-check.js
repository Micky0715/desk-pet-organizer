'use strict';
// Explicit developer smoke test, NOT run by npm test. Real Explorer, a fresh
// profile, test-only file selection, an allowlist on every Shell write, and a
// second process to prove that undo does not depend on in-memory coordinates.
const assert=require('node:assert/strict');
const os=require('node:os');
const fs=require('node:fs');
const path=require('node:path');
const {spawnSync}=require('node:child_process');
const {randomUUID}=require('node:crypto');
const {setTimeout:wait}=require('node:timers/promises');
const {iconId,arrange,samePoint,overlapCount}=require('../src/core/layout');
const {samePath,contains}=require('../src/core/locations');

async function parent() {
  if (process.platform!=='win32' || !process.argv.includes('--temporary-icons')) throw new Error('Explicit --temporary-icons required');
  const desktop=process.argv[2];
  const { DesktopShell }=require('../src/main/desktop-shell');
  const shell=new DesktopShell();
  const initial=await shell.read(desktop); // must match SHGetKnownFolderPath
  if (overlapCount(initial)) throw new Error('This desktop has overlapping coordinates. No live test files created.');
  if (initial.automatic || !initial.snap || arrange(initial,initial,'hold').length) {
    throw new Error('Live smoke test requires a stable, already compact snapped desktop');
  }
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'TidyLive-'));
  const profile=path.join(root,'profile'),targetRoot=path.join(root,'output');
  fs.mkdirSync(profile);
  fs.mkdirSync(targetRoot);
  const tag='TidyPet-'+randomUUID();
  const files=['auto.txt','manual.bin','keep.txt'].map(n=>path.join(desktop,tag+'-'+n));
  const own=new Set(files.map(iconId));
  const created=[];
  const read=async count=>{
    for (let n=0;n<10;n++) {
      await wait(210);
      const v=await shell.read(desktop);
      if (v.icons.filter(i=>own.has(i.id)).length!==count) continue;
      const byId=new Map(v.icons.map(i=>[i.id,i]));
      const original=initial.icons.filter(i=>samePoint(byId.get(i.id),i)).length;
      assert.equal(original,initial.icons.length,'a preexisting icon changed');
      assert.equal(v.icons.length,initial.icons.length+count,'unrelated desktop change');
      return v;
    }
    throw new Error('Explorer has not settled');
  };
  try {
    let view=initial;
    for (const f of files) {
      fs.writeFileSync(f,tag,{flag:'wx'});
      created.push(f);
      view=await read(created.length);
    }
    const testIcons=view.icons.filter(i=>own.has(i.id));
    const projected={...view,icons:view.icons.filter(i=>i.id!==iconId(files[0]))};
    const proposed=arrange(view,projected,'hold');
    assert.ok(proposed.length && proposed.every(p=>own.has(p.id) && testIcons.some(i=>samePoint(p,i))),
      'Would affect non-test items, stopping');
    // Only temporary item coordinates leave this parent process.
    fs.writeFileSync(path.join(root,'test.json'),JSON.stringify({desktop,files,tag,testIcons,count:view.icons.length}));
    fs.writeFileSync(path.join(profile,'settings.json'),JSON.stringify({
      version:2,onboarded:true,workspaces:{real:{scanDir:desktop,targetRoot,setupDone:true,layoutMode:'hold',rules:[],byType:true}},
    }));
    const env={...process.env};
    delete env.ELECTRON_RUN_AS_NODE;
    for (const step of ['archive','restore']) {
      const r=spawnSync(require('electron'),[__filename,step,root,...(process.argv.includes('--packed')?['--packed']:[])],
        {env,windowsHide:true,stdio:'inherit',timeout:90000});
      if(r.error) throw r.error;
      assert.equal(r.status,0,step+' process');
      if (step==='archive') {
        const v=await read(1);
        assert.ok(samePoint(v.icons.find(i=>own.has(i.id)),testIcons.find(i=>i.id===iconId(files[0]))),'two actual gaps not compacted');
        assert.ok(!fs.existsSync(files[0]) && !fs.existsSync(files[1]) && fs.existsSync(files[2]));
      }
    }
    const final=await read(3);
    for (const old of testIcons) assert.ok(samePoint(old,final.icons.find(i=>i.id===old.id)));
    for (const f of files) assert.equal(fs.readFileSync(f,'utf8'),tag);
    console.log('PASS real Explorer, restart and restore',final.icons.length+'/'+view.icons.length);
  } finally {
    for (const file of created) {
      assert.equal(path.dirname(file),desktop);
      if (fs.existsSync(file) && fs.readFileSync(file,'utf8')===tag) fs.unlinkSync(file);
    }
    const v=await read(0);
    console.log('Original layout unchanged:',v.icons.length+'/'+initial.icons.length);
  }
}

async function child() {
  const {app,BrowserWindow}=require('electron');
  const [step,root]=process.argv.slice(2);
  assert.ok(path.dirname(root)===path.resolve(os.tmpdir()) && /^TidyLive-[a-z0-9]+$/i.test(path.basename(root)));
  const {desktop,files,testIcons,tag,count}=JSON.parse(fs.readFileSync(path.join(root,'test.json'),'utf8'));
  assert.match(tag,/^TidyPet-[0-9a-f-]{36}$/);
  assert.ok(samePath(desktop,app.getPath('desktop')));
  assert.deepEqual(files,['auto.txt','manual.bin','keep.txt'].map(n=>path.join(desktop,tag+'-'+n)));
  const own=new Set(files.map(iconId));
  assert.ok(testIcons.length===3 && testIcons.every(i=>own.has(i.id)));
  app.setPath('userData',path.join(root,'profile'));
  const base=path.join(__dirname,process.argv.includes('--packed')?'../dist/win-unpacked/resources/app.asar/src':'../src');
  const mod=require(path.join(base,'main/desktop-shell'));
  const shell=mod.DesktopShell;
  let writes=0;
  mod.DesktopShell=class extends shell {
    async position(view,moves) {
      if (!moves.every(p=>own.has(p.id) && testIcons.some(i=>samePoint(i,p)) &&
          !view.icons.some(i=>!own.has(i.id) && samePoint(i,p)))) throw new Error('Outside test-only icon allowlist');
      await super.position(view,moves);
      writes+=moves.length;
    }
  };
  const scanner=require(path.join(base,'core/scanner'));
  const scan=scanner.scanDesktop;
  scanner.scanDesktop=async (dir,options)=>{
    assert.ok(samePath(dir,desktop));
    const listing=await scan(dir,options);
    return {files:listing.files.filter(i=>files.slice(0,2).includes(i.path)),skipped:[]};
  };
  const ops=require(path.join(base,'core/fsops'));
  const move=ops.moveExact;
  ops.moveExact=async (a,b,...args)=>{
    const output=path.join(root,'output');
    const allowed=(a,b)=>files.slice(0,2).includes(a)&&contains(output,b)&&path.basename(a)===path.basename(b);
    assert.ok(allowed(a,b)||allowed(b,a),'Outside test-only file allowlist');
    assert.equal(fs.readFileSync(a,'utf8'),tag);
    return move(a,b,...args);
  };
  app.on('browser-window-created',(_,w)=>{
    w.webContents.setBackgroundThrottling(false);
    w.show=w.showInactive=w.focus=()=>{};
  });
  const until=async (fn,msg)=>{
    for(let i=0;i<350;i++) {
      const result=await fn();
      if (result) return result;
      await wait(80);
    }
    throw new Error('Timed out: '+msg);
  };
  require(path.join(base,'main/main'));
  await app.whenReady();
  const win=name=>until(()=>BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().includes('/renderer/'+name+'/') && !w.webContents.isLoading()),name);
  const pet=await win('pet');
  await pet.webContents.executeJavaScript('window.api.send("pet:click")');
  const panel=await win('panel');
  const js=expr=>panel.webContents.executeJavaScript(expr);
  const click=s=>js('document.querySelector('+JSON.stringify(s)+').click()');
  const shown=s=>until(()=>js('!!document.querySelector('+JSON.stringify(s)+')?.getClientRects().length'),s);
  const latest=async()=>(await js('window.api.invoke("app:snapshot")')).workspaces.real.latest;
  if(step==='archive'){
    await shown('#iconsOnly');
    assert.equal(await js('document.querySelectorAll("[data-file]:checked").length'),1);
    await click('#runBtn');
    await shown('#confirmDiagram .plot-screen');
    await click('#moveYes');
    await shown('.pending');
    assert.equal((await latest()).layout.phase,'placed');
    await click('.pending [data-act=ok]');
    await until(()=>js('!document.querySelector(".pending")'),'confirm');
    const b=await latest();
    assert.equal(b.layout.phase,'placed');
    assert.equal(b.count,2);
    assert.ok(writes>=2);
    console.log('PASS Electron live: moved 1 + confirmed 1, verified coordinate writes',writes);
  }else{
    await click('[data-tab=history]');
    await shown('[data-act=undo]');
    await click('[data-act=undo]');
    await shown('#restoreLayout');
    await click('#restoreYes');
    await until(()=>js('!document.querySelector("#restoreDialog").open'),'undo');
    const b=await latest();
    assert.equal(b.layout.phase,'restored',b.layout.text);
    assert.equal(b.layout.verified,count);
    assert.equal(b.count,0);
    assert.ok(writes>0);
    console.log('PASS Electron live: restored from history',b.layout.verified,'icons verified');
  }
  app.quit();
}

if (process.versions.electron) child().catch(e=>{console.error(e.message);require('electron').app.exit(1);});
else parent().catch(e=>{console.error(e.message);process.exitCode=1;});
