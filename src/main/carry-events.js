'use strict';
const path=require('node:path');
const {randomUUID}=require('node:crypto');
const {iconId}=require('../core/layout');

// Explorer reports a client-area icon corner in physical pixels. Old saved
// snapshots have no origin. They can still restore positions, but are not
// eligible for a screen-space animation.
const point=pt=>pt&&[pt.x,pt.y].every(v=>Number.isFinite(v)&&Math.abs(v)<1000000);
function iconPoint(view,id) {
  // A hidden icon can be restored via Explorer, but has no visible target.
  if(view?.hidden||!point(view?.origin)||!id)return null;
  const item=view.icons?.find(it=>it.id===id);
  if(!point(item))return null;
  const d=Math.round(Math.min(view.size||view.dx/2,view.dx,view.dy)/2);
  const p={x:view.origin.x+item.x+d,y:view.origin.y+item.y+d};
  return point(p)?Object.freeze(p):null;
}
function project(pos,screen){
  try{
    if(!point(pos))return null;
    const {x,y}=screen.screenToDipPoint(pos);
    const match=screen.getAllDisplays().find(({workArea:r})=>x>=r.x&&x<r.x+r.width&&y>=r.y&&y<r.y+r.height);
    return match?{x,y,display:match.id}:null;
  }catch{return null;}
}
function groupName(scanDir,targetDir) {
  if(!targetDir||!scanDir)return null;
  const rel=path.relative(scanDir,targetDir);
  const top=rel.split(path.sep)[0];
  return top&&top!=='..'&&!path.isAbsolute(rel)?iconId(path.join(scanDir,top)):null;
}
function fileType(name){
  const ext=path.extname(name||'').toLowerCase();
  if(/^\.(png|gif|jpe?g|bmp|heic|webp|tiff?)$/.test(ext))return 'image';
  if(/^\.(xls[xm]?|csv|tsv|ods)$/.test(ext))return 'sheet';
  if(/^\.(zip|rar|7z|gz|tar)$/.test(ext))return 'archive';
  if(ext==='.pdf')return 'pdf';
  if(/^\.(pptx?|key)$/.test(ext))return 'report';
  return 'document';
}

// Samples represent real destinations. Never make a cart out of files going
// to different folders. A badge on a cart is its own count, not batch progress.
function selectRoutes(items) {
  const single=i=>({...i,count:1});
  if(items.length<=3)return items.map(single);
  // An undo fans out to distinct original icons, even when every file
  // came from the same directory. Never show the whole group at one icon.
  if(items[0].undo)return items.slice(0,3).map(single);
  const pool=items.slice(1);
  const routes=[single(items[0])];
  // Give one large file its own, slower trip. Remove that exact receipt
  // before counting any remaining cargo.
  const heavy=pool.findIndex(i=>i.fileSizeCategory==='heavy');
  if(heavy>=0 && items[0].fileSizeCategory!=='heavy')routes.push(single(pool.splice(heavy,1)[0]));
  const byGroup=new Map();
  for(const i of pool){
    const key=i.groupId && i.groupId!=='unknown'?i.groupId:i;
    if(!byGroup.has(key))byGroup.set(key,{...i,count:0});
    byGroup.get(key).count++;
  }
  return routes.concat([...byGroup.values()].sort((a,b)=>b.count-a.count).slice(0,3-routes.length));
}

class CarryOperation {
  constructor({undo=false,notify=()=>{},id=randomUUID(),now=Date.now}={}){
    this.id=id;
    this.undo=undo;
    this.now=now;
    this.notify=notify;
    this.completed=0;
    this.total=0;
    this.done=false;
    this.failed=false;
    this.groups=new Map();
    this.receipts=new Map();
    this.planned=new Set();
  }
  report(type,actualStatus,details={}) {
    const e=Object.freeze({batchId:this.batchId,operationId:this.id,eventType:type,timestamp:this.now(),
      taskId:null,groupId:null,fileType:null,fileSizeCategory:null,errorCode:null,
      sourcePosition:null,targetPosition:null,completedCount:this.completed,totalCount:this.total,
      undo:this.undo,actualStatus,...details});
    try{this.notify(e);}catch{/* A display subscriber cannot veto a committed move. */}
    return e;
  }
  open(batch,total){
    if(this.done||!batch?.id||this.batchId&&batch.id!==this.batchId)return false;
    this.total=Math.max(this.total,total||0);
    if(!this.batchId){
      this.batchId=batch.id;
      this.report(this.undo?'UNDO_STARTED':'ORGANIZATION_STARTED','started');
    }
    return true;
  }
  metadata(batch,item,fileView=batch.layout?.before,folderView){
    const source=item.src||item.path;
    const target=item.targetDir;
    const group=target?iconId(target):'unknown';
    if(!this.groups.has(group))this.groups.set(group,'g'+(this.groups.size+1));
    const file=source?iconPoint(fileView,iconId(source)):null;
    const folder=iconPoint(folderView,groupName(batch.scanDir,target));
    return {
      groupId:this.groups.get(group),
      fileType:fileType(item.name),fileSizeCategory:item.size>=8*1024*1024?'heavy':'normal',
      sourcePosition:this.undo?folder:file,targetPosition:this.undo?file:folder,
    };
  }
  progress(p,meta) {
    if(!meta||!Number.isInteger(p.index)||p.index<1||p.index>p.total||
       !['move','moved','moveFailed','restored','restoreFailed'].includes(p.phase))return;
    const {batch,item}=meta;
    if(!this.open(batch,p.total)||!item||this.receipts.has(p.index))return;
    const info={taskId:'t'+p.index,...this.metadata(batch,item)};
    if(!this.planned.has(p.index)){
      this.planned.add(p.index);
      this.report(this.undo?'FILE_RESTORE_STARTED':'FILE_MOVE_STARTED','started',info);
    }
    if(p.phase==='move')return;
    const ok=(p.phase===(this.undo?'restored':'moved'))&&!item.review;
    if(ok)this.completed++;
    else this.failed=true;
    const type=ok?(this.undo?'FILE_RESTORED':'FILE_MOVE_SUCCEEDED'):(this.undo?'FILE_RESTORE_FAILED':'FILE_MOVE_FAILED');
    this.receipts.set(p.index,this.report(type,ok?'succeeded':'failed',{...info,errorCode:ok?null:'CHECK_HISTORY'}));
  }
  finish({batch,items=[],folderView,fileView,failed=0,warning=false}){
    if(!this.open(batch,items.length))return null;
    this.done=true;
    const unique=new Map(items.map((item,i)=>[item.id??i,{item,index:i+1}]));
    const results=[];
    // Reconcile even if progress messages went missing. Only the final,
    // already-persisted journal entries for this operation authorize delivery.
    for(const {item,index} of unique.values()){
      if(item.review||item.status!==(this.undo?'undone':'moved')){this.failed=true;continue;}
      const meta=this.metadata(batch,item,fileView,folderView);
      const receipt=this.receipts.get(index);
      results.push({taskId:'t'+index,undo:this.undo,...meta,timestamp:receipt?.timestamp??this.now(),
        completedCount:receipt?.completedCount??index});
    }
    this.completed=results.length;
    const partial=!!(failed||warning||this.failed||this.completed<this.total);
    const routes=partial?[]:selectRoutes(results);
    for (const route of routes)this.report('GROUP_COMPLETED','succeeded',
      {...route,completedCount:this.completed,groupCount:route.count});
    const label=this.undo?'UNDO_':'ORGANIZATION_';
    const end=this.report(label+(partial?'PARTIALLY_COMPLETED':'COMPLETED'),partial?'partial':'completed',
      {errorCode:partial?'CHECK_HISTORY':null});
    return {...end,routes};
  }
  cancel(){this.done=true;this.groups.clear();this.receipts.clear();this.planned.clear();}
}

module.exports={CarryOperation,project,iconPoint,groupName,selectRoutes};
