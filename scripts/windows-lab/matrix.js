'use strict';
// Read captured manifests only. No filesystem mutations or Shell operations.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {compare}=require('./compare');
const read=p=>JSON.parse(fs.readFileSync(p,'utf8').replace(/^\uFEFF/,''));
function checkBatch(before,after,kind){
  const partial=kind==='partial';
  const icons=kind==='icons';
  assert.ok(before.stable&&after.stable);
  const files=after.entries.filter(e=>!e.directory);
  assert.equal(files.length,before.fileCount);
  assert.equal(files.length,after.fileCount);
  const rows=new Map(files.map(e=>[e.relative,e]));
  assert.equal(rows.size,files.length,'file names are unique');
  const same=(a,b)=>{
    assert.ok(b,'missing '+a.relative);
    assert.ok(!a.error&&!b.error&&/^[a-f0-9]{64}$/i.test(a.sha256),a.relative);
    assert.deepEqual([a.sha256,a.size,a.modified,a.created],[b.sha256,b.size,b.modified,b.created],a.relative);
    rows.delete(b.relative);
  };
  const moved=[],conflicts=[];
  for(const a of before.entries){
    const name=a.relative;
    if(a.directory){
      assert.ok(after.entries.some(b=>b.directory&&a.absolute===b.absolute));
    }else if(icons||name.includes('\\')||/\.lnk$/i.test(name)||name==='desktop.ini'||
       name===(partial?'正在使用.txt':'03-17.md')){
      same(a,rows.get(name));
    }else moved.push(a);
  }
  for(const a of moved){
    const name=a.relative;
    let dest;
    if(partial&&['Resume.pdf','Invoice.pdf'].includes(name)){
      const parent=name==='Resume.pdf'?'简历':'发票';
      dest=files.find(b=>path.win32.dirname(b.relative)===parent&&b.sha256===a.sha256);
      assert.ok(dest&&dest.relative!==parent+'\\'+name,'conflict was not preserved');
      conflicts.push(dest.relative);
    }else if(!partial&&name==='笔记 02.txt')dest=rows.get('阅读清单\\'+name);
    else dest=files.find(b=>b.relative.startsWith('桌宠整理\\')&&path.win32.basename(b.relative)===name);
    same(a,dest);
  }
  assert.equal(rows.size,0);
  assert.equal(moved.length,icons?0:34);
  const iconAudit=compare(before,after);
  assert.equal(iconAudit.iconsMissing.length,moved.length);
  assert.equal(iconAudit.additions.length,icons?0:1);
  const points=after.layout.icons.map(i=>[i.x,i.y,i.monitor].join('/'));
  assert.equal(new Set(points).size,points.length,'overlapping cells');
  return {moved:moved.length,unchanged:files.length-moved.length,displaced:iconAudit.displaced.length,conflicts};
}
function audit(baseline,dir,prefix,aliases={}){
  const records=[];
  for(const mode of ['hold','pack','type','keep']){
    for(const kind of ['normal','restart','partial','icons']){
      const name=aliases[mode+'-'+kind]||[prefix,mode,kind].join('-');
      const evidence=suffix=>read(path.join(dir,name+'-'+suffix+'-manifest.json'));
      const action=mode==='keep'&&kind==='icons'?{disabled:true}:checkBatch(baseline,evidence('moved'),kind);
      const restored=compare(baseline,evidence(kind==='restart'?'new-back':'back'));
      if(!restored.identical)throw Error(name+' '+JSON.stringify(restored));
      records.push({mode,kind,...action,files:restored.files,icons:restored.icons,verified:restored.verified});
    }
  }
  return records;
}
if(require.main===module){
  const [baseline,dir,prefix,map='{}']=process.argv.slice(2);
  console.log(JSON.stringify(audit(read(baseline),dir,prefix,JSON.parse(map)),null,2));
}
module.exports={checkBatch,audit};
