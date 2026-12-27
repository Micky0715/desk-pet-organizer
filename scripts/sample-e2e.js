'use strict';
const {app,BrowserWindow}=require('electron');
const fs=require('fs'), path=require('path'), assert=require('node:assert/strict');
const dir=fs.mkdtempSync(path.join(app.getPath('temp'),'TidyCheck-'));
console.log(dir);
app.setPath('userData',dir);
const desktop = fs.mkdtempSync(path.join(app.getPath('temp'), 'TidyDesktop-'));
app.setPath('desktop',desktop);
const wait=ms=>new Promise(r=>setTimeout(r,ms));
async function until(fn){
  for(let i=0;i<450;i++){const v=await fn(); if(v)return v; await wait(100)}
  throw Error('Timeout: '+fn);
}
const win=name=>until(()=>BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().includes('/renderer/'+name+'/')&&!w.webContents.isLoading()));
const js=(w,s)=>w.webContents.executeJavaScript(s);
async function shot(w,name){
  if (process.argv.includes('--quiet')) return wait(300);
  w.show();await wait(550);
  fs.writeFileSync(path.join(dir,name+'.png'),(await w.webContents.capturePage()).resize({width:Math.min(720,w.getBounds().width)}).toPNG());
}
const tree=root=>fs.readdirSync(root,{recursive:true}).sort().map(n=>{
  const p=path.join(root,n);
  return [n,fs.statSync(p).isDirectory()?null:fs.readFileSync(p).toString('base64')];
});
app.on('web-contents-created',(_,wc)=>wc.on('console-message',d=>{if(d.level==='error')console.log(d.message)}));
process.on('uncaughtException',e=>{console.log(e.stack);app.exit(1)}); setTimeout(()=>app.exit(2),120000);
if (process.argv.includes('--quiet')) {
  app.on('browser-window-created', (_event, w) => {
    w.webContents.setBackgroundThrottling(false);
    w.show = w.showInactive = w.focus = () => {};
  });
}
require('./isolated-main');
(async()=>{
  if(process.platform==='win32')assert.ok(app.commandLine.hasSwitch('disable-renderer-backgrounding'));
  const creator=await win('creator');
  const windowId=creator.id;
  assert.equal(BrowserWindow.getAllWindows().filter(w=>w.webContents.getURL().includes('/renderer/panel/')).length,0);
  await shot(creator,'creator');
  await js(creator,'document.querySelector("[data-mode=builtin]").click();document.querySelector("#go").click();true');
  const pet=await win('pet');
  await shot(pet,'pet');
  const state=()=>js(pet,'window.api.invoke("app:snapshot")');
  assert.equal((await state()).activeWorkspace,'real');
  const panel=await win('panel');
  assert.equal(panel.id,windowId,'first launch continues directly in the same panel');
  console.log('PASS first launch opens panel without clicking the pet');
  await until(()=>js(panel,'!!document.querySelector("#fileRows")'));
  await js(panel,'document.querySelector("[data-ws=sample]").click()');
  await until(()=>js(panel,'!!document.querySelector(".sample-intro")'));
  assert.equal((await state()).activeWorkspace,'sample');
  const root=path.join(dir,'样例'), before=tree(root);
  await js(panel,'document.querySelector("#runBtn").click()');
  await until(()=>js(panel,'!!document.querySelector(".pending")'));
  await shot(panel,'panel');
  console.log(await js(panel,'document.body.innerText.slice(0,400).replace(/\\n/g," ")'));
  const history=()=>js(panel,'window.api.invoke("history:list",{workspace:"sample"}).then(r=>r.batches[0])');
  const n=(await history()).items.length;
  assert.equal(n,6);
  assert.equal((await state()).workspaces.sample.pending.length,3);
  assert.ok((await history()).items.some(i=>i.name==='IMG_0082.png' && i.dest.includes('B205')));
  console.log('auto',n);
  await js(panel,`const card=[...document.querySelectorAll('.pending')].find(c=>c.innerText.includes('报价单'));card.querySelectorAll('input[type=radio]')[1].click();true`);
  await js(panel,'document.querySelector("#changePet").click()');
  await until(()=>js(panel,'!!document.querySelector("#appearanceDialog[open] [data-pet=builtin]")'));
  await js(panel,'document.querySelector("#cancelEditor").click()');
  await until(()=>js(panel,'!document.querySelector(".pet-editor")'));
  assert.ok(await js(panel,`[...document.querySelectorAll('.pending')].find(c=>c.innerText.includes('报价单')).querySelectorAll('input[type=radio]')[1].checked`));
  await js(panel,`[...document.querySelectorAll('.pending')].find(c=>c.innerText.includes('报价单')).querySelector('[data-act=ok]').click()`);
  await until(async()=> (await history()).items.length>n && !(await state()).workspaces.sample.pending.some(i=>i.name.includes('报价单')));
  assert.ok((await history()).items.at(-1).dest.includes('B205'));
  console.log('manual',(await history()).items.at(-1).dest);
  await wait(300);
  await js(panel,'document.querySelector("#restoreBtn").click()');
  await wait(300);
  await shot(panel,'restore');
  await js(panel,'document.querySelector("#restoreCancel").click()');
  assert.equal((await history()).items.filter(i=>i.status==='moved').length,7);
  await js(panel,'document.querySelector("#restoreBtn").click()');
  await js(panel,'document.querySelector("#restoreYes").click()');
  await until(async()=> (await history()).undo);
  await shot(panel,'after');
  assert.deepEqual(tree(root),before);
  assert.equal((await state()).workspaces.sample.pending.length,0);
  await js(panel,'document.querySelector("[data-tab=history]").click()');
  await shot(panel,'history');
  assert.equal((await history()).undo.restored,7);
  assert.deepEqual(tree(desktop), []);
  await js(panel,'document.querySelector("#sandboxNote button").click()');
  await until(()=>js(panel,'!!document.querySelector("#fileRows")'));
  assert.equal((await state()).activeWorkspace, 'real');
  console.log('PASS',JSON.stringify((await history()).undo));
  app.quit();
})().catch(e=>{console.log(e.stack.slice(0,500));app.exit(1)});
