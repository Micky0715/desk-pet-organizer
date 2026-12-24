'use strict';

const path = require('node:path');
const fs = require('node:fs/promises');
const { folderName } = require('./topics');
const { uniquePath } = require('./fsops');
const { attributeExclusion } = require('./windows');
const { directoryIdentity, verifyDirectory, destination, samePath, verifyFile } = require('./locations');
const { newId } = require('./journal');

// Only IDs in a live preview and single-component names are accepted. Absolute
// paths and addresses of the source and destination never come from the UI.
function selectTopics(plan, topics) {
  if (!plan.suggestions || !Array.isArray(topics)) throw new Error('请先预览主题');
  const selected = new Set(), names = new Set();
  const entries = new Map(plan.entries.map(e=>[e.id,e]));
  const result = [];
  for (const group of topics) {
    const name=folderName(group?.name);
    const key=name.toLowerCase();
    if (names.has(key)) throw new Error('同一文件夹不能重复指定，请合并或修改「'+name+'」');
    names.add(key);
    if (!Array.isArray(group.ids) || !group.ids.length) throw new Error('请勾选主题中的文件');
    const target=path.join(plan.scope.scanDir,name);
    const items=group.ids.map(id=>{
      const entry=entries.get(id);
      if (!entry || selected.has(id)) throw new Error('文件不在预览中或重复选择，请重新核对');
      selected.add(id);
      return {...entry,dest:path.join(target,entry.file.name)};
    });
    result.push({name,target,items});
  }
  return result;
}

async function inspectTarget(scope, target) {
  const physical=await destination(scope,target);
  // Refuse even an in-scope junction. A confirmed theme is exactly one direct
  // directory, never an alias for another location.
  if (!samePath(path.dirname(physical),scope.sourcePath) ||
      path.basename(physical).toLowerCase()!==path.basename(target).toLowerCase()) {
    throw new Error('主题目录必须是整理位置中的普通文件夹');
  }
  let st;
  try { st=await fs.lstat(target); } catch(e) { if(e.code!=='ENOENT') throw e; }
  if (st) {
    if (!st.isDirectory() || st.isSymbolicLink()) throw new Error('主题名称与现有文件或链接冲突');
    const excluded=await attributeExclusion(target);
    if (excluded && excluded!=='文件夹保持整体') throw new Error('不能把隐藏或系统目录用作主题');
  }
  return {physical,identity:st ? await directoryIdentity(target) : null};
}

// Build an immutable confirmation list, resolving name collisions before
// asking for consent. No directories are created by this step.
async function prepareTopicMoves(plan, groups) {
  const chosen=selectTopics(plan,groups);
  if (!chosen.length) throw new Error('请先勾选要归档的主题或文件');
  const {scope}=plan;
  await verifyDirectory(scope.scanDir,scope.sourceIdentity);
  const entries=[], topics=[], reserved=new Set();
  for (const {name,target,items} of chosen) {
    const info=await inspectTarget(scope,target);
    const topic={name,target,existing:!!info.identity,identity:info.identity,physical:info.physical,count:items.length};
    topics.push(topic);
    for (const {id,file,decision} of items) {
      await verifyFile(file,scope.scanDir);
      const dest=await uniquePath(target,file.name,reserved);
      reserved.add(dest.toLowerCase());
      const proposed=plan.suggestions.some(g=>g.ids.includes(id) && g.name.toLowerCase()===name.toLowerCase());
      entries.push({id,file,dest,topic,physicalTarget:info.physical,targetIdentity:info.identity,
        decision:{action:'move',code:'topic',target,reason:'已确认主题「'+name+'」',
          evidence:proposed?[{source:'主题建议',text:decision.reason}]:[],candidates:[]}});
    }
  }
  return {...plan,entries,topics,confirmationId:newId('topics')};
}

async function verifyTopicTarget(scope,topic) {
  const current=await inspectTarget(scope,topic.target);
  if (topic.identity!==current.identity || !samePath(topic.physical,current.physical)) {
    throw new Error('「'+topic.name+'」的状态已改变，请重新确认目录');
  }
}

async function prepareTopicDirectory(scope,topic,batch) {
  await verifyTopicTarget(scope,topic);
  if (topic.identity) return [];
  // No recursive mkdir: a directory appearing between confirmation and here
  // must yield EEXIST instead of silently merging into an unapproved folder.
  await fs.mkdir(topic.target);
  const created=await inspectTarget(scope,topic.target);
  if (!created.identity) throw new Error('新建的主题目录已变化');
  topic.identity=created.identity;
  (batch.createdIdentities ||= {})[topic.target]=created.identity;
  return [topic.target];
}

module.exports={selectTopics,prepareTopicMoves,verifyTopicTarget,prepareTopicDirectory};
