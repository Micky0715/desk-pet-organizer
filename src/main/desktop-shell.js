'use strict';

const path = require('node:path');
const {lstat} = require('node:fs/promises');
const { execFile } = require('node:child_process');
const { samePath } = require('../core/locations');
const { iconId, validateView } = require('../core/layout');

const appRoot = path.resolve(__dirname, '../..');
const executable = path.basename(appRoot) === 'app.asar'
  ? path.join(path.dirname(appRoot), 'desktop-icons.exe')
  : path.join(appRoot, 'native/bin/desktop-icons.exe');

// Keep potentially blocking Shell COM calls off the main thread. The only
// write input is a short-lived token from read() plus indices/coordinates.
// No desktop names, commands or scripts travel via the command line.
function invoke(action, input = '') {
  return new Promise((resolve, reject) => {
    const child = execFile(executable, [action], {
      encoding: 'utf8', windowsHide: true, timeout: action==='spaces'?650:10000, maxBuffer: 16 * 1024 * 1024,
    }, (err, out, stderr) => {
      if (!err) return resolve(out.trimEnd());
      const reason = stderr.trim();
      let message = action === 'read' ? '无法读取资源管理器中的桌面图标' : '资源管理器未能调整图标';
      if (err.code === 'ENOENT') message = '未找到桌面排列组件';
      else if (err.killed) message = '资源管理器响应超时';
      else if (reason === 'changed') message = '桌面刚刚发生了变化，请重试';
      else if (reason === 'auto arrange') message = 'Windows 已开启自动排列图标';
      const stale = reason === 'changed' || /^(item |position |parsing name |final count |ambiguous id)/.test(reason);
      reject(Object.assign(new Error(message), { stale, detail: reason,
        positionRejected:action!=='read' && reason.startsWith('position items ') }));
    });
    child.stdin.on('error', () => {}); // early exit is reported by execFile
    child.stdin.end(input);
  });
}

// A parsing name alone also matches a different file created at the old
// path. Use the same volume and file ID as journal proofs. Persist only a
// hash, never the extra paths. Read attributes, not file contents or links.
function iconStamp(id) {
  return id ? iconId('object-'+id) : '';
}
async function stampIcons(raw,icons) {
  let next=0;
  async function worker() {
    while (next<icons.length) {
      const n=next++, key=raw[n].key;
      if (!path.isAbsolute(key)) continue; // virtual Shell item
      try {
        const st=await lstat(key,{bigint:true});
        icons[n].stamp=iconStamp(st.ino && [st.dev,st.ino].join(':'));
      } catch { icons[n].stamp=''; }
    }
  }
  await Promise.all(Array.from({length:Math.min(8,icons.length)},worker));
}

class DesktopShell {
  constructor() { this.tokens = new WeakMap(); }

  async occupied(screen) {
    const rows=JSON.parse(await invoke('spaces'));
    if(!Array.isArray(rows)||rows.length>1200)return [];
    return rows.map(([x,y])=>screen.screenToDipPoint({x,y}));
  }

  async read(desktop,{identify=false}={}) {
    let raw;
    // Explorer can remove an item between ItemCount and GetItemPosition.
    for (let n=0; n<3; n++) {
      try { raw = await invoke('read'); break; }
      catch (e) {
        if (!e.stale || n===2) throw e;
        await new Promise(r=>setTimeout(r,150));
      }
    }
    const { desktop: actual, icons, ...geometry } = JSON.parse(raw);
    if (!samePath(actual, desktop)) throw new Error('当前目录与 Windows 系统桌面不一致');
    const view = { ...geometry, icons: icons.map(({key,x,y,directory}) => ({
      id: iconId(key), x, y,
      kind: !path.isAbsolute(key) || /\.(lnk|url|appref-ms|exe|com|msc|cpl|scf)$/i.test(key)
        ? 'app' : directory ? 'folder' : 'file',
    })) };
    validateView(view);
    if (identify) await stampIcons(icons,view.icons);
    this.tokens.set(view,raw);
    return view;
  }

  async position(view, moves, {permutation=false}={}) {
    const token = this.tokens.get(view);
    this.tokens.delete(view);
    if (!token || view.automatic) throw new Error('桌面状态已变化，请重试');
    const ids = new Map(view.icons.map((i,n)=>[i.id,n]));
    const lines = moves.map(({id,x,y})=>{
      if (!ids.has(id) || ![x,y].every(v=>Number.isSafeInteger(v) && Math.abs(v)<1000000)) {
        throw new Error('图标坐标无效');
      }
      return [ids.get(id),x,y].join(' ');
    });
    if (lines.length) await invoke(permutation?'permute':'write',[token,...lines,''].join('\n'));
  }
}

module.exports = { DesktopShell, iconStamp };
