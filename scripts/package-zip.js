'use strict';
// Run after npm run dist. Package and verify the existing unpacked tree.
// Do not rebuild Electron here: the portable and ZIP must be siblings.
const fs=require('node:fs');
const path=require('node:path');
const {execFileSync}=require('node:child_process');
const {randomUUID}=require('node:crypto');
const {version}=require('../package.json');
const {hash,portable,name,output,verifyOutput}=require('./build-portable');
const assert=require('node:assert/strict');

const zipName='TidyPet-'+version+'-windows-x64.zip';
const zipPath=path.join(output,zipName);
const sums='SHA256SUMS.txt';

async function main(){
  assert.equal(process.platform,'win32');
  await verifyOutput();
  const tree=path.join(output,'win-unpacked');
  const report=require('./package-size').audit(tree);
  assert.deepEqual(report.flags,[], 'Review unexpected development files: '+report.flags.slice(0,8).join(', '));
  const staging=path.join(output,'zip-'+randomUUID()+'.tmp');
  // Stream each member through .NET so we can check names, byte counts and
  // actual compressed contents without holding the whole release in memory.
  const program=[
    "$ErrorActionPreference='Stop'",
    'Add-Type -AssemblyName System.IO.Compression.FileSystem',
    '$root=$env:TIDYPET_ZIP_INPUT',
    '$zip=$env:TIDYPET_ZIP_OUTPUT',
    '[IO.Compression.ZipFile]::CreateFromDirectory($root,$zip,[IO.Compression.CompressionLevel]::Optimal,$false,[Text.Encoding]::UTF8)',
    '$archive=[IO.Compression.ZipFile]::OpenRead($zip)',
    '$sha=[Security.Cryptography.SHA256]::Create()',
    '$expected=@{}',
    'foreach($file in [IO.Directory]::EnumerateFiles($root,"*",[IO.SearchOption]::AllDirectories)){$expected.Add($file,$true)}',
    'try {',
    ' foreach($entry in $archive.Entries){',
    '   if(!$entry.Name){continue}',
    '   $file=[IO.Path]::GetFullPath([IO.Path]::Combine($root,$entry.FullName))',
    '   if(!$expected.ContainsKey($file)){throw ("Unexpected ZIP member "+$entry.FullName)}',
    '   $expected.Remove($file)',
    '   $a=$entry.Open()',
    '   try{$left=[Convert]::ToBase64String($sha.ComputeHash($a))}finally{$a.Dispose()}',
    '   $b=[IO.File]::OpenRead($file)',
    '   try{$right=[Convert]::ToBase64String($sha.ComputeHash($b))}finally{$b.Dispose()}',
    '   if($left -cne $right){throw ("Mismatched ZIP member "+$entry.FullName)}',
    ' }',
    ' if($expected.Count){throw "Incomplete ZIP"}',
    ' Write-Output ("Verified "+$archive.Entries.Count+" ZIP entries")',
    '} finally {$sha.Dispose(); $archive.Dispose()}',
  ].join('\n');
  execFileSync(path.join(process.env.SystemRoot,'System32','WindowsPowerShell','v1.0','powershell.exe'),
    ['-NoProfile','-NonInteractive','-Command',program],
    {env:{...process.env,TIDYPET_ZIP_INPUT:tree,TIDYPET_ZIP_OUTPUT:staging},windowsHide:true,stdio:'inherit'});
  fs.renameSync(staging,zipPath);
  const digests = [[name,await hash(portable)], [zipName,await hash(zipPath)]];
  assert.equal(await hash(path.join(output,name)),digests[0][1]);
  const flat=path.dirname(portable);
  fs.copyFileSync(zipPath,path.join(flat,zipName));
  assert.equal(await hash(path.join(flat,zipName)),digests[1][1]);
  const lines = digests.map(([file,digest])=>digest+'  '+file+'\n');
  for(const dir of [output,flat]){
    for (const [i,[file]] of digests.entries()) fs.writeFileSync(path.join(dir,file+'.sha256'),lines[i]);
    fs.writeFileSync(path.join(dir,sums),lines.join(''));
  }
  console.log(lines.join(''));
}
if(require.main===module) main().catch(e=>{console.error(e);process.exitCode=1;});
module.exports={zipPath,zipName};
