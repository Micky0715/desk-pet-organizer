'use strict';
// Run with Electron. All files including the redirected Windows desktop are
// synthetic. Only the native directory picker is stubbed, at its dialog boundary.
const { app, BrowserWindow, dialog } = require('electron');
const fs = require('fs');
const path = require('path');
const assert = require('node:assert/strict');
app.on('render-process-gone', (_e, _wc, details) => console.error('Renderer exited',details));
app.on('browser-window-created', (_, win) => {
  win.webContents.on('did-finish-load', () => console.log('loaded', win.webContents.getURL().split('/renderer/').pop()));
  win.webContents.on('did-fail-load', (_evt, code, reason) => console.error('load failed', code, reason));
});
const root = fs.mkdtempSync(path.join(app.getPath('temp'), 'TidyCheck-'));
const desktop = path.join(root, '模拟桌面');
const first = path.join(root, '客户甲', '收件箱');
const second = path.join(root, '客户乙', '收件箱');
const dest = path.join(root, '另选的归档目录');
const profile = path.join(root, 'profile');
console.log(root);
for (const d of [desktop, first, second, dest, profile]) fs.mkdirSync(d, { recursive:true });
const write = (folder, name, text = name) => {
  const p = path.join(folder, name);
  fs.mkdirSync(path.dirname(p), {recursive:true});
  fs.writeFileSync(p, text);
};
for (const name of ['项目预算.xlsx','说明.pdf','照片.jpg','演示视频.mp4','交付资料.zip','代码片段.json',
  '旧项目/保留.txt','浏览器.lnk','desktop.ini','~$未保存.docx']) write(desktop, name);
for (const d of [first, second]) {
  for (const name of ['报告.docx','截图 2026.png','研究笔记.md','其它.bin','项目/子目录/不移动.txt']) write(d, name);
}
write(dest, '文档/报告.docx', '原来的同名文件');
const tree = dir => fs.readdirSync(dir, {recursive:true}).sort().map(name => {
  const p = path.join(dir,name);
  return [name, fs.statSync(p).isDirectory() ? null : fs.readFileSync(p,'base64')];
});
const before = [desktop, first, second, dest].map(tree);
app.setPath('userData', profile);
app.setPath('desktop', desktop);
fs.writeFileSync(path.join(profile,'settings.json'), JSON.stringify({
  version:1, onboarded:true, activeWorkspace:'sample', workspaces:{real:{
    scanDir:desktop, targetRoot:path.join(app.getPath('documents'),'桌宠整理'), setupDone:false,
  }},
}));
let response;
dialog.showOpenDialog = async (_win, opts) => {
  assert.ok(opts.properties.includes('openDirectory'));
  const pick = response;
  response = undefined;
  return {canceled:!pick, filePaths:pick?[pick]:[]};
};
const errors = [];
app.on('web-contents-created', (_,wc) => wc.on('console-message', d => {
  if (d.level === 'error') { console.error(d.message); errors.push(d.message); }
}));
const wait = ms => new Promise(resolve => setTimeout(resolve,ms));
async function until(fn, label = '') {
  const start = Date.now();
  while (Date.now() - start < 45000) {
    const v = await fn();
    if (v) return v;
    await wait(80);
  }
  throw new Error('Timed out: ' + label + ' ' + fn);
}
const win = name => until(() => BrowserWindow.getAllWindows().find(w =>
  w.webContents.getURL().includes('/renderer/' + name + '/') && !w.webContents.isLoading()), name);
let panel;
const js = expr => panel.webContents.executeJavaScript(expr);
const snapshot = () => js('window.api.invoke("app:snapshot")');
const click = selector => js('document.querySelector(' + JSON.stringify(selector) + ').click()');
const visible = selector => js('!!document.querySelector(' + JSON.stringify(selector) + ')?.getClientRects().length');
const shown = selector => until(() => visible(selector), selector);
const preview = async dir => {
  await until(() => js('document.querySelector("#view .loc-path")?.innerText === ' + JSON.stringify(dir) + ' && !!document.querySelector("#fileRows")'), dir);
};
const shot = async name => {
  if (process.argv.includes('--quiet')) return wait(250);
  await wait(230);
  const image = await panel.webContents.capturePage();
  fs.writeFileSync(path.join(root,name + '.png'), image.resize({width: Math.min(image.getSize().width,1040)}).toPNG());
  const overflow = await js('document.querySelector("#view").scrollWidth - document.querySelector("#view").clientWidth');
  assert.ok(overflow <= 1, name + ': horizontal overflow ' + overflow);
};
const undo = async () => {
  await shown('#restoreBtn');
  await click('#restoreBtn');
  await shown('#restoreYes');
  await click('#restoreYes');
  await until(async () => !(await visible('#restoreBtn')) && !(await visible('#restoreYes')), 'restore');
};
const pick = async dir => {
  response = dir;
  await click('[data-ws=pick]');
  await preview(dir);
};
const overall = setTimeout(() => app.exit(2), 180000);
process.on('uncaughtException', fail);
async function fail(e) {
  console.error(e.stack || e);
  if (panel && !panel.isDestroyed()) {
    console.log(await js('document.body.innerText.slice(0,600)'));
    await shot('error').catch(()=>{});
  }
  app.exit(1);
}
if (process.argv.includes('--quiet')) {
  app.on('browser-window-created', (_event, w) => {
    w.webContents.setBackgroundThrottling(false);
    w.show = w.showInactive = w.focus = () => {};
  });
}
require(process.argv.includes('--packed')
  ? '../dist/win-unpacked/resources/app.asar/src/main/main.js' : '../src/main/main');
(async () => {
  await app.whenReady();
  const pet = await win('pet');
  await pet.webContents.executeJavaScript('window.api.send("pet:click")');
  panel = await win('panel');
  await preview(desktop);
  assert.equal((await snapshot()).activeWorkspace,'real');
  assert.equal(await js('document.querySelectorAll(".movable").length'),5);
  assert.equal(await js('document.querySelectorAll("#view .loc-path")[1].innerText'), path.join(desktop,'桌宠整理'));
  await shot('desktop');
  panel.setSize(760,540);
  await shot('small');
  panel.setSize(1080,780);
  await click('[data-filter=skipped]');
  assert.equal(await js('document.querySelectorAll(".file-row").length'),4);
  await shot('skipped');
  await click('[data-filter=move]');
  await click('[data-ws=pick]'); // cancel
  await preview(desktop);
  await click('#moreOptions');
  await shown('#byType');
  await click('#byType');
  await until(()=>js('document.querySelectorAll(".movable").length === 1'), 'rules only');
  await shown('#byType');
  await click('#byType');
  await until(()=>js('document.querySelectorAll(".movable").length === 5'), 'with types');
  await click('#allFiles');
  await click('[aria-label="说明.pdf"]');
  await click('#allFiles');
  await js("const q=document.querySelector('#query');q.value='.pdf';q.dispatchEvent(new Event('input',{bubbles:true}));true");
  assert.ok(await js("document.querySelector('#selection').innerText.includes('筛选外 4')"));
  await click('[data-home=only]');
  assert.equal(await js("document.querySelectorAll('.movable input:checked').length"),1);
  await click('[data-home=reload]');
  await preview(desktop);
  assert.equal(await js("document.querySelectorAll('.movable input:checked').length"),1);
  await click('#runBtn');
  await shown('#moveDialog[open]');
  await shot('desktop-confirm');
  await click('#moveCancel');
  assert.deepEqual(tree(desktop),before[0]);
  await click('#runBtn');
  await click('#moveYes');
  await shown('.pending');
  assert.ok(fs.existsSync(path.join(desktop,'桌宠整理','文档','说明.pdf')));
  assert.ok(fs.existsSync(path.join(desktop,'照片.jpg')));
  assert.deepEqual(tree(first),before[1]);
  await shot('desktop-result');
  await undo();
  assert.deepEqual(tree(desktop),before[0]);
  console.log('PASS desktop, selection, cancellation, actual move, restore');
  await pick(first);
  const id = (await snapshot()).activeWorkspace;
  assert.ok(id.startsWith('folder-'));
  response = dest;
  await click('[data-home=output]');
  await until(()=>js('document.querySelectorAll("#view .loc-path")[1]?.innerText === ' + JSON.stringify(dest) +
    ' && document.querySelector("#fileRows")?.innerText.includes("(2)")'), 'conflict preview');
  await shot('folder');
  assert.deepEqual(tree(first),before[1]);
  assert.deepEqual(tree(dest),before[3]);
  await click('#runBtn');
  await shown('#moveDialog[open]');
  await click('#moveYes');
  await shown('.pending');
  assert.ok(fs.existsSync(path.join(dest,'文档','报告 (2).docx')));
  assert.equal(fs.readFileSync(path.join(dest,'文档','报告.docx'),'utf8'),'原来的同名文件');
  assert.deepEqual(tree(second),before[2]);
  await pick(second);
  const current = await snapshot();
  assert.notEqual(current.activeWorkspace,id);
  assert.equal(current.workspaces[current.activeWorkspace].pending.length,0);
  assert.equal(current.workspaces[current.activeWorkspace].targetRoot,path.join(second,'桌宠整理'));
  await click('[data-tab=history]');
  await until(()=>js('document.body.innerText.includes("还没有整理记录")'));
  await js('const list=document.querySelector("#recentList");list.value=' + JSON.stringify(id) + '; list.dispatchEvent(new Event("change"));true');
  await preview(first);
  await click('[data-tab=confirm]');
  await shown('.pending');
  await click('[data-act=ok]');
  await until(()=>js('!document.querySelector(".pending")'));
  assert.ok(fs.existsSync(path.join(dest,'其他','其它.bin')));
  await click('[data-tab=history]');
  await shown('[data-act=undo]');
  await shot('folder-history');
  await click('[data-act=undo]');
  await click('#restoreYes');
  await until(()=>js('document.querySelectorAll(".batch .tag").length && document.body.innerText.includes("已撤回 4")'), 'folder restored');
  await click('[data-ws=real]');
  await preview(desktop);
  assert.equal((await snapshot()).activeWorkspace,'real');
  assert.deepEqual([desktop,first,second,dest].map(tree),before);
  assert.deepEqual(errors,[]);
  console.log('PASS folder picker, independent same-name locations, alternate output, conflict, manual confirmation, history, restore');
  clearTimeout(overall);
  app.quit();
})().catch(fail);
