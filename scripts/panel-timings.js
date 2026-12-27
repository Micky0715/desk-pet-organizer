'use strict';
// Secondary diagnostic for slow first opens. Compare blank local documents with
// the real panel in the same Electron process. Never use the user's desktop.
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const {performance}=require('node:perf_hooks');
const {app,BrowserWindow}=require('electron');
const {isolated,delay,until}=require('./isolated');

const animated=process.argv.includes('--offscreen');
const h=isolated({settings:{petOptions:{idle:animated,walk:false,bubbles:false}}});
if (animated) {
  const surface=require(path.join(h.base,'pet-surface'));
  const create=surface.createPetSurface;
  surface.createPetSurface=bounds=>create(bounds,opts=>{
    opts.webPreferences.offscreen=true;
    opts.webPreferences.backgroundThrottling=false;
    const w=new BrowserWindow(opts);
    w.webContents.setFrameRate(60);
    w.webContents.on('paint',()=>{});
    return w;
  });
}
const blank=path.join(h.root,'empty.html');
fs.writeFileSync(blank,'<!doctype html><meta charset="utf-8"><title>Local control</title>',{flag:'wx'});
fs.writeFileSync(path.join(h.desktop,'.timing-probe.tmp'),'control',{flag:'wx'});
const out=path.join(__dirname,'../dist/benchmark');
const now=()=>performance.now();
const round=x=>Math.round(x*10)/10;
async function probe(pet,kind) {
  const begin=now(), row={kind};
  const elapsed=()=>round(now()-begin);
  let win,last=begin,gap=0;
  function sample() {
    const t=now();
    gap=Math.max(gap,t-last);
    last=t;
  }
  const timer=setInterval(sample,40);
  function observe(_e,w) {
    win=w;
    row.created=elapsed();
    for(const [event,field] of [['did-start-loading','started'],['dom-ready','ready'],['did-finish-load','loaded']]){
      w.webContents.once(event,()=>{row[field]=elapsed();});
    }
  }
  app.once('browser-window-created',observe);
  try {
    if(kind==='panel') {
      await pet.js('window.api.send("pet:click")');
      const p=await h.windowFor('panel');
      assert.equal(p.win,win);
      await p.visible('#fileRows');
      row.list=elapsed();
    } else {
      const w=new BrowserWindow({show:false,width:1080,height:780,webPreferences:{
        preload:path.join(h.base,'preload.js'),contextIsolation:true,sandbox:true
      }});
      await w.loadFile(blank);
    }
    assert.ok(row.loaded>0);
    sample();
    row.maxMainTickInterval=round(gap);
    const timing=await win.webContents.executeJavaScript(`(()=>{
      const n=performance.getEntriesByType('navigation')[0];
      return [n.responseEnd,n.domInteractive,n.domContentLoadedEventEnd,n.loadEventEnd];
    })()`);
    [row.responseEnd,row.interactive,row.domContentLoaded,row.loadEventEnd]=timing.map(round);
    return row;
  } finally {
    clearInterval(timer);
    app.removeListener('browser-window-created',observe);
    if(win&&!win.isDestroyed())win.close();
    await until(()=>BrowserWindow.getAllWindows().length===1,'panel closed');
  }
}
async function run(){
  await h.start();
  const pet=await h.windowFor('pet');
  const rows=[];
  const result={version:require('../package.json').version,electron:process.versions.electron,
    packed:process.argv.includes('--packed'),animated,date:new Date().toISOString(),unit:'ms',rows};
  for (let i=0;i<6;i++) {
    for (const kind of i%2?['panel','empty']:['empty','panel']) {
      await delay(250);
      const row=await probe(pet,kind);
      rows.push(row);
      console.log(kind,JSON.stringify(row));
    }
  }
  assert.deepEqual(h.errors,[]);
  assert.deepEqual(fs.readdirSync(h.desktop),['.timing-probe.tmp']);
  fs.mkdirSync(out,{recursive:true});
  const name='panels'+(result.packed?'-asar':'')+(animated?'-offscreen':'')+'.json';
  fs.writeFileSync(path.join(out,name),JSON.stringify(result,null,2)+'\n');
}
run().then(()=>app.quit(),err=>{console.error(err);app.exit(1);});
