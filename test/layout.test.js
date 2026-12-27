'use strict';

const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const os=require('node:os');
const {FakeDesktop,view,at,coords,populate}=require('./helpers/desktop');
const {iconId,arrange,restorePlan,diagram,samePoint,overlapCount,projectFolders}=require('../src/core/layout');
const {DesktopLayout,layoutSummary}=require('../src/main/desktop-layout');
const {Journal}=require('../src/core/journal');
const {Scopes}=require('../src/main/scopes');
const {Store}=require('../src/main/store');

function fixture(populated=false) {
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'tidy-layout-test-'));
  const desktop=path.join(dir,'Desktop');
  fs.mkdirSync(desktop);
  const defaults={desktop,sampleRoot:path.join(dir,'sample'),realTargetRoot:path.join(dir,'output')};
  const fake=new FakeDesktop(desktop,populated?populate(desktop):view([at('shell-app',0,2,'app'),at('shell-b',9,3,'app'),at('shell-c',14,4,'app')]));
  const journalPath=path.join(dir,'history.json');
  const load=()=>{
    const store=new Store(dir,defaults).load();
    const scopes=new Scopes({store,journals:{real:new Journal(journalPath).load(),sample:new Journal(path.join(dir,'sample.json')).load()},
      extractorFactory:()=>null,checkAttributes:false,desktopLayout:new DesktopLayout(fake,{pause:async()=>{}})});
    scopes.reconcile();
    return scopes;
  };
  const create=(name,c,r)=>{
    fs.writeFileSync(path.join(desktop,name),name);
    fake.current.icons.push(at(fake.id(name),c,r));
  };
  const run=async (s,mode='hold',only=false)=>{
    const p=await s.previewFiles('real');
    return s.run('real',{previewId:p.id,layoutMode:mode,iconsOnly:only,selectedIds:only?[]:p.rows.filter(i=>i.dest).map(i=>i.id)});
  };
  return {dir,desktop,load,fake,create,run,journalPath};
}

test('default fills gaps without shifting existing shortcuts, while compact and type are distinct',()=>{
  const v=view([at('a',2,4),at('b',12,7,'app'),at('c',11,1,'folder'),at('d',11,0,'file')]);
  const hold=arrange(v,v,'hold');
  assert.deepEqual(hold.map(p=>p.id),['d','c','b']);
  assert.ok(hold.every((p,n)=>samePoint(p,at('',0,n))));
  const pack=arrange(v,v,'pack');
  assert.deepEqual(pack.map(p=>p.id),['a','d','c','b']);
  assert.ok(pack.every((p,n)=>samePoint(p,at('',0,n))));
  assert.deepEqual(arrange(v,v,'type').map(i=>i.id),['b','c','a','d']);
  assert.deepEqual(arrange(v,v,'keep'),[]);
  assert.throws(()=>arrange(v,v,'bad'),/未知/);
  assert.equal(diagram(v,v,'hold').screens[0].start.length,4);
  assert.ok(!JSON.stringify(diagram(v,v,'hold')).includes('"id"'));
});

test('works independently per monitor, including negative coordinates and free placement',()=>{
  const v=view([{...at('left',0,1),x:-800},{...at('right',0,2),x:1270}],{
    snap:false,screens:[{id:'a',left:-1920,top:0,right:0,bottom:1140},{id:'b',left:0,top:0,right:1920,bottom:1140}]});
  const moves=arrange(v,v,'pack');
  assert.equal(moves.length,2);
  assert.ok(moves[0].x<0 && moves[1].x>=0);
  const after={...v,icons:v.icons.map((i,n)=>({...i,...moves[n]}))};
  const restore=restorePlan(v,after,new Set(['left','right']));
  assert.deepEqual(restore.moves.map(p=>p.x),[-800,1270]);
  assert.throws(()=>arrange(v,{...v,dy:140},'hold'),/显示设置/);
  assert.throws(()=>arrange(v,{...v,automatic:true},'pack'),/自动排列/);
});

test('overfull 20 x 9 grid preserves occupied edge cells, fills only observed gaps, and is idempotent',()=>{
  const v=view(Array.from({length:183},(_,n)=>at('i'+n,Math.floor(n/9),n%9)));
  assert.deepEqual(arrange(v,v,'hold'),[]);
  v.icons[182].kind='app';
  assert.ok(arrange(v,v,'type').every(p=>p.id!=='i182' && p.x<1917));
  for(const remove of [1,2,40,86]) {
    const current=view(v.icons.filter((_,n)=>n<42 || n>=42+remove));
    const targets=new Map(arrange(v,current,'hold').map(p=>[p.id,p]));
    const result=view(current.icons.map(i=>({...i,...targets.get(i.id)})));
    assert.ok(result.icons.every((p,n)=>samePoint(p,v.icons[n])));
    assert.deepEqual(arrange(v,result,'hold'),[]);
    assert.equal(restorePlan(v,result,new Set(v.icons.map(i=>i.id))).missing.length,remove);
    if(remove===86) assert.equal(diagram(v,current,'hold').screens[0].free,9);
  }
});

test('1366 by 768 Explorer spill can exchange recorded owners but cannot extend the desktop',()=>{
  const item=(id,n)=>({id,kind:'file',x:13+75*Math.floor(n/7),y:2+99*(n%7)});
  const geometry={dx:75,dy:99,size:48,screens:[{id:'primary',left:0,top:0,right:1366,bottom:728}]};
  const before=view(Array.from({length:159},(_,i)=>item('i'+i,i)),geometry);
  const now=view(before.icons.map((p,i)=>item(p.id,(i+22)%159)),geometry);
  const ids=new Set(before.icons.map(p=>p.id));
  const plan=restorePlan(before,now,ids,{snapshot:true});
  assert.equal(plan.permutation,true);
  assert.equal(plan.moves.length,159);
  assert.ok(plan.moves.every((m,i)=>samePoint(m,before.icons[i])));
  for(const mode of ['hold','pack','type']){
    assert.ok(arrange(before,now,mode).every(p=>p.x<1366));
    const remaining=view(now.icons.slice(-9),geometry);
    const placed=arrange(before,remaining,mode);
    assert.ok(placed.every(p=>p.x<1366));
    assert.equal(diagram(before,remaining,mode).screens[0].start.length,159);
  }
  const changed=structuredClone(now);
  changed.icons[0]=item('later',22);
  for(const p of [
    restorePlan(before,now,ids,{snapshot:true,allowOverflow:false}),
    restorePlan(before,changed,ids,{snapshot:true}),
    restorePlan(before,now,new Set([...ids].slice(1)),{snapshot:true}),
    restorePlan(before,view([...now.icons,item('new',159)],geometry),ids,{snapshot:true}),
    restorePlan(before,view([...now.icons.slice(0,-1),item('i158',159)],geometry),ids,{snapshot:true})
  ]){
    assert.ok(!p.permutation);
    assert.ok(p.moves.every(p=>p.x<1366+75));
    assert.ok(p.blocked.length>0);
  }
  assert.throws(()=>arrange(before,view([item('out',9000)],geometry),'pack'),/工作区之外/);
});

test('183 icons wrapped onto 180 cells separate only as space becomes available',()=>{
  const initial=view([...Array.from({length:180},(_,n)=>at('p'+n,Math.floor(n/9),n%9)),
    at('first',0,0),at('second',0,0),at('app',0,1,'app')]);
  assert.equal(overlapCount(initial),3);
  assert.deepEqual(arrange(initial,initial,'hold'),[]);
  for(const drop of [0,1,2,3,5,86]) {
    const now=view(initial.icons.filter((_,n)=>n<40 || n>=40+drop));
    for (const mode of ['hold','pack','type']) {
      const moves=arrange(initial,now,mode);
      const after=view(now.icons.map(p=>({...p,...moves.find(m=>m.id===p.id)})));
      assert.equal(overlapCount(after),Math.max(0,3-drop));
      assert.ok(after.icons.every(i=>i.x<1917 && i.y<1109));
      if (mode==='hold') {
        assert.ok(!moves.some(i=>i.id==='app' || i.id==='p0'));
        assert.equal(arrange(after,after,mode).length,0);
      }
    }
  }
});

test('overlapping originals protect the current owner and do not prevent other restores',()=>{
  const before=view([at('doc',0,0),at('app',0,0,'app'),at('extra',0,0),at('b',2,0)]);
  const now=view([at('app',4,4,'app'),at('doc',4,5),at('extra',4,6),at('b',3,1)]);
  const ids=new Set(before.icons.map(i=>i.id));
  const plan=restorePlan(before,now,ids);
  assert.deepEqual(plan.moves.map(i=>i.id),['app','b']);
  assert.deepEqual(plan.blocked.sort(),['doc','extra']);
  now.icons.push(at('new',0,0));
  assert.deepEqual(restorePlan(before,now,ids).moves.map(i=>i.id),['b']);
  const viewWithStack=view([at('app',0,0,'app'),at('a',0,0),at('b',0,1)]);
  const projected=projectFolders(viewWithStack,[{fileId:'a'},{fileId:'b',folderId:'topic'}]);
  assert.equal(overlapCount(projected),0);
  assert.ok(samePoint(projected.icons.find(i=>i.id==='topic'),at('',0,2)));
});

test('a new icon blocks a restore chain but a swap with no external occupant is safe',()=>{
  const before=view([at('a',1,1),at('b',1,2),at('c',1,3)]);
  const ids=new Set(['a','b','c']);
  const blocked=restorePlan(before,view([at('a',1,2),at('b',3,7),at('new',1,1)]),ids);
  assert.deepEqual(blocked.moves,[]);
  assert.deepEqual(blocked.blocked,['a','b']);
  assert.deepEqual(blocked.missing,['c']);
  const swap=restorePlan(before,view([at('a',1,2),at('b',1,1),at('c',1,3)]),ids);
  assert.equal(swap.moves.length,2);
  assert.equal(swap.blocked.length,0);
});

test('Explorer-wrapped cells can restore their original owners only when all occupancy is identical',()=>{
  const before=view([at('a',0,0),at('b',0,0),at('c',0,1),at('d',0,2),at('e',0,3)]);
  const now=view([at('e',0,0),at('d',0,0),at('a',0,1),at('c',0,2),at('b',0,3)]);
  const ids=new Set(before.icons.map(p=>p.id));
  const plan=restorePlan(before,now,ids);
  assert.deepEqual(plan.blocked,[]);
  const after=view(now.icons.map(p=>({...p,...plan.moves.find(m=>m.id===p.id)})));
  assert.deepEqual(coords(after),coords(before));
  assert.equal(overlapCount(after),overlapCount(now));
  const distinct=view([at('e',0,0),at('d',0,4),...now.icons.slice(2)]);
  const noStack=restorePlan(before,distinct,ids);
  assert.equal(noStack.blocked.length,1);
  assert.equal(overlapCount(view(distinct.icons.map(p=>({...p,...noStack.moves.find(m=>m.id===p.id)})))),0);
  now.icons[0].id='new';
  const outside=restorePlan(before,now,ids);
  assert.ok(outside.moves.every(p=>p.id!=='new' && !samePoint(p,now.icons[0])));
  assert.deepEqual(outside.missing,['e']);
});

test('one originally shared cell cannot block a whole chain of independent original coordinates',()=>{
  const first=at('pinned',0,0,'app');
  const rest=Array.from({length:151},(_,i)=>at('item-'+i,1+Math.floor(i/9),i%9));
  const before=view([first, at('extra',0,0),...rest.slice(0,150)]);
  const now=view([first,{...rest[0],id:'extra'},...rest.slice(1).map((cell,i)=>({...cell,id:rest[i].id}))]);
  const ids=new Set(before.icons.map(i=>i.id));
  const plan=restorePlan(before,now,ids);
  assert.deepEqual(plan.blocked,['extra']);
  assert.equal(plan.moves.length,151);
  const after=view(now.icons.map(p=>({...p,...plan.moves.find(m=>m.id===p.id)})));
  assert.equal(overlapCount(after),0);
  assert.ok(samePoint(after.icons[1],rest[150]));
  assert.equal(before.icons.filter(p=>samePoint(p,after.icons.find(i=>i.id===p.id))).length,151);
  assert.deepEqual(restorePlan(before,after,ids).moves,[]);
});

test('full 20 by 9 grid can undo shuffled returns on both Explorer overflow layouts',()=>{
  const cell=n=>at('entry-'+n,Math.floor(n/9),n%9);
  const before=view([...Array.from({length:180},(_,i)=>cell(i)),at('a',0,0),at('b',0,1),at('c',0,0)]);
  const ids=new Set(before.icons.map(p=>p.id));
  let seed=912830;
  const random=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/2**32;};
  for(const wrapped of [false,true]) {
    for(let n=0;n<220;n++) {
      const shuffled=[...ids];
      for(let j=shuffled.length-1;j>0;j--) {
        const k=Math.floor(random()*(j+1));
        [shuffled[j],shuffled[k]]=[shuffled[k],shuffled[j]];
      }
      const now=view(shuffled.map((id,k)=>({...(wrapped?before.icons[k]:cell(k)),id})));
      const plan=restorePlan(before,now,ids);
      const moves=new Map(plan.moves.map(p=>[p.id,p]));
      const after=new Map(now.icons.map(p=>[p.id,moves.get(p.id)||p]));
      assert.equal(before.icons.filter(p=>samePoint(p,after.get(p.id))).length,wrapped?183:180);
      assert.equal(overlapCount(view([...after.values()])),overlapCount(now));
      assert.equal(plan.blocked.length,wrapped?0:3);
    }
  }
});

test('new icons during a scan stay untouched, mode changes keep checked preview IDs and persist',async()=>{
  const {fake,create,load,desktop}=fixture();
  create('one.txt',7,0);
  const s=load();
  assert.equal(s.scope('real').layoutMode,'hold');
  const p=await s.previewFiles('real');
  s.setLayout('real','pack');
  assert.equal(load().scope('real').layoutMode,'pack');
  const preview=s.layoutPreview({workspace:'real',previewId:p.id,mode:'pack',selectedIds:[0]});
  assert.equal(preview.screens[0].start.length,4);
  assert.equal(fake.writes.length,0);
  const original=fake.current.icons[1];
  original.x+=95;
  const before=coords(fake.current);
  const {batch}=await s.run('real',{previewId:p.id,selectedIds:[0]});
  assert.deepEqual(coords(batch.layout.before),before,'captured at move, not at preview');
  assert.equal(batch.layout.mode,'pack');
  assert.equal(batch.layout.phase,'placed');
  await load().undo('real',batch.id);
  assert.deepEqual(coords(await fake.read(desktop)),before);
  assert.equal(fs.readFileSync(path.join(desktop,'one.txt'),'utf8'),'one.txt');
  const now=view([at('new',4,0,'app'),at('original',7,1)]);
  const moves=arrange(now,now,'hold',new Set(['original']));
  assert.equal(moves.length,1);
  assert.ok(samePoint(moves[0],at('',0,0)));
});

test('write-ahead snapshot and touched set survive restart; manual confirmation keeps original positions',async()=>{
  const {fake,load,desktop,run,journalPath}=fixture(true);
  const initial=coords(fake.current);
  const s=load();
  fake.beforeWrite=moves=>{
    const last=JSON.parse(fs.readFileSync(journalPath,'utf8')).batches.at(-1);
    assert.deepEqual(coords(last.layout.before),initial);
    if(!last.restoreStarted) assert.ok(moves.every(p=>last.layout.affected.includes(p.id)));
  };
  const {batch,pending}=await run(s);
  assert.equal(pending.length,1);
  const resumed=load();
  const confirmed=await resumed.confirm({workspace:'real',id:pending[0].id,targetDir:path.join(batch.targetRoot,'手动')});
  assert.equal(confirmed.ok,true);
  assert.notDeepEqual(coords(fake.current),initial);
  const restored=await load().undo('real',batch.id);
  assert.equal(restored.length,8);
  assert.ok(restored.every(i=>i.ok));
  const last=load().journal('real').getBatch(batch.id);
  assert.equal(layoutSummary(last).verified,94);
  assert.deepEqual(coords(await fake.read(desktop)),initial);
  assert.ok(!JSON.stringify(layoutSummary(last)).includes('affected'));
});

test('pending-only batches capture immediately before first decision, keep mode still restores file icons',async()=>{
  const {fake,create,load,desktop,run}=fixture();
  create('manual.bin',12,2);
  const s=load();
  const {pending,batch}=await run(s,'keep');
  assert.equal(batch.layout.phase,'waiting');
  fake.current.icons.at(-1).y+=123;
  const initial=coords(fake.current);
  const r=await s.confirm({workspace:'real',id:pending[0].id,targetDir:path.join(batch.targetRoot,'手动')});
  assert.ok(r.ok);
  assert.equal(fake.writes.length,0);
  assert.equal(batch.layout.phase,'kept');
  await fake.read(desktop);
  await load().undo('real',batch.id);
  assert.deepEqual(coords(await fake.read(desktop)),initial);
  assert.equal(fake.writes.length,1);
});

test('standalone icon action does not move files or clear existing pending decisions; can retry occupied slots',async()=>{
  const {fake,create,load,desktop,run}=fixture();
  create('pending.bin',13,1);
  const s=load();
  const pending=await run(s);
  assert.equal(pending.pending.length,1);
  const initial=coords(fake.current);
  const {batch}=await run(s,'hold',true);
  assert.ok(batch.layout.only);
  assert.equal(s.scope('real').pending.length,1);
  assert.equal(batch.items.length,0);
  const original=batch.layout.before.icons.find(i=>i.id==='shell-b');
  fake.current.icons.push({...original,id:'shell-new'});
  await s.undo('real',batch.id);
  assert.equal(batch.layout.phase,'partial');
  assert.equal(layoutSummary(batch).retry,true);
  assert.match(batch.layout.text,/被占用/);
  assert.ok(samePoint(original,fake.current.icons.find(i=>i.id==='shell-new')));
  fake.current.icons=fake.current.icons.filter(i=>i.id!=='shell-new');
  const after=load();
  await after.undo('real',batch.id);
  assert.equal(after.scope('real').pending.length,1);
  assert.equal(after.journal('real').getBatch(batch.id).layout.phase,'restored');
  assert.deepEqual(coords(await fake.read(desktop)),initial);
  assert.equal(fs.readFileSync(path.join(desktop,'pending.bin'),'utf8'),'pending.bin');
});

test('auto arrange, unavailable bridge, and a display change do not trigger unverified success',async()=>{
  const {fake,create,load,run}=fixture();
  create('auto.txt',10,0);
  const s=load();
  fake.current.automatic=true;
  const {batch}=await run(s);
  assert.equal(batch.layout.phase,'unavailable');
  assert.equal(fake.writes.length,0);
  await s.undo('real',batch.id);
  assert.equal(fake.writes.length,0);
  fake.current.automatic=false;
  const p=await s.previewFiles('real');
  fake.fail=true;
  await assert.rejects(s.run('real',{previewId:p.id,selectedIds:[0]}),/尚未移动/);
  fake.fail=false;
  const b=(await run(s)).batch;
  fake.current.dx=121;
  const files=await s.undo('real',b.id);
  assert.ok(files[0].ok);
  assert.equal(b.layout.phase,'partial');
  assert.match(b.layout.text,/显示设置/);
  fake.current.dx=95;
  await s.undo('real',b.id);
  assert.equal(b.layout.phase,'restored');
});

test('user-selected folders never call the desktop bridge, even for layout-only requests',async()=>{
  const {dir,load,fake}=fixture();
  const s=load();
  const other=path.join(dir,'Inbox');
  fs.mkdirSync(other);
  fs.writeFileSync(path.join(other,'one.txt'),'x');
  const id=await s.pick(other);
  const p=await s.previewFiles(id);
  assert.equal(p.layout,null);
  assert.throws(()=>s.setLayout(id,'pack'),/桌面/);
  await assert.rejects(s.run(id,{previewId:p.id,iconsOnly:true}),/桌面/);
  const {batch}=await s.run(id,{previewId:p.id,selectedIds:[0]});
  assert.equal(batch.layout,undefined);
  await s.undo(id,batch.id);
  assert.equal(fake.reads,0);
  assert.equal(fake.writes.length,0);
});

test('a non-moving shell, stale state and a conflicting source never report a full restore',async()=>{
  const {load,fake,run,create,desktop}=fixture();
  const s=load();
  create('same.txt',15,1);
  fake.stale=1;
  const {batch}=await run(s);
  assert.equal(batch.layout.phase,'placed');
  fs.writeFileSync(path.join(desktop,'same.txt'),'someone else');
  const results=await s.undo('real',batch.id);
  assert.equal(results[0].ok,false);
  assert.ok(!fake.writes.at(-1).some(i=>i.id===iconId(path.join(desktop,'same.txt'))));
  assert.equal(batch.layout.phase,'partial');
  assert.equal(fs.readFileSync(path.join(desktop,'same.txt'),'utf8'),'someone else');
  fs.unlinkSync(path.join(desktop,'same.txt'));
  await fake.read(desktop);
  fake.ignore=true;
  await s.undo('real',batch.id);
  assert.equal(batch.layout.phase,'partial');
  assert.match(batch.layout.text,/未能恢复/);
  fake.ignore=false;
  await s.undo('real',batch.id);
  assert.equal(batch.layout.phase,'restored');
  assert.deepEqual(coords(fake.current),coords(batch.layout.before));
});

test('older batches do not overwrite a newer layout, and an interrupted undo remains retryable',async()=>{
  const {load,run,fake}=fixture();
  fake.current.icons[0].x+=95;
  const s=load();
  const initial=coords(fake.current);
  const a=(await run(s,'hold',true)).batch;
  const b=(await run(s,'pack',true)).batch;
  const newest=coords(fake.current);
  await s.undo('real',a.id);
  assert.match(a.layout.text,/较新/);
  assert.deepEqual(coords(fake.current),newest);
  await s.journal('real').undo(b.id); // simulate crash before shell restore
  const restarted=load();
  assert.equal(layoutSummary(restarted.journal('real').getBatch(b.id)).retry,true);
  await restarted.undo('real',b.id);
  await restarted.undo('real',a.id);
  assert.deepEqual(coords(fake.current),initial);
});

test('full desktop: 183 icons, 86 automatic moves, 2 pending, one new root and restart undo',async()=>{
  const {load,fake,run,create,desktop}=fixture();
  fake.current.icons=[];
  // Five original files sit in the four pinned columns. All data is synthetic.
  let n=0;
  for(let slot=0;slot<183;slot++) {
    const c=Math.floor(slot/9),r=slot%9;
    if ((slot<36 && [3,7,14,22,34].includes(slot)) || (slot>=36 && n<86)) {
      create('自动-'+n+'.txt',c,r);
      n++;
    } else if (slot===141 || slot===167) create('确认-'+slot+'.bin',c,r);
    else fake.current.icons.push(at('shell-'+slot,c,r,slot%3?'folder':'app'));
  }
  const initial=coords(fake.current);
  const s=load();
  const {batch,moved,pending}=await run(s);
  assert.equal(moved.length,86);
  assert.equal(pending.length,2);
  assert.equal(batch.layout.phase,'placed');
  const after=await fake.read(desktop);
  assert.equal(after.icons.length,98);
  assert.ok(after.icons.every(i=>i.x<17+11*95));
  const original=new Map(batch.layout.before.icons.map(i=>[i.id,i]));
  const pinned=after.icons.filter(i=>original.get(i.id)?.x<397);
  assert.equal(after.icons.filter(i=>i.x<397).length,36);
  assert.equal(pinned.length,31);
  assert.ok(pinned.every(i=>samePoint(i,original.get(i.id))));
  const restart=load();
  const results=await restart.undo('real',batch.id);
  assert.equal(results.filter(i=>i.ok).length,86);
  const summary=layoutSummary(restart.journal('real').getBatch(batch.id));
  assert.equal(summary.verified,183);
  assert.equal(summary.phase,'restored');
  assert.deepEqual(coords(await fake.read(desktop)),initial);
  assert.equal(fs.readdirSync(desktop).length,88);
});

test('stacked desktop reports conflicting icon positions without preventing a file restore',async()=>{
  const {load,fake,create,desktop}=fixture();
  fake.current.icons=Array.from({length:180},(_,slot)=>at('shell-'+slot,Math.floor(slot/9),slot%9,'app'));
  create('堆叠甲.txt',0,0);
  create('堆叠乙.txt',0,0);
  create('堆叠丙.txt',0,1);
  const s=load();
  let p=await s.previewFiles('real');
  assert.equal(p.layout.overlap,3);
  await assert.rejects(s.run('real',{previewId:p.id,iconsOnly:true,layoutMode:'hold'}),/空间不足/);
  assert.equal(fake.writes.length,0);
  assert.equal(s.batches('real').length,0);
  // The output folder is a pre-existing desktop item, so the three files
  // fully vacate the stacked locations without introducing a new icon.
  fs.mkdirSync(path.join(desktop,'桌宠整理'));
  fake.current.icons[179].id=fake.id('桌宠整理');
  fake.current.icons[179].kind='folder';
  p=await s.previewFiles('real');
  const run=await s.run('real',{previewId:p.id,selectedIds:p.rows.map(r=>r.id)});
  assert.equal(run.moved.length,3);
  assert.equal(overlapCount(await fake.read(desktop)),0);
  const restart=load();
  const restored=await restart.undo('real',run.batch.id);
  assert.equal(restored.filter(r=>r.ok).length,3);
  const summary=layoutSummary(restart.journal('real').getBatch(run.batch.id));
  assert.equal(summary.overlap,3);
  assert.equal(summary.verified,180);
  assert.equal(summary.phase,'partial');
  assert.match(summary.text,/3 个原位被占用.*重叠/);
  assert.equal(overlapCount(await fake.read(desktop)),0);
  assert.equal(fs.readdirSync(desktop).length,4);
});

test('six holes in first four columns need only six moves from the tail, then no moves',()=>{
  const holes=[0,11,14,16,25,31];
  const icons=Array.from({length:104},(_,k)=>at('i'+k,Math.floor(k/9),k%9))
    .filter((_,k)=>!holes.includes(k));
  const v=view(icons);
  const moves=arrange(v,v,'hold');
  assert.equal(moves.length,6);
  assert.deepEqual(moves.map(p=>p.id),['i98','i99','i100','i101','i102','i103']);
  assert.ok(moves.every((p,n)=>samePoint(p,at('',Math.floor(holes[n]/9),holes[n]%9))));
  const placed=view(icons.map(i=>({...i,...moves.find(p=>p.id===i.id)})));
  assert.deepEqual(arrange(placed,placed,'hold'),[]);
  assert.equal(diagram(v,v,'hold').screens[0].free,9);
});

test('restart: restore 89 real synthetic files and all 186 simulated desktop coordinates including original stacks',async()=>{
  const {load,create,desktop,fake,run,journalPath}=fixture();
  fake.current.icons=[];
  const index=n=>n<180?n:[0,0,1,2,3,4][n-180];
  for(let i=0;i<186;i++){
    const slot=index(i),col=Math.floor(slot/9),row=slot%9;
    if (i>=36 && i<125) create('synthetic-'+i+'.txt',col,row);
    else fake.current.icons.push(at('shell-'+i,col,row,i%2?'app':'folder'));
  }
  const start=structuredClone(fake.current);
  const bytes=()=>fs.readdirSync(desktop).sort().map(f=>[f,fs.readFileSync(path.join(desktop,f),'base64')]);
  const originalFiles=bytes();
  const {batch,moved}=await run(load());
  assert.equal(moved.length,89);
  assert.equal(batch.layout.phase,'placed');
  assert.equal(overlapCount(fake.current),0);
  assert.equal(overlapCount(batch.layout.before),6);
  const untouched=start.icons.filter(i=>i.id.startsWith('shell-')&&!batch.layout.affected.includes(i.id));
  assert.ok(untouched.length>=25);
  const list=fake.read.bind(fake);
  const write=fake.position.bind(fake);
  let shifted=false,replayed=false;
  fake.read=async dir=>{
    const v=await list(dir);
    if(!shifted && v.icons.length===186) {
      // As the final folder disappears, simulate Explorer reshuffling even
      // the previously pinned shortcuts and wrapping onto different cells.
      shifted=true;
      fake.current.icons=start.icons.map((p,i)=>{
        const n=(i+57)%180;
        return at(p.id,Math.floor(n/9),n%9,p.kind);
      });
      assert.ok(untouched.every(i=>!samePoint(i,fake.current.icons.find(p=>p.id===i.id))));
    }
    return structuredClone(fake.current);
  };
  fake.position=async (token,moves)=>{
    if(!shifted)return write(token,moves);
    assert.deepEqual(token,fake.current);
    const active=JSON.parse(fs.readFileSync(journalPath,'utf8')).batches.at(-1);
    assert.equal(active.layout.phase,'restoring');
    assert.equal(active.layout.restoreScope,'snapshot');
    const request=new Map(moves.map(p=>[p.id,p]));
    const target=view(token.icons.map(i=>({...i,...request.get(i.id)})));
    // This Shell variant accepts shared cells only for the exact original owners.
    assert.deepEqual(coords(target),coords(start));
    fake.current=target;
    replayed=true;
  };
  const after=load();
  const results=await after.undo('real',batch.id,undefined,{snapshot:true});
  assert.ok(shifted && replayed);
  assert.equal(results.filter(i=>i.ok).length,89);
  assert.deepEqual(bytes(),originalFiles);
  assert.deepEqual(coords(await fake.read(desktop)),coords(start));
  const restored=load().journal('real').getBatch(batch.id);
  assert.equal(restored.layout.verified,186);
  assert.equal(restored.layout.phase,'restored');
  assert.equal(restored.undo.skipped,0);
});
