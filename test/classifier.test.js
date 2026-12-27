'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const path=require('node:path');
const {suggestTopics}=require('../src/core/topics');
const {decide}=require('../src/core/rules');
const {normalizeDictionary}=require('../src/core/topic-dictionary');
const {metrics,percentile}=require('../eval/metrics');
const files=names=>names.map((name,i)=>({name:name+'.txt',ext:'.txt',path:path.resolve('private',name+'.txt'),mtimeMs:2000000+i}));
const reader=(fn)=>({canRead:()=>true,read:async(f,level)=>({ok:true,label:'正文',text:fn(f,level)})});
test('high score in name does not hide competing IDs, broad or stale project clues',async()=>{
  const list=files(['A102预算','A102-资料','A102-B205','【晨曦项目】报告','A102 会议记录','总结']);
  const bodies=['项目编号 A102','项目编号 B205','项目 A102','项目名称：春山项目','会议纪要\n项目编号 A102','项目编号 A102'];
  const r=await suggestTopics(list,{extractor:reader(f=>bodies[list.indexOf(f)])});
  assert.deepEqual(r.suggestions,[{name:'A102',ids:[0,4,5]}]);
  for(const i of [1,2,3]) assert.ok(r.decisions[i].conflict);
  assert.equal(r.decisions[0].classifierVersion,'rules-0.6.0');
  assert.match(r.reasons[0],/文件名.*正文.*共同线索.*修改时间/);
  assert.doesNotMatch(r.reasons[0],/%/);
});
test('same project code with different labelled names cannot be resolved by votes',async()=>{
  const list=files(['A102一','A102二','A102三']);
  const r=await suggestTopics(list,{extractor:reader(f=>'项目名称：'+(f===list[0]?'春雨':'秋月'))});
  assert.deepEqual(r.suggestions,[]);
  assert.ok(r.reasons.every(s=>s.includes('多个项目名称')));
});
test('second read for a truncated coded document can block a suggestion',async()=>{
  const stages=[];
  const list=files(['Q403一','Q403二']);
  const r=await suggestTopics(list,{extractor:{canRead:()=>true,async read(f,l){
    stages.push(l);
    return {ok:true,label:'正文',text:l==='brief'?'摘要':'项目编号 Q404',truncated:l==='brief'};
  }}});
  assert.deepEqual(stages,['brief','full','brief','full']);
  assert.deepEqual(r.suggestions,[]);
});
test('word boundaries, synonyms, custom exclusions, consent, no unbounded dictionary',async()=>{
  const dictionary=[{name:'野外采样',keywords:['观测点','field notes'],exclude:['样例','example']}];
  const list=files(['观测点（一）','FIELD_NOTES March','example field notes','样例观测点','outfield notes']);
  const r=await suggestTopics(list,{dictionary});
  assert.deepEqual(r.suggestions,[{name:'野外采样',ids:[0,1]}]);
  assert.throws(()=>normalizeDictionary([{name:'../out',keywords:['hi']}]));
  assert.throws(()=>normalizeDictionary([...dictionary,...dictionary]),/重复/);
  assert.throws(()=>normalizeDictionary(Array(80).fill(dictionary[0])),/60/);
  assert.throws(()=>normalizeDictionary([{name:'x',keywords:['x']}]),/48/);
});
test('read failure and OCR failure never yield a coded hit, disabled OCR can still use names',async()=>{
  const list=files(['A102一','A102二','A102三']);
  const r=await suggestTopics(list,{extractor:{canRead:()=>true,async read(f){
    if(f===list[0]) throw Error('IO');
    return {ok:false,method:'ocr',text:'A102',error:'内容无法识别'};
  }}});
  assert.deepEqual(r.suggestions,[]);
  assert.match(r.reasons[0],/无法读取/);
  assert.match(r.reasons[1],/提取文字/);
  const noOcr=await suggestTopics(list,{extractor:{canRead:()=>false}});
  assert.equal(noOcr.suggestions[0].ids.length,3);
});
test('provider receives only safe metadata and bounded text, its output cannot supply a path',async()=>{
  const list=files(['manual']);
  let input;
  await assert.rejects(suggestTopics(list,{extractor:reader(()=> 'x'.repeat(50000)),classifier:{
    classifyBatch(data) {input=data;return [{selected:'../target',candidates:[{evidence:[]}]}];}
  }}),/文件夹/);
  assert.equal(input.files[0].path,undefined);
  assert.equal(input.files[0].summary.length,8192);
  assert.equal(input.files[0].mtimeMs,list[0].mtimeMs);
  assert.doesNotMatch(JSON.stringify(input),/private/);
});
test('central explicit content checks compare IDs and do not persist unrelated snippets',async()=>{
  const rules=['A102','B205'].map(code=>({name:code,keywords:[code],target:code,fields:['name','content']}));
  const root=path.resolve('out');
  const [one,both,prefix,unnamed]=files(['A102_会议','A102_B205','A1029','记录']);
  const ex=reader(()=> '项目编号 B205\nprivate note');
  assert.equal((await decide(one,rules,root,ex)).code,'multiple');
  assert.equal((await decide(both,rules,root,ex)).code,'multiple');
  const r=await decide(unnamed,rules,root,ex);
  assert.equal(r.action,'move');
  assert.doesNotMatch(JSON.stringify(r),/private note/);
  assert.equal((await decide(prefix,rules,root,reader(()=>''))).code,'no-match');
  assert.equal((await decide(one,rules,root,{canRead:()=>true,read:async()=>{throw Error('IO');}})).code,'unreadable');
});
test('metrics treat a wrong label as both a missed expectation and an incorrect suggestion',()=>{
  const s=metrics([{topic:'one',predicted:'one'},{topic:'two',predicted:'one'},{topic:null,predicted:null,abstain:true}]);
  assert.equal(s.precision,.5);assert.equal(s.recall,.5);assert.equal(s.f1,.5);
  assert.equal(s.blocked,1);assert.equal(s.manualRate,1/3);
  assert.equal(percentile([4,1,3,2],.95),4);
});
