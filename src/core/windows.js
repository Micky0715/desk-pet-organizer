'use strict';
// Only used by the main process. Keep Win32 file operations here, without
// sending selected paths through a shell. Native calls use UTF-16 paths.
const path = require('path');
const { promisify } = require('util');
let native;

function bindings() {
  if (!native) {
    const kernel = require('koffi').load('kernel32.dll');
    const attrs = kernel.func('uint32_t __stdcall GetFileAttributesW(const char16_t *name)');
    native = {
      attributes: promisify(attrs.async),
      move: kernel.func('int __stdcall MoveFileExW(const char16_t *source, const char16_t *target, uint32_t flags)'),
      lastError: kernel.func('uint32_t __stdcall GetLastError()'),
    };
  }
  return native;
}

async function attributeExclusion(file) {
  if (process.platform !== 'win32') return null;
  const flags = await bindings().attributes(path.toNamespacedPath(file));
  if (flags === 0xffffffff) return '无法核对文件属性';
  if (flags & 0x06) return '隐藏或系统文件';
  if (flags & 0x10) return '文件夹保持整体';
  return null;
}

// fs.rename on Windows can replace an existing file. Passing zero flags
// makes the non-replacement guarantee part of the move, including on undo.
async function renameExclusive(src, dest) {
  const { move, lastError } = bindings();
  const ok = move(path.toNamespacedPath(src), path.toNamespacedPath(dest), 0);
  if (ok) return;
  const code = lastError();
  const error = new Error('Windows 无法移动文件（' + code + '）');
  error.code = ({
    2: 'ENOENT', 3: 'ENOENT', 5: 'EACCES', 17: 'EXDEV', 32: 'EBUSY',
    33: 'EBUSY', 80: 'EEXIST', 112: 'ENOSPC', 183: 'EEXIST', 206: 'ENAMETOOLONG',
  })[code] || 'EIO';
  throw error;
}

module.exports = { attributeExclusion, renameExclusive };
