'use strict';
// Low-level file operations used by the organizer and the undo journal.
// Everything that touches the real file system goes through here so tests can
// inject failures (busy files, cross-volume moves) without real locks.

const fs = require('fs');
const fsp = fs.promises;
const path = require('path');

const realFs = {
  rename: process.platform === 'win32' ? require('./windows').renameExclusive : (a, b) => fsp.rename(a, b),
  copyFile: (a, b, mode) => fsp.copyFile(a, b, mode),
  unlink: (a) => fsp.unlink(a),
  stat: (a) => fsp.stat(a),
  utimes: (a, at, mt) => fsp.utimes(a, at, mt),
  mkdir: (a) => fsp.mkdir(a, { recursive: true }),
  rmdir: (a) => fsp.rmdir(a),
};

async function exists(p) {
  try {
    await fsp.lstat(p);
    return true;
  } catch {
    return false;
  }
}

/** Returns a path inside dir that does not exist yet: "a.pdf", "a (2).pdf", ... */
async function uniquePath(dir, name, reserved = new Set()) {
  const ext = path.extname(name);
  const stem = name.slice(0, name.length - ext.length);
  let candidate = path.join(dir, name);
  let n = 2;
  while (reserved.has(candidate.toLowerCase()) || await exists(candidate)) {
    candidate = path.join(dir, `${stem} (${n})${ext}`);
    n += 1;
  }
  return candidate;
}

/** Creates dir (recursively) and returns the list of directories that were newly created, outermost first. */
async function ensureDir(dir, impl = realFs) {
  const created = [];
  let cur = path.resolve(dir);
  const missing = [];
  while (!(await exists(cur))) {
    missing.unshift(cur);
    const parent = path.dirname(cur);
    if (parent === cur) break;
    cur = parent;
  }
  for (const d of missing) {
    await impl.mkdir(d);
    created.push(d);
  }
  return created;
}

function explainError(err) {
  const code = err && err.code;
  switch (code) {
    case 'EBUSY':
    case 'EPERM':
    case 'EACCES':
      return '文件被占用或没有权限（可能正被其他程序打开）';
    case 'ENOENT':
      return '文件已不存在';
    case 'EEXIST':
      return '目标位置已有同名文件';
    case 'ENOSPC':
      return '磁盘空间不足';
    default:
      return `移动失败：${(err && err.message) || err}`;
  }
}

/**
 * Moves src to an exact destination path. Falls back to copy + delete across volumes.
 * Never overwrites: throws EEXIST if dest is taken.
 */
async function moveExact(src, dest, impl = realFs) {
  if (await exists(dest)) {
    const e = new Error('dest exists');
    e.code = 'EEXIST';
    throw e;
  }
  try {
    await impl.rename(src, dest);
  } catch (err) {
    if (err.code !== 'EXDEV') throw err;
    const st = await impl.stat(src);
    await impl.copyFile(src, dest, fs.constants.COPYFILE_EXCL);
    const st2 = await impl.stat(dest);
    if (st2.size !== st.size) {
      await impl.unlink(dest).catch(() => {});
      throw new Error('copy verification failed');
    }
    await impl.utimes(dest, st.atime, st.mtime).catch(() => {});
    try {
      await impl.unlink(src);
    } catch (unlinkErr) {
      // Could not remove the original (e.g. it is open). Roll back the copy so
      // the file is never duplicated or half-moved.
      await impl.unlink(dest).catch(() => {});
      throw unlinkErr;
    }
  }
}

module.exports = { realFs, exists, uniquePath, ensureDir, moveExact, explainError };
