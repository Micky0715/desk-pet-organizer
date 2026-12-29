'use strict';
// Exercise actual Electron windows without clicking a live desktop pet or
// using a personal profile. The test desktop and the Explorer view are fake.
const {app, BrowserWindow, nativeImage} = require('electron');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {FakeDesktop, view, at} = require('../test/helpers/desktop');
const root = fs.mkdtempSync(path.join(app.getPath('temp'), 'TidyAppearance-'));
const desktop = path.join(root, '模拟桌面');
const profile = path.join(root, 'profile');
const pets = path.join(profile, 'pets');
const settings = path.join(profile, 'settings.json');
const legacy = path.join(pets, 'pet.png');
console.log(root);
fs.mkdirSync(pets, {recursive: true});
fs.mkdirSync(desktop);
app.setPath('desktop', desktop);
app.setPath('userData', profile);
fs.copyFileSync(path.resolve(__dirname, '../assets/icon.png'), legacy);
const legacyBytes = fs.readFileSync(legacy);
fs.writeFileSync(settings, JSON.stringify({
  version: 2, onboarded: true,
  pet: {kind: 'custom', file: legacy, updatedAt: 123},
}));
const config = () => JSON.parse(fs.readFileSync(settings));
const names = ['季度总结.txt', '项目预算表.csv', '会议记录.txt', '未确认.bin', '旧项目.lnk',
  ...Array.from({length: 20}, (_, i) => '项目笔记' + (i+1) + '.md')];
for (const name of names) fs.writeFileSync(path.join(desktop, name), name);
const before = fs.readdirSync(desktop);
const base = path.resolve(__dirname, process.argv.includes('--packed') ?
  require('./packed-path')+'/src/main' : '../src/main');
const fake = new FakeDesktop(desktop, view([at('shell',0,1,'app')]));
require(path.join(base, 'desktop-shell')).DesktopShell = class {constructor(){return fake;}};
const errors = [];
let panel, pet;
app.on('browser-window-created', (_, w) => {
  w.webContents.setBackgroundThrottling(false);
  if (process.argv.includes('--quiet')) w.show = w.showInactive = w.focus = () => {};
  w.webContents.on('console-message', d => { if (d.level === 'error') { errors.push(d.message); console.error(d.message); } });
  w.webContents.on('did-finish-load', () => {
    const url = w.webContents.getURL();
    if (url.includes('/renderer/panel/')) panel = w;
    if (url.includes('/renderer/pet/')) pet = w;
  });
});
const wait = ms => new Promise(r => setTimeout(r,ms));
async function until(fn, label, timeout=20000) {
  const end = Date.now()+timeout;
  do {
    const v = await fn();
    if (v) return v;
    await wait(50);
  } while(Date.now()<end);
  throw new Error('Timed out: '+label);
}
const js = expr => panel.webContents.executeJavaScript(expr);
const el = selector => 'document.querySelector(' + JSON.stringify(selector) + ')';
const visible = selector => until(() => js('!!' + el(selector) + '?.getClientRects().length'), selector);
async function click(selector) {
  await visible(selector);
  assert.equal(await js(el(selector)+'.matches(":disabled")'), false, 'disabled '+selector);
  await js(el(selector)+'.click()');
}
const byPet = id => '[data-pet="' + id + '"]';
const current = async () => js('window.api.invoke("pet:choices")');
const closed = async () => until(() => js('!document.querySelector("#appearanceDialog").open && !document.querySelector(".pet-editor")'), 'dispose editor');
const show = async (from='#changePet') => {
  await click(from);
  await visible('#appearanceDialog[open] [data-pet]');
  assert.ok(!BrowserWindow.getAllWindows().some(w=>w.webContents.getURL().includes('/renderer/creator/')), 'no new window');
  assert.equal(await js(el('[data-pet][aria-pressed=true]') + '.dataset.pet'), (await current()).current);
};
async function synced() {
  await closed();
  const active = (await current()).current;
  const url = (await current()).entries.find(e => e.id===active).url;
  await until(() => js(el('#petThumb') + '.naturalWidth > 0 && ' + el('#petThumb') + '.src===' + JSON.stringify(url)), 'sidebar thumbnail');
  await until(() => pet.webContents.executeJavaScript(el('#pet') + '.naturalWidth > 0 && ' + el('#pet') + '.src===' + JSON.stringify(url)), 'floating pet');
  return active;
}
async function shot(name) {
  await panel.webContents.capturePage();
  await wait(230);
  const img = await panel.webContents.capturePage();
  assert.ok(!img.isEmpty());
  fs.writeFileSync(path.join(root, name+'.png'), img.resize({width: Math.min(img.getSize().width,1024)}).toPNG());
  const clipped = await js(`Array.from(document.querySelectorAll(
    '#side,#view,#top,dialog[open],.pet-editor,.editor-body,.editor-footer,.work,.live-preview,.tabs,.tool-row,.states,.pane,.preview-tools,.layout-card'
    )).filter(e => e.clientWidth && e.scrollWidth > e.clientWidth+1).map(x=>x.id||x.className)`);
  assert.deepEqual(clipped, [], name+' horizontal overflow');
  const hidden = await js(`Array.from(document.querySelectorAll(
    'dialog[open] .editor-footer button,dialog[open] .tabs button,dialog[open] #draw,dialog[open] #photo,dialog[open] .states button,dialog[open] .tool-row button'
  )).filter(e=>e.getClientRects().length).filter(b=>{
    const r=b.getBoundingClientRect();
    return r.top<0 || r.bottom>innerHeight+1 || !b.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2));
  }).map(x=>x.id||x.textContent)`);
  assert.deepEqual(hidden, [], name+' clipped controls');
}
async function stroke(selector, points) {
  const r = await js(el(selector)+'.getBoundingClientRect().toJSON()');
  assert.ok(r.width>60 && r.height>60);
  for (let i=0; i<points.length; i++) {
    const [x,y] = points[i];
    panel.webContents.sendInputEvent({type:!i?'mouseDown':i===points.length-1?'mouseUp':'mouseMove',
      modifiers:i===points.length-1?[]:['leftButtonDown'], button:'left', clickCount:1,
      x:Math.round(r.x+r.width*x), y:Math.round(r.y+r.height*y)});
    await wait(18);
  }
  await wait(175);
}
async function loadPhoto(transparent) {
  await js(`(()=>{
    const c=document.createElement('canvas');
    c.width=${transparent?240:640}; c.height=${transparent?480:320};
    const g=c.getContext('2d');
    if(!${transparent}){g.fillStyle='#fff';g.fillRect(0,0,c.width,c.height);}
    g.fillStyle='#286343';
    g.beginPath();g.arc(c.width/2,c.height/2,88,0,2*Math.PI);g.fill();
    const type=${transparent?'"image/png"':'"image/jpeg"'};
    const bytes=Uint8Array.from(atob(c.toDataURL(type).split(',')[1]), s=>s.charCodeAt(0));
    const transfer=new DataTransfer();
    transfer.items.add(new File([bytes], ${transparent?'"test.png"':'"test.jpg"'}, {type}));
    const input=document.getElementById('photoFile');
    input.files=transfer.files;
    input.dispatchEvent(new Event('change'));
  })()`);
  await until(() => js(el('#photo')+'.width==='+ (transparent?240:640)), 'photo loaded');
  await wait(230);
  assert.equal(await js('document.getElementById("photo").getContext("2d").getImageData(0,0,1,1).data[3]'), 0);
  assert.equal(await js(el('#go')+'.disabled'), false);
}
const timeout = setTimeout(() => app.exit(2), 180000);
process.argv.push('--show-panel');
require(path.join(base,'main'));
(async () => {
  await app.whenReady();
  await until(()=>pet && panel, 'windows ready', 70000);
  await visible('#allFiles');
  pet.hide();
  assert.match(await js(el('#changePet')+'.innerText'), /更换形象/);
  assert.equal((await current()).current, 'pet.png');
  const initialPos = config().petPos;
  await shot('home');
  await click('[data-file]');
  await js(`const query=document.querySelector('#query');query.value='项目';query.dispatchEvent(new Event('input',{bubbles:true}));document.querySelector('#view').scrollTop=120;true`);
  const state = () => js(`[document.getElementById('view').scrollTop,document.querySelector('#query').value,document.querySelector('#selection').innerText,document.getElementById('runBtn').innerText]`);
  const start = await state();
  assert.ok(start[0] > 0);
  await show();
  assert.equal(await js(el('#go')+'.disabled'), true);
  await shot('library');
  await click(byPet('builtin'));
  await click('[data-s=confirm]');
  await shot('choose-cat');
  await click('#cancelEditor');
  await closed();
  assert.equal((await current()).current, 'pet.png');
  assert.deepEqual(await state(), start);
  await show();
  await click(byPet('builtin'));
  await click('#go');
  assert.equal(await synced(),'builtin');
  assert.deepEqual(await state(), start);
  assert.equal(config().pet.kind, 'builtin');
  assert.ok(fs.readFileSync(legacy).equals(legacyBytes));
  console.log('PASS panel-only access, cancellation, built-in switch, file selection, filter and scroll preserved');

  await show();
  await click('[data-mode=draw]');
  await shot('draw');
  assert.ok(await js(el('#go') + '.disabled'));
  await stroke('#draw', [[.19,.37],[.27,.18],[.42,.30],[.58,.30],[.74,.18],[.81,.37],[.79,.70],[.5,.83],[.21,.7],[.19,.37],[.19,.37]]);
  const outline = await js('window.cutout.opaqueBounds(document.getElementById("draw"))');
  assert.ok(outline.w>260 && outline.h>240, 'full contour '+JSON.stringify(outline));
  await stroke('#draw', [[.36,.49],[.36,.53],[.36,.54]]);
  await stroke('#draw', [[.64,.49],[.64,.53],[.64,.54]]);
  await click('[data-c="#e8794a"]');
  await stroke('#draw', [[.43,.62],[.5,.68],[.57,.62],[.57,.62]]);
  await until(()=>js('!document.getElementById("go").disabled'),'drawing exported');
  const emptyBoard = await js(el('#draw')+'.toDataURL()');
  const point = (x,y) => js('Array.from(document.getElementById("draw").getContext("2d").getImageData('+x+','+y+',1,1).data)');
  const imageOfDraw = () => js(el('#draw') + '.toDataURL()');
  const key = async (name, modifiers=[])=>{
    for (const type of ['keyDown','keyUp']) panel.webContents.sendInputEvent({type,keyCode:name,modifiers});
    await wait(100);
  };
  await key('G');
  assert.equal(await js(el('[data-tool=fill]')+'.getAttribute("aria-pressed")'),'true');
  await click('[data-c="#f4b860"]');
  await stroke('#draw', [[.5,.45],[.94,.85]]);
  const filled=await imageOfDraw();
  assert.notEqual(filled,emptyBoard);
  assert.deepEqual(await point(238,224),[244,184,96,255]);
  assert.deepEqual(await point(3,3),[0,0,0,0]);
  assert.deepEqual(await point(173,247),[47,38,34,255]);
  await shot('filled');
  await js('document.querySelector("#color").value="#89cedb";document.querySelector("#color").dispatchEvent(new Event("input"));true');
  await stroke('#draw', [[.54,.46],[.54,.46]]);
  const blue=await imageOfDraw();
  assert.deepEqual(await point(238,224),[137,206,219,255]);
  await stroke('#draw', [[.54,.46],[.54,.46]]);
  await click('#undo');
  assert.equal(await imageOfDraw(),filled,'redundant fill does not consume history');
  await key('Y',['control']);
  assert.equal(await imageOfDraw(),blue);
  await click('#undo');
  await click('#undo');
  assert.equal(await imageOfDraw(),emptyBoard,'all transparency recovered');
  await click('#redo');
  assert.equal(await imageOfDraw(),filled);
  await click('#clear');
  assert.ok(await js(el('#go')+'.disabled'));
  await click('#undo');
  assert.equal(await imageOfDraw(),filled,'clear restores both layers');
  await key('E');
  await stroke('#draw', [[.5,.45],[.5,.50]]);
  assert.equal((await point(240,226))[3],0);
  await key('Z',['control']);
  assert.equal(await imageOfDraw(),filled);
  await key('B');
  assert.equal(await js(el('[data-tool=brush]')+'.getAttribute("aria-pressed")'),'true');
  console.log('PASS colour bucket, preserved linework, repeated fill, shortcuts, custom colour, eraser and both history layers');
  const drawing = await js(el('#draw') + '.toDataURL()');
  await click('[data-tool=eraser]');
  await stroke('#draw', [[.36,.44],[.36,.56],[.36,.56]]);
  assert.notEqual(await js(el('#draw') + '.toDataURL()'), drawing);
  panel.webContents.sendInputEvent({type:'keyDown',keyCode:'Z',modifiers:['control']});
  panel.webContents.sendInputEvent({type:'keyUp',keyCode:'Z',modifiers:['control']});
  await wait(130);
  assert.equal(await js(el('#draw') + '.toDataURL()'), drawing);
  await click('[data-tool=brush]');
  await until(() => js('document.querySelector("#previewImg").src===window.cutout.exportPet(document.querySelector("#draw"),null,92)'), 'preview matches last undo');
  await shot('handmade');
  panel.setSize(760,520);
  await wait(300);
  await click('[data-tool=fill]');
  await shot('small-draw');
  // Keep the pre-0.9 invariant for a direct switch. The animated path has
  // a different, explicit landing point, checked by draw-e2e.
  if(await js(el('#drawMotion')+'.checked'))await click('#drawMotion');
  await click('#go');
  const hand = await synced();
  assert.match(hand,/^pet-draw-/);
  const handFile = config().pet.file;
  assert.deepEqual(nativeImage.createFromPath(handFile).getSize(), {width:400,height:400});
  const savedHand = await js('document.querySelector("#petThumb").src');
  assert.ok(savedHand.includes(hand));
  const thumb = nativeImage.createFromPath(handFile).toBitmap();
  assert.deepEqual([...thumb.subarray((400*200+200)*4,(400*200+200)*4+4)],[96,184,244,255],'flat colour in actual exported PNG (BGRA)');
  assert.equal(thumb[3],0,'outside remains transparent after export');
  assert.equal(fs.readdirSync(pets).length,2);
  await shot('small-home');
  await show();
  await shot('small-library');
  await click('[data-mode=photo]');
  await shot('small-photo-empty');
  await loadPhoto(false);
  await shot('small-photo');
  await stroke('#photo', [[.35,.3],[.8,.8],[.8,.8]]);
  assert.ok(await js('!!window.cutout.opaqueBounds(document.getElementById("photoOverlay"))'));
  await click('#pUndo');
  assert.equal(await js('window.cutout.opaqueBounds(document.getElementById("photoOverlay"))'),null);
  await loadPhoto(true);
  await shot('small-transparent');
  await js(`const sizeInput=document.querySelector('#petSize');sizeInput.value='65';sizeInput.dispatchEvent(new Event('input'));true`);
  await wait(220);
  await click('#go');
  const photo = await synced();
  assert.match(photo,/^pet-photo-/);
  assert.equal(fs.readdirSync(pets).length,3);
  assert.ok(fs.readFileSync(legacy).equals(legacyBytes));
  console.log('PASS actual drawing, eraser, undo, local JPG cutout, crop, transparent PNG, 760 x 520 window');

  panel.setSize(1080,780);
  await wait(200);
  await click('[data-tab=rules]');
  await visible('.rule summary');
  await shot('rules');
  await click('.rule summary');
  await visible('[data-k=name]');
  await shot('rule-edit');
  await js(`const rule=document.querySelector('[data-k=name]');rule.value='未保存的草稿';rule.dispatchEvent(new Event('input',{bubbles:true}));true`);
  await show();
  await shot('saved-library');
  await click(byPet(hand));
  await click('#go');
  assert.equal(await synced(),hand);
  assert.equal(await js(el('[data-k=name]')+'.value'), '未保存的草稿');
  assert.equal(await js(el('#saveRules')+'.disabled'),false);
  await show();
  await click('[data-mode=draw]');
  panel.webContents.sendInputEvent({type:'keyDown',keyCode:'Escape'});
  panel.webContents.sendInputEvent({type:'keyUp',keyCode:'Escape'});
  await closed();
  assert.equal(config().pet.file, handFile);
  assert.equal(fs.readdirSync(pets).length,3);
  assert.ok(!config().workspaces.real.rules.some(r=>r.name==='未保存的草稿'));
  console.log('PASS no accidental writes to unsaved rule, Escape cancels');

  await click('#revertRules');
  assert.ok(await js(el('#saveRules')+'.disabled'));
  const originalRules = config().workspaces.real.rules;
  await click('#addRule');
  await visible('.rule details[open] [data-k=name]');
  assert.equal(await js('document.querySelectorAll(".rule").length'),originalRules.length+1);
  await click('#revertRules');
  await click('.rule summary');
  await js(`const renamed=document.querySelector('[data-k=name]');renamed.value='图像规则';renamed.dispatchEvent(new Event('input',{bubbles:true}));true`);
  assert.equal(await js(el('.rule summary b')+'.textContent'), '图像规则');
  await click('#saveRules');
  await until(()=>config().workspaces.real.rules[0].name==='图像规则','saved edited rule');
  assert.equal(config().workspaces.real.rules.length,originalRules.length);
  assert.equal(config().workspaces.real.rules[0].target,originalRules[0].target);
  console.log('PASS compact rule editor, add, revert, save');

  panel.close();
  await until(()=>panel.isDestroyed(), 'close panel');
  panel=null;
  await pet.webContents.executeJavaScript('window.api.invoke("creator:open")');
  await until(()=>panel,'new panel');
  await visible('#appearanceDialog[open] .builtin');
  assert.equal(await js('document.querySelector("#title").textContent'), '设置');
  assert.equal(await js('document.querySelector("#fileRows")'), null);
  assert.equal(await js(el('[data-pet][aria-pressed=true]')+'.dataset.pet'),hand);
  await click('#closeEditor');
  await closed();
  await click('[data-tab=settings]');
  await visible('#settingsPet');
  await shot('settings');
  await show('[data-act=creator]');
  await click(byPet('pet.png'));
  await click('#go');
  assert.equal(await synced(), 'pet.png');
  assert.equal(await js(el('#settingsPet')+'.src'), await js(el('#petThumb')+'.src'));
  assert.ok(fs.readFileSync(legacy).equals(legacyBytes));
  assert.ok(fs.existsSync(handFile));
  assert.equal(config().pet.file, legacy);
  assert.deepEqual(config().petPos, initialPos);
  assert.equal(fake.writes.length,0);
  assert.deepEqual(fs.readdirSync(desktop), before);
  for (const name of names) assert.equal(fs.readFileSync(path.join(desktop,name),'utf8'),name);
  assert.deepEqual(errors, []);
  console.log('PASS reopen from tray and settings, use legacy PNG, persisted artwork, no desktop changes');
  clearTimeout(timeout);
  app.quit();
})().catch(async err=>{
  console.error(String(err.stack||err).slice(0,850));
  if(panel && !panel.isDestroyed()){
    console.log(await js('document.getElementById("editorError")?.textContent||""').catch(()=>''));
    await shot('failure').catch(()=>{});
  }
  app.exit(1);
});
