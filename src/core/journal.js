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
const { verifyDirectory } = require('./locations');

function newId(prefix) {
  const d = new Date();
  const stamp = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}-${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}${String(d.getSeconds()).padStart(2, '0')}`;
  return `${prefix}_${stamp}_${Math.random().toString(36).slice(2, 6)}`;
}

class Journal {
  /**
   * @param {string} file  JSON file that stores the history
   * @param {object} [impl] file-system implementation (tests inject failures)
   */
  constructor(file, impl = realFs) {
    this.file = file;
    this.impl = impl;
    this.data = { version: 1, batches: [] };
    this._writing = Promise.resolve();
  }

  load() {
    try {
      this.data = JSON.parse(fs.readFileSync(this.file, 'utf8'));
      if (!Array.isArray(this.data.batches)) this.data.batches = [];
    } catch {
      this.data = { version: 1, batches: [] };
    }
    return this;
  }

  /** Atomic write: temp file + rename. Serialized so writes never interleave. */
  save() {
    const json = JSON.stringify(this.data, null, 2);
    this._writing = this._writing.then(async () => {
      await fsp.mkdir(path.dirname(this.file), { recursive: true });
      const tmp = `${this.file}.tmp`;
      await fsp.writeFile(tmp, json, 'utf8');
      await fsp.rename(tmp, this.file);
    });
    return this._writing;
  }

  saveSync() {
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
      id: newId('b'),
      createdAt: new Date().toISOString(),
      scanDir: meta.scanDir || '',
      targetRoot: meta.targetRoot || '',
      label: meta.label || '整理桌面',
      createdDirs: [],
      ...(meta.layout ? { layout: meta.layout } : {}),
      ...(meta.topics ? {
        topics: meta.topics.map(({name,count,existing})=>({name,count,existing})),
        sourceIdentity:meta.sourceIdentity,
        topicIdentities:Object.fromEntries(meta.topics.filter(t=>t.identity).map(t=>[t.target,t.identity])),
      } : {}),
      items: [],
      undo: null,
    };
    this.data.batches.push(batch);
    // Frequent use of one folder must not evict another folder's undo history.
    const related = this.data.batches.filter(b => b.scanDir === batch.scanDir);
    if (related.length > 50) {
      const expired = new Set(related.slice(0, -50));
      this.data.batches = this.data.batches.filter(b => !expired.has(b));
    }
    await this.save();
    return batch;
  }

  /**
   * Moves one file into targetDir and records it in the batch.
   * @returns the journal item (status "moved" or "failed")
   */
  async move(batch, file, targetDir, info = {}) {
    const item = {
      id: newId('i'),
      name: file.name,
      src: file.path,
      dest: null,
      targetDir,
      status: 'moving',
      decidedBy: info.decidedBy || 'rule',
      reason: info.reason || '',
      evidence: info.evidence || [],
      note: '',
      error: '',
      size: null,
      mtimeMs: null,
      at: new Date().toISOString(),
    };
    batch.items.push(item);
    try {
      if (info.validate) await info.validate();
      const created = info.prepareDirectory ? await info.prepareDirectory() : await ensureDir(targetDir, this.impl);
      batch.createdDirs.push(...created);
      const dest = info.expectedDest || await uniquePath(targetDir, file.name);
      item.dest = dest;
      if (path.basename(dest) !== file.name) item.note = `目标已有同名文件，已改名为「${path.basename(dest)}」`;
      await this.save(); // write-ahead
      if (info.validate) await info.validate();
      await moveExact(file.path, dest, this.impl);
      const st = await this.impl.stat(dest);
      item.size = st.size;
      item.mtimeMs = st.mtimeMs;
      item.status = 'moved';
    } catch (err) {
      item.status = 'failed';
      item.error = explainError(err);
    }
    await this.save();
    return item;
  }

  /** Reconcile items left in "moving" by a crash or forced quit. */
  async recover() {
    let changed = 0;
    for (const b of this.data.batches) {
      const previous=changed;
      for (const it of b.items) {
        if (it.status === 'restoring') {
          changed++;
          const source = await exists(it.src);
          const dest = await exists(it.dest);
          if (source && !dest) {
            const st = await this.impl.stat(it.src);
            it.status = st.size === it.size && st.mtimeMs === it.mtimeMs ? 'undone' : 'failed';
            if (it.status === 'failed') it.error = '恢复中断，原位置文件已变化，请检查';
          } else {
            it.status = 'moved';
            it.undoNote = '恢复中断，请检查后重试';
          }
          continue;
        }
        if (it.status !== 'moving') continue;
        changed++;
        const destThere = it.dest && (await exists(it.dest));
        const srcThere = await exists(it.src);
        if (destThere && !srcThere) {
          const st = await this.impl.stat(it.dest);
          it.status = 'moved';
          it.size = st.size;
          it.mtimeMs = st.mtimeMs;
          it.note = [it.note, '上次执行中断，重启后确认已移动'].filter(Boolean).join('；');
        } else if (srcThere) {
          it.status = 'failed';
          it.error = '执行中断，文件仍在原处';
        } else {
          it.status = 'failed';
          it.error = '执行中断，未能确认文件位置';
        }
      }
      if (changed!==previous && b.topics) await this.removeEmptyFolders(b);
    }
    if (changed) await this.save();
    return changed;
  }

  async removeEmptyFolders(batch, retire = false) {
    for (const d of [...batch.createdDirs].reverse()) {
      if (batch.items.some(it => it.targetDir === d && ['moved','moving','restoring'].includes(it.status))) continue;
      try {
        if (batch.topics) {
          const identity=batch.createdIdentities?.[d];
          if (!identity || (await fsp.lstat(d)).isSymbolicLink()) continue;
          await verifyDirectory(batch.scanDir,batch.sourceIdentity);
          await verifyDirectory(d,identity);
        }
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
  async undo(batchId) {
    const batch = this.getBatch(batchId);
    if (!batch) throw new Error('找不到这批整理记录');
    batch.restoreStarted = true;
    await this.save();
    const results = [];
    const items = batch.items.filter((i) => i.status === 'moved').reverse();
    for (const it of items) {
      const r = { id: it.id, name: it.name, ok: false, reason: '' };
      try {
        if (batch.topics) {
          await verifyDirectory(batch.scanDir,batch.sourceIdentity);
          const identity=batch.createdIdentities?.[it.targetDir] || batch.topicIdentities?.[it.targetDir];
          if (!identity || (await fsp.lstat(it.targetDir)).isSymbolicLink()) throw new Error('主题文件夹已改变，未恢复');
          await verifyDirectory(it.targetDir,identity);
        }
        if (!(await exists(it.dest))) {
          r.reason = '归档位置找不到该文件（可能已被移动或删除）';
        } else {
          const st = await this.impl.stat(it.dest);
          if (!st.isFile() || (await fsp.lstat(it.dest)).isSymbolicLink()) {
            r.reason = '归档文件已被替换，未恢复';
          } else if (it.size !== null && (st.size !== it.size || st.mtimeMs !== it.mtimeMs)) {
            r.reason = '文件在归档后被改动过，为保护改动未撤回';
          } else if (await exists(it.src)) {
            r.reason = '原位置已有同名文件';
          } else if (!(await exists(path.dirname(it.src)))) {
            r.reason = '原来的文件夹已不存在';
          } else {
            it.status = 'restoring';
            await this.save();
            await moveExact(it.dest, it.src, this.impl);
            r.ok = true;
          }
        }
      } catch (err) {
        r.reason = explainError(err);
      }
      if (r.ok) {
        it.status = 'undone';
        it.undoNote = '';
      } else {
        it.status = 'moved';
        it.undoNote = r.reason;
      }
      results.push(r);
      await this.save();
    }
    // Remove folders this batch created, if they ended up empty (deepest first).
    if (items.length || !batch.undo) await this.removeEmptyFolders(batch);
    batch.undo = {
      at: new Date().toISOString(),
      restored: results.filter((r) => r.ok).length,
      skipped: results.filter((r) => !r.ok).length,
    };
    await this.save();
    return { batch, results };
  }
}

module.exports = { Journal, newId };
