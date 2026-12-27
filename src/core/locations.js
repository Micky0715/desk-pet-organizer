'use strict';
const path = require('path');
const fs = require('fs').promises;

function samePath(a, b) {
  return !!a && !!b && path.relative(path.resolve(a), path.resolve(b)) === '';
}

function contains(root, child) {
  if (!root || !child) return false;
  const rel = path.relative(root, child);
  return rel !== '..' && !rel.startsWith('..' + path.sep) && !path.isAbsolute(rel);
}

// Resolve existing parent junctions too, including when the last few directories
// have not been created yet. Never create anything while checking a preview.
async function physicalDirectory(dir) {
  if (!dir || !path.isAbsolute(dir)) throw new Error('请选择完整的文件夹路径');
  let cursor = path.resolve(dir);
  const tail = [];
  while (true) {
    try {
      const st = await fs.lstat(cursor);
      if (!st.isDirectory() && !st.isSymbolicLink()) throw new Error('路径中已有同名文件：' + cursor);
    } catch (e) {
      if (e.code !== 'ENOENT' || cursor === path.dirname(cursor)) throw e;
      tail.unshift(path.basename(cursor));
      cursor = path.dirname(cursor);
      continue;
    }
    const resolved = await fs.realpath(cursor);
    if (!(await fs.stat(resolved)).isDirectory()) throw new Error('请选择文件夹');
    return path.join(resolved, ...tail);
  }
}

// Windows can supply an 8.3 name or a junction for a protected root while
// the chosen directory already has its long, physical name. Check both
// spellings at each validation, including after a junction has changed.
async function isProtectedDirectory(real, protectedRoots = []) {
  for (const root of protectedRoots) {
    if (contains(root, real)) return true;
    let resolved;
    try {
      resolved = await fs.realpath(root);
    } catch (err) {
      if (err.code !== 'ENOENT') throw err;
      resolved = await physicalDirectory(root);
    }
    if (contains(resolved, real)) return true;
  }
  return false;
}

async function sourceDirectory(dir, protectedRoots = []) {
  if (!dir || !path.isAbsolute(dir)) throw new Error('请选择要整理的文件夹');
  const real = await fs.realpath(dir);
  if (!(await fs.stat(real)).isDirectory()) throw new Error('请选择要整理的文件夹');
  if (samePath(real, path.parse(real).root)) throw new Error('请在磁盘中选择具体文件夹');
  if (await isProtectedDirectory(real, protectedRoots)) throw new Error('不能整理应用数据或系统目录，请另选文件夹');
  return real;
}

// targetRoot can be the source itself, but a file must move into a different
// directory. A nested junction may not redirect a relative rule outside its root.
async function destination(workspace, target) {
  const { scanDir, targetRoot, sample, protectedRoots = [] } = workspace;
  await verifyDirectory(scanDir, workspace.sourceIdentity);
  await verifyDirectory(targetRoot, workspace.outputIdentity);
  const actual = await physicalDirectory(target);
  const root = await physicalDirectory(targetRoot);
  const source = await fs.realpath(scanDir);
  if (samePath(source, actual)) throw new Error('归档位置与原位置相同，请选择子文件夹或其他位置');
  if (workspace.sourcePath && !samePath(workspace.sourcePath, source)) throw new Error('整理位置已变化，请重新预览');
  if (workspace.outputPath && !samePath(workspace.outputPath, root)) throw new Error('归档位置已变化，请重新预览');
  const inside = contains(targetRoot, target);
  if ((sample && !inside) || (inside && !contains(root, actual))) throw new Error('归档路径超出了指定目录');
  if (await isProtectedDirectory(actual, protectedRoots)) throw new Error('不能归档到应用数据或系统目录');
  return actual;
}

// Directory mtime changes during a move. Use only stable identity fields so
// replacing a directory with another one at the same path invalidates the plan.
async function directoryIdentity(dir) {
  try {
    const st = await fs.stat(dir, {bigint:true});
    if (!st.isDirectory()) throw new Error('请选择文件夹：' + dir);
    return [st.dev, st.ino, st.birthtimeNs].join(':');
  } catch (err) {
    if (err.code === 'ENOENT') return null;
    throw err;
  }
}

async function verifyDirectory(dir, identity) {
  if (identity && identity !== await directoryIdentity(dir)) {
    throw new Error('文件夹被替换或移走，请重新预览：' + dir);
  }
}

// Pin the closest existing parent as well as the missing path components.
// A folder that appears after preview can only be one this batch created.
async function targetAnchor(dir) {
  let cursor=path.resolve(dir);
  const missing=[];
  for (;;) {
    const id=await directoryIdentity(cursor);
    if (id) return {path:cursor,id,missing};
    const parent=path.dirname(cursor);
    if (parent===cursor) throw new Error('找不到目标所在磁盘');
    missing.unshift(cursor);
    cursor=parent;
  }
}

async function verifyAnchor(anchor,created = {}) {
  if (!anchor) return;
  await verifyDirectory(anchor.path,anchor.id);
  for (const dir of anchor.missing) {
    const id=await directoryIdentity(dir);
    if ((created[dir] || null)!==id) throw new Error('预览后归档目录已变化，请重新预览');
  }
}

function fileIdentity(st) {
  return { size: st.size, mtimeMs: st.mtimeMs, ctimeMs: st.ctimeMs, dev: st.dev, ino: st.ino };
}

async function verifyFile(file, scanDir) {
  if (!samePath(path.dirname(file.path), scanDir) || path.basename(file.path) !== file.name) {
    throw new Error('该文件不在当前整理范围内，请重新预览');
  }
  const st = await fs.lstat(file.path);
  const excluded = await require('./windows').attributeExclusion(file.path);
  if (excluded) throw new Error(excluded + '，保留在原处');
  if (!st.isFile() || Object.keys(fileIdentity(st)).some(k => file[k] != null && file[k] !== st[k])) {
    throw new Error('文件已改变，请重新预览后再确认');
  }
}

module.exports = {
  samePath, contains, physicalDirectory, isProtectedDirectory, sourceDirectory, directoryIdentity, verifyDirectory,
  destination, fileIdentity, verifyFile, targetAnchor, verifyAnchor,
};
