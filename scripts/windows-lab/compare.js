'use strict';
// Independent audit of observed paths, bytes and raw Shell points.
// In particular, this never reads the application's own success counters.
const fs=require('node:fs');
const assert=require('node:assert/strict');
const path=require('node:path');
const id=x=>x.toLowerCase();
function unique(items,key){
  const byId=new Map();
  for(const item of items){
    const k=id(item[key]);
    assert.ok(!byId.has(k),'Duplicate '+key+' in evidence');
    byId.set(k,item);
  }
  return byId;
}
function compare(before,after){
  const byFile=unique(after.entries,'relative');
  const byIcon=unique(after.layout.icons,'key');
  unique(before.entries,'relative');
  unique(before.layout.icons,'key');
  const missing=[],changed=[],unreadable=[],timeChanges=[],iconsMissing=[],displaced=[];
  for(const a of before.entries){
    const b=byFile.get(id(a.relative));
    if(!b){missing.push(a.relative);continue;}
    byFile.delete(id(a.relative));
    if(a.absolute!==b.absolute||a.relative!==b.relative||a.directory!==b.directory)changed.push(a.relative);
    else if(!a.directory){
      if(a.error||b.error||![a,b].every(e=>/^[a-f0-9]{64}$/i.test(e.sha256)))unreadable.push(a.relative);
      else if(a.sha256!==b.sha256||a.size!==b.size)changed.push(a.relative);
      if(a.modified!==b.modified||a.created!==b.created)timeChanges.push(a.relative);
    }
  }
  const extra=[...byFile.values()].map(r=>r.relative);
  for(const a of before.layout.icons){
    const b=byIcon.get(id(a.key));
    if(!b){iconsMissing.push(a.key);continue;}
    byIcon.delete(id(a.key));
    if(a.directory!==b.directory||a.x!==b.x||a.y!==b.y||a.monitor!==b.monitor)
      displaced.push({key:a.key,from:[a.x,a.y,a.monitor],to:[b.x,b.y,b.monitor]});
  }
  const additions=[...byIcon.values()].map(i=>i.key);
  const incompatible=before.dpi!==after.dpi||JSON.stringify(before.monitorDpi)!==JSON.stringify(after.monitorDpi)||['dx','dy','size','mode','snap','screens','origin'].some(
    k=>JSON.stringify(before.layout[k])!==JSON.stringify(after.layout[k]));
  const reliable=before.stable&&after.stable&&before.layout.icons.length>0&&after.layout.icons.length>0;
  const iconCount=before.layout.icons.length;
  const verified=iconCount-iconsMissing.length-displaced.length;
  const blocked=incompatible||before.layout.automatic||after.layout.automatic;
  const icons=!reliable?'ICON_RESTORE_FAILED':blocked?'ICON_RESTORE_BLOCKED':
    verified===iconCount?'ICON_RESTORE_SUCCESS':verified>0?'ICON_RESTORE_PARTIAL':'ICON_RESTORE_FAILED';
  const fileOK=before.fileCount>0&&!missing.length&&!changed.length&&!unreadable.length;
  return {files:fileOK?'FILE_RESTORE_SUCCESS':'FILE_RESTORE_FAILED',missing,changed,unreadable,timeChanges,extra,
    icons,verified,iconCount,displaced,iconsMissing,additions,incompatible,
    identical:fileOK&&!timeChanges.length&&!extra.length&&icons==='ICON_RESTORE_SUCCESS'&&!additions.length};
}
if(require.main===module){
  const [a,b]=process.argv.slice(2).map(f=>JSON.parse(fs.readFileSync(path.resolve(f),'utf8').replace(/^\uFEFF/,'')));
  const r=compare(a,b);
  console.log(JSON.stringify(r,null,2));
  if(!r.identical)process.exitCode=1;
}
module.exports={compare};
