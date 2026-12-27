'use strict';

const path = require('path');
const { scanDesktop } = require('./scanner');
const { decide, normalizeRule, categoryOf } = require('./rules');
const { newId } = require('./journal');
const { uniquePath, exists } = require('./fsops');
const { suggestTopics } = require('./topics');
const {decision:preferenceDecision}=require('./preferences');
const { verifyTopicTarget, prepareTopicDirectory } = require('./topic-moves');
const { contains, samePath, sourceDirectory, physicalDirectory, directoryIdentity,
  verifyDirectory, destination, verifyFile, targetAnchor, verifyAnchor } = require('./locations');

async function route(file, workspace, extractor) {
  const d = await decide(file, workspace.rules, workspace.targetRoot, extractor);
  if (d.code==='no-match') {
    const preference=preferenceDecision(workspace.preferences,file);
    if (preference) return preference;
  }
  // This optional type rule has strictly lower priority than explicit rules.
  // Ambiguous matches and unreadable documents always stay pending.
  if (workspace.byType && d.code === 'no-match') {
    const type = categoryOf(file.ext);
    if (type !== '其他') return {
      action: 'move', code: 'type', target: path.join(workspace.targetRoot, type),
      reason: '按类型归入' + type, evidence: [{source:'类型', text:file.ext}], candidates: [],
    };
  }
  return d;
}

// Preview is read-only. Only the main process holds paths, identities, resolved
// destinations and the decisions that a subsequent submission can execute.
async function preparePlan({ workspace, extractor, onProgress = () => {}, shouldStop = () => false, topics = false }) {
  if (topics) workspace={...workspace,targetRoot:workspace.scanDir};
  const sourcePath = await sourceDirectory(workspace.scanDir, workspace.protectedRoots);
  const outputPath = await physicalDirectory(workspace.targetRoot);
  const scope = { ...workspace, sourcePath, outputPath,
    sourceIdentity: await directoryIdentity(sourcePath), outputIdentity: await directoryIdentity(outputPath) };
  const { scanDir, targetRoot } = scope;
  onProgress({ phase: 'scan', text: '正在检查文件夹…' });
  const { files:scanned, skipped } = await scanDesktop(scanDir, { checkAttributes: workspace.checkAttributes });
  const files=scanned.filter(file=>{
    if (!workspace.reviewPaths?.some(p=>samePath(p,file.path))) return true;
    skipped.push({...file,reason:'上次操作待核对，请先查看整理记录'});
    return false;
  });
  if (topics) {
    const {suggestions,reasons,decisions}=await suggestTopics(files,{extractor,onProgress,shouldStop,
      dictionary:workspace.dictionary,preferences:workspace.preferences,rules:workspace.rules});
    return {id:newId('preview'),scope,suggestions,skipped,total:files.length,
      entries:files.map((file,id)=>({id,file,decision:{action:'topic',reason:reasons[id],quality:decisions[id].quality,
        conflict:decisions[id].conflict,suggested:decisions[id].selected}}))};
  }
  const entries = [];
  const reserved = new Set();
  const resolved = new Map();
  for (const [index, file] of files.entries()) {
    if (shouldStop()) throw new Error('预览已取消');
    onProgress({ phase: 'read', index: index + 1, total: files.length, name: file.name,
      text: '正在预览 ' + (index + 1) + ' / ' + files.length });
    const decision = await route(file, scope, extractor);
    const entry = { id: index, file, decision };
    if (decision.action === 'move') {
      try {
        const dir = decision.target;
        if (!resolved.has(dir)) {
          const physicalTarget = await destination(scope, dir);
          resolved.set(dir, { physicalTarget, anchor:await targetAnchor(dir), targetIdentity: await directoryIdentity(physicalTarget) });
        }
        Object.assign(entry, resolved.get(dir));
        entry.dest = await uniquePath(dir, file.name, reserved);
        entry.external = !contains(targetRoot, dir);
        reserved.add(entry.dest.toLowerCase());
      } catch (err) {
        skipped.push({ name: file.name, path: file.path, reason: '目标不可用：' + err.message });
        continue;
      }
    }
    entries.push(entry);
  }
  return { id: newId('preview'), scope, entries, skipped, total: files.length };
}

function describePlan(plan) {
  const rows = plan.entries.map(({ id, file, decision, dest, external }) => ({
    id, name: file.name, size: file.size, action: decision.action,
    quality:decision.quality,conflict:decision.conflict,code:decision.code,
    reason: decision.reason, dest, external, renamed: !!dest && file.name !== path.basename(dest),
  }));
  return {
    id: plan.id, scanDir: plan.scope.scanDir, targetRoot: plan.scope.targetRoot,
    ...(plan.suggestions ? {suggestions:plan.suggestions} : {}),
    rows, skipped: plan.skipped.map(({name,reason}) => ({name,reason})),
  };
}

// Replace only the selected destinations and mint a fresh preview. No folder
// is created during this step. All original source identities stay pinned.
async function retargetPlan(plan,ids,target) {
  if (!plan || plan.suggestions || !Array.isArray(ids) || !ids.length ||
      typeof target!=='string' || !path.isAbsolute(target)) throw Error('请在集中归档预览中勾选文件并选择目录');
  const selected=new Set(ids);
  if (selected.size!==ids.length || plan.entries.filter(e=>selected.has(e.id)).length!==ids.length) throw Error('所选文件已变化，请刷新');
  const {scope}=plan;
  const physicalTarget=await destination(scope,target);
  const targetIdentity=await directoryIdentity(physicalTarget);
  const anchor=await targetAnchor(target);
  const reserved=new Set(plan.entries.filter(e=>e.dest && !selected.has(e.id)).map(e=>e.dest.toLowerCase()));
  const entries=[];
  for (const entry of plan.entries) {
    if (!selected.has(entry.id)) {entries.push(entry);continue;}
    const {file,id}=entry;
    await verifyFile(file,scope.scanDir);
    const dest=await uniquePath(target,file.name,reserved);
    reserved.add(dest.toLowerCase());
    const decision={action:'move',code:'manual',target,reason:'本次手动指定',evidence:[],candidates:[]};
    entries.push({file,id,decision,dest,external:!contains(scope.targetRoot,target),physicalTarget,targetIdentity,anchor});
  }
  return {...plan,id:newId('preview'),entries};
}

function toPending(file, batchId, decision) {
  return {
    ...file, id: newId('p'), batchId, code: decision.code, reason: decision.reason,
    evidence: decision.evidence || [], candidates: decision.candidates || [],
  };
}

async function applyPlan({ plan, selectedIds, journal, label, layout, onProgress = () => {} }) {
  const { scope, entries, skipped } = plan;
  const { scanDir, targetRoot } = scope;
  const allowed = new Set(entries.filter(e => e.dest).map(e => e.id));
  if (plan.suggestions && !plan.topics) throw new Error('请先确认主题文件夹');
  const selected = new Set(selectedIds);
  if (!Array.isArray(selectedIds) || selected.size !== selectedIds.length || selectedIds.some(id => !allowed.has(id))) {
    throw new Error('勾选项与预览不一致，请重新预览');
  }
  if (!samePath(scope.sourcePath, await sourceDirectory(scanDir, scope.protectedRoots)) ||
      !samePath(scope.outputPath, await physicalDirectory(targetRoot))) {
    throw new Error('整理位置或归档位置已变化，请重新预览');
  }
  await verifyDirectory(scanDir, scope.sourceIdentity);
  await verifyDirectory(targetRoot, scope.outputIdentity);
  for (const t of plan.topics || []) await verifyTopicTarget(scope,t);
  const planned={scanned:plan.topics ? plan.total : entries.length,skipped:skipped.length,
    excluded:(plan.topics ? plan.total : allowed.size)-selected.size};
  const batch = await journal.startBatch({ scanDir, targetRoot, label: label || '整理桌面', layout,
    topics:plan.topics, sourceIdentity:scope.sourceIdentity, planned });
  const started=Date.now();
  const pending = [], moved = [], failed = [];
  let index = 0;
  for (const { id, file, decision: d, dest, physicalTarget, targetIdentity, topic, anchor } of entries) {
    if (d.action === 'ask') {
      pending.push(toPending(file, batch.id, d));
      continue;
    }
    if (!selected.has(id)) continue;
    index++;
    onProgress({ phase: 'move', index, total: selected.size, name: file.name,
      text: '正在归档 ' + index + ' / ' + selected.size },{batch,item:{...file,targetDir:d.target}});
    const item = await journal.move(batch, file, d.target, {
      strict:!!scope.strictVerification, decidedBy: topic || d.code==='manual' ? 'user' : d.code==='preference' ? 'preference' : 'rule', reason: d.reason, evidence: d.evidence, expectedDest: dest,
      prepareDirectory: topic ? ()=>prepareTopicDirectory(scope,topic,batch) : null,
      validate: async () => {
        await verifyFile(file, scanDir);
        if (topic) return verifyTopicTarget(scope,topic);
        await verifyAnchor(anchor,batch.createdIdentities);
        await verifyDirectory(physicalTarget, targetIdentity);
        if (!samePath(physicalTarget, await destination(scope, d.target))) {
          throw new Error('归档位置已变化，请重新预览');
        }
      },
    });
    onProgress({phase:item.status==='moved'?'moved':'moveFailed',name:file.name,index,total:selected.size,
      completed:moved.length+(item.status==='moved'?1:0),error:item.error},{batch,item});
    if (item.status === 'moved') moved.push(item);
    else {
      failed.push(item);
      if (topic || item.review) continue; // Re-preview rather than retry an unverified directory.
      pending.push(toPending(file, batch.id, {
        ...d, code: 'move-failed', reason: item.error,
        candidates: [{ target: d.target, label: path.relative(targetRoot, d.target) || d.target, reason: d.reason }],
      }));
    }
  }
  if (plan.topics && failed.length) await journal.removeEmptyFolders(batch,true);
  batch.summary = { ...planned,elapsedMs:Date.now()-started,created:batch.createdDirs.length,
    moved:moved.length,pending:pending.length,failed:failed.length };
  await journal.save();
  onProgress({ phase: 'done', ...batch.summary });
  return { batch, moved, failed, pending, skipped, files: entries.map(e => e.file) };
}

// Used by the self-contained sample and headless tests.
async function organize(options) {
  const plan = await preparePlan(options);
  return applyPlan({ ...options, plan, selectedIds: plan.entries.filter(e => e.dest).map(e => e.id) });
}

async function confirmPending({ workspace, journal, item, targetDir, saveRule }) {
  const started=Date.now();
  const batch = journal.getBatch(item.batchId);
  if (!batch || batch.undo || batch.restoreStarted) return {ok:false, error:'这批整理已经撤回或已过期，请重新扫描'};
  if (!samePath(workspace.scanDir, batch.scanDir)) return {ok:false, error:'请切换到文件所在的整理位置'};
  if (!(await exists(item.path))) return { ok: false, error: '文件已不在原处' };
  const initialTarget=await destination(workspace,targetDir);
  const anchor=await targetAnchor(targetDir);
  const validate = async () => {
    await verifyDirectory(workspace.scanDir,batch.sourceIdentity);
    await verifyAnchor(anchor,batch.createdIdentities);
    await verifyFile(item, workspace.scanDir);
    if (!samePath(initialTarget,await destination(workspace, targetDir))) throw new Error('归档位置已变化');
  };
  try { await validate(); } catch (err) { return { ok: false, error: err.message }; }
  const moved = await journal.move(batch, item, targetDir, {
    strict:!!workspace.strictVerification, decidedBy: 'user', reason: '由你确认', evidence: item.evidence, validate,
  });
  if (moved.status !== 'moved') return { ok: false, error: moved.error, item: moved };
  if (batch.summary) {
    batch.summary.moved += 1;
    batch.summary.created=batch.createdDirs.length;
    if (Number.isFinite(batch.summary.elapsedMs)) batch.summary.elapsedMs+=Date.now()-started;
    batch.summary.pending = Math.max(0, batch.summary.pending - 1);
    await journal.save();
  }
  let rule = null;
  if (saveRule?.keyword?.trim()) {
    const rel = path.relative(workspace.targetRoot, targetDir);
    const inside = contains(workspace.targetRoot, targetDir);
    rule = normalizeRule({
      name: saveRule.name || saveRule.keyword.trim() + ' → ' + (inside ? rel || '.' : path.basename(targetDir)),
      enabled: true, keywords: [saveRule.keyword.trim()], fields: saveRule.fields || ['name', 'content'],
      exts: saveRule.exts || [], target: inside ? rel || '.' : targetDir,
    });
  }
  return { ok: true, item: moved, batchId: batch.id, rule };
}

module.exports = { preparePlan, describePlan, retargetPlan, applyPlan, organize, confirmPending };
