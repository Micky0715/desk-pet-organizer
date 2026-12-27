'use strict';
// Low-level file operations used by the organizer and the undo journal.
// Everything that touches the real file system goes through here so tests can
// inject failures (busy files, cross-volume moves) without real locks.

const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const {proof,verify} = require('./file-proof');

const realFs = {
  rename: process.platform === 'win32' ? require('./windows').renameExclusive : async (a,b) => {
    // POSIX rename can replace b. A hard link reserves b exclusively.
    await fsp.link(a,b);
    try { await fsp.unlink(a); } catch (error) { error.uncertain = true; throw error; }
  },
  copyFile: (a, b, mode) => fsp.copyFile(a, b, mode),
  unlink: (a) => fsp.unlink(a),
  stat: (a) => fsp.stat(a),
  utimes: (a, at, mt) => fsp.utimes(a, at, mt),
  mkdir: (a) => fsp.mkdir(a),
  rmdir: (a) => fsp.rmdir(a),
};

async function exists(p) {
  try {
    await fsp.lstat(p);
    return true;
  } catch (e) {
    if (e.code !== 'ENOENT' && e.code !== 'ENOTDIR') throw e;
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
async function moveExact(src, dest, impl = realFs, options = {}) {
  const start = options.from || await proof(src);
  if (await exists(dest)) throw Object.assign(new Error('目标已存在'),{code:'EEXIST'});
  await verify(src, start, true);
  // Hashing can outlive a directory replacement. Recheck the selected
  // locations after all slow preparation and before writing any file.
  await options.validate?.(false);
  try {
    await impl.rename(src, dest);
    return start;
  } catch (err) {
    if (err.code !== 'EXDEV') throw err;
  }

  // Keep both copies if any step is uncertain, including a crash after copy.
  // A size comparison alone cannot establish the content of the second file.
  const from = start.sha256 ? start : await proof(src,true);
  await verify(src,start,true);
  await options.checkpoint?.('copying',from);
  await options.validate?.(false);
  try {
    await impl.copyFile(src, dest, fs.constants.COPYFILE_EXCL);
    let copied = await proof(dest,true);
    if (copied.size !== from.size || copied.sha256 !== from.sha256) throw new Error('跨盘复制校验失败');
    const check = async () => {
      await options.validate?.(true);
      await verify(dest,copied,true);
      await verify(src,from,true);
      await options.validate?.(true);
    };
    if (process.platform === 'win32' && impl.unlink === realFs.unlink) {
      await require('./windows').commitCopy(src,dest,check,async()=>{
        const timed=await proof(dest,true);
        if (timed.id!==copied.id || timed.size!==copied.size || timed.sha256!==copied.sha256) {
          throw new Error('跨盘副本在核对时间时发生变化');
        }
        copied=timed;
        await options.checkpoint?.('verified',from,copied);
        await check();
      });
    } else {
      await options.checkpoint?.('verified',from,copied);
      await check();
      await impl.unlink(src);
    }
    return copied;
  } catch (err) {
    err.uncertain = err.code !== 'EEXIST';
    throw err;
  }
}

module.exports = { realFs, exists, uniquePath, ensureDir, moveExact, explainError };
