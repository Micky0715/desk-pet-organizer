'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const os=require('node:os');
const {PreferenceStore,decision,keywordFor}=require('../src/core/preferences');
const {Journal}=require('../src/core/journal');
const {Store}=require('../src/main/store');
const {Scopes}=require('../src/main/scopes');
const {createExtractor}=require('../src/core/extractors');
const {suggestTopics}=require('../src/core/topics');
const base=path.resolve('synthetic');
const change=(s,target=base,name='面试复盘.txt')=>s.observe({name,target});
const firstOffer=s=>s.view().offers[0]?.id;
test('requires repetition, then separate approval, never stores body or filename',()=>{
  const s=new PreferenceStore();
  change(s);
  assert.equal(firstOffer(s),undefined);
  assert.throws(()=>s.update({action:'accept',id:s.data.observations[0].id}),/变化/);
  change(s);
  assert.equal(s.data.rules.length,0);
  const id=firstOffer(s);
  assert.ok(id);
  assert.equal(decision(s.data,{name:'面试题.txt'}),null);
  assert.ok(!JSON.stringify(s.data).includes('复盘'));
  s.update({action:'accept',id});
  assert.throws(()=>s.update({action:'accept',id}),/变化/);
  const restored=new PreferenceStore(JSON.parse(JSON.stringify(s.data)));
  assert.equal(restored.view().rules[0].count,2);
  assert.equal(restored.view().rules[0].origin,'pending');
  assert.equal(decision(restored.data,{name:'面试题.txt'}).target,base);
  restored.update({action:'enabled',value:false});
  assert.equal(decision(restored.data,{name:'面试题.txt'}),null);
});
test('changed destination resets confirmation count, decline persists and disabling clears observations',()=>{
  const s=new PreferenceStore();
  change(s,base+'-A');change(s);assert.equal(firstOffer(s),undefined);
  change(s);
  s.update({action:'decline',id:firstOffer(s)});
  change(s);change(s);
  assert.equal(firstOffer(s),undefined);
  s.update({action:'learn',value:false});
  change(s);change(s);
  assert.equal(s.data.observations.length,0);
  assert.equal(keywordFor('12345.txt'),null);
  assert.equal(keywordFor('A102_B204.csv'),null);
});
test('edit, delete, clear and conflicting preferences require manual choice',()=>{
  const s=new PreferenceStore();
  for (const [name,target] of [['面试准备.txt',base],['简历.txt',base+'-B']]) {
    change(s,target,name);change(s,target,name);
    s.update({action:'accept',id:firstOffer(s)});
  }
  assert.equal(decision(s.data,{name:'面试简历.txt'}).action,'ask');
  const id=s.data.rules[0].id;
  assert.throws(()=>s.update({action:'edit',id,keyword:'新关键词',target:'../not-valid'}));
  s.update({action:'edit',id,keyword:'行程单',target:base+'-C'});
  assert.equal(decision(s.data,{name:'行程单.txt'}).target,base+'-C');
  assert.equal(s.data.rules[0].origin,'edited');
  s.update({action:'remove',id});
  assert.equal(s.data.rules.length,1);
  s.update({action:'clear'});
  assert.equal(s.data.rules.length,0);
});
test('approved topic preference precedes system dictionary, explicit rule wins, conflicts still block',async()=>{
  const preferences={rules:[{keyword:'面试',mode:'topics',target:'求职资料'}]};
  const files=['面试复盘','面试清单','Q230_R420_面试'].map(s=>({name:s+'.txt',ext:'.txt'}));
  const {suggestions}=await suggestTopics(files,{preferences});
  assert.deepEqual(suggestions,[{name:'求职资料',ids:[0,1]}]);
  const rules=[{enabled:true,name:'指定分类',keywords:['面试'],exts:[],fields:['name'],target:'个人文件'}];
  const next=await suggestTopics(files,{preferences,rules});
  assert.deepEqual(next.suggestions,[{name:'个人文件',ids:[0,1]}]);
  assert.match(next.reasons[2],/冲突/);
});
function fixture(t) {
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'TidyPrefs-'));
  t.after(()=>{
    if(path.dirname(root)===os.tmpdir() && path.basename(root).startsWith('TidyPrefs-')) fs.rmSync(root,{recursive:true,force:true});
  });
  const dir=name=>{const p=path.join(root,name);fs.mkdirSync(p);return p;};
  const desktop=dir('desktop'),profile=dir('profile'),other=dir('other'),to=dir('to');
  const start=(source=desktop)=>{
    const store=new Store(profile,{desktop:source,sampleRoot:path.join(profile,'sample')}).load();
    const journals={real:new Journal(path.join(profile,'real.json')).load(),sample:new Journal(path.join(profile,'sample.json')).load()};
    return new Scopes({store,journals,checkAttributes:false,extractorFactory:()=>createExtractor()});
  };
  return {desktop,profile,other,to,start};
}
test('real two confirmations, restart, source isolation, redirection, explicit rules, stale plans',async t=>{
  const {desktop,other,to,start}=fixture(t);
  let s=start();
  await s.configure('real',{byType:false});
  for (const i of [1,2,3]) fs.writeFileSync(path.join(desktop,'面试题'+i+'.txt'),'Private content '+i);
  const p=await s.previewFiles('real');
  const run=await s.run('real',{previewId:p.id,selectedIds:[]});
  for (const {id} of run.pending.slice(0,2)) {
    const r=await s.confirm({workspace:'real',id,targetDir:to});
    assert.ok(r.ok,r.error);
  }
  s=start();
  assert.equal(s.preferenceView('real').offers.length,1);
  const preview=await s.previewFiles('real');
  s.updateLearning('real',{action:'accept',id:s.preferenceView('real').offers[0].id});
  await assert.rejects(s.run('real',{previewId:preview.id,selectedIds:[]}),/有效预览/);
  const remembered=await s.previewFiles('real');
  assert.equal(path.dirname(remembered.rows[0].dest),to);
  s.saveRules('real',[{name:'rule',keywords:['面试'],fields:['name'],target:'指定目录'}]);
  assert.equal(path.basename(path.dirname((await s.previewFiles('real')).rows[0].dest)),'指定目录');
  s.updateLearning('real',{action:'dictionary',rows:[{name:'面试资料',keywords:['面试','interview']}]});
  const second=await s.pick(other);
  assert.equal(s.preferenceView(second).rules.length,0);
  assert.equal(s.scope(second).dictionary,undefined);
  assert.throws(()=>s.updateLearning('real',{action:'clear'}),/切换/);
  const redirected=start(other);
  assert.equal(redirected.preferenceView('real').rules.length,0);
  assert.equal(redirected.scope('real').dictionary,undefined);
  assert.equal(start().preferenceView('real').rules.length,1);
});
test('one bulk choice only counts once and sample never records habits',t=>{
  const {start,to}=fixture(t);
  const s=start();
  const choices=[1,2,3].map(i=>({name:'面试记录'+i+'.docx',target:to}));
  s.rememberChoices('real',choices);
  s.rememberChoices('sample',choices);
  assert.equal(s.preferenceView('real').offers.length,0);
  assert.equal(s.scope('sample').preferences,undefined);
  s.rememberChoices('real',choices);
  assert.equal(s.preferenceView('real').offers[0].count,2);
});
