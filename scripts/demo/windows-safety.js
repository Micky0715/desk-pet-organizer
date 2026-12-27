'use strict';
// Exclusive opt-in. Never use an existing real profile or an arbitrary path.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {createHash}=require('node:crypto');
const assert=require('node:assert/strict');
const {inputs}=require('./fixtures');
const {iconId}=require('../../src/core/layout');
const labUser='TidyPetLab';
function requireLab({user,profile,desktop,acknowledged}){
  if(!acknowledged||user!==labUser)throw Error('Use the dedicated disposable TidyPetLab session only');
  assert.equal(path.win32.basename(profile),labUser);
  assert.match(path.win32.normalize(profile),/^[a-z]:\\Users\\TidyPetLab$/i);
  assert.equal(path.win32.resolve(desktop).toLowerCase(),path.win32.join(profile,'Desktop').toLowerCase(),'redirected desktop');
}
function guard(){
  assert.equal(process.platform,'win32');
  const profile=os.userInfo().homedir;
  const desktop=process.env.TIDYPET_LAB_DESKTOP;
  requireLab({user:os.userInfo().username,profile,desktop,
    acknowledged:process.env.TIDYPET_DISPOSABLE_SESSION==='confirmed'});
  for(const dir of [profile,desktop]){
    assert.ok(fs.lstatSync(dir).isDirectory()&&!fs.lstatSync(dir).isSymbolicLink());
    assert.equal(fs.realpathSync(dir).toLowerCase(),dir.toLowerCase(),'redirected path');
  }
  return desktop;
}
function inventory(dir){
  const result={};
  const walk=(base,rel)=>{
    for(const e of fs.readdirSync(base,{withFileTypes:true}).sort((a,b)=>a.name.localeCompare(b.name))){
      if(!rel&&e.name.toLowerCase()==='desktop.ini')continue;
      const name=path.join(rel,e.name),file=path.join(base,e.name);
      assert.ok(!e.isSymbolicLink()&&(e.isDirectory()||e.isFile()),'unexpected link');
      if(e.isDirectory()){result[name]=null;walk(file,name);}
      else result[name]=createHash('sha256').update(fs.readFileSync(file)).digest('hex');
    }
  };
  walk(dir,'');
  return result;
}
function verifySource(map){
  const entries=[...inputs.map(([k])=>k),'记事本.lnk','画图.lnk','相册','阅读清单','简历',path.join('简历','Resume.pdf')];
  assert.deepEqual(Object.keys(map).sort(),entries.sort());
}
function placements(dir,view){
  const {icons,dx,dy,screens}=view;
  assert.equal(screens.length,1);assert.ok(view.snap&&!view.automatic);
  const screen=screens[0];
  const reserved=new Set(icons.map(i=>i.x+','+i.y));
  const xy=axis=>{
    const spacing=axis==='x'?dx:dy,first=axis==='x'?screen.left:screen.top;
    const counts=new Map();
    for(const p of icons){
      const v=((p[axis]-first)%spacing+spacing)%spacing;
      counts.set(v,(counts.get(v)||0)+1);
    }
    return first+[...counts].sort((a,b)=>b[1]-a[1])[0][0];
  };
  const left=xy('x'),top=xy('y');
  let seed=23;
  const cells=[];
  for(let x=left;x<screen.right-dx;x+=dx)for(let y=top;y<screen.bottom-dy;y+=dy){
    if(reserved.has(x+','+y))continue;
    if(x>screen.right-3*dx&&y>screen.bottom-3*dy)continue;
    seed=(Math.imul(1664525,seed)+1013904223)>>>0;
    cells.push({x,y,order:seed});
  }
  cells.sort((a,b)=>a.order-b.order);
  assert.ok(cells.length>=inputs.length,'Select smaller icons in this test session');
  return inputs.map(([file],n)=>{
    const id=iconId(path.join(dir,file)),{x,y}=cells[n];
    assert.ok(icons.some(i=>i.id===id&&i.kind==='file'),'Explorer has not refreshed the fixture list');
    return {id,x,y};
  });
}
module.exports={requireLab,guard,inventory,verifySource,placements};
