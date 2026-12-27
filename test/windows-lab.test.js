'use strict';
const assert=require('node:assert/strict');
const {test}=require('node:test');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {createHash}=require('node:crypto');
const {compare}=require('../scripts/windows-lab/compare');
const {materialize,large}=require('../scripts/windows-lab/fixtures');

function baseline(){
  const entry=n=>({relative:n,absolute:'C:\\Users\\Lab\\Desktop\\'+n,sha256:'a'.repeat(64),size:19,directory:false,created:'A',modified:'A'});
  return {dpi:96,stable:true,fileCount:2,entries:[entry('a'),entry('b')],
    layout:{automatic:false,origin:{x:0,y:0},icons:[{key:'C:\\Users\\Lab\\Desktop\\a',x:0,y:20,monitor:'S'},
      {key:'C:\\Users\\Lab\\Desktop\\b',x:90,y:20,monitor:'S'},{key:'::{bin}',x:0,y:100,monitor:'S'}]}};
}
test('guest audit separates unchanged bytes from moved icons, added items and time changes',()=>{
  const a=baseline(), b=baseline();
  b.layout.icons.reverse();
  assert.equal(compare(a,b).identical,true);
  a.monitorDpi=[{id:'S',dpi:144}];
  b.monitorDpi=[{id:'S',dpi:120}];
  assert.equal(compare(a,b).icons,'ICON_RESTORE_BLOCKED');
  b.monitorDpi[0].dpi=144;
  b.layout.icons[0].x++;
  const r=compare(a,b);
  assert.equal(r.files,'FILE_RESTORE_SUCCESS');
  assert.equal(r.icons,'ICON_RESTORE_PARTIAL');
  assert.equal(r.verified,2);
  assert.equal(r.identical,false);
  b.layout.icons[0].x--;
  b.entries[0].created='B';
  b.entries.push({relative:'new.txt',absolute:'C:\\Users\\Lab\\Desktop\\new.txt'});
  b.layout.icons.push({key:'new',x:220,y:80,monitor:'S'});
  const x=compare(a,b);
  assert.equal(x.identical,false);
  assert.deepEqual(x.timeChanges,['a']);
  assert.deepEqual(x.extra,['new.txt']);
  assert.deepEqual(x.additions,['new']);
});
test('guest audit rejects absent evidence, digest mismatch, unresolved monitors and unstable observations',()=>{
  const a=baseline(), b=baseline();
  b.entries[0].sha256='b'.repeat(64);
  const x=compare(a,b);
  assert.equal(x.files,'FILE_RESTORE_FAILED');
  assert.equal(x.icons,'ICON_RESTORE_SUCCESS');
  b.entries[0].sha256=null;
  b.layout.icons[0].monitor=null;
  const r=compare(a,b);
  assert.deepEqual(r.unreadable,['a']);
  assert.equal(r.icons,'ICON_RESTORE_PARTIAL');
  b.dpi=144;
  assert.equal(compare(a,b).icons,'ICON_RESTORE_BLOCKED');
  b.stable=false;
  assert.equal(compare(a,b).icons,'ICON_RESTORE_FAILED');
  b.layout.icons.push(b.layout.icons[0]);
  assert.throws(()=>compare(a,b),/Duplicate/);
});
test('lab fixture materializes real readable content in a fresh stage and refuses reuse',async t=>{
  const parent=fs.mkdtempSync(path.join(os.tmpdir(),'TidyPet-guest-'));
  t.after(()=>fs.rmSync(parent,{recursive:true,force:true}));
  const dest=path.join(parent,'TidyPet-fixtures');
  const {records,directories,links}=await materialize(dest);
  await assert.rejects(materialize(dest),{code:'EEXIST'});
  const top=records.filter(r=>!r.name.includes(path.sep));
  assert.equal(top.length+directories.length+links.length,41);
  assert.equal(top.filter(r=>r.name.endsWith('.png')).length,8);
  assert.equal(top.filter(r=>!r.bytes).length,1);
  assert.ok(top.find(r=>r.name===large).bytes>=8*1024*1024);
  for(const r of records){
    const data=fs.readFileSync(path.join(dest,'source',r.name));
    assert.equal(createHash('sha256').update(data).digest('hex'),r.sha256);
    if(r.name.endsWith('.pdf'))assert.match(data.subarray(0,9).toString(),/^%PDF/);
    if(/\.(docx|xlsx)$/.test(r.name)){
      const zip=await require('jszip').loadAsync(data);
      const part=zip.file(r.name.endsWith('.docx')?'word/document.xml':'xl/worksheets/sheet1.xml');
      assert.ok((await part.async('text')).length>100);
    }
  }
  for(const [folder,file] of [['简历','Resume.pdf'],['发票','Invoice.pdf']]){
    const digest=n=>records.find(r=>r.name===n).sha256;
    assert.notEqual(digest(file),digest(path.join(folder,file)));
  }
});
