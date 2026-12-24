'use strict';

const path = require('node:path');
const { setTimeout: wait } = require('node:timers/promises');
const { exists } = require('../core/fsops');
const { samePath } = require('../core/locations');
const { MODES,iconId,compatible,arrange,restorePlan,diagram,projectFolders,samePoint,overlapCount } = require('../core/layout');

function topDirs(batch) {
  return batch.createdDirs.filter(dir=>samePath(path.dirname(dir),batch.scanDir));
}
function status(layout, phase, text, warning = false) {
  Object.assign(layout,{phase,text,warning});
}
function summary(batch) {
  const l = batch?.layout;
  if (!l) return null;
  const interrupted = batch.restoreStarted && l.before && !['restored','partial','restoring'].includes(l.phase);
  return {mode:l.mode, only:!!l.only, saved:!!l.before,overlap:l.before?overlapCount(l.before):0,
    text:interrupted?'上次恢复未完成，请重试图标恢复':l.text, warning:!!(l.warning || interrupted),
    phase:l.phase, changed:l.changed || 0, verified:l.verified,
    total:l.before?.icons.length, retry:!!(batch.restoreStarted && l.before && l.phase!=='restored'),
    undoable:!!(l.before && l.only && l.phase!=='restored')};
}
function currentMap(v) { return new Map(v.icons.map(i=>[i.id,i])); }
function matches(v,expected) {
  const byId=currentMap(v);
  return expected.filter(i=>samePoint(i,byId.get(i.id))).length;
}

class DesktopLayout {
  constructor(shell, {pause = wait}={}) {
    this.shell = shell;
    this.wait = pause;
  }

  async inspect(dir) {
    try {
      const view = await this.shell.read(dir);
      compatible(view,view);
      return {view,available:true,overlap:overlapCount(view)};
    } catch (e) { return {available:false, reason:e.message}; }
  }

  // The preview is never a restore point. Re-read immediately before the
  // first move, including batches started with only pending decisions.
  async capture(dir, mode, preview, only = false, expected = []) {
    if (!MODES.includes(mode)) throw new Error('请选择图标排列方式');
    const l = {mode,only,affected:[],changed:0};
    if (preview?.available===false) {
      if (only) throw new Error(preview.reason);
      status(l,'unavailable',preview.reason+'，本批只处理文件，未保存图标位置',true);
      return l;
    }
    let view;
    try {
      view = await this.readUntil(dir,v=>{
        const current=currentMap(v);
        return expected.every(id=>current.has(id));
      });
      compatible(view,view);
      const present=currentMap(view);
      if (!expected.every(id=>present.has(id))) throw new Error('部分文件的图标尚未显示');
    } catch (e) {
      throw new Error('未能保存桌面图标位置，尚未移动文件。'+e.message+'，请重新预览');
    }
    l.before = view;
    status(l,'saved','已保存整理前的图标位置');
    return l;
  }

  project(plan, preview, mode, selectedIds, only) {
    if (!preview?.view) throw new Error(preview?.reason || '无法预览图标排列');
    const before = preview.view;
    const selected = new Set(only ? [] : selectedIds);
    const entries = plan.entries.filter(e=>e.dest && selected.has(e.id));
    const projected=projectFolders(before,entries.map(e=>{
      const rel = path.relative(plan.scope.scanDir,e.dest);
      const local = !path.isAbsolute(rel) && !rel.startsWith('..'+path.sep) && rel.includes(path.sep);
      return {fileId:iconId(e.file.path),folderId:local ? iconId(path.join(plan.scope.scanDir,rel.split(path.sep)[0])) : null};
    }));
    return diagram(before,projected,mode);
  }

  async readUntil(dir, ready) {
    let v;
    for (const ms of [0,130,230,390,600,850]) {
      if (ms) await this.wait(ms);
      v = await this.shell.read(dir);
      if (ready(v)) break;
    }
    return v;
  }

  async place(journal,batch) {
    const l=batch.layout;
    if (!l?.before || (!l.only && !batch.items.some(i=>i.status==='moved'))) return;
    if (l.mode==='keep') {
      status(l,'kept','已保存原坐标，未调整其余图标');
      await journal.save();
      return;
    }
    const gone = batch.items.filter(i=>i.status==='moved').map(i=>iconId(i.src));
    const created = topDirs(batch).map(iconId);
    const eligible = new Set([...l.before.icons.map(i=>i.id),...created]);
    const ready = v=>{
      const seen = currentMap(v);
      return gone.every(id=>!seen.has(id)) && created.every(id=>seen.has(id));
    };
    try {
      for (let attempt=0;attempt<2;attempt++) {
        const now=await this.readUntil(batch.scanDir,ready);
        if (!ready(now)) throw new Error('资源管理器尚未刷新文件列表');
        const moves=arrange(l.before,now,l.mode,eligible);
        if (moves.length) {
          // Persist the affected set before asking Explorer to reposition
          // anything. A crash can leave all, some, or none of these moved.
          l.affected = [...new Set([...l.affected,...moves.map(p=>p.id)])];
          status(l,'positioning','图标排列尚未核对，可恢复原样',true);
          await journal.save();
          try { await this.shell.position(now,moves); }
          catch (e) { if (e.stale && !attempt) continue; throw e; }
        }
        const final = moves.length ? await this.readUntil(batch.scanDir,v=>matches(v,moves)===moves.length) : now;
        compatible(l.before,final);
        const n = matches(final,moves);
        const initial = currentMap(l.before);
        l.changed = final.icons.filter(i=>l.affected.includes(i.id) && !samePoint(i,initial.get(i.id))).length;
        if (n!==moves.length) status(l,'incomplete','还有 '+(moves.length-n)+' 个图标未按预期排列，可恢复原样',true);
        else if (overlapCount(final)) status(l,'placed','仍有 '+overlapCount(final)+' 个图标与其他图标重叠。可先腾出网格空间，再整理图标。',true);
        else status(l,'placed',l.changed ? '已重新排列 '+l.changed+' 个图标，原坐标已保存' : '图标已紧凑排列，无需补位');
        break;
      }
    } catch (e) { status(l,'incomplete','图标排列未完成。'+e.message+'，原坐标已保存',true); }
    await journal.save();
  }

  async restore(journal,batch, newer) {
    const l=batch.layout;
    if (!l?.before || l.phase==='restored') return;
    try {
      if (newer) throw new Error('请先撤回较新的桌面排列，再重试本批图标恢复');
      status(l,'restoring','图标恢复还未核对，请重试',true);
      await journal.save();
      // Never reposition an unrelated namesake when a file undo was skipped.
      const returned=new Set(batch.items.filter(i=>i.status==='undone').map(i=>iconId(i.src)));
      const outstanding=new Set(batch.items.filter(i=>i.status==='moved').map(i=>iconId(i.src)));
      const ids = new Set([...l.affected,...returned].filter(id=>!outstanding.has(id)));
      const removed=[];
      for (const dir of topDirs(batch)) if (!await exists(dir)) removed.push(iconId(dir));
      const expected=l.before.icons.filter(i=>!outstanding.has(i.id));
      const ready=v=>{
        const seen=currentMap(v);
        return [...returned].every(id=>seen.has(id)) && removed.every(id=>!seen.has(id));
      };
      for (let attempt=0;attempt<2;attempt++) {
        const now=await this.readUntil(batch.scanDir,ready);
        const plan=restorePlan(l.before,now,ids);
        if (plan.moves.length) {
          try { await this.shell.position(now,plan.moves); }
          catch (e) { if (e.stale && !attempt) continue; throw e; }
        }
        const final=plan.moves.length ? await this.readUntil(batch.scanDir,v=>matches(v,plan.moves)===plan.moves.length) : now;
        compatible(l.before,final);
        const seen=currentMap(final);
        l.verified=matches(final,expected);
        const unverified=expected.filter(i=>ids.has(i.id) && !samePoint(i,seen.get(i.id))).length;
        const missing=expected.filter(i=>ids.has(i.id) && !seen.has(i.id)).length;
        const other=expected.length-l.verified-unverified;
        const details=['已核对 '+l.verified+' / '+l.before.icons.length+' 个原图标位置'];
        if (outstanding.size) details.push('部分文件尚未放回');
        if (plan.blocked.length) details.push(plan.blocked.length+' 个原位被占用');
        if (plan.blocked.length && overlapCount(l.before)) details.push('整理前存在重叠，未强行叠放');
        if (missing) details.push(missing+' 个图标已找不到');
        if (unverified>missing+plan.blocked.length) details.push('部分坐标未能恢复');
        if (other) details.push(other+' 个未参与排列的图标已变化，保持现状');
        const partial=!!(outstanding.size || unverified);
        status(l,partial?'partial':'restored',details.join('，'),partial || !!other);
        break;
      }
    } catch (e) { status(l,'partial','图标位置尚未恢复。'+e.message,true); }
    await journal.save();
  }
}

module.exports = { DesktopLayout, layoutSummary:summary };
