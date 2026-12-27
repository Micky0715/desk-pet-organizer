'use strict';

const path = require('node:path');
const { setTimeout: wait } = require('node:timers/promises');
const { exists } = require('../core/fsops');
const { samePath } = require('../core/locations');
const { MODES,iconId,compatible,arrange,diagram,projectFolders,samePoint,overlapCount } = require('../core/layout');

const {sameView,rulesFor,compareLayout,describe}=require('./desktop-replay');

function layoutComplete(l) {
  return !!l?.before && l.phase==='restored' && !l.warning && l.verified===l.before.icons.length;
}

function topDirs(batch) {
  return (batch.createdDirs||[]).filter(dir=>samePath(path.dirname(dir),batch.scanDir));
}
function status(layout, phase, text, warning = false) {
  Object.assign(layout,{phase,text,warning});
}
function summary(batch) {
  const l = batch?.layout;
  if (!l) return null;
  const incomplete=l.before && l.phase==='restored' && !layoutComplete(l);
  const phase=incomplete?'partial':l.phase;
  const started=batch.restoreStarted || !!batch.undo;
  const interrupted=started && l.before && !['restored','partial','restoring'].includes(phase);
  return {mode:l.mode, only:!!l.only, saved:!!l.before,overlap:l.before?overlapCount(l.before):0,
    text:interrupted?'上次恢复未完成，请重试图标恢复':incomplete?
      '上次只核对了 '+(l.verified??0)+' / '+l.before.icons.length+' 个原图标位置，可重试':l.text,
    warning:!!(l.warning || interrupted || incomplete),phase,changed:l.changed||0,verified:l.verified,
    total:l.before?.icons.length, retry:!!(started && l.before && !layoutComplete(l)),
    recheck:!!(started && layoutComplete(l)),undoable:!!(l.before && l.only && !layoutComplete(l))};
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
      },{identify:true});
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

  async readUntil(dir, ready, options) {
    let v;
    for (const ms of [0,130,230,390,600,850]) {
      if (ms) await this.wait(ms);
      v = await this.shell.read(dir,options);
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

  async inspectRestore(batch) {
    const v=await this.shell.read(batch.scanDir,{identify:true});
    return compareLayout(rulesFor(batch,true),v).audit;
  }

  // A single GetItemPosition result is not a settled desktop. New files,
  // folder removals and delayed snap-to-grid can each trigger another layout.
  async settled(batch,ready,previous) {
    let last,view,stable=false,listed=false;
    // After an interrupted restore, Explorer can finish listing icons on
    // the last back-off read. Give that new list one independent read to
    // settle. Bound continual churn to seven reads and never write on a
    // changing list. The usual three-read path stays under half a second.
    for (const [n,ms] of [0,140,260,460,760,1100,720].entries()) {
      if (ms) await this.wait(ms);
      view=await this.shell.read(batch.scanDir,{identify:true});
      compatible(batch.layout.before,view);
      stable=sameView(last,view);
      listed=ready(view);
      // Let a position request reach Explorer before treating it as ignored.
      if (stable && listed && n>=2 && (!previous || !sameView(previous,view) || n>=3)) break;
      last=view;
    }
    return {view,stable,listed};
  }

  async restore(journal,batch,newer,{snapshot=false,again=false,fresh=[]}={}) {
    const l=batch.layout;
    if (!l?.before || (layoutComplete(l) && !again)) return;
    if (newer && layoutComplete(l)) throw new Error('请先撤回较新的桌面排列');
    try {
      delete l.verified;
      delete l.audit;
      l.restoreScope=snapshot?'snapshot':'affected';
      if (newer) throw new Error('请先撤回较新的桌面排列，再重试本批图标恢复');
      status(l,'restoring','图标恢复还未核对，请重试',true);
      await journal.save();

      const rules=rulesFor(batch,snapshot);
      const removed=[];
      for (const dir of topDirs(batch)) if (!await exists(dir)) removed.push(iconId(dir));
      const ready=v=>{
        const seen=currentMap(v);
        return fresh.every(id=>seen.has(id)) && removed.every(id=>!seen.has(id));
      };
      let state=await this.settled(batch,ready);
      let check=compareLayout(rules,state.view);
      let allowShared=overlapCount(l.before)>0;
      // Re-plan on every pass. Never replay an old move list or old Shell token.
      // A successful call may have applied just a prefix, or none of its targets.
      for (let pass=0;pass<3 && state.stable && state.listed;pass++) {
        const moves=check.plan.moves;
        if (!moves.length) break;
        const previous=state.view;
        let stale=false, rejected=false;
        try { await this.shell.position(previous,moves,{permutation:check.plan.permutation}); }
        catch (e) {
          if (pass===2 || (!e.stale && !(allowShared && e.positionRejected))) throw e;
          stale=!!e.stale;
          rejected=!stale;
        }
        state=await this.settled(batch,ready,stale?null:previous);
        // Some views refuse an entire request containing shared targets. Try
        // the distinct positions independently, retaining a partial result.
        const unchanged=!stale && sameView(previous,state.view);
        const fallback=allowShared && (rejected || unchanged);
        if (fallback) allowShared=false;
        check=compareLayout(rules,state.view,{allowShared});
        if (!fallback && pass>0 && unchanged) break;
      }
      const {audit}=check;
      l.audit=audit;
      l.verified=audit.verified;
      const done=state.stable && state.listed && !rules.pending.size && audit.verified===audit.total;
      status(l,done?'restored':'partial',describe(audit,l.before,state.stable,state.listed),!done);
    } catch (e) { status(l,'partial','图标位置尚未恢复。'+e.message,true); }
    await journal.save();
  }
}

module.exports = { DesktopLayout, layoutComplete, layoutSummary:summary };
