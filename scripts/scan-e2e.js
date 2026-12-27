'use strict';
// A failure to render a scan must be distinguishable from a genuinely blank
// page. Use the existing printed form, with no selectable project code in PDF.
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const {app,BrowserWindow}=require('electron');
const {isolated}=require('./isolated');
const h=isolated({settings:{awareness:{enabled:false}}});
const root=path.resolve(h.base,'../..');
async function main(){
  await h.start();
  const driver=await h.windowFor('pet');
  const bytes=fs.readFileSync(path.join(root,'sample/desktop/IMG_0082.png'));
  const window=new BrowserWindow({show:false,webPreferences:{contextIsolation:true,sandbox:true,nodeIntegration:false}});
  await window.loadURL('data:text/html;charset=utf-8,'+encodeURIComponent(
    '<html><body style="margin:0"><img style="display:block;width:100%" src="data:image/png;base64,'+bytes.toString('base64')+'"></body></html>'));
  await window.webContents.executeJavaScript('document.images[0].decode().then(()=>true)');
  const pdf=await window.webContents.printToPDF({printBackground:true,pageSize:'A4'});
  window.destroy();
  fs.writeFileSync(path.join(h.desktop,'page.pdf'),pdf,{flag:'wx'});
  fs.writeFileSync(path.join(h.desktop,'form.png'),bytes,{flag:'wx'});
  const before=h.tree();
  const preview=ocr=>driver.invoke('scan:preview',{workspace:'real',archiveMode:'topics',ocr});
  const off=await preview(false);
  assert.ok(off.ok,off.error);
  assert.equal(off.rows.length,2);
  assert.equal(off.suggestions.length,0);
  assert.ok(!fs.existsSync(path.join(h.profile,'tessdata')),'OCR was started without permission');
  const on=await preview(true);
  assert.ok(on.ok,on.error);
  console.log(on.rows.map(r=>[r.name,r.reason]));
  assert.equal(on.suggestions.length,1);
  assert.equal(on.suggestions[0].name,'B205');
  assert.equal(on.suggestions[0].ids.length,2);
  assert.ok(on.rows.every(r=>/OCR/.test(r.reason)));
  assert.deepEqual(h.tree(),before);
  // An unreadable file must not take down the main process or poison the queue.
  fs.writeFileSync(path.join(h.desktop,'broken.png'),'synthetic broken image',{flag:'wx'});
  fs.writeFileSync(path.join(h.desktop,'next.png'),bytes,{flag:'wx'});
  const mixed=h.tree();
  const retry=await preview(true);
  assert.ok(retry.ok,retry.error);
  assert.equal(retry.rows.length,4);
  const broken=retry.rows.find(row=>row.name==='broken.png');
  assert.match(broken.reason,/无法读取|未能提取文字/);
  assert.match(retry.rows.find(row=>row.name==='next.png').reason,/OCR/);
  assert.equal(retry.suggestions.length,1);
  assert.equal(retry.suggestions[0].name,'B205');
  assert.equal(retry.suggestions[0].ids.length,3);
  assert.ok(!retry.suggestions[0].ids.includes(broken.id));
  assert.deepEqual(h.tree(),mixed);
  assert.deepEqual(h.errors,[]);
  console.log('PASS image-only PDF + PNG with local OCR, opt-out, corrupt image recovery, no files changed');
}
const timer=setTimeout(()=>app.exit(2),120000);
main().then(()=>{clearTimeout(timer);app.quit();},e=>{console.error(e,h.errors);app.exit(1);});
