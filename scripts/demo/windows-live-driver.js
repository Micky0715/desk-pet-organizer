'use strict';
// Only launched by windows-live-demo.ps1 after the disposable-session guard.
// No fake DesktopShell, no window hooks, no replacement of file operations.
const fs=require('node:fs'),path=require('node:path');
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const {once}=require('node:events');
const {app,screen,BrowserWindow}=require('electron');
const {guard,inventory,verifySource}=require('./windows-safety');
const {exercise}=require('./windows-workflow');
const {driver,until}=require('../isolated');
const {DesktopShell}=require('../../src/main/desktop-shell');
const {iconId}=require('../../src/core/layout');
const {environment,REAL}=require('../../src/main/carry-surface');
const desktop=guard();
assert.equal(app.getPath('desktop').toLowerCase(),desktop.toLowerCase());
const dir=process.env.TIDYPET_LAB_OUTPUT;
assert.equal(path.dirname(dir),path.resolve(__dirname,'../../dist/demo-v0.9.0'));
assert.match(path.basename(dir),/^windows-[a-zA-Z0-9]+$/);
const before=JSON.parse(fs.readFileSync(path.join(dir,'before.json'),'utf8'));
verifySource(before);
assert.deepEqual(inventory(desktop),before);
const profile=path.join(dir,'profile');
fs.mkdirSync(profile);
app.setPath('userData',profile);
fs.writeFileSync(path.join(profile,'settings.json'),JSON.stringify({version:2,onboarded:true,
  awareness:{enabled:false},workspaces:{real:{layoutMode:'pack'}}}),{flag:'wx'});
const views=[],events=[],evidence={routes:[],receipts:events};
environment.record=data=>views.push(structuredClone(data));
environment.event=e=>events.push(e);
const shell=new DesktopShell();
const appWindow=part=>BrowserWindow.getAllWindows().find(w=>!w.isDestroyed()&&!w.webContents.isLoading()&&w.webContents.getURL().includes('/renderer/'+part+'/'));
const forWindow=async part=>driver(await until(()=>appWindow(part),part,18000));
const get=()=>shell.read(desktop);
let child,closed;
async function capture(){
  assert.equal(guard(),desktop);
  assert.deepEqual(inventory(desktop),before);
  const file=path.join(dir,'capture.mp4');
  child=spawn(require.resolve('@ffmpeg-installer/win32-x64/ffmpeg.exe'),
    ['-hide_banner','-n','-loglevel','error','-progress','pipe:1','-f','gdigrab','-framerate','30','-draw_mouse','0',
      '-i','desktop','-t','180','-an','-c:v','libx264','-threads','4','-preset','veryfast','-crf','17',
      '-pix_fmt','yuv420p','-r','30','-movflags','+faststart',file],{stdio:['pipe','pipe','inherit'],windowsHide:true});
  closed=once(child,'close');
  child.stdin.on('error',()=>{});
  let frames=0;
  child.stdout.on('data',b=>{const m=String(b).match(/frame=(\d+)/);if(m)frames=+m[1];});
  await until(()=>frames>0,'gdigrab first frame',12000);
}
async function stop(){
  if(!child)return;
  const p=child;child=null;
  if(p.exitCode==null)p.stdin.end('q\n');
  const timer=setTimeout(()=>p.kill(),9000);
  try{const [exit]=await closed;assert.equal(exit,0);}finally{clearTimeout(timer);}
}
async function record(){
  await app.whenReady();
  const displays=screen.getAllDisplays();
  assert.equal(displays.length,1);
  const d=displays[0];
  assert.equal(Math.round(d.bounds.width*d.scaleFactor),1920);
  assert.equal(Math.round(d.bounds.height*d.scaleFactor),1080);
  assert.ok(d.workArea.height<d.bounds.height,'Keep the taskbar visible');
  const pet=await forWindow('pet');
  await pet.visible('#actor');
  await exercise({desktop,dir,before,pet,views,events,evidence,get,forWindow,
    position:(v,m)=>shell.position(v,m),bin:iconId('::{645FF040-5081-101B-9F08-00AA002F954E}'),
    mode:REAL,begin:capture,end:stop});
  fs.writeFileSync(path.join(dir,'shell-verified.json'),JSON.stringify(evidence,null,2));
}
const deadline=setTimeout(()=>{stop().finally(()=>app.exit(2));},230000);
require('../../src/main/main');
record().then(()=>{clearTimeout(deadline);app.quit();}).catch(async e=>{
  console.error(e);try{await stop();}catch{}app.exit(1);
});
