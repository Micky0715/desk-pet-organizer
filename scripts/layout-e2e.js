'use strict';
// Two independent Electron launches, one isolated profile and a simulated
// Shell. No path to the workstation's desktop is used by this test.
const fs=require('node:fs');
const path=require('node:path');
const os=require('node:os');
const assert=require('node:assert/strict');
const {spawnSync}=require('node:child_process');
const {FakeDesktop,populate,coords}=require('../test/helpers/desktop');

if (!process.versions.electron) {
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'TidyLayout-'));
  console.log(root);
  fs.mkdirSync(path.join(root,'profile'));
  fs.mkdirSync(path.join(root,'模拟桌面'));
  const env={...process.env};
  delete env.ELECTRON_RUN_AS_NODE;
  for (const step of ['arrange','restore']) {
    const r=spawnSync(require('electron'),[__filename,step,root,...process.argv.slice(2)],{
      windowsHide:true,stdio:'inherit',env,timeout:100000,
    });
    if (r.error) throw r.error;
    if (r.status!==0) process.exit(r.status||1);
  }
  process.exit(0);
}
const {app,BrowserWindow}=require('electron');
const [step,root]=process.argv.slice(2);
assert.ok(path.dirname(root)===path.resolve(os.tmpdir()) && /^TidyLayout-[a-z0-9]+$/i.test(path.basename(root)));
const profile=path.join(root,'profile');
const desktop=path.join(root,'模拟桌面');
const file=name=>path.join(root,name+'.json');
const read=name=>JSON.parse(fs.readFileSync(file(name),'utf8'));
const save=(name,value)=>fs.writeFileSync(file(name),JSON.stringify(value));
const config=path.join(profile,'settings.json');
const tree=()=>fs.readdirSync(desktop,{recursive:true}).sort().map(n=>[n,fs.statSync(path.join(desktop,n)).isFile()?fs.readFileSync(path.join(desktop,n),'utf8'):null]);
if (step==='arrange') {
  save('before',populate(desktop));
  save('files',tree());
  fs.writeFileSync(config,JSON.stringify({version:2,onboarded:true}));
}
app.setPath('userData',profile);
app.setPath('desktop',desktop);
const fake=new FakeDesktop(desktop,read(step==='arrange'?'before':'after'));
const base=path.join(__dirname,process.argv.includes('--packed')?'../dist/win-unpacked/resources/app.asar/src/main':'../src/main');
const shell=require(path.join(base,'desktop-shell'));
shell.DesktopShell=class {constructor(){return fake;}};
let panel;
const errors=[];
const quiet=process.argv.includes('--quiet');
app.on('browser-window-created',(_,w)=>{
  w.webContents.setBackgroundThrottling(false);
  w.webContents.on('console-message',d=>{if(d.level==='error')errors.push(d.message);});
  if (quiet) w.show=w.showInactive=w.focus=()=>{};
});
const wait=t=>new Promise(r=>setTimeout(r,t));
const js=expression=>panel.webContents.executeJavaScript(expression);
async function until(fn,msg) {
  const start=Date.now();
  while (Date.now()-start<20000) {
    const r=await fn();
    if (r) return r;
    await wait(65);
  }
  throw new Error('Timed out: '+msg);
}
const win=name=>until(()=>BrowserWindow.getAllWindows().find(w=>!w.webContents.isLoading() && w.webContents.getURL().includes('/renderer/'+name+'/')),name);
const click=selector=>js('document.querySelector('+JSON.stringify(selector)+').click()');
const visible=selector=>until(()=>js('!!document.querySelector('+JSON.stringify(selector)+')?.getClientRects().length'),selector);
const text=needle=>until(()=>js('document.body.innerText.includes('+JSON.stringify(needle)+')'),needle);
const snapshot=()=>js('window.api.invoke("app:snapshot")');
const shot=async name=>{
  await panel.webContents.capturePage();
  await wait(230);
  const buttons=await js("!document.querySelector('#moveDialog').open || ['moveYes','moveCancel'].every(id=>{const b=document.getElementById(id).getBoundingClientRect();return b.bottom<=innerHeight && b.top>0 && document.elementFromPoint(b.left+5,b.top+5)?.id===id})");
  assert.ok(buttons,'buttons clipped in '+name);
  const overflow=await js("['#view','dialog[open]','.layout-card'].map(s=>document.querySelector(s)).filter(Boolean).map(e=>e.scrollWidth-e.clientWidth)");
  assert.ok(overflow.every(x=>x<=1),name+' overflow '+overflow);
  const img=await panel.webContents.capturePage();
  if (!img.isEmpty()) fs.writeFileSync(path.join(root,name+'.png'),img.resize({width:Math.min(img.getSize().width,1050)}).toPNG());
};
const overall=setTimeout(()=>app.exit(2),90000);
require(path.join(base,'main'));
(async()=>{
  await app.whenReady();
  const pet=await win('pet');
  await pet.webContents.executeJavaScript('window.api.send("pet:click")');
  panel=await win('panel');
  if (step==='arrange') {
    await visible('#iconsOnly');
    await visible('#allFiles');
    await click('.layout-current');
    await visible('#layoutOptions [data-layout=hold]');
    assert.equal(await js("document.querySelector('[data-layout][aria-pressed=true]').dataset.layout"),'hold');
    assert.equal(await js('document.querySelectorAll(".pending").length'),0);
    const n=await js('document.querySelectorAll("[data-file]:checked").length');
    assert.ok(n>4);
    await click('[data-home=compare]');
    await visible('#layoutDiagram .plot-screen');
    await shot('desktop');
    await click('[data-file]');
    for (const mode of ['pack','type','keep','hold']) {
      await click('#layoutOptions [data-layout='+mode+']');
      await visible('#layoutDiagram .plot-screen');
      assert.equal(await js('document.querySelectorAll("[data-file]:checked").length'),n-1);
      assert.equal(await js("document.querySelector('#iconsOnly').disabled"),mode==='keep');
      assert.equal((await snapshot()).workspaces.real.layoutMode,mode);
    }
    await click('[data-file]');
    await click('#runBtn');
    await visible('#confirmDiagram .plot-screen');
    await shot('confirm');
    await click('#moveDialog [data-layout=type]');
    await visible('#confirmDiagram .plot-screen');
    await shot('type');
    await click('#moveCancel');
    assert.equal(fake.writes.length,0);
    assert.deepEqual(tree(),read('files'));
    await click('#layoutOptions [data-layout=hold]');
    panel.setSize(760,540);
    await shot('small');
    await click('#runBtn');
    await visible('#confirmDiagram .plot-screen');
    await shot('small-dialog');
    panel.setSize(1080,780);
    await click('#moveYes');
    await visible('.pending');
    await visible('.layout-result');
    assert.equal((await snapshot()).workspaces.real.latest.count,n);
    await shot('result');
    await click('.pending [data-act=ok]');
    await until(async()=>!(await snapshot()).workspaces.real.pending.length,'manual move');
    await until(async()=>fake.writes.length>=2,'pending layout');
    await text('没有待确认的文件');
    const state=(await snapshot()).workspaces.real;
    assert.equal(state.latest.count,n+1);
    assert.equal(state.latest.layout.phase,'placed');
    assert.ok(!state.latest.layout.before);
    const before=read('before');
    const after=await fake.read(desktop);
    const stable=after.icons.filter(i=>before.icons.some(p=>p.id===i.id && p.x<397));
    assert.equal(after.icons.filter(i=>i.x<397).length,36);
    assert.ok(stable.length>0);
    for (const item of stable) assert.deepEqual(item,before.icons.find(i=>i.id===item.id));
    const compact=after.icons.filter(i=>i.x>=397).map(i=>Math.round((i.x-397)/95)*9+Math.round((i.y-2)/123)).sort((a,b)=>a-b);
    assert.deepEqual(compact,compact.map((_,i)=>i));
    save('after',after);
    console.log('PASS Electron: preview modes, cancel, archive',n,'+ confirm 1, pinned',stable.length,'compact',compact.length);
  } else {
    await visible('#iconsOnly');
    await click('#moreOptions');
    await visible('#layoutOptions [data-layout=hold]');
    await click('[data-tab=history]');
    await visible('[data-act=undo]');
    await shot('restart-history');
    await visible('.path-toggle');
    await click('.path-toggle');
    await visible('.path-detail');
    assert.ok(await js('document.querySelector(".path-detail").textContent.includes('+JSON.stringify(desktop)+')'));
    await shot('history-detail');
    await click('.path-toggle');
    assert.ok(await js('document.querySelector(".path-detail").hidden'));
    await click('[data-act=undo]');
    await visible('#restoreLayout');
    await shot('restore-dialog');
    await click('#restoreYes');
    await text('94 / 94');
    await until(()=>js('!document.querySelector("#restoreDialog").open'),'restored');
    assert.deepEqual(coords(await fake.read(desktop)),coords(read('before')));
    assert.deepEqual(tree(),read('files'));
    await shot('restored');
    const result=(await snapshot()).workspaces.real.latest.layout;
    assert.equal(result.phase,'restored');
    assert.equal(result.verified,94);
    assert.equal(result.retry,false);
    await click('[data-tab=home]');
    await visible('#iconsOnly');
    if (await js("document.querySelector('#archiveOptions').hidden")) await click('#moreOptions');
    await click('[data-layout=type]');
    await click('#iconsOnly');
    await visible('#confirmDiagram .plot-screen');
    await text('本次不移动任何文件');
    await click('#moveYes');
    await visible('#restoreBtn');
    await text('本批只调整图标');
    assert.deepEqual(tree(),read('files'));
    assert.notDeepEqual(coords(await fake.read(desktop)),coords(read('before')));
    await click('#restoreBtn');
    await click('#restoreYes');
    await text('94 / 94');
    await until(()=>js('!document.querySelector("#restoreDialog").open'),'icon restore');
    assert.deepEqual(coords(await fake.read(desktop)),coords(read('before')));
    assert.deepEqual(tree(),read('files'));
    assert.equal(JSON.parse(fs.readFileSync(config,'utf8')).workspaces.real.layoutMode,'type');
    console.log('PASS Electron restart + undo, 94/94; icon-only typed order + undo, 94/94; protected files unchanged');
  }
  assert.deepEqual(errors,[]);
  clearTimeout(overall);
  app.quit();
})().catch(async e=>{
  console.error(e.stack||e,errors);
  if(panel && !panel.isDestroyed()) {
    console.log(await js('document.body.innerText.slice(0,800)').catch(()=>null));
    await shot('error').catch(()=>{});
  }
  app.exit(1);
});
