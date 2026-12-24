'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { iconId } = require('../../src/core/layout');

function view(icons=[],overrides={}) {
  return {dx:95,dy:123,mode:1,size:49,snap:true,automatic:false,
    screens:[{id:'main',left:0,top:0,right:1920,bottom:1140}],icons,...overrides};
}
function at(id,c,r,kind='file') {
  return {id,x:17+c*95,y:2+r*123,kind};
}
const coords = v=>v.icons.map(({id,x,y})=>[id,x,y]).sort((a,b)=>a[0].localeCompare(b[0]));

// Only the Explorer API is simulated. Track actual changes to a directory,
// including new folders and new arrivals, like the desktop Shell would.
class FakeDesktop {
  constructor(dir, initial=view()) {
    this.dir=dir;
    this.current=structuredClone(initial);
    this.writes=[];
    this.stale=0;
    this.reads=0;
  }

  id(name) { return iconId(path.join(this.dir,name)); }

  async read(dir) {
    assert.equal(dir,this.dir,'access outside the requested desktop');
    this.reads++;
    if (this.fail) throw new Error('资源管理器不可用');
    const entries=fs.readdirSync(dir,{withFileTypes:true});
    const present = new Set(entries.map(e=>this.id(e.name)));
    const items=this.current.icons.filter(i=>present.has(i.id) || i.id.startsWith('shell-'));
    for (const entry of entries) {
      const id=this.id(entry.name);
      if (items.some(i=>i.id===id)) continue;
      const kind=entry.isDirectory()?'folder':entry.name.endsWith('.lnk')?'app':'file';
      let slot=0,point;
      do {
        point=at(id,Math.floor(slot/9),slot%9,kind);
        slot++;
      } while(items.some(i=>i.x===point.x && i.y===point.y));
      items.push(point);
    }
    this.current.icons=items;
    return structuredClone(this.current);
  }

  async position(expected,moves) {
    if (this.stale-->0) throw Object.assign(new Error('桌面发生变化'),{stale:true});
    assert.deepEqual(expected,this.current);
    if (this.beforeWrite) this.beforeWrite(moves);
    this.writes.push(moves);
    if (this.ignore) return;
    const map=new Map(moves.map(p=>[p.id,p]));
    this.current.icons.forEach(i=>Object.assign(i,map.get(i.id)));
    assert.equal(new Set(this.current.icons.map(i=>i.x+','+i.y)).size,this.current.icons.length,'overlapping targets');
  }
}

function populate(dir) {
  const icons=[];
  for (let i=0;i<94;i++) {
    const slot=(i*53+7)%180; // unique, dispersed and repeatable
    const c=Math.floor(slot/9), r=slot%9;
    const point=(id,kind)=>icons.push(at(id,c,r,kind));
    if (i%6===0) { point('shell-'+i,'app'); continue; }
    const name=i===1 ? '待核对.bin' : i%10===2 ? '资料-'+i+'.txt' : i%5===3 ? '常用-'+i+'.lnk' : '项目-'+i;
    const file=path.join(dir,name);
    if (path.extname(name)) fs.writeFileSync(file,name);
    else fs.mkdirSync(file);
    point(iconId(file),name.endsWith('.lnk')?'app':path.extname(name)?'file':'folder');
  }
  return view(icons);
}

module.exports = { FakeDesktop, at, view, coords, populate };
