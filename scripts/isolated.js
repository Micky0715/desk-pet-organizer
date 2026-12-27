'use strict';
// Electron harness. Real app and filesystem, test-only Shell and visibility.
// Register these BEFORE main.js can request a desktop path or create a view.
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const assert=require('node:assert/strict');
const {app,BrowserWindow,dialog}=require('electron');
const {FakeDesktop,at,view,coords}=require('../test/helpers/desktop');
const {iconId}=require('../src/core/layout');
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function until(fn,label,ms=60000) {
  const end=Date.now()+ms;
  while (Date.now()<end) {
    const result=await fn();
    if (result) return result;
    await delay(55);
  }
  throw Error('Timed out waiting for '+label);
}
const element=selector=>'document.querySelector('+JSON.stringify(selector)+')';
function driver(win) {
  const js=expr=>win.webContents.executeJavaScript(expr);
  const visible=selector=>until(()=>js('!!'+element(selector)+'?.getClientRects().length'),selector);
  const click=async selector=>{
    await visible(selector);
    const done=await js('(()=>{const e='+element(selector)+';if(e.disabled)return false;e.click();return true;})()');
    assert.ok(done,'Disabled: '+selector);
  };
  const input=(selector,value,event='input')=>js('(()=>{const el='+element(selector)+';el.value='+JSON.stringify(value)+';el.dispatchEvent(new Event('+JSON.stringify(event)+',{bubbles:true}))})()');
  const rect=selector=>js(element(selector)+'.getBoundingClientRect().toJSON()');
  const stroke=async(points,after=()=>delay(20))=>{
    const r=await rect('#draw');
    assert.ok(r.width>60 && r.height>60);
    for (const [i,[u,v]] of points.entries()) {
      const end=i===points.length-1;
      const x=Math.round(r.x+r.width*u),y=Math.round(r.y+r.height*v);
      win.webContents.sendInputEvent({type:!i?'mouseDown':end?'mouseUp':'mouseMove',
        x,y,button:'left',modifiers:end?[]:['leftButtonDown'],clickCount:1});
      await after({x,y,i,end});
    }
  };
  return {win,js,visible,rect,click,input,stroke,
    snapshot:()=>js('window.api.invoke("app:snapshot")'),
    invoke:(key,opts)=>js('window.api.invoke('+JSON.stringify(key)+','+JSON.stringify(opts||{})+')')};
}
// Motion assertions need a moving renderer even on a headless Windows
// runner. Only emulate the media query on this test's hidden window.
// The application's own reduced-motion option stays under test.
async function enableTestMotion(view) {
  const reduced=()=>view.js("matchMedia('(prefers-reduced-motion: reduce)').matches");
  if(!await reduced())return;
  assert.equal(view.win.isVisible(),false);
  const session=view.win.webContents.debugger;
  if(!session.isAttached())session.attach();
  await session.sendCommand('Emulation.setEmulatedMedia',{
    features:[{name:'prefers-reduced-motion',value:'no-preference'}],
  });
  await until(async()=>!await reduced(),'motion on the hidden test surface',5000);
  console.log('[motion] Emulating no-preference on a reduced-motion test host');
}
function isolated({root,initial,first=false,settings={},allowShow=false,forceVisible=true,animationTest=false}={}) {
  root ||= fs.mkdtempSync(path.join(os.tmpdir(),'TidyIsolated-'));
  assert.equal(path.dirname(path.resolve(root)),path.resolve(os.tmpdir()));
  assert.match(path.basename(root),/^Tidy(?:Isolated|Story|Benchmark|Demo|Viewport)-[a-zA-Z0-9]+$/);
  assert.ok(!fs.lstatSync(root).isSymbolicLink());
  const desktop=path.join(root,'模拟桌面'),profile=path.join(root,'profile');
  for (const [key,dir] of [['userData',profile],['desktop',desktop]]) {
    fs.mkdirSync(dir,{recursive:true});
    assert.ok(!fs.lstatSync(dir).isSymbolicLink());
    app.setPath(key,dir);
  }
  const config=path.join(profile,'settings.json');
  if(!fs.existsSync(config)) fs.writeFileSync(config,JSON.stringify({version:2,onboarded:!first,...settings}),{flag:'wx'});
  const packed=process.argv.includes('--packed');
  const build=path.resolve(__dirname,'..',require('../package.json').build.directories.output,'win-unpacked');
  const base=packed?path.join(build,'resources/app.asar/src/main'):path.resolve(__dirname,'../src/main');
  if (packed) assert.equal(require(path.join(base,'../../package.json')).version,require('../package.json').version);
  const fake=new FakeDesktop(desktop,initial);
  require(path.join(base,'desktop-shell')).DesktopShell=class {constructor(){return fake;}};
  require(path.join(base,'quiet')).isQuiet=()=>false;
  if(animationTest){
    assert.equal(allowShow,false);
    // The photo stories exercise the local trip, independent of which
    // window has focus on the host. Carry tests supply their own foreground.
    Object.assign(require(path.join(base,'carry-surface')).environment,
      {simulated:true,foreground:()=>false});
  }
  const errors=[];
  let watchReady=false;
  app.on('browser-window-created',(_,w)=>{
    w.webContents.setBackgroundThrottling(false);
    w.webContents.on('console-message',d=>{if(d.level==='error')errors.push(d.message);});
    w.webContents.on('render-process-gone',(_e,d)=>{if (d.reason!=='clean-exit') errors.push(d.reason);});
    if (!allowShow) {
      w.show=w.focus=()=>{};
      w.showInactive=()=>{
        if (forceVisible && !watchReady && w.webContents.getURL().includes('/renderer/pet/')) {
          watchReady=true;
          w.emit('show');
        }
      };
    }
  });
  dialog.showOpenDialog=async()=>({canceled:true,filePaths:[]});
  const file=name=>path.join(root,name+'.json');
  const save=(name,value)=>fs.writeFileSync(file(name),JSON.stringify(value));
  const read=name=>JSON.parse(fs.readFileSync(file(name),'utf8'));
  const windowFor=async name=>{
    const view=driver(await until(()=>BrowserWindow.getAllWindows().find(w=>
      !w.isDestroyed() && !w.webContents.isLoading() && w.webContents.getURL().includes('/renderer/'+name+'/')),name));
    if(animationTest)await enableTestMotion(view);
    return view;
  };
  const tree=()=>fs.readdirSync(desktop,{recursive:true}).sort().map(n=>{
    const p=path.join(desktop,n);
    return [n,fs.statSync(p).isFile()?fs.readFileSync(p,'base64'):null];
  });
  function scatter(seed=11) {
    const names=fs.readdirSync(desktop);
    fake.current=view(names.map((n,i)=>{
      const slot=(seed+i*53)%180;
      return at(iconId(path.join(desktop,n)),Math.floor(slot/9),slot%9,n.endsWith('.lnk')?'app':fs.statSync(path.join(desktop,n)).isDirectory()?'folder':'file');
    }));
    return structuredClone(fake.current);
  }
  function start() {
    assert.equal(app.getPath('desktop'),desktop);
    assert.equal(app.getPath('userData'),profile);
    require(path.join(base,'main'));
    return app.whenReady();
  }
  return {root,profile,config,desktop,base,fake,errors,file,tree,save,read,windowFor,scatter,start};
}
module.exports={isolated,driver,delay,until,element,coords};
