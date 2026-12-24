'use strict';
// Reads the loose files on the top level of a desktop folder.
// Folders stay whole, shortcuts and system items are skipped.

const fsp = require('fs').promises;
const path = require('path');
const { fileIdentity } = require('./locations');
const { attributeExclusion } = require('./windows');

const SKIP_EXT = new Map([
  ['.lnk', '快捷方式'],
  ['.url', '快捷方式'],
  ['.appref-ms', '快捷方式'],
  ['.pif', '快捷方式'],
  ['.ini', '系统文件'],
  ['.sys', '系统文件'],
  ['.tmp', '临时文件'],
  ['.crdownload', '下载未完成'],
  ['.part', '下载未完成'],
  ['.partial', '下载未完成'],
  ['.download', '下载未完成'],
]);
const SKIP_NAMES = new Map([
  ['desktop.ini', '系统文件'],
  ['thumbs.db', '系统文件'],
  ['.ds_store', '系统文件'],
]);

function skipReason(name) {
  const lower = name.toLowerCase();
  if (SKIP_NAMES.has(lower)) return SKIP_NAMES.get(lower);
  if (name.startsWith('~$')) return 'Office 临时锁文件';
  if (name.startsWith('.')) return '隐藏文件';
  const ext = path.extname(lower);
  if (SKIP_EXT.has(ext)) return SKIP_EXT.get(ext);
  return null;
}

/**
 * @param {string} dir desktop folder (already resolved, may be redirected / OneDrive)
 * @returns {Promise<{files: Array, skipped: Array}>}
 */
async function scanDesktop(dir, { checkAttributes = false } = {}) {
  const entries = await fsp.readdir(dir, { withFileTypes: true });
  const files = [];
  const skipped = [];
  for (const ent of entries) {
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) {
      skipped.push({ name: ent.name, path: full, reason: '文件夹保持整体' });
      continue;
    }
    if (ent.isSymbolicLink()) {
      skipped.push({ name: ent.name, path: full, reason: '链接' });
      continue;
    }
    if (!ent.isFile()) continue;
    const reason = skipReason(ent.name) || (checkAttributes && await attributeExclusion(full));
    if (reason) {
      skipped.push({ name: ent.name, path: full, reason });
      continue;
    }
    let st;
    try {
      st = await fsp.lstat(full);
      if (!st.isFile()) throw new Error('文件已变化');
    } catch {
      skipped.push({ name: ent.name, path: full, reason: '无法读取文件信息' });
      continue;
    }
    files.push({
      name: ent.name,
      path: full,
      ext: path.extname(ent.name).toLowerCase(),
      ...fileIdentity(st),
    });
  }
  files.sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'));
  return { files, skipped };
}

module.exports = { scanDesktop, skipReason };
