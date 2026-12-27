'use strict';
const fs=require('node:fs'),path=require('node:path');
const {spawnSync,execFileSync}=require('node:child_process');
const assert=require('node:assert/strict');
const {prepareFiles}=require('./fixtures');
const {guard,inventory,verifySource}=require('./windows-safety');
const root=path.join(__dirname,'../..');
const ffmpeg=require.resolve('@ffmpeg-installer/win32-x64/ffmpeg.exe');
const probe=require.resolve('@ffprobe-installer/win32-x64/ffprobe.exe');
async function shortcut(dir){
  assert.equal(guard(),dir);
  for(const [name,exe] of [['记事本','notepad.exe'],['画图','mspaint.exe']]){
    const file=path.join(dir,name+'.lnk');
    assert.ok(!fs.existsSync(file));
    const app=path.join(process.env.SystemRoot,'System32',exe);
    assert.ok(fs.statSync(app).isFile(),exe+' required');
    execFileSync('powershell.exe',['-NoProfile','-NonInteractive','-Command',
      '$ErrorActionPreference="Stop"; $s=(New-Object -ComObject WScript.Shell).CreateShortcut($env:LAB_LINK); $s.TargetPath=$env:LAB_APP; $s.Save()'],
      {env:{...process.env,LAB_LINK:file,LAB_APP:app},windowsHide:true,timeout:15000});
  }
}
function check(){
  assert.equal(process.platform,'win32');assert.equal(process.arch,'x64');
  const opts={encoding:'utf8',windowsHide:true};
  assert.match(execFileSync(ffmpeg,['-hide_banner','-h','demuxer=gdigrab'],opts),/Demuxer gdigrab/);
  assert.match(execFileSync(ffmpeg,['-hide_banner','-h','encoder=libx264'],opts),/Encoder libx264/);
  assert.match(execFileSync(probe,['-version'],opts),/ffprobe version/);
  for(const file of [require('electron'),path.join(root,'native/bin/desktop-icons.exe'),
    path.join(root,'models/u2netp/u2netp.onnx'),path.join(__dirname,'windows-live-driver.js')])assert.ok(fs.statSync(file).isFile());
  for(const file of ['windows-live-driver.js','windows-workflow.js','windows-rehearsal.js'])
    execFileSync(process.execPath,['--check',path.join(__dirname,file)],opts);
  console.log('PASS x64 tools, gdigrab options, H.264, ffprobe, Shell helper present and automation syntax');
}
async function run(){
  if(process.argv.includes('--check'))return check();
  assert.ok(process.argv.includes('--record'));
  const dir=guard();
  check();
  assert.deepEqual(fs.readdirSync(dir).filter(n=>n.toLowerCase()!=='desktop.ini'),[]);
  const parent=path.join(root,'dist/demo-v0.8.0');
  fs.mkdirSync(parent,{recursive:true});
  const out=fs.mkdtempSync(path.join(parent,'windows-'));
  await prepareFiles(dir,{shortcut});
  const before=inventory(dir);verifySource(before);
  fs.writeFileSync(path.join(out,'before.json'),JSON.stringify(before,null,2));
  const env={...process.env,TIDYPET_LAB_OUTPUT:out};delete env.ELECTRON_RUN_AS_NODE;
  const result=spawnSync(require('electron'),[path.join(__dirname,'windows-live-driver.js')],{windowsHide:true,stdio:'inherit',env,timeout:280000});
  if(result.error)throw result.error;
  assert.equal(result.status,0);
  const after=inventory(dir);
  fs.writeFileSync(path.join(out,'after.json'),JSON.stringify(after,null,2));
  assert.deepEqual(after,before);
  const meta=JSON.parse(fs.readFileSync(path.join(out,'shell-verified.json'),'utf8'));
  assert.deepEqual(meta.before,meta.after);assert.equal(meta.routes.length,2);
  assert.ok(meta.routes.every(r=>r.mode==='REAL_DESKTOP_ANIMATION'));
  const candidate=path.join(out,'capture.mp4');
  const d=require('./export').inspect(candidate);
  assert.equal(d.format,'h264');assert.equal(d.rate,'30/1');
  assert.equal(d.width,1920);assert.equal(d.height,1080);assert.ok(d.duration>10&&d.frames>300);
  fs.copyFileSync(candidate,path.join(out,'windows-live-demo.mp4'),fs.constants.COPYFILE_EXCL);
  console.log('Verified export, hashes, desktop readback and live overlay frames in '+out);
}
run().catch(e=>{console.error(e);process.exitCode=1;});
