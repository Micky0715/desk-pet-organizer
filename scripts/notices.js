'use strict';
// Inventory the lockfile and collect the license texts actually installed on the build host.
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const lock=require('../package-lock.json');
const pkg=require('../package.json');
const read=(...parts)=>fs.readFileSync(path.join(root,...parts),'utf8').replace(/\r\n/g,'\n').trim();
const target=path.join(root,'THIRD_PARTY_NOTICES.md');
function inventory(){
  const units=[],details=[];
  const platform={os:process.platform,cpu:process.arch};
  for (const [key,meta] of Object.entries(lock.packages)) {
    if (!key) continue;
    if (!meta.license) throw Error('Missing license field for '+key);
    if (meta.dev||Object.entries(platform).some(([k,v])=>meta[k]&&!meta[k].includes(v))) continue;
    const name=key.split('node_modules/').pop();
    if (!fs.existsSync(path.join(root,key,'package.json'))) throw Error('Dependency missing: '+name);
    const module=JSON.parse(read(key,'package.json'));
    if (meta.version!==module.version) throw Error('Version mismatch: '+name);
    const files=fs.readdirSync(path.join(root,key)).filter(f=>/^(license|licence|copying|notice)(?:[._-]|$)/i.test(f));
    const terms=files.map(f=>read(key,f));
    if(name==='isarray') terms.push(read(key,'README.md').split('## License').pop().replace(/&lt;/g,'<').replace(/&gt;/g,'>'));
    if(name==='pako') terms.push(read(key,'lib/zlib/inflate.js').split('var utils')[0].replace("'use strict';",'').trim());
    if(name==='tr46') terms.push(read('LICENSE').replace(/^Copyright .+$/m,'Copyright (c) Sebastian Mayr'));
    if(name.startsWith('@koromix/koffi-')) terms.push(read('node_modules/koffi/LICENSE.txt'));
    if(name.startsWith('@napi-rs/canvas-')) terms.push(read('node_modules/@napi-rs/canvas/LICENSE'));
    if(['onnxruntime-common','onnxruntime-node'].includes(name)){
      if(meta.version!=='1.31.1')throw Error('Refresh models/runtime notices for '+meta.version);
      terms.push(read('models/runtime/LICENSE.txt'));
      if(name==='onnxruntime-node')terms.push(read('models/runtime/ThirdPartyNotices.txt'));
    }
    if(name.startsWith('@tesseract.js-data/')){
      terms.push(read('LICENSE').replace(/^Copyright .+$/m,'Copyright (c) Balearica and Tesseract.js contributors'));
      terms.push('Tesseract trained data — Apache-2.0. See the full text under tesseract.js below.');
    }
    if(name==='pdfjs-dist') for(const dir of ['cmaps','iccs','standard_fonts','wasm']){
      for(const f of fs.readdirSync(path.join(root,key,dir)).filter(f=>/^LICENSE/i.test(f))) terms.push(dir+'/'+f+'\n'+read(key,dir,f));
    }
    if (!terms.length) throw Error('No license text for '+name);
    units.push(`| ${name} | ${meta.version} | ${meta.license} |`);
    details.push(name+' '+meta.version+'\n\n'+terms.join('\n\n'));
  }
  const index=[
    '# Third-party notices · 第三方许可声明','',
    'This inventory covers installed Windows x64 production dependencies in the npm lockfile. The app is licensed under [MIT](LICENSE). Each dependency retains its own license. The portable build includes a collected text file in `resources/third-party-licenses.txt`, plus Electron and Chromium notices.','',
    '本表列出 Windows x64 安装的生产依赖及包元数据声明。分发时保留各自的许可证。打包脚本会收集许可正文、PDF 附带的字体和编解码器声明。','',
    '| Package | Version | Declared license |','| --- | --- | --- |',...units,'',
    '- [TidyPet head detector](models/pet-head/NOTICE.txt) contains locally trained weights for single cat and dog portraits, distributed under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Training used the [Oxford-IIIT Pet Dataset](https://www.robots.ox.ac.uk/~vgg/data/pets/) from O. M. Parkhi, A. Vedaldi, A. Zisserman and C. V. Jawahar. The training images are excluded.',
    '- [U²-NetP](models/u2netp/NOTICE.txt) is an unmodified, bundled ONNX model. Its [Apache-2.0 license](models/u2netp/LICENSE.txt) and [rembg conversion project license](models/u2netp/LICENSE-rembg.txt) are included. ONNX Runtime 1.31.1 carries the [Microsoft MIT license](models/runtime/LICENSE.txt) and [third-party notices](models/runtime/ThirdPartyNotices.txt).',
    '- [Photo credits](docs/v0.7.0/photo-credits.md) identify the original creators and changes. The example kitten by Austin Kirk is supplied under CC BY 2.0. This license applies to the photo independently of the MIT source license.',
    '- Electron '+lock.packages['node_modules/electron'].version+' uses MIT. See `LICENSE.electron.txt` and `LICENSES.chromium.html` in the unpacked distribution for the runtime and its components, including Skia and Leptonica.',
    '- Microsoft Visual C++ x64 runtime files (msvcp140, msvcp140_1, msvcp140_atomic_wait, vcruntime140 and vcruntime140_1) are supplied unmodified alongside TidyPet.exe for offline inference. Copyright Microsoft Corporation. They are governed separately by the applicable [Microsoft redistribution terms](https://learn.microsoft.com/en-us/visualstudio/releases/2022/redistribution#visual-c-runtime-files). Redistributors need a licensed build environment. These libraries are not covered by the MIT license for TidyPet.',
    '- JSZip is used under its MIT option. Pako includes its zlib port notice. The older tr46 package identifies MIT in its manifest. See [upstream attribution](https://github.com/jsdom/tr46/blob/main/LICENSE.md).',
    '- The OCR package wrappers declare MIT. The [trained data](https://github.com/naptha/tessdata/blob/gh-pages/LICENSE) and [upstream Tesseract models](https://github.com/tesseract-ocr/tessdata/blob/main/LICENSE) carry Apache-2.0 terms. The [Skia license](https://skia.googlesource.com/skia/+/main/LICENSE) also applies to the graphics engine used by canvas.',
    '- The Windows FFmpeg '+pkg.devDependencies['@ffmpeg-installer/win32-x64']+' and FFprobe '+pkg.devDependencies['@ffprobe-installer/win32-x64']+' npm packages declare GPLv3 / GPL-3.0. They are local development tools for media export and verification. Neither executable is shipped in the app. Do not redistribute the development dependency tree as a portable release.',
    '- Build tools, Markdown previews and CI actions are development-only. Run `node scripts/notices.js --write` after dependency updates, review the upstream terms and inspect the unpacked files before distribution. This inventory does not certify the licensing of all transitive native code.','',
  ].join('\n');
  return {index,details};
}
function generate(){
  const {index,details}=inventory();
  if(process.argv.includes('--write')) fs.writeFileSync(target,index);
  if(read('THIRD_PARTY_NOTICES.md')!==index.trim()) throw Error('Update the inventory with node scripts/notices.js --write');
  const out=path.join(root,'dist','notices');
  fs.mkdirSync(out,{recursive:true});
  const extras=['models/pet-head/NOTICE.txt','models/u2netp/NOTICE.txt','models/u2netp/LICENSE.txt','models/u2netp/LICENSE-rembg.txt',
    'assets/examples/CREDITS.txt'].map(f=>f+'\n\n'+read(f));
  fs.writeFileSync(path.join(out,'third-party-licenses.txt'),[index,read('LICENSE'),...extras,...details].join('\n\n'+'='.repeat(70)+'\n\n')+'\n');
  console.log(details.length+' installed production packages. All lockfile entries have license metadata.');
}
if(require.main===module) generate();
module.exports={generate,inventory};
