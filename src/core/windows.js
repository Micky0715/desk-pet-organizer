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
      open: kernel.func('intptr_t __stdcall CreateFileW(const char16_t *path, uint32_t access, uint32_t share, void *security, uint32_t create, uint32_t flags, void *templateHandle)'),
      getTime: kernel.func('int __stdcall GetFileTime(intptr_t handle, void *created, void *accessed, void *written)'),
      setTime: kernel.func('int __stdcall SetFileTime(intptr_t handle, const void *created, const void *accessed, const void *written)'),
      disposition: kernel.func('int __stdcall SetFileInformationByHandle(intptr_t handle, int infoClass, const void *info, uint32_t size)'),
      close: kernel.func('int __stdcall CloseHandle(intptr_t handle)'),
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

// Do not allow another writer, rename or delete between the final checksum
// and removal. Mark exactly the open source object, never unlink by name.
async function commitCopy(src, dest, validate, checkpoint) {
  const api = bindings();
  const handles = [];
  function lock(file,remove) {
    const h = api.open(path.toNamespacedPath(file),remove ? 0x80010000 : 0x80000100, // DELETE or FILE_WRITE_ATTRIBUTES
      1, null, 3, 0x00200000, null); // share READ, OPEN_EXISTING, OPEN_REPARSE_POINT
    if (h === -1 || h === -1n || !h) throw Object.assign(new Error('文件无法锁定'),{code:'EBUSY'});
    handles.push(h);
    return h;
  }
  try {
    const source = lock(src,true);
    const copy = lock(dest,false);
    await validate();
    // A new NTFS object normally receives the time of the copy. Preserve
    // creation and last-write timestamps in native 100 ns units. Only touch
    // the locked and verified copy. Never update a path opened a second time.
    const created=Buffer.alloc(8), written=Buffer.alloc(8);
    if (!api.getTime(source,created,null,written) || !api.setTime(copy,created,null,written)) {
      throw new Error('跨盘时间属性无法保留，已保留原件和副本');
    }
    // SetFileTime changes the proof. Save the new identity before removal.
    await checkpoint();
    // FileDispositionInfo = 4, FILE_DISPOSITION_INFO.DeleteFile = TRUE.
    if (!api.disposition(source,4,Buffer.from([1]),1)) {
      throw Object.assign(new Error('无法移除原文件，已保留副本'),{code:'EACCES'});
    }
  } finally {
    for (const h of handles) api.close(h);
  }
}

module.exports = { attributeExclusion, renameExclusive, commitCopy };
