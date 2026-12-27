'use strict';

const {compatible,restorePlan,samePoint,iconId,overlapCount}=require('../core/layout');
const {iconStamp}=require('./desktop-shell');

const keyed=view=>new Map(view.icons.map(icon=>[icon.id,icon]));

// Explorer may first report the intended position and then finish assigning
// slots for the returned items. Compare complete views, independent of order.
function sameView(a,b) {
  if (!a || a.icons.length!==b.icons.length) return false;
  const seen=keyed(a);
  return b.icons.every(p=>{
    const q=seen.get(p.id);
    return samePoint(p,q) && p.kind===q.kind && p.stamp===q.stamp;
  });
}

function rulesFor(batch,snapshot) {
  const layout=batch.layout;
  const selected=new Set(snapshot?layout.before.icons.map(p=>p.id):layout.affected);
  const pending=new Set(), returned=new Map();
  for (const item of batch.items) {
    const id=iconId(item.src);
    if (item.status==='undone') {
      selected.add(id);
      returned.set(id,item.restoredProof);
    } else if (item.status==='moved' || item.review || ['moving','restoring'].includes(item.status)) {
      pending.add(id);
    }
  }
  return {before:layout.before,selected,pending,returned,snapshot};
}

// Old journals have parsing-name hashes only. For new snapshots require the
// physical file ID too. A verified cross-volume undo can have a new file ID.
function sameObject(old,current,rules) {
  if (old.kind!==current.kind) return false;
  const proof=rules.returned.get(old.id);
  if (proof?.id && current.stamp!==undefined) return iconStamp(proof.id)===current.stamp;
  if (old.stamp===undefined) return true;
  return !!old.stamp && old.stamp===current.stamp;
}

function compareLayout(rules,now,{allowShared=true}={}) {
  const {before,selected,pending,snapshot}=rules;
  compatible(before,now);
  const seen=keyed(now), ids=new Set();
  let verified=0, missing=0, protectedCount=0, outside=0, extra=now.icons.length, outstanding=0;
  for (const old of before.icons) {
    const current=seen.get(old.id);
    if (current) extra--;
    if (pending.has(old.id)) {outstanding++;continue;}
    if (!current) {missing++;continue;}
    if (!sameObject(old,current,rules)) {protectedCount++;continue;}
    if (selected.has(old.id)) ids.add(old.id);
    if (samePoint(old,current)) verified++;
    else if (!selected.has(old.id)) outside++;
  }
  // The older fast path permutes a fully occupied grid. Equal counts do
  // not establish that the fixed co-owner is still the same file.
  const plan=restorePlan(before,now,ids,{snapshot,
    allowOverflow:!protectedCount && !pending.size,
    allowShared:allowShared && (snapshot || (!protectedCount && !pending.size))});
  const total=before.icons.length;
  const audit={total,verified,missing,protectedCount,extra,outstanding,outside,
    different:total-verified-missing-protectedCount-outstanding,blocked:plan.blocked.length};
  return {audit,plan,ids};
}

function describe(a,before,stable,ready) {
  const details=['已核对 '+a.verified+' / '+a.total+' 个原图标位置'];
  if (a.outstanding) details.push(a.outstanding+' 个文件尚未放回');
  if (a.protectedCount) details.push(a.protectedCount+' 个图标的身份已变化或无法核实，已保留');
  if (a.missing) details.push(a.missing+' 个原图标未找到');
  if (a.blocked) details.push(a.blocked+' 个原位被占用');
  if (a.blocked && overlapCount(before)) details.push('整理前存在重叠');
  if (a.outside) details.push(a.outside+' 个其他图标位置已变化，可选择恢复完整布局');
  const rejected=a.different-a.outside-a.blocked;
  if (rejected>0) details.push(rejected+' 个坐标未能恢复');
  if (a.extra) details.push('保留 '+a.extra+' 个新增图标');
  if (!ready) details.push('资源管理器尚未刷新文件列表');
  else if (!stable) details.push('桌面仍在变化，请稍后重试');
  return details.join('，');
}

module.exports={sameView,rulesFor,compareLayout,describe};
