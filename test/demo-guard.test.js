'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {view,at}=require('./helpers/desktop');
const {iconId}=require('../src/core/layout');
const {prepareFiles,inputs}=require('../scripts/demo/fixtures');
const {requireLab,placements,inventory,verifySource}=require('../scripts/demo/windows-safety');

test('device capture refuses a day-to-day profile, redirect or missing opt-in',()=>{
  const lab={user:'TidyPetLab',profile:'C:/Users/TidyPetLab',desktop:'C:/Users/TidyPetLab/Desktop',acknowledged:true};
  requireLab(lab);
  for(const f of [{user:'personal'},{profile:'D:/accounts/TidyPetLab'},{desktop:'D:/home'},{acknowledged:false}]){
    assert.throws(()=>requireLab({...lab,...f}));
  }
});
test('lab fixtures and safe scatter are repeatable and exclusively target synthetic files',async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'TidyLabTest-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  await prepareFiles(dir);
  const map=inventory(dir);verifySource(map);
  assert.notEqual(map['Resume.pdf'],map[path.join('简历','Resume.pdf')]);
  const items=Object.keys(map).filter(n=>!n.includes(path.sep)).map((name,n)=>
    at(iconId(path.join(dir,name)),Math.floor(n/9),n%9,name.endsWith('lnk')?'app':map[name]?'file':'folder'));
  const v=view(items),planned=placements(dir,v);
  assert.equal(planned.length,inputs.length);
  assert.deepEqual(planned,placements(dir,v));
  assert.equal(new Set([...items,...planned].map(i=>i.x+','+i.y)).size,items.length+inputs.length);
  assert.throws(()=>placements(dir,{...v,automatic:true}));
  assert.throws(()=>placements(dir,{...v,snap:false}));
  await assert.rejects(prepareFiles(dir));
  assert.deepEqual(inventory(dir),map);
});
