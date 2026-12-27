'use strict';
const path=require('node:path');
const fs=require('node:fs');
const {spawnSync}=require('node:child_process');
const {createHash}=require('node:crypto');
const assert=require('node:assert/strict');
const {build,version}=require('../package.json');
const root=path.resolve(__dirname,'..');
const dist=path.join(root,'dist');
const output=path.resolve(root,build.directories.output);
const name='TidyPet-'+version+'-portable-x64.exe';
const portable=path.join(dist,name);
function hash(file) {
  const h=createHash('sha256');
  return new Promise((resolve,reject)=>{
    fs.createReadStream(file).on('error',reject).on('data',data=>h.update(data)).on('end',()=>resolve(h.digest('hex')));
  });
}
async function main(){
  assert.equal(process.platform,'win32');
  assert.equal(process.arch,'x64');
  assert.equal(output,path.join(dist,'v'+version));
  assert.equal(require('../package-lock.json').version,version);
  // Electron 45 installs the binary lazily on the first Node import.
  const executable=require('electron');
  assert.ok(fs.existsSync(executable),'Electron executable unavailable');
  const installed=fs.readFileSync(path.join(root,'node_modules','electron','dist','version'),'utf8').trim();
  assert.equal(installed,require('electron/package.json').version);
  require('./notices').generate();
  require('./windows-runtime').prepare();
  // Use the launch-specific NSIS plugin directory. A shared extraction
  // directory would let another launch remove the running app's resources.
  assert.equal(build.portable.unpackDirName,true);
  await require('./portable-splash').prepare(path.join(root,build.portable.splashImage));
  const cli=require.resolve('electron-builder/cli.js');
  const result=spawnSync(process.execPath,[cli,'--win','portable','--x64','--publish','never',
    '--config.electronDist=node_modules/electron/dist'],{cwd:root,stdio:'inherit',windowsHide:true});
  if(result.error) throw result.error;
  if(result.status!==0) throw Error('electron-builder exited '+result.status);
  await verifyOutput();
}

async function verifyOutput(){
  const unpacked=path.join(output,'win-unpacked');
  const resources=path.join(unpacked,'resources');
  require('./windows-runtime').verify(unpacked);
  const locales=fs.readdirSync(path.join(unpacked,'locales')).filter(f=>f.endsWith('.pak')).sort();
  assert.deepEqual(locales,build.electronLanguages.map(lang=>lang+'.pak').sort());
  for(const f of ['desktop-icons.exe','app.asar','third-party-licenses.txt'])
    assert.ok(fs.statSync(path.join(resources,f)).size>1024,'missing '+f);
  for(const f of ['LICENSE.electron.txt','LICENSES.chromium.html','TidyPet.exe'])
    assert.ok(fs.statSync(path.join(unpacked,f)).size>0,'missing '+f);
  const files=fs.readdirSync(unpacked,{recursive:true});
  assert.ok(!files.some(f=>/ff(?:mpeg|probe)\.exe$/i.test(f)));
  const asar=require('@electron/asar');
  const archive=path.join(resources,'app.asar');
  const entries=asar.listPackage(archive);
  const stored=entries.map(e=>e.replaceAll('\\','/').replace(/^\//,''));
  const ocr='node_modules/tesseract.js-core/';
  for(const cpu of ['', '-simd','-relaxedsimd']){
    for(const ext of ['js','wasm']){
      assert.ok(stored.includes(ocr+'tesseract-core'+cpu+'.'+ext),'Missing OCR worker '+cpu+' '+ext);
      assert.ok(!stored.includes(ocr+'tesseract-core'+cpu+'-lstm.'+ext),'Unused OCR variant '+cpu+' '+ext);
    }
  }
  for(const lang of ['eng','chi_sim']) {
    assert.ok(stored.includes('node_modules/@tesseract.js-data/'+lang+'/4.0.0_best_int/'+lang+'.traineddata.gz'));
  }
  // Tesseract.js 7 passes a boolean to an OEM-number check in the Node
  // adapter. Verify its *actual* resolution, including possible fallback to
  // a developer's parent node_modules. The smoke test also does real OCR.
  const modules=path.join(resources,'app.asar.unpacked','node_modules');
  const getCore=require(path.join(modules,'tesseract.js/src/worker-script/node/getCore.js'));
  const worker=await getCore(true,undefined,{progress(){}});
  const resolved=Object.keys(require.cache).find(f=>require.cache[f].exports===worker);
  assert.ok(resolved && path.dirname(resolved)===path.join(modules,'tesseract.js-core'),
    'OCR engine did not resolve from the shipped app');
  assert.ok(fs.existsSync(resolved.replace(/\.js$/,'.wasm')), 'Missing sibling OCR runtime');
  assert.ok(!entries.some(f=>/^[/\\](?:test|eval|scripts|docs|dist)[/\\]|@ffmpeg-installer|@ffprobe-installer|ff(?:mpeg|probe)\.exe$/i.test(f)));
  const {digest,modelFile}=require('../src/vision/onnx-segmenter');
  const model=path.join(resources,'models/u2netp/u2netp.onnx');
  assert.equal(await hash(modelFile()),digest);
  assert.equal(await hash(model),digest);
  const expectedHead=require('../src/vision/head-model.json');
  for(const dir of [root,resources]){
    const head=path.join(dir,'models/pet-head/pet-head.onnx');
    assert.equal(fs.statSync(head).size,expectedHead.bytes);
    assert.equal(await hash(head),expectedHead.sha256);
  }
  for(const f of ['pet-head/NOTICE.txt','u2netp/LICENSE.txt','u2netp/LICENSE-rembg.txt','u2netp/NOTICE.txt',
      'runtime/LICENSE.txt','runtime/ThirdPartyNotices.txt']){
    assert.equal(await hash(path.join(resources,'models',f)),await hash(path.join(root,'models',f)));
  }
  for(const [source,dest] of [['native/bin/desktop-icons.exe','desktop-icons.exe'],
      ['dist/notices/third-party-licenses.txt','third-party-licenses.txt']]){
    assert.equal(await hash(path.join(root,source)),await hash(path.join(resources,dest)),source);
  }
  // A stale ASAR with the right version must never pass the release check.
  let checked=0;
  for(const folder of ['src','assets','sample']){
    for(const name of fs.readdirSync(path.join(root,folder),{recursive:true})){
      const f=path.join(folder,name),original=path.join(root,f);
      if(!fs.statSync(original).isFile())continue;
      assert.ok(asar.extractFile(archive,f).equals(fs.readFileSync(original)),f);
      checked++;
    }
  }
  console.log('[portable] Checked '+checked+' app, sample and asset files byte for byte.');
  const bin='node_modules/onnxruntime-node/bin/napi-v6/win32/x64';
  const runtime=['onnxruntime.dll','onnxruntime_binding.node'];
  assert.deepEqual(fs.readdirSync(path.join(resources,'app.asar.unpacked',bin)).sort(),runtime);
  assert.ok(!entries.some(f=>/onnxruntime-node[\\/].*(?:DirectML|dxcompiler)\.dll$/i.test(f)));
  for(const f of runtime){
    const file=path.join(resources,'app.asar.unpacked',bin,f);
    assert.equal(await hash(file),await hash(path.join(root,bin,f)));
  }
  assert.ok(!entries.some(f=>/onnxruntime-node[\\/]bin[\\/]napi-v6[\\/](?:darwin|linux|win32[\\/]arm64)[\\/]/.test(f)));
  console.log('[portable] CPU segmentation and head models, native x64 runtime, photos, actors and notices verified.');
  const manifest=JSON.parse(asar.extractFile(archive,'package.json'));
  assert.equal(manifest.version,version);
  const file=path.join(output,name);
  const checksum=await hash(file);
  const text=checksum+'  '+name+'\n';
  fs.writeFileSync(file+'.sha256',text);
  fs.copyFileSync(file,portable);
  assert.equal(await hash(portable),checksum);
  fs.writeFileSync(portable+'.sha256',text);
  console.log('[portable] verified version '+version+' and '+entries.length+' ASAR entries');
  console.log(name,fs.statSync(file).size+' bytes\nSHA-256 '+checksum);
}
if(require.main===module)main().catch(e=>{console.error(e);process.exitCode=1;});
module.exports={hash,portable,name,output,verifyOutput};
