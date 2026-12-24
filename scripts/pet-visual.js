'use strict';
// Manual, visible smoke test for Windows layered-window hit testing. A thin
// outline has a completely hollow center. No input is synthesized here.
const {app, ipcMain, screen}=require('electron');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=fs.mkdtempSync(path.join(app.getPath('temp'),'TidyPet-grip-'));
console.log(root);
for(const k of ['desktop','userData']){
  const dir=path.join(root,k);
  fs.mkdirSync(dir);
  app.setPath(k,dir);
}
const file=path.join(root,'outline.svg');
fs.writeFileSync(file,'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 150 150">'+
  '<g fill="none" stroke="#e44e38" stroke-width="6" stroke-linecap="round" stroke-linejoin="round">'+
  '<path d="M19 54L14 13L53 30Q75 24 98 30L136 13L131 54Q151 126 75 136Q-1 126 19 54Z"/>'+
  '<path d="M41 58L45 58M105 58L109 58M55 99Q75 115 95 99"/></g></svg>');
const settings=path.join(app.getPath('userData'),'settings.json');
fs.writeFileSync(settings,JSON.stringify({version:2,onboarded:true,petPos:{x:92,y:105},pet:{kind:'custom',file,updatedAt:Date.now()}}));
let pet, moves=0;
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const fail=e=>{console.error(e.message);app.exit(1);};
async function inspect(label) {
  const wc=pet.webContents;
  const state=await wc.executeJavaScript('({loaded:document.getElementById("pet").naturalWidth>0,visibility:document.visibilityState})');
  const page=await wc.capturePage();
  if(page.isEmpty()) throw Error('empty window');
  const pixels=page.toBitmap();
  const dim=page.getSize();
  const scale=Math.sqrt(pixels.length/(4*dim.width*dim.height));
  const w=Math.round(dim.width*scale), h=Math.round(dim.height*scale);
  const alpha=(x,y)=>pixels[4*(Math.floor(y*h/250)*w+Math.floor(x*w/220))+3];
  const sample={center:alpha(110,167),corner:alpha(12,12),ink:0};
  for(let i=3;i<pixels.length;i+=4) if(pixels[i]>220) sample.ink++;
  console.log(label,{...state,visible:pet.isVisible(),top:pet.isAlwaysOnTop(),bounds:pet.getBounds(),pixels:[w,h],...sample});
  fs.writeFileSync(path.join(root,label+'.png'),page.toPNG());
  assert.ok(state.loaded && pet.isVisible() && pet.isAlwaysOnTop());
  assert.ok(sample.center>0 && sample.center<=5 && sample.corner===0 && sample.ink>100);
}
app.on('browser-window-created',(_,w)=>{
  w.webContents.once('did-finish-load',()=>{
    if(!w.webContents.getURL().includes('/renderer/pet/')) return;
    pet=w;
    wait(600).then(()=>inspect('initial')).catch(fail);
  });
});
require(process.argv.includes('--packed')?'../dist/win-unpacked/resources/app.asar/src/main/main':'../src/main/main');
ipcMain.on('pet:dragStart',(_,grip)=>{moves=0;console.log('start',grip,screen.getCursorScreenPoint(),pet.getBounds());});
ipcMain.on('pet:dragMove',()=>{if(moves++<4) console.log('move',screen.getCursorScreenPoint(),pet.getBounds());});
ipcMain.on('pet:dragEnd',async()=>{
  try {
    const b=pet.getBounds();
    console.log('release',b,moves,screen.getCursorScreenPoint());
    if (!moves || Math.abs(b.x-92)<6) return;
    await wait(850);
    await inspect('released');
    const pos=JSON.parse(fs.readFileSync(settings)).petPos;
    assert.equal(pos.y,105,'unexpected vertical movement');
    assert.deepEqual(pet.getBounds(),b);
    console.log('PASS horizontal drag on a hand-drawn hollow character, release stable',pos);
    app.exit(0);
  } catch(e) {fail(e);}
});
setTimeout(()=>fail(Error('No horizontal drag received')),120000);
