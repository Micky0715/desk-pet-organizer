'use strict';
// Private, content-addressed draft. The renderer supplies bytes, never a path.
// Reading an existing project requires its digest from the main process.
const path=require('node:path');
const fs=require('node:fs');
const {createHash}=require('node:crypto');
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const validKey=s=>typeof s==='string'&&/^[0-9a-f]{64}$/.test(s);
const clamp=(n,lo,hi,fallback)=>Number.isFinite(n)?Math.max(lo,Math.min(hi,n)):fallback;
const failed=()=>{throw new Error('照片草稿缺失或数据不完整，请重新导入照片');};

function normalize(data,width,height){
  const d=data||{};
  function box(r){
    if(!r||![r.x,r.y,r.w,r.h].every(Number.isInteger)||r.w<1||r.h<1||r.x<0||r.y<0||
       r.x+r.w>width||r.y+r.h>height)return null;
    return {x:r.x,y:r.y,w:r.w,h:r.h};
  }
  const eyes=Array.isArray(d.eyes)&&d.eyes.length===2&&d.eyes.every(p=>
      p&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&p.x>=0&&p.x<width&&p.y>=0&&p.y<height)
      ?d.eyes.map(({x,y})=>({x,y})):null;
  return {box:box(d.box),crop:box(d.crop),rotation:clamp(d.rotation,-45,45,0),
    body:['cat','dog'].includes(d.body)?d.body:'other',
    neck:['scarf','bow','collar','none'].includes(d.neck)?d.neck:'scarf',
    pack:d.pack===true,ratio:[65,70,75].includes(d.ratio)?d.ratio:70,
    tone:typeof d.tone==='string'&&/^#[0-9a-f]{6}$/i.test(d.tone)?d.tone:null,
    expressions:!!eyes&&d.expressions===true,eyes,edge:d.edge===true,
    offset:{x:clamp(d.offset?.x,0,1,.5),y:clamp(d.offset?.y,0,1,1)}};
}

function validate(input){
  const {bytes,width,height,initial,full,head}=input;
  if(!(bytes instanceof Uint8Array)||bytes.byteLength>24*1024**2)failed();
  const data=require('../vision/preprocessing').probe(bytes);
  const swap=data.orientation>4;
  const k=Math.min(1,1024/Math.max(data.width,data.height));
  if(width!==Math.max(1,Math.round((swap?data.height:data.width)*k))||
    height!==Math.max(1,Math.round((swap?data.width:data.height)*k))) failed();
  for(const a of [initial,full,head])if(!(a instanceof Uint8Array||a instanceof Uint8ClampedArray)||a.length!==width*height)failed();
  return normalize(input.settings,width,height);
}

class PhotoProjects{
  constructor(dir){this.dir=dir;}
  file(key){
    if(!validKey(key))failed();
    const folder=fs.lstatSync(this.dir,{throwIfNoEntry:false});
    if(folder&&(!folder.isDirectory()||folder.isSymbolicLink()))failed();
    return path.join(this.dir,key+'.tpet');
  }
  write(input){
    const settings=validate(input);
    const {bytes,width,height}=input;
    const masks=[input.initial,input.full,input.head].map(a=>Buffer.from(a.buffer,a.byteOffset,a.byteLength));
    // The unedited case needs only one full-resolution alpha plane.
    const refs=masks.map(m=>masks.findIndex(x=>x.equals(m)));
    const header=Buffer.from(JSON.stringify({v:1,settings,width,height,bytes:bytes.byteLength,refs}));
    const length=Buffer.alloc(4);length.writeUInt32LE(header.length);
    const content=Buffer.concat([length,header,bytes,...masks.filter((m,i)=>refs[i]===i)]);
    const key=hash(content),prefix=hash(bytes).slice(0,16),file=this.file(key);
    fs.mkdirSync(this.dir,{recursive:true});
    let fd;
    try{fd=fs.openSync(file,'wx',0o600);}
    catch(e){
      if(e.code!=='EEXIST')throw e;
      this.verified(key);
      return {key,prefix,created:false};
    }
    // Disk-full and failed flushes must not leave an unusable digest that
    // prevents a retry. Remove only the file created by this exact attempt.
    let identity,complete=false;
    try{
      identity=fs.fstatSync(fd,{bigint:true});
      fs.writeFileSync(fd,content);fs.fsyncSync(fd);
      complete=true;
    }finally{
      fs.closeSync(fd);
      if(!complete&&identity?.ino){
        const current=fs.lstatSync(file,{throwIfNoEntry:false,bigint:true});
        if(current?.isFile()&&current.dev===identity.dev&&current.ino===identity.ino)fs.unlinkSync(file);
      }
    }
    return {key,prefix,created:true};
  }
  verified(key){
    const file=this.file(key);
    const stat=fs.lstatSync(file,{throwIfNoEntry:false});
    if(!stat?.isFile()||stat.isSymbolicLink()||stat.size>28*1024**2||stat.size<10)failed();
    const buf=fs.readFileSync(file);
    if(hash(buf)!==key)failed();
    return buf;
  }
  read(key){
    const buf=this.verified(key);
    const end=4+buf.readUInt32LE();
    if(end>8192||end>=buf.length)failed();
    const {v,width,height,settings,refs,bytes}=JSON.parse(buf.toString('utf8',4,end));
    if(v!==1||!Number.isInteger(bytes)||bytes<1||!Array.isArray(refs)||refs.length!==3)failed();
    let cursor=end+bytes;
    const data={width,height,bytes:Uint8Array.from(buf.subarray(end,cursor))};
    const names=['initial','full','head'];
    for(let i=0;i<3;i++){
      const from=refs[i];
      if(!Number.isInteger(from)||from<0||from>i)failed();
      if(from===i){
        const next=cursor+width*height;
        data[names[i]]=Uint8Array.from(buf.subarray(cursor,next));cursor=next;
      }else data[names[i]]=data[names[from]].slice();
    }
    if(cursor!==buf.length)failed();
    data.settings=validate({...data,settings});
    return data;
  }
  release(key,profiles){
    if(!validKey(key)||Object.values(profiles||{}).some(r=>r?.project===key))return false;
    try{
      this.verified(key);
      fs.unlinkSync(this.file(key));
      return true;
    }catch{return false;}
  }
}
module.exports={PhotoProjects,normalize,validKey};
