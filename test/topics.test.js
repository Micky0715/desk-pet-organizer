'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const os = require('node:os');
const path = require('node:path');
const fs = require('node:fs');
const { Store } = require('../src/main/store');
const { Journal } = require('../src/core/journal');
const { Scopes } = require('../src/main/scopes');
const { folderName,suggestTopics } = require('../src/core/topics');
const { createExtractor } = require('../src/core/extractors');
const { applyPlan } = require('../src/core/organizer');
const { realFs } = require('../src/core/fsops');
const { FakeDesktop,coords,populate } = require('./helpers/desktop');
const { DesktopLayout } = require('../src/main/desktop-layout');

function fixture() {
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'TidyTopics-'));
  const desktop=path.join(root,'桌面'), profile=path.join(root,'profile');
  fs.mkdirSync(desktop);
  fs.mkdirSync(profile);
  function open(factory=()=>createExtractor({}),fake=null) {
    const store=new Store(profile,{desktop,sampleRoot:path.join(profile,'样例')}).load();
    const journals=Object.fromEntries(['real','sample'].map(id=>[id,new Journal(path.join(profile,id+'.json')).load()]));
    const s=new Scopes({store,journals,extractorFactory:factory,
      protectedRoots:[profile],desktopLayout:fake?new DesktopLayout(fake,{pause:async()=>{}}):null});
    s.reconcile();
    return s;
  }
  const write=(name,value=name)=>{
    const file=path.join(desktop,name);
    fs.mkdirSync(path.dirname(file),{recursive:true});
    fs.writeFileSync(file,value);
  };
  const tree=()=>fs.readdirSync(desktop,{recursive:true}).sort().map(n=>{
    const file=path.join(desktop,n);
    return [n,fs.statSync(file).isFile()?fs.readFileSync(file,'utf8'):null];
  });
  return {desktop,root,open,write,tree};
}
const preview=(s,id='real',ocr=false)=>s.previewFiles(id,undefined,{archiveMode:'topics',ocr});
const review=(s,p,topics=p.suggestions)=>s.reviewTopics({workspace:s.active,previewId:p.id,topics});
const run=(s,p,r,extra={})=>s.run(s.active,{previewId:p.id,confirmationId:r?.confirmationId,...extra});

test('local cues cross formats and exclude weak, conflicting and generic matches',async()=>{
  const names=['Aurora_预算.xlsx','Aurora_封面.png','面试记录.docx','求职面试.pdf',
    'A102-评估.docx','报价单.xlsx','A102 B203.txt','IMG_2001.png','IMG_2002.png','新建 文档.docx','新建 文档 (2).docx'];
  const read=[];
  const r=await suggestTopics(names.map(name=>({name,ext:path.extname(name)})),{extractor:{
    canRead:ext=>ext==='.xlsx',read:async(f,level)=>{
      read.push([f.name,level]);
      return {ok:true,label:'表头',text:f.name==='报价单.xlsx'?'项目编号：A102\n薪资 12345':'预算'};
    },
  }});
  assert.deepEqual(Object.fromEntries(r.suggestions.map(g=>[g.name,g.ids])),{Aurora:[0,1],面试准备:[2,3],A102:[4,5]});
  assert.match(r.reasons[5],/表头.*A102/);
  assert.doesNotMatch(JSON.stringify(r),/12345/);
  assert.match(r.reasons[6],/多个主题/);
  assert.ok(read.every(([,level])=>level==='brief'));
  await assert.rejects(suggestTopics([{name:'a.txt'}],{shouldStop:()=>true}),/取消/);
});

test('central is the default and a topic draft never changes rules, location or files',async()=>{
  const f=fixture(),s=f.open();
  f.write('Aurora_资料.zip');
  f.write('Aurora_演示.mp4');
  f.write('旧目录/保留.txt');
  f.write('浏览器.lnk');
  const before=f.tree(), ws=structuredClone(s.scope('real'));
  const c=await s.previewFiles('real');
  assert.equal(c.archiveMode,'central');
  assert.ok(c.rows.every(r=>r.dest.startsWith(path.join(f.desktop,'桌宠整理')+path.sep)));
  const p=await preview(s);
  assert.equal(p.targetRoot,f.desktop);
  assert.equal(p.suggestions.length,1);
  assert.equal(p.rows.length,2);
  assert.ok(p.rows.every(r=>!r.dest && r.action==='topic'));
  await assert.rejects(run(s,p,null,{selectedIds:[0,1]}),/请先核对/);
  await assert.rejects(applyPlan({plan:s.preview.plan,selectedIds:[],journal:s.journal('real')}),/请先确认/);
  const r=await review(s,p);
  assert.equal(r.topics[0].existing,false);
  assert.deepEqual(f.tree(),before);
  assert.equal(s.batches('real').length,0);
  await s.previewFiles('real');
  await assert.rejects(run(s,p,r),/有效预览/);
  assert.deepEqual(s.scope('real'),ws);
  assert.deepEqual(f.tree(),before);
});

test('only the sealed selection moves, with file and icon restoration after restart',async()=>{
  const f=fixture();
  const fake=new FakeDesktop(f.desktop,populate(f.desktop));
  f.write('报告.txt','项目编号 A102');
  f.write('预算.csv','项目编号 A102,预算');
  f.write('Aurora_发布.zip');
  f.write('Aurora_录屏.mp4');
  const original=coords(await fake.read(f.desktop)), files=f.tree();
  const s=f.open(undefined,fake),p=await preview(s);
  const group=p.suggestions.find(g=>g.name==='A102');
  assert.ok(group);
  const selected=[{...group,name:'项目 A102'}, {name:'仅视频',ids:[p.rows.find(r=>r.name.endsWith('.mp4')).id]}];
  const r=await review(s,p,selected);
  const before=s.layoutPreview({workspace:'real',previewId:p.id,topics:selected,mode:'hold'});
  const after=s.layoutPreview({workspace:'real',previewId:p.id,confirmationId:r.confirmationId,mode:'hold'});
  assert.deepEqual(before,after);
  assert.deepEqual(files,f.tree());
  assert.equal(after.screens[0].end.length,original.length-3+2);
  const result=await run(s,p,r,{selectedIds:p.rows.map(r=>r.id)});
  assert.equal(result.moved.length,3);
  assert.ok(result.moved.every(i=>i.decidedBy==='user'));
  assert.equal(result.batch.summary.excluded,p.rows.length-3);
  assert.equal(s.scope('real').pending.length,0);
  assert.ok(fs.existsSync(path.join(f.desktop,'Aurora_发布.zip')));
  assert.ok(!fs.existsSync(path.join(f.desktop,'桌宠整理')));
  const restored=await f.open(undefined,fake).undo('real',result.batch.id);
  assert.equal(restored.filter(r=>r.ok).length,3);
  assert.deepEqual(f.tree(),files);
  assert.deepEqual(coords(await fake.read(f.desktop)),original);
});

test('existing folders need explicit approval, same names are previewed and never overwritten',async()=>{
  const f=fixture(),s=f.open();
  f.write('旧项目/说明.txt','旧文件');
  f.write('说明.txt','新文件');
  const before=f.tree();
  const p=await preview(s),r=await review(s,p,[{name:'旧项目',ids:[0]}]);
  assert.deepEqual(r.topics,[{name:'旧项目',existing:true,count:1}]);
  assert.equal(path.basename(r.rows[0].dest),'说明 (2).txt');
  assert.equal(r.rows[0].renamed,true);
  await assert.rejects(run(s,p,r),/已有/);
  assert.deepEqual(f.tree(),before);
  const result=await run(s,p,r,{allowExisting:true});
  assert.equal(result.moved.length,1);
  assert.equal(fs.readFileSync(path.join(f.desktop,'旧项目','说明.txt'),'utf8'),'旧文件');
  assert.deepEqual(result.batch.createdDirs,[]);
  await s.undo('real',result.batch.id);
  assert.deepEqual(f.tree(),before);
});

test('invalid names, duplicate IDs, unlisted files and changed folder targets are rejected',async()=>{
  for(const bad of ['','..','..\\x','A/B','C:\\output','NUL.txt','com1','prn','LPT¹.log','.secret','end.','a:bad','a?b','a\u202eb',null]) {
    assert.throws(()=>folderName(bad));
  }
  const f=fixture(),s=f.open();
  f.write('收据.txt');
  f.write('照片.png');
  const p=await preview(s);
  for (const groups of [[],[{name:'空',ids:[]}],[{name:'A',ids:[3]}],[{name:'目录',ids:[0,0]}],
    [{name:'A',ids:[0]},{name:'a',ids:[1]}],[{name:'A',ids:[0]},{name:'B',ids:[0]}],
    [{name:'收据.txt',ids:[0]}],[{name:'../../x',ids:[0]}]]) await assert.rejects(review(s,p,groups));
  const r=await review(s,p,[{name:'新建',ids:[0]},{name:'第二组',ids:[1]}]);
  fs.mkdirSync(path.join(f.desktop,'第二组'));
  const before=f.tree();
  await assert.rejects(run(s,p,r,{allowExisting:true}),/改变/);
  assert.deepEqual(f.tree(),before);
  assert.equal(s.batches('real').length,0);
});

test('folder with same path but different identity, and directory links are refused',async()=>{
  const f=fixture(),s=f.open();
  f.write('资料.txt');
  const old=path.join(f.desktop,'已存在');
  fs.mkdirSync(old);
  fs.symlinkSync(old,path.join(f.desktop,'跳转'),process.platform==='win32'?'junction':'dir');
  const p=await preview(s);
  await assert.rejects(review(s,p,[{name:'跳转',ids:[0]}]));
  const r=await review(s,p,[{name:'已存在',ids:[0]}]);
  fs.renameSync(old,path.join(f.root,'保存原目录'));
  fs.mkdirSync(old);
  await assert.rejects(run(s,p,r,{allowExisting:true}),/改变/);
  assert.deepEqual(fs.readdirSync(old),[]);
});

test('undo preserves a new file in a created directory, and skips a replaced theme directory',async()=>{
  const f=fixture(),s=f.open();
  f.write('1.txt');
  f.write('2.txt');
  const p=await preview(s),r=await review(s,p,[{name:'甲',ids:[0]},{name:'乙',ids:[1]}]);
  const result=await run(s,p,r);
  f.write('甲/后来新增.txt');
  fs.renameSync(path.join(f.desktop,'乙'),path.join(f.desktop,'乙-原目录'));
  fs.mkdirSync(path.join(f.desktop,'乙'));
  const undo=await s.undo('real',result.batch.id);
  assert.equal(undo.filter(x=>x.ok).length,1);
  assert.match(undo.find(x=>!x.ok).reason,/替换|移走/);
  assert.deepEqual(fs.readdirSync(path.join(f.desktop,'甲')),['后来新增.txt']);
  assert.ok(fs.existsSync(path.join(f.desktop,'乙')));
});

test('a failed move does not leave an empty topic directory or an unsafe retry',async()=>{
  const f=fixture(),s=f.open();
  f.write('busy.txt');
  const p=await preview(s),r=await review(s,p,[{name:'工作',ids:[0]}]);
  const busy=async()=>{throw Object.assign(new Error('busy'),{code:'EBUSY'});};
  s.journal('real').impl={...realFs,rename:busy,link:busy,copyFile:busy};
  const result=await run(s,p,r);
  assert.equal(result.failed.length,1);
  assert.deepEqual(fs.readdirSync(f.desktop),['busy.txt']);
  assert.equal(s.scope('real').pending.length,0);
});

test('a partially failed group cannot block placement or restoration of other groups',async()=>{
  const f=fixture(),fake=new FakeDesktop(f.desktop,populate(f.desktop)),s=f.open(undefined,fake);
  f.write('locked.bin'); f.write('free.bin');
  const before=f.tree(),original=coords(await fake.read(f.desktop));
  const p=await preview(s),r=await review(s,p,['locked.bin','free.bin'].map((name,index)=>({
    name:'分组'+index,ids:[p.rows.find(row=>row.name===name).id],
  })));
  s.journal('real').impl={...realFs,rename:async (src,dest)=>{
    if (path.basename(src)==='locked.bin') throw Object.assign(new Error('busy'),{code:'EBUSY'});
    return realFs.rename(src,dest);
  }};
  const result=await run(s,p,r);
  assert.equal(result.failed.length,1);
  assert.equal(result.moved.length,1);
  assert.equal(result.batch.layout.phase,'placed');
  assert.deepEqual(result.batch.createdDirs,[path.join(f.desktop,'分组1')]);
  await s.undo('real',result.batch.id);
  assert.deepEqual(f.tree(),before);
  assert.deepEqual(coords(await fake.read(f.desktop)),original);
});

test('custom folder topics stay in that folder, image OCR requires opt-in',async()=>{
  const f=fixture(),flags=[];
  const s=f.open(opts=>{
    flags.push(opts.textOnly);
    return {canRead:()=>!opts.textOnly,read:async()=>({ok:true,text:'项目编号：H253',label:'图片文字 (OCR)'})};
  });
  f.write('照片/图1.png');
  f.write('照片/图2.png');
  await s.pick(path.join(f.desktop,'照片'));
  const id=s.active;
  assert.deepEqual((await preview(s,id)).suggestions,[]);
  const p=await preview(s,id,true);
  assert.equal(p.suggestions[0].name,'H253');
  assert.deepEqual(flags,[true,false]);
  const result=await run(s,p,await review(s,p));
  assert.equal(result.moved.length,2);
  assert.deepEqual(fs.readdirSync(f.desktop),['照片']);
  assert.deepEqual(fs.readdirSync(path.join(f.desktop,'照片')),['H253']);
  await s.undo(id,result.batch.id);
  assert.equal(fs.readdirSync(path.join(f.desktop,'照片')).length,2);
});
