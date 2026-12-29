'use strict';
// Private, content-addressed draft. The renderer supplies bytes, never a path.
// Reading an existing project requires its digest from the main process.
const {ArtworkStore,validKey,hash}=require('./artwork-store');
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

class PhotoProjects extends ArtworkStore {
  constructor(dir){super(dir,'.tpet',28*1024**2,failed);}
  write(input){
    const settings=validate(input);
    const {bytes,width,height}=input;
    const masks=[input.initial,input.full,input.head].map(a=>Buffer.from(a.buffer,a.byteOffset,a.byteLength));
    // The unedited case needs only one full-resolution alpha plane.
    const refs=masks.map(m=>masks.findIndex(x=>x.equals(m)));
    const header=Buffer.from(JSON.stringify({v:1,settings,width,height,bytes:bytes.byteLength,refs}));
    const length=Buffer.alloc(4);length.writeUInt32LE(header.length);
    const content=Buffer.concat([length,header,bytes,...masks.filter((m,i)=>refs[i]===i)]);
    return this.put(content,hash(bytes).slice(0,16));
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
}
module.exports={PhotoProjects,normalize,validKey};
