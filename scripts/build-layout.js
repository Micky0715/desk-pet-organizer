'use strict';
// Build an x64, statically linked helper with the installed MSVC tools.
// Windows users of the portable build need neither Node nor Visual Studio.
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync, execFileSync } = require('node:child_process');
if (process.platform !== 'win32') process.exit(0);

const root = path.resolve(__dirname, '..');
const native = path.join(root, 'native');
const out = path.join(native, 'bin');
const source = path.join(native, 'desktop-icons.cpp');
const target = path.join(out, 'desktop-icons.exe');
if (!process.argv.includes('--force') && fs.existsSync(target) &&
    fs.statSync(target).mtimeMs > Math.max(fs.statSync(source).mtimeMs, fs.statSync(__filename).mtimeMs)) {
  process.exit(0);
}
const programs = process.env['ProgramFiles(x86)'] || process.env.ProgramFiles;
const vswhere = path.join(programs, 'Microsoft Visual Studio', 'Installer', 'vswhere.exe');
const vs = execFileSync(vswhere, ['-latest','-products','*','-requires','Microsoft.VisualStudio.Component.VC.Tools.x86.x64',
  '-property','installationPath','-utf8'], {encoding:'utf8', windowsHide:true}).trim();
if (!vs) throw new Error('需要安装 Visual Studio 的 C++ 桌面开发工具和 Windows 10/11 SDK');
function latest(dir, file) {
  const name = fs.readdirSync(dir).filter(v => fs.existsSync(path.join(dir,v,file)))
    .sort((a,b)=>a.localeCompare(b,'en',{numeric:true})).at(-1);
  if (!name) throw new Error('找不到编译组件 ' + file);
  return name;
}
const tools = path.join(vs, 'VC', 'Tools','MSVC');
const cl = 'bin/Hostx64/x64/cl.exe';
const vc = path.join(tools, latest(tools, cl));
const kit = process.env.WindowsSdkDir || path.join(programs,'Windows Kits','10');
const ver = latest(path.join(kit,'Include'),'um/ShlObj.h');
const includes = [path.join(vc, 'include'), ...['ucrt','shared','um','winrt'].map(p=>path.join(kit,'Include',ver,p))];
const libs = [path.join(vc,'lib','x64'),...['um','ucrt'].map(p=>path.join(kit,'Lib',ver,p,'x64'))];
fs.mkdirSync(out,{recursive:true});
const r = spawnSync(path.join(vc,cl), ['/nologo','/std:c++17','/utf-8','/EHsc','/O2','/MT','/W4',
  ...includes.map(p=>'/I'+p),source,'/Fe:desktop-icons.exe','/link',...libs.map(p=>'/LIBPATH:'+p),
  'ole32.lib','shell32.lib','user32.lib','uuid.lib'], {cwd:out,stdio:'inherit',windowsHide:true});
if (r.error) throw r.error;
if (r.status !== 0) process.exit(r.status || 1);
fs.unlinkSync(path.join(out,'desktop-icons.obj'));
