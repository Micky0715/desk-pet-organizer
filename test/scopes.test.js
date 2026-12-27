'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { execFileSync } = require('child_process');
const { Journal } = require('../src/core/journal');
const { Store, defaultRoot } = require('../src/main/store');
const { Scopes } = require('../src/main/scopes');
const { preparePlan, applyPlan } = require('../src/core/organizer');
const { normalizeRule, validateRule } = require('../src/core/rules');
const { scanDesktop } = require('../src/core/scanner');

function fixtures() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'tidy-locations-'));
  const make = (...parts) => {
    const dir = path.join(root, ...parts);
    fs.mkdirSync(dir,{recursive:true});
    return dir;
  };
  const dir = make('profile'), desktop = make('redirected desktop');
  const first = make('A','待整理'), second = make('B','待整理');
  const defaults = { desktop, sampleRoot:path.join(dir,'样例'), realTargetRoot:path.join(root,'文档','桌宠整理') };
  const load = (override = {}, protectedRoots = [dir]) => {
    const store = new Store(dir,{...defaults,...override}).load();
    const journals = Object.fromEntries(['real','sample'].map(id => [id,new Journal(path.join(dir,id+'.json')).load()]));
    const scopes = new Scopes({store,journals,checkAttributes:false,protectedRoots,extractorFactory:()=>null});
    scopes.reconcile();
    return scopes;
  };
  return { dir, desktop, first, second, defaults, load, make };
}
const write = (d,n,data=n) => fs.writeFileSync(path.join(d,n),data);
const read = (d,n) => fs.readFileSync(path.join(d,n),'utf8');
const all = p => ({ previewId:p.id, selectedIds:p.rows.filter(r => r.dest).map(r=>r.id) });

test('v1 sample launch becomes the actual desktop without touching sample data or real files', async () => {
  const {dir,desktop,defaults,load} = fixtures();
  write(dir,'settings.json',JSON.stringify({version:1,activeWorkspace:'sample',onboarded:true,
    workspaces:{real:{setupDone:false,scanDir:desktop,targetRoot:defaults.realTargetRoot},sample:{initialized:true}}}));
  const s=load();
  assert.equal(s.active,'real');
  assert.equal(s.scope('real').scanDir, desktop);
  assert.equal(s.scope('real').targetRoot, defaultRoot(desktop));
  assert.equal(s.scope('sample').initialized,true);
  assert.equal(s.scope('sample').byType,false);
  s.activate('sample');
  assert.equal(load().active,'real');
  assert.deepEqual(fs.readdirSync(desktop),[]);
});

test('existing custom source migrates independently, even after system desktop redirection', async () => {
  const {dir,desktop,first,second,load,make}=fixtures();
  write(dir,'settings.json',JSON.stringify({version:1,activeWorkspace:'real',
    workspaces:{real:{customScanDir:true,scanDir:first,targetRoot:second,setupDone:true}}}));
  const s=load();
  const id=s.active;
  assert.ok(id.startsWith('folder-'));
  assert.equal(s.scope(id).targetRoot,second);
  assert.equal(s.scope(id).byType,false);
  assert.equal(s.scope('real').scanDir,desktop);
  s.activate('real');
  const redirected=make('OneDrive','桌面');
  const reloaded=load({desktop:redirected});
  assert.equal(reloaded.scope('real').scanDir,redirected);
  assert.equal(reloaded.scope('real').targetRoot,defaultRoot(redirected));
  assert.equal(reloaded.scope(id).scanDir,first);
});

test('preview never creates archive or journal, commits only checked IDs, never picks up new arrivals', async () => {
  const {desktop,load,make}=fixtures();
  write(desktop,'a.pdf');
  write(desktop,'b.png');
  write(desktop,'c.txt');
  write(desktop,'link.lnk');
  write(make('redirected desktop','existing'),'nested.docx');
  const s=load();
  await assert.rejects(s.run('real',{}),/预览/);
  const p=await s.previewFiles('real');
  assert.equal(p.skipped.length,2);
  assert.equal(p.rows.length,3);
  assert.ok(!fs.existsSync(defaultRoot(desktop)));
  assert.equal(s.batches('real').length,0);
  write(desktop,'new.pdf');
  const selectedIds=[p.rows.find(x=>x.name==='a.pdf').id];
  const result=await s.run('real',{previewId:p.id,selectedIds});
  assert.equal(result.moved.length,1);
  assert.equal(result.batch.summary.excluded,2);
  assert.equal(read(defaultRoot(desktop),'文档/a.pdf'),'a.pdf');
  for (const n of ['b.png','c.txt','new.pdf','link.lnk']) assert.equal(read(desktop,n),n);
  assert.equal(read(desktop,'existing/nested.docx'),'nested.docx');
  await assert.rejects(s.run('real',all(p)),/有效预览/);
  await load().undo('real',result.batch.id);
  assert.equal(read(desktop,'a.pdf'),'a.pdf');
  assert.ok(!fs.existsSync(defaultRoot(desktop)));
});

test('changed files, newly occupied targets and replaced sources are left alone', async () => {
  const { desktop,load,make }=fixtures();
  write(desktop,'a.pdf','old');
  write(desktop,'b.docx','original');
  write(desktop,'c.txt','old');
  const s=load();
  const p=await s.previewFiles('real');
  write(desktop,'a.pdf','edited and longer');
  fs.renameSync(path.join(desktop,'c.txt'),path.join(desktop,'old.txt'));
  write(desktop,'c.txt','new');
  write(make('redirected desktop','桌宠整理','文档'),'b.docx','existing');
  const result=await s.run('real',all(p));
  assert.equal(result.moved.length,0);
  assert.equal(result.failed.length,3);
  assert.equal(read(desktop,'a.pdf'),'edited and longer');
  assert.equal(read(desktop,'b.docx'),'original');
  assert.equal(read(desktop,'c.txt'),'new');
  assert.equal(read(defaultRoot(desktop),'文档/b.docx'),'existing');
});

test('folder rules, pending, histories, target and selection never flow into a sibling of the same name', async () => {
  const {first,second,desktop,load,make}=fixtures();
  const s=load();
  write(first,'note.txt'); write(first,'unknown.bin'); write(second,'note.txt');
  const id=await s.pick(first);
  const archive=make('archive');
  await s.configure(id,{targetRoot:archive});
  const p=await s.previewFiles(id);
  const result=await s.run(id,all(p));
  const other=await s.pick(second);
  assert.notEqual(other,id);
  assert.equal(s.batches(other).length,0);
  assert.equal(s.scope(other).pending.length,0);
  // Folder selection stores the physical path, even when TEMP uses a DOS alias.
  assert.equal(s.scope(other).targetRoot,defaultRoot(await fs.promises.realpath(second)));
  await assert.rejects(s.confirm({workspace:id,id:result.pending[0].id,targetDir:archive}),/切换/);
  await assert.rejects(s.undo(other,result.batch.id),/不属于/);
  await assert.rejects(s.undo(id,result.batch.id),/切换/);
  assert.equal(await s.pick(desktop),'real');
  assert.equal(s.scope('real').pending.length,0);
  assert.equal(await s.pick(first),id);
  const reopened=load();
  assert.equal(reopened.active,id);
  assert.equal(reopened.scope(id).targetRoot,archive);
  assert.equal(reopened.scope(id).pending.length,1);
  const ok=await reopened.confirm({workspace:id,id:result.pending[0].id,targetDir:path.join(archive,'misc')});
  assert.equal(ok.ok,true);
  assert.equal((await reopened.undo(id,result.batch.id)).filter(r=>r.ok).length,2);
  assert.equal(read(first,'unknown.bin'),'unknown.bin');
  assert.equal(read(second,'note.txt'),'note.txt');
});

test('changing source, rules, output or type policy invalidates the old preview', async () => {
  const {desktop,first,second,load}=fixtures();
  const s=load(); write(desktop,'a.pdf');
  for (const change of [
    async()=>{ await s.pick(first); s.activate('real'); },
    async()=>s.configure('real',{targetRoot:second}),
    async()=>s.saveRules('real',[]),
    async()=>s.configure('real',{byType:false}),
  ]) {
    const plan=await s.previewFiles('real');
    await change();
    await assert.rejects(s.run('real',all(plan)),/预览/);
  }
  const last=await s.previewFiles('real');
  assert.equal(last.rows[0].action,'ask');
  await assert.rejects(s.run('real',{previewId:last.id,selectedIds:[0]}),/勾选项/);
  assert.equal(read(desktop,'a.pdf'),'a.pdf');
  assert.deepEqual(fs.readdirSync(second),[]);
});

test('type fallback respects more specific rules, includes unreadable or ambiguous files only as pending', async () => {
  const {first}=fixtures();
  for (const name of ['A102.pdf','both.pdf','blind.pdf','unknown.xyz','plain.png','bad.png']) write(first,name);
  const rules=[
    {keywords:['A102','both'], fields:['name'],target:'A'},
    {keywords:['both'], fields:['name'],target:'B'},
    {keywords:['special'],fields:['content'],target:'C',exts:['.pdf']},
  ];
  const readNames=[];
  const extractor={ canRead:()=>true, read:async f=>{
    readNames.push(f.name);
    return {ok:false,unreadable:true,error:'内容无法识别'};
  }};
  const plan=await preparePlan({workspace:{scanDir:first,targetRoot:defaultRoot(first),rules,byType:true},extractor});
  const pick=n=>plan.entries.find(e=>e.file.name===n);
  assert.equal(pick('A102.pdf').decision.target,path.join(defaultRoot(first),'A'));
  assert.equal(pick('both.pdf').decision.code,'multiple');
  assert.equal(pick('blind.pdf').decision.code,'unreadable');
  assert.equal(pick('plain.png').decision.code,'type');
  assert.equal(pick('unknown.xyz').decision.action,'ask');
  assert.ok(readNames.every(n=>n.endsWith('.pdf')));
});

test('unavailable folder, app data, parent traversal and moving into the source are blocked', async () => {
  const {dir,desktop,load}=fixtures();
  const s=load();
  await assert.rejects(s.pick(dir), /应用数据/);
  await assert.rejects(s.pick(path.join(desktop,'missing')));
  assert.equal(s.active,'real');
  await assert.rejects(s.configure('real',{targetRoot:dir}), /应用数据/);
  assert.ok(validateRule(normalizeRule({target:'../escape',exts:['.docx']})).length);
  write(desktop,'doc.docx');
  await s.configure('real',{targetRoot:desktop});
  s.saveRules('real',[{target:'.',exts:['.docx']}]);
  const p=await s.previewFiles('real');
  assert.equal(p.rows.length,0);
  assert.match(p.skipped[0].reason,/原位置相同/);
  assert.equal(read(desktop,'doc.docx'),'doc.docx');
});

test('a protected root supplied by alias blocks physical sources, targets and manual moves', async () => {
  const {dir,desktop,load,make}=fixtures();
  const alias=path.join(make('aliases'),'profile');
  fs.symlinkSync(dir,alias,'junction');
  const s=load({},[alias]);
  const nested=path.join(dir,'new archive');
  await assert.rejects(s.pick(dir),/应用数据/);
  await assert.rejects(s.configure('real',{targetRoot:nested}),/应用数据/);
  write(desktop,'note.txt');
  const p=await s.previewFiles('real');
  assert.equal(p.rows.length,1);
  await assert.rejects(s.retarget({workspace:'real',previewId:p.id,ids:[p.rows[0].id]},nested),/应用数据/);
  assert.equal(fs.existsSync(nested),false);
  assert.equal(read(desktop,'note.txt'),'note.txt');
  const sibling=make('profile-backup');
  await s.configure('real',{targetRoot:sibling});
  assert.equal(s.scope('real').targetRoot,sibling);
});

test('junction redirected after preview cannot take files outside the selected destination', async () => {
  const {first,second,load}=fixtures();
  write(first,'draft.pdf');
  const s=load();
  const id=await s.pick(first);
  const plan=await s.previewFiles(id);
  fs.symlinkSync(second,defaultRoot(first),'junction');
  await assert.rejects(s.run(id,all(plan)),/归档位置已变化/);
  assert.deepEqual(fs.readdirSync(second),[]);
  assert.equal(read(first,'draft.pdf'),'draft.pdf');
});

test('the preview reserves collision suffixes before any directory is created', async () => {
  const {first,second,make,dir}=fixtures();
  write(first,'same.txt');
  write(first,'same (2).txt');
  write(make('B','待整理','文档'),'same.txt','untouched');
  const plan=await preparePlan({workspace:{scanDir:first,targetRoot:second,rules:[],byType:true}});
  assert.equal(new Set(plan.entries.map(e=>e.dest)).size,2);
  const journal=new Journal(path.join(dir,'collisions.json'));
  const {moved,batch}=await applyPlan({plan,journal,selectedIds:plan.entries.map(e=>e.id)});
  assert.equal(moved.length,2);
  assert.equal(read(second,'文档/same.txt'),'untouched');
  await journal.undo(batch.id);
  assert.equal(read(first,'same.txt'),'same.txt');
  assert.equal(read(first,'same (2).txt'),'same (2).txt');
});

test('Windows hidden files are excluded even if the name is a normal PDF', {skip:process.platform!=='win32'}, async () => {
  const {first}=fixtures();
  write(first,'hidden.pdf');write(first,'normal.pdf');
  execFileSync('attrib.exe',['+h',path.join(first,'hidden.pdf')],{windowsHide:true});
  const result=await scanDesktop(first,{checkAttributes:true});
  assert.deepEqual(result.files.map(x=>x.name),['normal.pdf']);
  assert.match(result.skipped[0].reason,/隐藏/);
});

test('a removed and recreated archive at the same path invalidates a pending plan', async () => {
  const {first,second,load}=fixtures();
  write(first,'report.docx');
  const s=load();
  const id=await s.pick(first);
  await s.configure(id,{targetRoot:second});
  const p=await s.previewFiles(id);
  fs.renameSync(second,second+'-old');
  fs.mkdirSync(second);
  await assert.rejects(s.run(id,all(p)),/替换|移走/);
  assert.equal(read(first,'report.docx'),'report.docx');
  assert.deepEqual(fs.readdirSync(second),[]);
});

test('a preview still reading content cannot replace a newer preview for another location', async () => {
  const {first,second,load}=fixtures();
  write(first,'source.txt');
  write(second,'other.pdf');
  const s=load();
  const id=await s.pick(first);
  let proceed, started;
  const paused = new Promise(resolve=>{started=resolve;});
  const done = new Promise(resolve=>{proceed=resolve;});
  s.saveRules(id,[{keywords:['note'],fields:['content'],exts:['.txt'],target:'notes'}]);
  s.extractorFactory=()=>({canRead:()=>true,read:async () => {
    started();
    await done;
    return {ok:true,text:'note',label:'text'};
  }});
  const old=s.previewFiles(id);
  await paused;
  const other=await s.pick(second);
  const p=await s.previewFiles(other);
  proceed();
  await assert.rejects(old,/取消|过期/);
  assert.equal(s.preview.plan.id,p.id);
  const result=await s.run(other,all(p));
  assert.equal(result.moved.length,1);
  assert.deepEqual(fs.readdirSync(first),['source.txt']);
  await s.undo(other,result.batch.id);
});

test('native Windows move never overwrites a file created between check and move', {skip:process.platform!=='win32'}, async () => {
  const {first, second}=fixtures();
  write(first,'keep.txt','original');
  write(second,'keep.txt','already there');
  const {renameExclusive}=require('../src/core/windows');
  await assert.rejects(renameExclusive(path.join(first,'keep.txt'),path.join(second,'keep.txt')), err => err.code === 'EEXIST');
  assert.equal(read(first,'keep.txt'),'original');
  assert.equal(read(second,'keep.txt'),'already there');
});
