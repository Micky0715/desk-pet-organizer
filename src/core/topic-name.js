'use strict';
// Only one filename component ever crosses the topic IPC boundary.
function folderName(value) {
  if (typeof value!=='string') throw new Error('请填写主题文件夹名称');
  const name=value.trim().normalize('NFC');
  if (!name || name.length>100 || /[<>:"/\\|?*\x00-\x1f\u202a-\u202e\u2066-\u2069]/.test(name) ||
      name.startsWith('.') || name.endsWith('.') ||
      /^(?:aux|nul|prn|con|conin\$|conout\$|(?:com|lpt)[0-9¹²³])\s*(?:\.|$)/i.test(name)) {
    throw new Error('请使用有效的单层文件夹名称，不能包含路径、保留名或特殊符号');
  }
  return name;
}

module.exports={folderName};
