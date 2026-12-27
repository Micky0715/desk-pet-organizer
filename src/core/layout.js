'use strict';

const { createHash } = require('node:crypto');
const path = require('node:path');

const MODES = ['hold','pack','type','keep'];
const DEFAULT_MODE = 'hold';
const kindOrder = {app:0,folder:1,file:2};
const keyOf = p => p.x + ',' + p.y;
const samePoint = (a,b) => !!a && !!b && a.x === b.x && a.y === b.y;

// The native Shell parsing path distinguishes shortcuts with the same caption,
// virtual items and public vs personal entries. Don't persist those paths in
// the icon snapshot or send them to renderers.
function iconId(key) {
  return createHash('sha256').update(path.win32.normalize(key).toLowerCase()).digest('base64url');
}

function validateView(v) {
  const coord = n => Number.isSafeInteger(n) && Math.abs(n)<1000000;
  if (!v || !Number.isInteger(v.dx) || v.dx<12 || v.dx>2048 ||
      !Number.isInteger(v.dy) || v.dy<12 || v.dy>2048 ||
      typeof v.automatic!=='boolean' || !Array.isArray(v.screens) || !v.screens.length ||
      v.screens.some(s => ![s.left,s.right,s.top,s.bottom].every(coord) ||
        s.right<=s.left || s.bottom<=s.top || typeof s.id!=='string') ||
      !Array.isArray(v.icons) || v.icons.length>20000 ||
      v.icons.some(i=>!coord(i.x) || !coord(i.y) || !i.id || !Object.hasOwn(kindOrder,i.kind)) ||
      new Set(v.icons.map(i=>i.id)).size !== v.icons.length) {
    throw new Error('无法核对桌面图标或网格信息');
  }
}

function compatible(before, now) {
  validateView(before);
  validateView(now);
  if (now.automatic) throw new Error('Windows 已开启自动排列图标');
  if (before.automatic || ['dx','dy','size','mode','snap'].some(k=>before[k]!==now[k]) ||
      JSON.stringify(before.screens)!==JSON.stringify(now.screens)) {
    throw new Error('屏幕、缩放或图标网格已变化，请恢复原显示设置后重试');
  }
}

function owner(view, pt) {
  const {dx,dy,screens} = view;
  const x = pt.x + dx/2, y = pt.y + dy/2;
  return screens.find(s=>x>=s.left && x<s.right && y>=s.top && y<s.bottom) ||
    screens.find(s=>pt.x>=s.left && pt.x<s.right && pt.y>=s.top && pt.y<s.bottom) ||
    screens.find(s=>pt.x>=s.left-dx/2 && pt.x<s.right+dx && pt.y>=s.top-dy/2 && pt.y<s.bottom+dy);
}

// On a full single-monitor grid Explorer can continue *past* the right
// edge. These existing positions may be sources for a visible slot, never
// new destinations for a sort. Other off-screen coordinates stay invalid.
function overflowScreen(view,pt) {
  if (!view.snap || view.screens.length!==1) return null;
  const s=view.screens[0];
  const rows=Math.floor((s.bottom-s.top)/view.dy);
  const cols=Math.floor((s.right-s.left)/view.dx);
  if (!rows || !cols || view.icons.length<=rows*cols) return null;
  const limit=s.left+(1+Math.ceil(view.icons.length/rows))*view.dx;
  return pt.y>=s.top && pt.y<s.bottom && pt.x>=s.right && pt.x<limit ? s : null;
}
const sortScreen=(v,p)=>owner(v,p)||overflowScreen(v,p);

// Explorer reports the upper-left corner of the icon, not necessarily the
// work area's origin. Infer its grid phase from the pre-move coordinates.
function offset(points, axis, start, step, snapped) {
  const histogram = new Map();
  let best = 0, count = 0;
  for (const p of points) {
    let v = ((p[axis] - start) % step + step) % step;
    if (v > step * 0.75) v -= step;
    const n = (histogram.get(v)||0)+1;
    histogram.set(v,n);
    if (n>count) { best=v; count=n; }
  }
  return snapped || count>=Math.ceil(points.length/2) ? best : 0;
}

function grid(view, screen) {
  const {dx,dy} = view;
  const items = view.icons.filter(i=>sortScreen(view,i)===screen);
  const x = screen.left + offset(items,'x',screen.left,dx,view.snap);
  const y = screen.top + offset(items,'y',screen.top,dy,view.snap);
  const cols = Math.floor((screen.right-screen.left)/dx);
  const rows = Math.floor((screen.bottom-screen.top)/dy);
  if (cols<1 || rows<1 || cols*rows>100000) throw new Error('屏幕工作区不适合排列图标');
  const col = pt => Math.round((pt.x-x)/dx);
  const row = pt => Math.round((pt.y-y)/dy);
  const compare = (a,b) => col(a)-col(b) || a.y-b.y || a.x-b.x;
  return {x,y,cols,rows,col,row,compare,items};
}

function overlapCount(view) {
  return view.icons.length-new Set(view.icons.map(keyOf)).size;
}

// On a full desktop Explorer can wrap excess items onto occupied cells at
// the upper left. Reserve one anchor per stack when space becomes available.
// Never displace a new arrival or assign another item to a still-shared cell.
function separateStacks(items,capacity,eligible) {
  const cells=new Map(), fixed=new Set(), release=new Set();
  for(const p of items) {
    const key=keyOf(p);
    if (!cells.has(key)) cells.set(key,[]);
    cells.get(key).push(p);
  }
  const rank=p=>eligible && !eligible.has(p.id) ? -1 : kindOrder[p.kind];
  let excess=Math.max(0,items.length-capacity);
  for (const stack of cells.values()) {
    if (stack.length<2) continue;
    stack.sort((a,b)=>rank(a)-rank(b));
    const retain=Math.min(stack.length-1,excess);
    excess-=retain;
    if(retain) for(const p of stack.slice(0,retain+1)) fixed.add(p.id);
    for(const p of stack.slice(retain+1)) release.add(p.id);
  }
  return {fixed,release};
}

function placement(view, screen, items, mode, eligible) {
  const {cols,rows,col,row,x,y,compare,items:original} = grid(view,screen);
  const start = mode === 'hold' ? Math.min(cols,4) : 0;
  const movable = [], pinned = [];
  const {fixed,release}=separateStacks(items,cols*rows,eligible);
  for (const i of items) {
    if ((col(i)<start && !release.has(i.id)) || fixed.has(i.id) || (eligible && !eligible.has(i.id))) pinned.push(i);
    else movable.push(i);
  }
  movable.sort((a,b)=>(mode==='type' ? kindOrder[a.kind]-kindOrder[b.kind] : 0) || compare(a,b));
  const slots = [];
  const occupied = new Set(pinned.map(p=>col(p)+','+row(p)));
  const size = Math.max(12,Math.min(view.size||32,view.dx,view.dy));
  const fits = p => !occupied.has(col(p)+','+row(p)) &&
    (view.snap || !pinned.some(i=>Math.abs(i.x-p.x)<size && Math.abs(i.y-p.y)<size));
  // Reserve the actual shortcuts, never the holes between them. Give the
  // leftmost gaps to the tail so an already tidy middle can stay in place.
  for (let c=0;c<cols && slots.length<movable.length;c++) {
    for (let r=0;r<rows && slots.length<movable.length;r++) {
      const pt = { x:x+c*view.dx, y:y+r*view.dy };
      if (fits(pt)) slots.push(pt);
    }
  }
  // Never invent an off-screen cell. For overfull desktops the Shell may
  // already be using a partial last column. Only reuse observed cells there.
  if (slots.length<movable.length) {
    if (mode==='type' || movable.some(p=>!owner(view,p))) {
      // A type sort must not send a formerly visible item into an already
      // clipped overflow column. Leave any unavoidable excess at the edge.
      const excess=movable.length-slots.length;
      const edge=movable.filter(p=>col(p)>=cols || row(p)>=rows).sort(compare).slice(-excess);
      if (edge.length!==excess) throw new Error('桌面无法容纳这些图标，已保留原来的位置');
      const fixed = new Set(edge);
      return movable.filter(p=>!fixed.has(p)).flatMap((p,n)=>samePoint(p,slots[n]) ? [] : [{id:p.id,...slots[n]}]);
    }
    const edge = [...original,...movable].filter(p=>col(p)>=cols || row(p)>=rows).sort(compare);
    const used = new Set(slots.map(keyOf));
    for (const p of edge) {
      if (slots.length===movable.length) break;
      if (fits(p) && !used.has(keyOf(p))) {
        slots.push({x:p.x,y:p.y});
        used.add(keyOf(p));
      }
    }
  }
  if (slots.length<movable.length) throw new Error('可用网格不足，已保留原来的图标位置');
  if (start) {
    const firstOutside = slots.findIndex(p=>col(p)>=start);
    if (firstOutside>0) slots.push(...slots.splice(0,firstOutside));
  }
  return movable.flatMap((p,n)=>samePoint(p,slots[n]) ? [] : [{id:p.id,...slots[n]}]);
}

function arrange(before, now, mode, eligible) {
  if (!MODES.includes(mode)) throw new Error('未知的图标排列方式');
  if (mode === 'keep') return [];
  compatible(before,now);
  const groups = new Map(before.screens.map(s=>[s,[]]));
  for (const i of now.icons) {
    const screen = sortScreen(before,i);
    if (!screen) throw new Error('部分图标在屏幕工作区之外，请检查显示设置');
    groups.get(screen).push(i);
  }
  const moves = [];
  for (const [screen,items] of groups) {
    if (items.length) moves.push(...placement(before,screen,items,mode,eligible));
  }
  return moves;
}

// If Explorer has already wrapped overflow onto exactly the same cells, a
// permutation can restore the original owners without increasing occupancy
// anywhere. Require an unchanged set of icons, identical counts at every
// coordinate and zero differences outside the batch.
function originalGridPermutation(before,now,current,ids) {
  if (!now.snap || now.icons.length!==before.icons.length) return null;
  const counts=new Map();
  const moves=[];
  for (const old of before.icons) {
    const actual=current.get(old.id);
    if (!actual) return null;
    if (samePoint(actual,old)) continue;
    if (!ids.has(old.id)) return null;
    counts.set(keyOf(old),(counts.get(keyOf(old))||0)+1);
    counts.set(keyOf(actual),(counts.get(keyOf(actual))||0)-1);
    moves.push({id:old.id,x:old.x,y:old.y});
  }
  return [...counts.values()].every(n=>n===0) ? moves : null;
}

// Full replay is an explicit choice in the undo dialog. It may restore a
// previously shared cell, but only for the actual original co-owners. A new
// icon, a replacement, or a skipped file can never join the original stack.
function replayCells(before,now,current,ids) {
  const original=new Map(before.icons.map(p=>[p.id,p]));
  const protectedCells=new Set(now.icons.filter(p=>!ids.has(p.id) || !original.has(p.id)).map(keyOf));
  const cells=new Map();
  for (const p of before.icons) {
    const key=keyOf(p);
    if (!cells.has(key)) cells.set(key,[]);
    cells.get(key).push(p);
  }
  const shared=new Set();
  for(const [key,group] of cells) {
    if (group.length>1 && !protectedCells.has(key) &&
        group.every(p=>ids.has(p.id) && current.get(p.id)?.kind===p.kind)) shared.add(key);
  }
  return {original,protectedCells,shared};
}

// A swap or a cycle is valid. Never displace an unrelated occupant. In full
// replay a blocked original can take the last vacated slot in its own chain,
// so one new item need not prevent all the other originals from returning.
function restorePlan(before,now,ids,{snapshot=false,allowShared=true,allowOverflow=true}={}) {
  compatible(before,now);
  const current = new Map(now.icons.map(i=>[i.id,i]));
  const replay=snapshot ? replayCells(before,now,current,ids) : null;
  if (replay && !allowShared) replay.shared.clear();
  const remote=before.icons.filter(p=>!owner(before,p));
  const overflow=remote.length>0 && allowOverflow && remote.every(p=>overflowScreen(before,p));
  const shared=overlapCount(before)>0;
  if ((!shared || allowShared) && (overflow || (!remote.length && !snapshot && shared))) {
    const perm=originalGridPermutation(before,now,current,ids);
    if (perm) return {moves:perm,missing:[],blocked:[],...(overflow?{permutation:true}:{})};
  }
  const moves = new Map();
  const missing = [], blocked = new Set(), duplicate = new Set();
  const used = new Map();
  const settled = new Set(before.icons.filter(p=>samePoint(p,current.get(p.id))).map(keyOf));
  for (const p of before.icons) {
    if (!ids.has(p.id)) continue;
    if (!current.has(p.id)) { missing.push(p.id); continue; }
    if (samePoint(p,current.get(p.id))) continue;
    // No safe permutation. Leave overflow alone and still recover every
    // independent chain of visible positions.
    if (!owner(before,p)) { blocked.add(p.id); continue; }
    const key=keyOf(p);
    const previous=used.get(key);
    if (replay?.shared.has(key)) {
      if (!previous) used.set(key,p);
    } else if (replay?.protectedCells.has(key) || settled.has(key) ||
        (previous && kindOrder[previous.kind]<=kindOrder[p.kind])) duplicate.add(p.id);
    else {
      if (previous) duplicate.add(previous.id);
      used.set(key,p);
    }
    moves.set(p.id,{id:p.id,x:p.x,y:p.y});
  }
  const fixed = now.icons.filter(i=>!moves.has(i.id));
  // When two old icons shared A, restoring one to A can strand the other
  // at B and block every dependent move (B <- C <- D ...). Close that chain
  // with a swap into the last vacated cell. Only use cells currently occupied
  // by returning icons on this monitor. Never invent a new off-screen slot.
  const spare=new Set();
  for (const id of duplicate) {
    blocked.add(id);
    const start=current.get(id);
    const screen=owner(now,start);
    let end=start;
    const visited=new Set();
    while (used.has(keyOf(end)) && !visited.has(keyOf(end))) {
      visited.add(keyOf(end));
      end=current.get(used.get(keyOf(end)).id);
    }
    if (now.snap && screen && !samePoint(start,end) && !used.has(keyOf(end)) &&
        !settled.has(keyOf(end)) && !spare.has(keyOf(end)) && owner(now,end)===screen &&
        end.x>=screen.left && end.y>=screen.top && end.x<screen.right && end.y<screen.bottom) {
      spare.add(keyOf(end));
      moves.set(id,{id,x:end.x,y:end.y});
    } else {
      moves.delete(id);
      fixed.push(start);
    }
  }
  const size = Math.max(12,Math.min(now.size||32,now.dx,now.dy));
  const thresholdX = now.snap ? now.dx/2 : size;
  const thresholdY = now.snap ? now.dy/2 : size;
  for (const p of fixed) {
    for (const [id,target] of moves) {
      if (Math.abs(target.x-p.x)<thresholdX && Math.abs(target.y-p.y)<thresholdY) {
        // This is an exact replay of the old pair, never a fallback slot or
        // a different icon that happens to have landed at the same point.
        if (replay && ids.has(p.id) && samePoint(p,replay.original.get(p.id)) &&
            samePoint(target,replay.original.get(id)) &&
            (samePoint(target,p) ? replay.shared.has(keyOf(p)) : !now.snap)) continue;
        moves.delete(id);
        blocked.add(id);
        fixed.push(current.get(id));
      }
    }
  }
  return {moves:[...moves.values()], missing,blocked:[...blocked]};
}

// Explorer gives a new directory its own icon *before* the first file in that
// directory disappears. Simulate that order instead of filling a future gap.
function projectFolders(before, entries) {
  const items=new Map(before.icons.map(p=>[p.id,p]));
  const screen=before.screens.find(s=>s.left===0 && s.top===0) || before.screens[0];
  const {x,y,rows,col,row,items:local}=grid(before,screen);
  const slot=p=>col(p)*rows+row(p);
  const used=new Map();
  for(const p of local) used.set(slot(p),(used.get(slot(p))||0)+1);
  let first=0;
  for (const {fileId,folderId} of entries) {
    if (folderId && !items.has(folderId)) {
      while(used.has(first)) first++;
      items.set(folderId,{id:folderId,x:x+Math.floor(first/rows)*before.dx,y:y+(first%rows)*before.dy,kind:'folder'});
      used.set(first,1);
    }
    const removed=items.get(fileId);
    if (removed && sortScreen(before,removed)===screen) {
      const cell=slot(removed);
      if(used.get(cell)>1) used.set(cell,used.get(cell)-1);
      else {
        used.delete(cell);
        first=Math.max(0,Math.min(first,cell));
      }
    }
    items.delete(fileId);
  }
  return {...before,icons:[...items.values()]};
}

// Tiny, anonymized, grid-only diagrams. Stage the same deterministic planner
// used for the real move; omit shell identities and the user's coordinates.
function diagram(before, projected, mode) {
  const moves = arrange(before,projected,mode);
  const placed = new Map(moves.map(p=>[p.id,p]));
  const screens = before.screens.map(screen=>{
    const g = grid(before,screen);
    const point = (p,kind)=>[g.col(p),g.row(p),kind];
    const start = g.items.map(i=>point(i,i.kind));
    const end = projected.icons.filter(i=>sortScreen(before,i)===screen).map(i=>point(placed.get(i.id)||i,i.kind));
    const cols = Math.max(g.cols, ...start.map(i=>i[0]+1), ...end.map(i=>i[0]+1));
    const free = Math.max(0,g.cols-Math.max(0,...end.map(p=>p[0]+1)));
    return {cols,rows:g.rows,start,end,free};
  });
  return {screens,changed:moves.length};
}

module.exports = { MODES,DEFAULT_MODE,iconId,validateView,compatible,arrange,restorePlan,diagram,projectFolders,samePoint,overlapCount };
