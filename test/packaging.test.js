'use strict';
const { test }=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {releaseDirectory,names}=require('../scripts/windows-runtime');
const {category}=require('../scripts/package-size');

test('package selects a complete release CRT, never a debug build, other architecture or partial update',t=>{
  const base=fs.mkdtempSync(path.join(os.tmpdir(),'tp-redist-'));
  t.after(()=>fs.rmSync(base,{recursive:true,force:true}));
  const make=(folder,include=names)=>{
    const dir=path.join(base,folder,'Microsoft.VC143.CRT');
    fs.mkdirSync(dir,{recursive:true});
    for(const file of include)fs.writeFileSync(path.join(dir,file),'fixture');
    return dir;
  };
  make('14.99.30000/debug_nonredist/x64');
  make('14.98.30000/arm64');
  make('14.96.30000/x64', names.slice(0,4));
  assert.throws(()=>releaseDirectory(base),/incomplete/);
  make('14.9.30000/x64');
  const current=make('14.44.35112/x64');
  assert.equal(releaseDirectory(base),current);
});

test('archive audit separates bundled runtimes, models, OCR languages and notices',()=>{
  const groups={
    'resources/app.asar.unpacked/node_modules/onnxruntime-node/bin/napi-v6/win32/x64/onnxruntime.dll':'onnx',
    'resources/models/pet-head/pet-head.onnx':'head',
    'resources/models/u2netp/u2netp.onnx':'cutout',
    'resources/models/u2netp/LICENSE.txt':'notices',
    'resources/app.asar.unpacked/node_modules/@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz':'english',
    'resources/app.asar.unpacked/node_modules/@tesseract.js-data/chi_sim/4.0.0_best_int/chi_sim.traineddata.gz':'chinese',
    'resources/app.asar/node_modules/pdfjs-dist/build/pdf.mjs':'pdf',
    'resources/app.asar/src/core/layout.js':'app',
    'locales/zh-CN.pak':'locales',
    'TidyPet.exe':'electron',
  };
  for(const [p,g] of Object.entries(groups))assert.equal(category(p),g,p);
});

test('portable launcher isolates each invocation and displays a padded bottom-up bitmap',async()=>{
  const {bitmap,paint}=require('../scripts/portable-splash');
  const {build}=require('../package.json');
  assert.equal(build.portable.unpackDirName,true);
  assert.equal(build.portable.splashImage,'dist/launch.bmp');
  const image=await paint(),bytes=bitmap(image);
  assert.equal(bytes.toString('ascii',0,2),'BM');
  assert.equal(bytes.readUInt32LE(2),bytes.length);
  assert.equal(bytes.readUInt32LE(10),54);
  assert.equal(bytes.readUInt32LE(18),image.width);
  assert.equal(bytes.readUInt32LE(22),image.height);
  assert.equal(bytes.readUInt16LE(28),24);
  const small=require('@napi-rs/canvas').createCanvas(1,2);
  const g=small.getContext('2d');
  g.fillStyle='#123456';g.fillRect(0,0,1,1);
  g.fillStyle='#d4e6f8';g.fillRect(0,1,1,1);
  assert.deepEqual([...bitmap(small).subarray(54)],[0xf8,0xe6,0xd4,0,0x56,0x34,0x12,0]);
});
