'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const path=require('node:path');
const fs=require('node:fs');
const {EventEmitter}=require('node:events');
const {createExtractor}=require('../src/core/extractors');
const fixture=path.join(__dirname,'../sample/desktop/scan001.pdf');
const {createPdfRenderer}=require('../src/main/pdf-renderer');

function setup(t,first={},timeout=70) {
  const windows=[];
  const renderer=createPdfRenderer({
    html:'viewer.html',timeout,
    createWindow(options) {
      assert.equal(options.show,false);
      assert.equal(options.webPreferences.sandbox,true);
      const w=new EventEmitter();
      w.webContents=new EventEmitter();
      w.isDestroyed=()=>!!w.dead;
      w.destroy=()=>{w.dead=true;w.emit('closed');};
      w.loadFile=async()=>{};
      w.webContents.executeJavaScript=async()=>['data:image/png;base64,YQ=='];
      if(!windows.length)Object.assign(w,first);
      windows.push(w);
      return w;
    }
  });
  t.after(()=>renderer.close());
  return {renderer,windows};
}

test('PDF load timeout retires the window and the queued scan uses a fresh renderer', async t=>{
  let resume;
  let stale=0;
  const {renderer,windows}=setup(t,{loadFile(){
    this.webContents.executeJavaScript=()=>{stale++;};
    return new Promise(resolve=>{resume=resolve;});
  }});
  const stalled=renderer.render(fixture,[1]);
  const queued=renderer.render(fixture,[1]);
  await assert.rejects(stalled,{code:'PDF_RENDER_TIMEOUT'});
  assert.deepEqual(await queued,[Buffer.from('a')]);
  resume();
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(stale,0);
  assert.equal(windows.length,2);
  assert.ok(windows[0].dead);
  assert.equal(windows[1].webContents.listenerCount('render-process-gone'),0);
  assert.deepEqual(await renderer.render(fixture,[1]),[Buffer.from('a')]);
  assert.equal(windows.length,2);
});

test('PDF render timeout stays unreadable and a later read of the same file may retry', async t=>{
  const {renderer}=setup(t,{async loadFile(){
    this.webContents.executeJavaScript=()=>new Promise(()=>{});
  }});
  const extractor=createExtractor({renderPdf:renderer.render,ocr:async()=>({text:'Project A102 sales report',confidence:96})});
  const file={path:fixture,ext:'.pdf',size:fs.statSync(fixture).size};
  const failed=await extractor.read(file);
  assert.equal(failed.ok,false);
  assert.equal(failed.unreadable,true);
  assert.match(failed.error,/超时/);
  const retried=await extractor.read(file);
  assert.equal(retried.ok,true);
  assert.match(retried.text,/A102/);
});

test('PDF renderer crash and shutdown reject current or queued work without waiting for timeout',async t=>{
  let started;
  const pending=new Promise(resolve=>{started=resolve;});
  const {renderer,windows}=setup(t,{loadFile(){started();return new Promise(()=>{});}},12000);
  const stuck=renderer.render(fixture,[1]);
  await pending;
  windows[0].webContents.emit('render-process-gone');
  await assert.rejects(stuck,{code:'PDF_RENDER_EXIT'});
  const next=renderer.render(fixture,[1]);
  renderer.close();
  await assert.rejects(next,{code:'PDF_RENDER_EXIT'});
  assert.equal(windows.length,1);
});
