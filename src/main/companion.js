'use strict';
const path=require('node:path');
const {SIZE}=require('./pet-position');
const clamp=(v,lo,hi,initial)=>Number.isFinite(v)?Math.min(hi,Math.max(lo,v)):initial;
const identity=pet=>pet?.kind==='custom'&&pet.file?path.basename(pet.file):'builtin';
const colour=value=>typeof value==='string'&&/^#[0-9a-f]{6}$/i.test(value);
function avatarStyle(input) {
 const s=input||{},r=s.bounds;
 const bounds=r&&[r.x,r.y,r.w,r.h].every(Number.isFinite)&&r.x>=0&&r.y>=0&&r.w>.01&&r.h>.01&&
   r.x+r.w<=1.0001&&r.y+r.h<=1.0001?{x:r.x,y:r.y,w:r.w,h:r.h}:{x:0,y:0,w:1,h:1};
 const eyes=Array.isArray(s.eyes)&&s.eyes.length===2&&s.eyes.every(p=>p&&Number.isFinite(p.x)&&
   Number.isFinite(p.y)&&p.x>=0&&p.y>=0&&p.x<=1&&p.y<=1)&&s.eyes[1].x>s.eyes[0].x
   ?s.eyes.map(e=>({x:e.x,y:e.y,...(colour(e.shade)?{shade:e.shade}:{})})):null;
 return {body:['cat','dog'].includes(s.body)?s.body:'other',
   neck:['scarf','bow','collar','none'].includes(s.neck)?s.neck:'scarf',pack:s.pack===true,
   ratio:[65,70,75].includes(s.ratio)?s.ratio:70,tone:colour(s.tone)?s.tone:'#deb888',bounds,eyes};
}
function attributes(data={}){
 const {anchor={},name,size}=data;
 return {...(data.style?{style:avatarStyle(data.style)}:{}),name:typeof name==='string'?Array.from(name.replace(/[\x00-\x1f\u202a-\u202e\u2066-\u2069]/g,'').trim()).slice(0,20).join(''):'',
  size:clamp(size,55,100,92),anchor:{x:clamp(anchor?.x,.15,.85,.68),y:clamp(anchor?.y,.2,.9,.7)}};
}
function profile(batches,start,now=Date.now()){
 const batchIds=new Set(),items=new Set();
 let moved=0,current=0,last=null;
 for(const b of batches){
  for(const i of b.items){
   if(i.review||!['undone','moved'].includes(i.status))continue;
   const key=JSON.stringify([b.id,i.id]);
   if(items.has(key))continue;
   items.add(key);batchIds.add(b.id);moved++;
   if(i.status==='moved')current++;
   if(!last||last<b.createdAt)last=b.createdAt;
  }
 }
 return {since:start||null,days:start?Math.max(1,1+Math.floor((now-start)/86400000)):null,
  batches:batchIds.size,moved,current,last};
}
function home(mode,area){
 if(!['tl','tr','bl','br'].includes(mode))return null;
 return {x:area.x+(mode[1]==='l'?20:area.width-SIZE.width-20),
         y:area.y+(mode[0]==='t'?4:area.height-SIZE.height-32)};
}
function detail(pet,all){
 const id=identity(pet),source=id==='builtin'?'builtin':id.startsWith('pet-photo-')?'photo':id.startsWith('pet-buddy-')?'buddy':'draw';
 const item=all?.[id];
 return {...attributes(item),source,createdAt:item?.createdAt||null};
}
function catalogue(gallery,data,batches){
 const result=gallery.list(data.pet);
 result.entries=result.entries.map(e=>{
  const meta=detail(e.id==='builtin'?{}:{kind:'custom',file:e.id},data.companions);
  return {...e,...meta,editable:meta.source!=='draw'&&!!data.companions?.[e.id]?.project,
    layered:meta.source==='draw'&&!!data.companions?.[e.id]?.project,label:meta.name||e.label};
 });
 result.profile=profile(batches,data.companionSince);
 return result;
}
module.exports={profile,attributes,identity,detail,home,catalogue};
