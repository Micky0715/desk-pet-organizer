'use strict';
// Report the bytes that actually ship, not the sizes of development modules.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const assert = require('node:assert/strict');
const asar = require('@electron/asar');
const { output } = require('./build-portable');

function category(f) {
  if (f === 'TidyPet.exe') return 'electron';
  if (f.startsWith('locales/')) return 'locales';
  if (/^resources\/models\/u2netp\/.*\.onnx$/i.test(f)) return 'cutout';
  if (/^resources\/models\/pet-head\/.*\.onnx$/i.test(f)) return 'head';
  if (/license|notice|credits|copyright/i.test(f)) return 'notices';
  if (/[/]onnxruntime-/.test(f)) return 'onnx';
  if (/[/]@tesseract\.js-data[/]/.test(f)) return /chi_sim/.test(f) ? 'chinese' : 'english';
  if (/[/]tesseract\.js/.test(f)) return 'ocrEngine';
  if (/[/]pdfjs-dist[/]/.test(f)) return 'pdf';
  if (/[/]@napi-rs[/]/.test(f)) return 'canvas';
  if (/\.(?:node|dll|exe)$/i.test(f)) return 'native';
  if (f.includes('node_modules/')) return 'modules';
  if (f.startsWith('resources/')) return 'app';
  return 'chromium';
}

function audit(dir) {
  const sizes = {}, digests = new Map(), flags = [], binaries = [];
  let total = 0, packed = 0, contents = 0;
  const record = (f, size, bytes) => {
    const group = category(f);
    sizes[group] = (sizes[group] || 0) + size;
    if (/\.(?:node|dll|exe|onnx|wasm)$/i.test(f)) binaries.push({name:f, bytes:size});
    if (/(?:^|\/)(?:test[s]?|eval|training|__tests__|\.git|\.cache|docs|scripts|darwin|linux|arm64|ia32|@ffmpeg-installer|@ffprobe-installer)(?:\/|$)|\.(?:pdb|obj|map|mp4|mov|pt|npy|npz|safetensors|dmp)$|\/(?:DirectML|cudnn[^/]*|onnxruntime_providers_cuda)\.dll$/i.test(f)) flags.push(f);
    if (size >= 1024) {
      const id = crypto.createHash('sha256').update(bytes()).digest('hex');
      if (!digests.has(id)) digests.set(id, {bytes:size, files:[]});
      digests.get(id).files.push(f);
    }
  };
  for (const f of fs.readdirSync(dir, {recursive:true})) {
    const file = path.join(dir, f);
    const info = fs.statSync(file);
    if (!info.isFile()) continue;
    total += info.size;
    const n = f.split(path.sep).join('/');
    if (n === 'resources/app.asar') { packed = info.size; continue; }
    record(n, info.size, () => fs.readFileSync(file));
  }
  const archive = path.join(dir, 'resources', 'app.asar');
  for (const entry of asar.listPackage(archive)) {
    const f = entry.slice(1);
    const info = asar.statFile(archive, f);
    if (info.unpacked || info.files || info.link) continue;
    contents += info.size;
    record('resources/app.asar/'+f.replaceAll('\\','/'),info.size,()=>asar.extractFile(archive,f));
  }
  sizes.asarIndex = packed - contents;
  assert.ok(sizes.asarIndex > 0);
  assert.equal(Object.values(sizes).reduce((a,b)=>a+b,0), total);
  const duplicates = [...digests.values()].filter(x=>x.files.length>1).sort((a,b)=>b.bytes-a.bytes);
  return {total, sizes, flags, duplicates, binaryCount:binaries.length, binaries};
}
if (require.main === module) {
  const report = audit(process.argv[2] || path.join(output, 'win-unpacked'));
  if (process.argv[3]) fs.writeFileSync(process.argv[3], JSON.stringify(report, null, 2)+'\n');
  console.table(report.sizes);
  console.log('Total',report.total,'bytes. Suspect paths',report.flags.length,report.flags.slice(0,8));
  console.log('Duplicate groups >= 1 KiB',report.duplicates.length,'additional bytes',
    report.duplicates.reduce((n,g)=>n+g.bytes*(g.files.length-1),0));
}
module.exports={audit, category};
