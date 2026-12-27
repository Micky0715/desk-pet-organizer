'use strict';
// Organize history and undo.
//
// Every move is written to disk *before* it happens (status "moving") and
// again after (status "moved"), so an interrupted run can be reconciled on the
// next start and the last batch can still be undone after a restart.

const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const { realFs, exists, uniquePath, ensureDir, moveExact, explainError } = require('./fsops');
const {verifyDirectory,directoryIdentity,samePath} = require('./locations');
const {proof,verify,needsDigest} = require('./file-proof');
const {reconcileItem} = require('./recovery');

function newId(prefix) {
  const d = new Date();
  const stamp = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}-${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}${String(d.getSeconds()).padStart(2, '0')}`;
  return `${prefix}_${stamp}_${Math.random().toString(36).slice(2, 6)}`;
}

function restoreCounts(batch) {
  return {
    restored:batch.items.filter(i=>i.status==='undone').length,
    skipped:batch.items.filter(i=>i.status==='moved'||i.review).length,
  };
}

class Journal {
  /**
   * @param {string} file  JSON file that stores the history
   * @param {object} [impl] file-system implementation (tests inject failures)
   */
  constructor(file, impl = realFs) {
    this.file = file;
    this.impl = impl;
    this.data = { version: 2, batches: [] };
    this._writing = Promise.resolve();
  }

  load() {
    try {
      this.data = JSON.parse(fs.readFileSync(this.file, 'utf8'));
      if (!Array.isArray(this.data?.batches) || this.data.batches.some(b=>!Array.isArray(b?.items))) throw new Error('invalid history');
    } catch (e) {
      if (e.code!=='ENOENT') this.loadError='整理记录无法读取，已保留原文件，请备份并检查记录';
      this.data = { version: 2, batches: [] };
    }
    return this;
  }

  /** Atomic write: temp file + rename. Serialized so writes never interleave. */
  save() {
    if (this.loadError) return Promise.reject(new Error(this.loadError));
    const json = JSON.stringify(this.data);
    this._writing = this._writing.catch(()=>{}).then(async () => {
      await fsp.mkdir(path.dirname(this.file), { recursive: true });
      const tmp = `${this.file}.tmp`;
      await fsp.writeFile(tmp, json, {encoding:'utf8',flush:true});
      await fsp.rename(tmp, this.file);
    });
    return this._writing;
  }

  saveSync() {
    if (this.loadError) throw new Error(this.loadError);
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    const tmp = `${this.file}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(this.data, null, 2), 'utf8');
    fs.renameSync(tmp, this.file);
  }

  batches() {
    return this.data.batches;
  }

  getBatch(id) {
    return this.data.batches.find((b) => b.id === id) || null;
  }

  latestUndoable() {
    return [...this.data.batches].reverse().find((b) => b.items.some((i) => i.status === 'moved') ||
      (b.layout?.before && (b.layout.only || b.restoreStarted) && b.layout.phase !== 'restored')) || null;
  }

  async startBatch(meta = {}) {
    const batch = {
      id: newId('b'), schema:2, sourceIdentity:meta.sourceIdentity,
      createdAt: new Date().toISOString(),
      scanDir: meta.scanDir || '',
      targetRoot: meta.targetRoot || '',
      label: meta.label || '整理桌面',
      createdDirs: [],
      ...(meta.planned ? {planned:meta.planned} : {}),
      ...(meta.layout ? { layout: meta.layout } : {}),
      ...(meta.topics ? {
        topics: meta.topics.map(({name,count,existing})=>({name,count,existing})),
        topicIdentities:Object.fromEntries(meta.topics.filter(t=>t.identity).map(t=>[t.target,t.identity])),
      } : {}),
      items: [],
      undo: null,
    };
    const previous=this.data.batches;
    this.data.batches=[...previous,batch];
    // Frequent use of one folder must not evict another folder's undo history.
    const related = this.data.batches.filter(b => b.scanDir === batch.scanDir);
    if (related.length > 50) {
      const expired = new Set(related.slice(0, -50).filter(b=>!b.items.some(i=>i.review || ['moving','restoring'].includes(i.status))));
      this.data.batches = this.data.batches.filter(b => !expired.has(b));
    }
    try { await this.save(); }
    catch (error) {
      this.data.batches=previous;
      throw error;
    }
    return batch;
  }

  /**
   * Moves one file into targetDir and records it in the batch.
   * @returns the journal item (status "moved" or "failed")
   */
  async move(batch, file, targetDir, info = {}) {
    const item = {
      id:newId('i'), name:file.name, src:file.path, dest:null, targetDir, status:'moving',
      decidedBy:info.decidedBy || 'rule', reason:info.reason || '', evidence:info.evidence || [],
      note:'',error:'',size:null,mtimeMs:null,at:new Date().toISOString(),
    };
    batch.items.push(item);
    let transferred = false;
    try {
      if (info.validate) await info.validate();
      item.dest = info.expectedDest || await uniquePath(targetDir,file.name);
      if (!samePath(path.dirname(item.dest),targetDir)) throw new Error('目标文件与已确认的目录不一致');
      if (path.basename(item.dest)!==file.name) item.note='目标已有同名文件，已改名为「'+path.basename(item.dest)+'」';
      item.sourceProof=await proof(file.path,needsDigest(file.name,file.size ?? 0,info.strict));
      item.intent={direction:'move',phase:'intent',from:item.sourceProof};
      // If the destination already exists, pin it in the durable intent.
      // There is no directory mutation to log. A replacement after this
      // write must fail validation, not become the new "expected" target.
      const existing=info.prepareDirectory?null:await directoryIdentity(targetDir);
      if (existing) item.targetIdentity=existing;
      await this.save();
      if (info.validate) await info.validate();
      if (!existing) {
        const created = info.prepareDirectory ? await info.prepareDirectory() : await ensureDir(targetDir,this.impl);
        for (const dir of created) {
          batch.createdDirs.push(dir);
          (batch.createdIdentities ||= {})[dir]=await directoryIdentity(dir);
        }
        item.targetIdentity=await directoryIdentity(targetDir);
        if (!item.targetIdentity) throw new Error('无法确认目标文件夹身份');
        await this.save();
      }
      const validate=async()=>{
        if (info.validate) await info.validate();
        await verifyDirectory(targetDir,item.targetIdentity);
      };
      await validate();
      const expected=await this.transfer(item,item.src,item.dest,validate);
      transferred=true;
      const st=await this.impl.stat(item.dest);
      item.archivedProof=await verify(item.dest,expected);
      if (await exists(item.src)) throw new Error('原位置已有文件');
      item.size=st.size;
      item.mtimeMs=st.mtimeMs;
      item.status='moved';
    } catch (err) {
      if (transferred || err.uncertain) await reconcileItem(item,false,explainError(err));
      else {
        item.status='failed';
        item.error=explainError(err);
      }
    }
    await this.save();
    return item;
  }

  transfer(item,src,dest,validate) {
    return moveExact(src,dest,this.impl,{
      from:item.intent.from, validate,
      checkpoint:async (phase,from,copy)=>{
        Object.assign(item.intent,{phase,from,copy});
        await this.save();
      },
    });
  }

  summarizeRecovery(batch) {
    if (batch.summary) {
      // The original archive count must survive a partial or complete undo.
      batch.summary.moved=batch.items.filter(i=>i.status==='undone'||i.review?.direction==='undo'||
        i.status==='moved'&&!i.review).length;
      batch.summary.failed=batch.items.filter(i=>i.status==='failed' || i.review).length;
    }
    if (batch.restoreStarted) {
      batch.undo={at:new Date().toISOString(),...restoreCounts(batch)};
    }
  }

  async recover() {
    let changed = 0;
    for (const b of this.data.batches) {
      const previous=changed;
      for (const it of b.items) {
        if (!['moving','restoring'].includes(it.status) && it.review?.kind!=='verify') continue;
        await reconcileItem(it,b.schema!==2 && !it.intent);
        changed++;
      }
      if (!b.summary && b.planned) {
        // A stopped batch is never silently resumed. A fresh preview is
        // required for anything that was not explicitly committed.
        b.summary={...b.planned,interrupted:true,created:b.createdDirs.length,
          elapsedMs:null,moved:0,failed:0,pending:0};
        if (changed===previous) changed++;
      } else if (b.schema===2 && Number.isInteger(b.summary?.moved) && !b.restoreStarted) {
        // A manual confirmation can persist its item just before a crash.
        const moved=b.items.filter(i=>i.status==='moved' && !i.review).length;
        if (moved!==b.summary.moved) {
          b.summary.pending=Math.max(0,(b.summary.pending||0)-Math.max(0,moved-b.summary.moved));
          if (changed===previous) changed++;
        }
      }
      // A process can exit between the final per-item save and the batch save.
      // Rebuild totals without replaying any already completed file operation.
      if (b.restoreStarted && changed===previous) {
        const totals=restoreCounts(b);
        if (b.undo?.restored!==totals.restored || b.undo?.skipped!==totals.skipped) changed++;
      }
      if (changed!==previous) {
        this.summarizeRecovery(b);
        if ((b.topics || b.schema===2 && b.restoreStarted) && !b.items.some(i=>i.review)) await this.removeEmptyFolders(b);
      }
    }
    if (changed) await this.save();
    return changed;
  }

  async recheck(batchId,itemId,confirmLegacy=false) {
    const b=this.getBatch(batchId);
    const it=b?.items.find(i=>i.id===itemId);
    if (!it?.review) throw new Error('没有待核对的记录');
    if (it.review.kind==='legacy') {
      if (!confirmLegacy) throw new Error('请先人工核对旧记录中的两个位置');
      await verify(it.dest,it.archivedProof,true);
      if (await exists(it.src)) throw new Error('原位置已有文件');
      it.note='已由用户核对旧版归档文件';
      it.checks=[it.review];
      delete it.review;
    } else await reconcileItem(it);
    this.summarizeRecovery(b);
    await this.save();
    return {resolved:!it.review, message:it.review?.message || it.error || '已重新核对记录'};
  }

  async removeEmptyFolders(batch, retire = false) {
    for (const d of [...(batch.createdDirs || [])].reverse()) {
      if (batch.items.some(it => it.targetDir === d && (it.review || ['moved','moving','restoring'].includes(it.status)))) continue;
      try {
        // A v1 path alone cannot distinguish the original folder from a
        // newly created, empty replacement with the same name.
        const identity=batch.createdIdentities?.[d];
        if (!identity || (await fsp.lstat(d)).isSymbolicLink()) continue;
        if (batch.sourceIdentity) await verifyDirectory(batch.scanDir,batch.sourceIdentity);
        await verifyDirectory(d,identity);
        // Never recurse. The user may have added their own files after filing.
        await this.impl.rmdir(d);
        // Failed-only groups removed before layout are not new desktop icons.
        if (retire) batch.createdDirs=batch.createdDirs.filter(dir=>dir!==d);
      } catch {
        /* nonempty, replaced, in use, or already gone */
      }
    }
  }

  /**
   * Undo every moved item of a batch, checking each one first.
   * Skips (with a reason) instead of overwriting or guessing.
   */
  async undo(batchId,onProgress=()=>{},options={}) {
    const batch=this.getBatch(batchId);
    if (!batch) throw new Error('找不到这批整理记录');
    batch.restoreStarted=true;
    await this.save();
    const results=[];
    let completed=0;
    const items=batch.items.filter(i=>i.status==='moved' && (!i.review || (!options.requireReview && i.review.kind==='legacy'))).reverse();
    for (const it of items) {
      const r={id:it.id,name:it.name,ok:false,reason:''};
      let transferred=false;
      try {
        const validate=async(copied=false)=>{
          if (batch.sourceIdentity) await verifyDirectory(batch.scanDir,batch.sourceIdentity);
          if (batch.topics) {
            const identity=batch.createdIdentities?.[it.targetDir] || batch.topicIdentities?.[it.targetDir];
            if (!identity || (await fsp.lstat(it.targetDir)).isSymbolicLink()) throw new Error('主题文件夹已改变，未恢复');
            await verifyDirectory(it.targetDir,identity);
          } else if (it.targetIdentity) await verifyDirectory(it.targetDir,it.targetIdentity);
          if (!copied && await exists(it.src)) throw new Error('原位置已有同名文件');
          if (!(await exists(path.dirname(it.src)))) throw new Error('原来的文件夹已不存在');
        };
        await validate();
        if (!(await exists(it.dest))) throw new Error('归档位置找不到该文件（可能已被移动或删除）');
        const st=await this.impl.stat(it.dest);
        if (!st.isFile() || (await fsp.lstat(it.dest)).isSymbolicLink()) throw new Error('归档文件已被替换，未恢复');
        if (it.archivedProof) await verify(it.dest,it.archivedProof,true);
        else if (it.size==null || st.size!==it.size || st.mtimeMs!==it.mtimeMs) throw new Error('文件在归档后被改动过，为保护改动未撤回');
        it.archivedProof ||= await proof(it.dest,true);
        it.intent={direction:'undo',phase:'intent',from:it.archivedProof};
        it.status='restoring';
        await this.save();
        await validate();
        const expected=await this.transfer(it,it.dest,it.src,validate);
        transferred=true;
        it.restoredProof=await verify(it.src,expected);
        if (await exists(it.dest)) throw new Error('归档位置仍有文件');
        it.status='undone';
        it.undoNote='';
        delete it.review;
        r.ok=true;
      } catch(err) {
        r.reason=explainError(err);
        if (transferred || err.uncertain) {
          await reconcileItem(it,false,r.reason);
          r.reason=it.error;
        } else it.status='moved';
        it.undoNote=r.reason;
        (it.undoFailures ||= []).push({at:new Date().toISOString(),reason:r.reason});
      }
      results.push(r);
      await this.save();
      if (r.ok) completed++;
      onProgress({phase:r.ok?'restored':'restoreFailed',completed,index:results.length,total:items.length,name:it.name,reason:r.reason},{batch,item:it});
    }
    if (items.length || !batch.undo) await this.removeEmptyFolders(batch);
    this.summarizeRecovery(batch);
    await this.save();
    return {batch,results};
  }
}

module.exports = { Journal, newId };
