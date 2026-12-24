'use strict';
// Only fake the OS cursor (so the test does not take over the user's mouse).
// Exercise Chromium pointer capture, real Electron window positions and IPC.
const {app, BrowserWindow, screen, ipcMain} = require('electron');
const fs = require('fs');
const path = require('path');
const assert = require('node:assert/strict');
const temp = fs.mkdtempSync(path.join(app.getPath('temp'),'TidyPet-drag-'));
for (const key of ['userData','desktop']) {
  const target = path.join(temp,key);
  fs.mkdirSync(target);
  app.setPath(key,target);
}
const settings = path.join(app.getPath('userData'),'settings.json');
fs.writeFileSync(settings,JSON.stringify({onboarded:true,petPos:{x:485,y:-178}}));
const saved = () => JSON.parse(fs.readFileSync(settings)).petPos;
const delay = ms => new Promise(resolve=>setTimeout(resolve,ms));
async function waitFor(fn,label) {
  const limit=Date.now() + (label === 'startup clamp' ? 60000 : 15000);
  while (Date.now() < limit) {
    if (await fn()) return;
    await delay(40);
  }
  throw new Error('Timed out: '+label);
}
let pet, panel, cursor, called = 0;
app.on('browser-window-created', (_, w) => {
  w.webContents.setBackgroundThrottling(false);
  w.show = w.showInactive = w.focus = () => {};
  w.webContents.once('did-finish-load', () => {
    const url = w.webContents.getURL();
    console.log('Loaded',url.split('/renderer/').at(-1));
    if (url.includes('/renderer/pet/')) pet = w;
    if (url.includes('/renderer/panel/')) panel = w;
  });
});
require(process.argv.includes('--packed') ?
  '../dist/win-unpacked/resources/app.asar/src/main/main.js' : '../src/main/main.js');
(async()=>{
  await app.whenReady();
  const primary = screen.getPrimaryDisplay();
  const {x,y,width,height} = primary.workArea;
  console.log('DIP work area',primary.workArea,'scale',primary.scaleFactor);
  cursor={x:100,y:200};
  screen.getCursorScreenPoint=()=>({...cursor});
  assert.deepEqual(screen.getCursorScreenPoint(),cursor,'test cursor installed');
  await waitFor(()=>pet && saved().y>=y,'startup clamp');
  const pos = () => { const {x,y}=pet.getBounds(); return {x,y}; };
  const near = (actual,expected) => {
    assert.ok(Math.abs(actual.x-expected.x)<=1 && Math.abs(actual.y-expected.y)<=1,
      JSON.stringify({actual,expected}));
  };
  const inArea = () => {
    const b = pet.getBounds();
    assert.ok(b.x >= x && b.y >= y && b.x+b.width<=x+width && b.y+b.height<=y+height, JSON.stringify(b));
  };
  const js = expr=>pet.webContents.executeJavaScript(expr);
  assert.ok(await js('getComputedStyle(document.getElementById("petWrap"),"::before").backgroundColor !== "rgba(0, 0, 0, 0)"'),
    'transparent drawings need a clickable center');
  inArea();
  near(pos(),saved());
  const heights = [], widths = [];
  for (const event of ['Start','Move','End']) ipcMain.on('pet:drag'+event,()=>{
    const bounds=pet.getBounds();
    widths.push(bounds.width);
    heights.push(bounds.height);
    called++;
  });
  async function input(type, offset=0) {
    const before = called;
    pet.webContents.sendInputEvent({ type, button:'left', clickCount:1,
      modifiers:type==='mouseUp'?[]:['leftButtonDown'], x:110+offset, y:167+offset });
    await waitFor(()=>called>before, type+' reaching pet drag IPC');
  }
  const start = pos();
  cursor = { x:start.x+110, y:start.y+167 };
  await input('mouseDown');
  cursor = {x:Math.round(x+width*.42),y:Math.round(y+height*.46)};
  await input('mouseMove',8);
  await delay(120);
  const target = {x:cursor.x-110,y:cursor.y-167};
  near(pos(),target);
  for (let step=0;step<12;step++) {
    cursor.x+=3;
    cursor.y+=2;
    await input('mouseMove',step+9);
  }
  cursor.x-=36;
  cursor.y-=24;
  await input('mouseMove',7);
  near(pos(),target);
  // A long, level drag at fractional scaling used to grow the window and
  // send the bottom-anchored image well below the stationary cursor.
  const base=called, trace=[];
  for (let i=0;i<200;i++) trace.push({x:cursor.x+i%100, y:cursor.y});
  screen.getCursorScreenPoint=()=>trace.shift() || {...cursor};
  await js('for(let i=0;i<201;i++) window.api.send("pet:dragMove")');
  await waitFor(()=>called>=base+201,'200 horizontal steps');
  near(pos(),target);
  const range=values=>[Math.min(...values),Math.max(...values)];
  console.log('200 horizontal steps, window size ranges',range(widths),range(heights));
  assert.ok(Math.max(...widths)<=222 && Math.max(...heights)<=252);
  await js('for(let i=0;i<150;i++) window.api.send("pet:dragMove",{dx:0,dy:5000+i})');
  await delay(120);
  near(pos(),target);
  cursor = {x:x+width-1,y:y+height-1};
  await input('mouseMove',12);
  inArea();
  const bottom = pos();
  near(bottom,{x:x+width-222,y:y+height-252});
  await input('mouseUp',12);
  near(saved(),bottom);
  cursor={x:x+1,y:y+1};
  await js('window.api.send("pet:dragMove")');
  await delay(90);
  near(pos(),bottom);
  assert.ok(!panel);
  // The first IPC can arrive after a quick flick has already ended.
  // The grip comes from the down event, even if no move event is delivered.
  cursor={x:bottom.x+110-42,y:bottom.y+167};
  await input('mouseDown');
  await input('mouseUp');
  near(pos(),{x:bottom.x-42,y:bottom.y});
  assert.ok(!panel);
  cursor={x:pos().x+110,y:pos().y+167};
  await input('mouseDown');
  cursor={x:x+10,y:y+10};
  await input('mouseMove',3);
  near(pos(),{x,y});
  await js('window.dispatchEvent(new Event("blur"))');
  await inputAfterCancel();
  async function inputAfterCancel(){
    pet.webContents.sendInputEvent({type:'mouseUp',x:113,y:170,button:'left',clickCount:1});
    await delay(100);
    near(saved(),{x,y});
    assert.ok(!panel);
  }
  cursor={x:x+110,y:y+167};
  await input('mouseDown');
  await input('mouseUp');
  await waitFor(()=>panel,'click opens panel');
  await panel.webContents.executeJavaScript('document.getElementById("petHome").click()');
  await waitFor(()=>saved().x>x && saved().y>y,'find pet');
  near(saved(),pos());
  inArea();
  console.log('PASS startup, mouse capture, held cursor, bottom edge, release, blur, click, find pet',pos());
  app.exit(0);
})().catch(err=>{ console.error(err); app.exit(1); });
