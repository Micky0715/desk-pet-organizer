'use strict';
// Standalone compatibility check for a v1 journal with no file ID stamps.
// All files, the application profile and the desktop view are synthetic.
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const {app}=require('electron');
const {isolated,until,delay,coords}=require('./isolated');
const {view,at}=require('../test/helpers/desktop');
const h=isolated({settings:{awareness:{enabled:false},petOptions:{idle:false,walk:false,bubbles:false}}});
const {desktop,fake,profile}=h;
const output=path.join(desktop,'archive');
const icons=[],items=[];
function point(id,n,kind) {
  const slot=n<180?n:[0,0,1,2,3,4][n-180];
  return at(id,Math.floor(slot/9),slot%9,kind);
}
for(let n=0;n<186;n++) {
  const name='example-'+n+'.txt';
  if (n<89) {
    const src=path.join(desktop,name);
    fs.writeFileSync(src,'Synthetic text '+n,{flag:'wx'});
    items.push({id:'i'+n,name,src,dest:path.join(output,name),status:'undone',targetDir:output,at:new Date(0).toISOString()});
  }
  icons.push(point(n<89?fake.id(name):'shell-'+n,n,n<89?'file':'app'));
}
const initialFiles=h.tree();
const original=view(icons);
const beforeFile=path.join(profile,'history-real.json');
const old={id:'legacy-1',scanDir:desktop,targetRoot:output,label:'模拟桌面',createdAt:new Date(0).toISOString(),
  undo:{at:new Date(1000).toISOString(),restored:89,skipped:0},restoreStarted:true,createdDirs:[],items,
  summary:{scanned:89,moved:89,pending:0,failed:0,skipped:0},
  layout:{before:original,affected:icons.slice(89,151).map(i=>i.id),changed:62,mode:'hold',
    only:false,phase:'restored',warning:true,text:'旧版标记为已恢复',verified:35}};
fs.writeFileSync(beforeFile,JSON.stringify({version:1,batches:[old]}),{flag:'wx'});
const read=()=>JSON.parse(fs.readFileSync(beforeFile,'utf8')).batches[0];
fake.current=view(icons.map((i,n)=>point(i.id,n<35?n:35+(n-35+42)%151,i.kind)));
const initialPositions=coords(fake.current);
let writes=0;
// Standard FakeDesktop disallows overlapping positions. This variant accepts
// only a move to the exact original coordinates of all 186 original owners.
fake.position=async (token,moves)=>{
  assert.deepEqual(token,fake.current);
  const destinations=new Map(moves.map(m=>[m.id,m]));
  const next=view(token.icons.map(i=>({...i,...destinations.get(i.id)})));
  assert.deepEqual(coords(next),coords(original));
  fake.current=next;
  writes++;
};
async function run() {
  await h.start();
  const pet=await h.windowFor('pet');
  await pet.invoke('panel:open',{tab:'history'});
  const panel=await h.windowFor('panel');
  const latest=async()=>(await panel.snapshot()).workspaces.real.latest;
  await panel.visible('[data-act=undo]');
  assert.equal((await latest()).layout.retry,true);
  assert.equal((await latest()).layout.phase,'partial');
  assert.deepEqual(read(),old);
  await panel.click('[data-act=undo]');
  await until(()=>panel.js('document.querySelector("#restoreCheck").textContent.includes("35 / 186")'),'comparison');
  assert.equal(await panel.js('document.querySelector("#restoreFull").checked'),true);
  assert.equal(await panel.js('document.querySelector("#restoreFiles").hidden'),true);
  await delay(240);
  const rect=await panel.rect('#restoreDialog');
  assert.ok(rect.height>150 && rect.width>300);
  const crop=Object.fromEntries(['x','y','width','height'].map(k=>[k,Math.round(rect[k])]));
  // A hidden renderer can return the background before the first composite.
  // Collect only the dialog on this synthetic fixture, and wait for the
  // checkbox and confirmation button to actually be painted.
  let picture;
  for(let i=0;i<24;i++) {
    const frame=await panel.win.webContents.capturePage(crop,{stayHidden:true});
    const pixels=frame.toBitmap();
    let mint=0;
    for(let j=0;j<pixels.length;j+=16) {
      if (pixels[j+1]>pixels[j+2]+25 && pixels[j+2]<80 && pixels[j+1]<160) mint++;
    }
    if(mint>240) {picture=frame;break;}
    await delay(150);
  }
  assert.ok(picture,'Missing render of restore dialog');
  const dir=path.join(__dirname,'../dist/checks');
  fs.mkdirSync(dir,{recursive:true});
  fs.writeFileSync(path.join(dir,'legacy-layout'+(process.argv.includes('--packed')?'-asar':'')+'.png'),picture.toPNG());
  await panel.click('#restoreCancel');
  assert.equal(writes,0);
  assert.deepEqual(read(),old);
  assert.deepEqual(coords(fake.current),initialPositions);
  await panel.click('[data-act=undo]');
  await panel.click('#restoreYes');
  await until(()=>panel.js('!document.querySelector("#restoreDialog").open'),'restore completion');
  const after=read();
  assert.equal(writes,1);
  assert.equal(after.layout.phase,'restored');
  assert.equal(after.layout.verified,186);
  assert.deepEqual(after.layout.before,old.layout.before);
  assert.deepEqual(after.items,old.items);
  assert.deepEqual(after.undo,old.undo);
  assert.deepEqual(h.tree(),initialFiles);
  assert.deepEqual(coords(fake.current),coords(original));
  assert.equal((await latest()).layout.retry,false);
  assert.equal((await latest()).layout.recheck,true);
  assert.deepEqual(h.errors,[]);
  console.log('PASS legacy desktop history, read-only check, cancel, then 35/186 to 186/186 simulated coordinates, 89 originals unchanged.');
}
run().then(()=>app.quit(),e=>{console.error(e);app.exit(1);});
