'use strict';
// The ONNX addon and onnxruntime.dll import this subset of the x64 VC runtime.
// Never take them from System32, a debug SDK or an arbitrary DLL download.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');

const names = [
  'msvcp140.dll', 'msvcp140_1.dll', 'msvcp140_atomic_wait.dll',
  'vcruntime140.dll', 'vcruntime140_1.dll',
];
const stage = path.resolve(__dirname, '..', 'dist', 'vc-runtime');

function releaseDirectory(redist) {
  const versions = fs.readdirSync(redist).filter(v => /^14(?:\.\d+){2,3}$/.test(v))
    .sort((a, b) => b.localeCompare(a, 'en', {numeric:true}));
  for (const version of versions) {
    const x64 = path.join(redist, version, 'x64');
    if (!fs.existsSync(x64)) continue;
    for (const sub of fs.readdirSync(x64).filter(d => /^Microsoft\.VC14\d\.CRT$/i.test(d))) {
      const dir = path.join(x64, sub);
      if (names.every(name => fs.existsSync(path.join(dir, name)))) return dir;
    }
  }
  throw Error('The VS x64 release redistributable is incomplete. Install MSVC desktop C++ build tools.');
}

function prepare() {
  const programs = process.env['ProgramFiles(x86)'] || process.env.ProgramFiles;
  const vswhere = path.join(programs, 'Microsoft Visual Studio', 'Installer', 'vswhere.exe');
  const vs = execFileSync(vswhere, ['-latest','-products','*','-requires',
    'Microsoft.VisualStudio.Component.VC.Tools.x86.x64','-property','installationPath','-utf8'],
    {encoding:'utf8', windowsHide:true}).trim();
  if (!vs) throw Error('MSVC not found');
  const dir = releaseDirectory(path.join(vs, 'VC', 'Redist', 'MSVC'));
  fs.mkdirSync(stage, {recursive:true});
  for (const name of names) fs.copyFileSync(path.join(dir, name), path.join(stage, name));
  assert.deepEqual(fs.readdirSync(stage).sort(), names.slice().sort());
  // Validate the actual binaries used for packaging. No network fetches or
  // installations are needed by the end user.
  execFileSync(path.join(process.env.SystemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe'), [
    '-NoProfile', '-NonInteractive', '-Command', [
      "$ErrorActionPreference='Stop'",
      "$env:PSModulePath=Join-Path $PSHOME Modules",
      "Import-Module Microsoft.PowerShell.Security",
      "Get-ChildItem -File -Filter *.dll | ForEach-Object {",
      "$sig=Get-AuthenticodeSignature -LiteralPath $_.FullName",
      "if($sig.Status -ne 'Valid' -or $sig.SignerCertificate.Subject -notmatch '(^|, )O=Microsoft Corporation(,|$)'){throw ('Unverified Microsoft redistributable ' + $_.Name)}",
      '}',
    ].join('\n')], {cwd:stage, windowsHide:true, stdio:'inherit'});
  console.log('[portable] Verified '+names.length+' signed x64 redistributables from '+path.relative(vs,dir));
}

function verify(unpacked) {
  for (const name of names) {
    assert.deepEqual(fs.readFileSync(path.join(unpacked, name)), fs.readFileSync(path.join(stage, name)), name);
  }
}

if (require.main === module) prepare();
module.exports = {prepare, verify, releaseDirectory, names};
