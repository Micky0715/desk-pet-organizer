'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {view,at,coords}=require('./helpers/desktop');
const {iconId,restorePlan,samePoint,overlapCount}=require('../src/core/layout');
const {DesktopLayout,layoutSummary}=require('../src/main/desktop-layout');

const slot=(id,n,kind)=>at(id,Math.floor(n/9),n%9,kind);
function withMoves(v,moves) {
  const targets=new Map(moves.map(p=>[p.id,p]));
  return {...v,icons:v.icons.map(p=>({...p,...targets.get(p.id)}))};
}
function fixture(before,current,{affected=[],items=[],mode='hold',phase='placed'}={}) {
  const batch={scanDir:'synthetic',items,restoreStarted:true,createdDirs:[],
    layout:{before,mode,only:!items.length,affected,phase,changed:affected.length}};
  const journal={saved:[],async save(){this.saved.push(structuredClone(batch.layout));}};
  const shell={current,writes:[],reads:0,async read(){
    this.reads++;
    await this.onRead?.();
    return structuredClone(this.current);
  }, async position(token,moves){
    assert.deepEqual(token,this.current);
    this.writes.push(moves);
    if(this.onWrite)return this.onWrite(moves);
    this.current=withMoves(this.current,moves);
  }};
  const api=new DesktopLayout(shell,{pause:async()=>{}});
  const run=(snapshot=true)=>api.restore(journal,batch,false,{snapshot});
  return {api,journal,batch,shell,run};
}

// Synthetic 20 x 9 desktop. Six overflow entries share five original cells.
// The 35 untouched shortcuts may move as the shell refills a very full grid.
function dense() {
  const items=Array.from({length:89},(_,i)=>({src:'sample-'+i+'.txt',status:'undone'}));
  const icons=Array.from({length:186},(_,i)=>{
    const id=i<items.length?iconId(items[i].src):'original-'+i;
    return slot(id,i<180?i:[0,0,1,2,3,4][i-180],i>=151?'app':'file');
  });
  const before=view(icons);
  const affected=[...icons.slice(89,151).map(i=>i.id),'removed-folder'];
  return {before,items,affected};
}
test('full snapshot restores all 186 originals, including Explorer-displaced shortcuts and pre-existing stacks',async()=>{
  const {before,items,affected}=dense();
  const current=view(before.icons.map((i,n)=>({...before.icons[(n+42)%186],id:i.id,kind:i.kind})));
  const {shell,run,batch}=fixture(before,current,{items,affected});
  await run();
  assert.equal(batch.layout.verified,186);
  assert.equal(batch.layout.phase,'restored');
  assert.deepEqual(coords(shell.current),coords(before));
  assert.equal(overlapCount(shell.current),6);
  assert.equal(layoutSummary(batch).retry,false);
});

test('a conservative restore with an unrelated original still displaced must stay retryable',async()=>{
  const before=view([slot('a',1),slot('untouched',2,'app')]);
  const now=view([slot('a',3),slot('untouched',8,'app')]);
  const {batch,run,shell}=fixture(before,now,{affected:['a']});
  await run(false);
  assert.equal(batch.layout.verified,1);
  assert.equal(batch.layout.phase,'partial');
  assert.equal(layoutSummary(batch).retry,true);
  assert.deepEqual(shell.current.icons[1],now.icons[1]);
  await run();
  assert.deepEqual(coords(shell.current),coords(before));
  assert.equal(layoutSummary(batch).verified,2);
});

test('a legacy restored flag cannot suppress a retry when fewer original coordinates were verified',async()=>{
  const before=view([slot('a',1),slot('b',2)]);
  const {run,batch,shell}=fixture(before,view([slot('a',1),slot('b',4)]),{phase:'restored'});
  Object.assign(batch.layout,{verified:1,warning:true});
  assert.equal(layoutSummary(batch).retry,true);
  assert.equal(layoutSummary(batch).phase,'partial');
  await run();
  assert.equal(batch.layout.verified,2);
  assert.deepEqual(coords(shell.current),coords(before));
});

test('whole-layout planning keeps a newcomer fixed and frees the rest of a blocked chain safely',()=>{
  const before=view([slot('a',0),slot('b',1),slot('c',2)]);
  const current=view([slot('new',0),slot('a',1),slot('b',2),slot('c',3)]);
  const ids=new Set(['a','b','c']);
  const plan=restorePlan(before,current,ids,{snapshot:true});
  const after=withMoves(current,plan.moves);
  assert.deepEqual(plan.blocked,['a']);
  assert.deepEqual(coords(after),coords(view([slot('new',0),slot('a',3),slot('b',1),slot('c',2)])));
  assert.ok(plan.moves.every(m=>m.id!=='new'&&!samePoint(m,current.icons[0])));
  assert.equal(restorePlan(before,after,ids,{snapshot:true}).moves.length,0);
});

test('a partial Explorer write is re-read, then only the unresolved part is submitted',async()=>{
  const before=view([slot('a',7),slot('b',8),slot('c',9)]);
  const current=view([slot('a',10),slot('b',11),slot('c',12)]);
  const {batch,run,shell}=fixture(before,current,{affected:['a','b','c']});
  shell.onWrite=function(moves){this.current=withMoves(this.current,this.writes.length===1?moves.slice(0,1):moves);};
  await run();
  assert.deepEqual(shell.writes.map(a=>a.length),[3,2]);
  assert.equal(batch.layout.verified,3);
  assert.deepEqual(coords(shell.current),coords(before));
});

test('a transient correct first read cannot conceal a delayed Shell reshuffle',async()=>{
  const before=view([slot('x',10),slot('y',1,'app')]);
  const {batch,run,shell}=fixture(before,structuredClone(before),{affected:['x']});
  shell.onRead=function(){if(this.reads===2)this.current=view([slot('y',10,'app'),slot('x',1)]);};
  await run();
  assert.ok(shell.reads>=3);
  assert.equal(batch.layout.phase,'restored');
  assert.deepEqual(coords(shell.current),coords(before));
});

test('a replacement with the same path, an archived namesake and a changed item type are protected',async()=>{
  const a=iconId('held'),b=iconId('conflict'),c=iconId('renamed');
  const before=view([{...slot(a,1),stamp:'one'},slot(b,2),slot(c,3,'app'),slot('ok',4)]);
  const after=view([{...slot(a,7),stamp:'two'},slot(b,6),slot(c,5,'folder'),slot('ok',8)]);
  const {run,batch,shell}=fixture(before,after,{items:[{src:'conflict',status:'moved'}]});
  await run();
  assert.equal(batch.layout.phase,'partial');
  assert.equal(batch.layout.audit.protectedCount,2);
  assert.equal(batch.layout.audit.outstanding,1);
  assert.equal(batch.layout.verified,1);
  assert.deepEqual(shell.writes.flat().map(m=>m.id),['ok']);
  assert.deepEqual(shell.current.icons.slice(0,3),after.icons.slice(0,3));
});

test('use the verified post-copy identity on another volume, including later coordinate retries',async()=>{
  const {iconStamp}=require('../src/main/desktop-shell');
  const id=iconId('cross');
  const before=view([{...slot(id,7),stamp:iconStamp('11:123')}]);
  const returned=view([{...slot(id,5),stamp:iconStamp('12:456')}]);
  const {run,batch,shell,api,journal}=fixture(before,returned,
    {items:[{src:'cross',status:'undone',restoredProof:{id:'12:456'}}]});
  await run();
  assert.equal(batch.layout.phase,'restored');
  assert.equal(shell.writes.length,1);
  // A new occupant after an apparently successful restore must not inherit it.
  shell.current=view([{...slot(id,2),stamp:iconStamp('12:999')}]);
  await api.restore(journal,batch,false,{snapshot:true,again:true});
  assert.equal(batch.layout.phase,'partial');
  assert.equal(batch.layout.audit.protectedCount,1);
  assert.equal(shell.writes.length,1);
});

test('a missing original stays visible in counts, a new one never makes up the total',async()=>{
  const before=view([slot('x',0),slot('y',1),slot('z',2)]);
  const {run,batch,shell}=fixture(before,view([slot('new',0),slot('y',1),slot('z',3)]));
  await run();
  assert.equal(batch.layout.audit.extra,1);
  assert.equal(batch.layout.audit.missing,1);
  assert.equal(batch.layout.verified,2);
  assert.equal(batch.layout.phase,'partial');
  assert.match(batch.layout.text,/1 个原图标未找到/);
  assert.ok(shell.writes.flat().every(p=>p.id==='z'));
  assert.ok(!('before' in layoutSummary(batch)));
  assert.ok(!('audit' in layoutSummary(batch)));
});

test('when the Shell refuses shared targets, retry distinct cells without marking the batch complete',async()=>{
  for(const silent of [true,false]){
    const before=view([slot('a',0,'app'),slot('b',0),slot('c',2)]);
    const start=view([slot('a',4,'app'),slot('b',5),slot('c',8)]);
    const {run,batch,shell}=fixture(before,start);
    shell.onWrite=function(moves) {
      if (new Set(moves.map(m=>[m.x,m.y].join(':'))).size!==moves.length) {
        if(silent)return;
        throw Object.assign(new Error('拒绝叠放'),{positionRejected:true});
      }
      this.current=withMoves(this.current,moves);
    };
    await run();
    assert.equal(batch.layout.phase,'partial');
    assert.equal(batch.layout.verified,2);
    assert.ok(shell.writes.length<=3);
    assert.equal(overlapCount(shell.current),0);
    assert.ok(samePoint(shell.current.icons[0],before.icons[0]));
    assert.ok(samePoint(shell.current.icons[2],before.icons[2]));
  }
});

test('a newcomer vetoes every attempted move onto a shared target even if one old owner is there',async()=>{
  const before=view([slot('a',0),slot('b',0),slot('x',2)]);
  const after=view([slot('a',0),slot('new',0),slot('b',4),slot('x',5)]);
  const {run,batch,shell}=fixture(before,after);
  await run();
  assert.deepEqual(shell.writes.flat().map(p=>p.id),['x']);
  assert.equal(batch.layout.verified,2);
  assert.equal(batch.layout.phase,'partial');
  assert.ok(samePoint(shell.current.icons[1],after.icons[1]));
});

test('neither scope swaps a different icon onto a namesake in an otherwise identical wrapped grid',async()=>{
  for (const snapshot of [false,true]) {
    const before=view([{...slot('same-name',0),stamp:'original'},slot('a',0),slot('b',1)]);
    const now=view([{...slot('same-name',0),stamp:'replacement'},slot('a',1),slot('b',0)]);
    const {run,batch,shell}=fixture(before,now,{affected:['a','b']});
    await run(snapshot);
    assert.equal(shell.writes.length,0);
    assert.equal(batch.layout.phase,'partial');
    assert.equal(batch.layout.audit.protectedCount,1);
    assert.deepEqual(coords(shell.current),coords(now));
  }
});

test('late Explorer refresh on a resumed undo settles before the first write',async()=>{
  const items=Array.from({length:35},(_,i)=>({src:'doc-'+i+'.txt',status:'undone'}));
  const before=view(items.map((i,n)=>slot(iconId(i.src),n+40)));
  const returned=view(before.icons.map((i,n)=>slot(i.id,n)));
  const {api,batch,shell,journal}=fixture(before,returned,{items});
  shell.onRead=function(){
    if(this.reads<7)this.current=view(returned.icons.slice(0,this.reads===6?35:this.reads*6));
  };
  shell.onWrite=function(moves){
    assert.equal(this.reads,7,'wait for a stable complete listing');
    assert.equal(moves.length,35);
    this.current=withMoves(this.current,moves);
  };
  await api.restore(journal,batch,false,{snapshot:true,fresh:before.icons.slice(6).map(i=>i.id)});
  assert.equal(batch.layout.phase,'restored');
  assert.equal(batch.layout.verified,35);
  assert.equal(shell.writes.length,1);
});

test('unstable listings and missing fresh returns defer Shell writes until a clean retry',async()=>{
  for(const unstable of [true,false]){
    const before=view([slot('a',0),slot('b',1)]);
    const initial=view([slot('a',5),slot('b',6)]);
    const {run,batch,shell,api,journal}=fixture(before,initial);
    if (unstable) shell.onRead=function(){this.current=view([slot('a',5+this.reads),slot('b',1)]);};
    await api.restore(journal,batch,false,{snapshot:true,fresh:unstable?[]:['not-visible']});
    assert.equal(batch.layout.phase,'partial');
    assert.equal(shell.writes.length,0);
    assert.ok(shell.reads<=7);
    shell.onRead=null;
    await run();
    assert.equal(batch.layout.phase,'restored');
    assert.deepEqual(coords(shell.current),coords(before));
  }
});

test('a stale token triggers a fresh plan and protects a new occupant between attempts',async()=>{
  const before=view([slot('a',0),slot('b',1)]);
  const {run,batch,shell}=fixture(before,view([slot('a',2),slot('b',3)]));
  shell.onWrite=function(moves){
    if(this.writes.length===1) {
      this.current.icons.push(slot('new',0));
      throw Object.assign(new Error('changed'),{stale:true});
    }
    assert.deepEqual(moves.map(p=>p.id),['b']);
    this.current=withMoves(this.current,moves);
  };
  await run();
  assert.equal(batch.layout.verified,1);
  assert.equal(batch.layout.audit.extra,1);
  assert.equal(batch.layout.phase,'partial');
  assert.equal(batch.layout.audit.blocked,1);
  assert.equal(shell.writes.length,2);
});

test('200 deterministic permutations restore a dense grid with different overflow locations or no wrapping',()=>{
  const {before}=dense(),ids=new Set(before.icons.map(p=>p.id));
  let seed=4529;
  for(let run=0;run<200;run++){
    const indices=before.icons.map((_,i)=>i);
    for(let i=indices.length-1;i>0;i--){
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;
      const idx=seed%(i+1);
      [indices[i],indices[idx]]=[indices[idx],indices[i]];
    }
    const current=view(before.icons.map((p,i)=>slot(p.id,run%2?indices[i]:indices[i]%180,p.kind)));
    const plan=restorePlan(before,current,ids,{snapshot:true});
    assert.equal(plan.blocked.length,0);
    assert.equal(plan.missing.length,0);
    const final=withMoves(current,plan.moves);
    assert.deepEqual(coords(final),coords(before));
    assert.equal(restorePlan(before,final,ids,{snapshot:true}).moves.length,0);
  }
});

test('mixed desktop replay converges without putting new or protected items in a stack',()=>{
  let seed=184309;
  const random=n=>{
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    return Math.floor(n*seed/2**32);
  };
  for(let run=0;run<1200;run++){
    const before=view(Array.from({length:25+random(75)},(_,i)=>slot('i'+i,random(120))));
    const ids=new Set(before.icons.filter(()=>random(8)!==0).map(i=>i.id));
    let now=view([...before.icons.filter(()=>random(10)>0).map(i=>slot(i.id,random(110))),
      ...Array.from({length:4},(_,i)=>slot('new'+i,random(115)))]);
    const old=new Map(before.icons.map(i=>[i.id,i]));
    const count=v=>v.icons.filter(i=>samePoint(i,old.get(i.id))).length;
    for(let pass=0;pass<3;pass++){
      const {moves,blocked}=restorePlan(before,now,ids,{snapshot:true});
      const selected=new Set(moves.map(i=>i.id));
      assert.equal(selected.size,moves.length);
      if(!moves.length) break;
      assert.ok(moves.every(i=>ids.has(i.id) && (samePoint(i,old.get(i.id))||blocked.includes(i.id))));
      const after=withMoves(now,moves);
      const groups=Object.groupBy(after.icons,p=>p.x+','+p.y);
      for(const stack of Object.values(groups)) {
        if(stack.length>1 && stack.some(p=>selected.has(p.id))) {
          assert.ok(stack.every(p=>ids.has(p.id) && samePoint(p,old.get(p.id))));
        }
      }
      assert.ok(count(after)>=count(now));
      now=after;
    }
    assert.equal(restorePlan(before,now,ids,{snapshot:true}).moves.length,0);
  }
});
