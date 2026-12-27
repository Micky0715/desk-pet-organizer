'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const os=require('node:os');
const JSZip=require('jszip');
const {createExtractor}=require('../src/core/extractors');
function file(location) {
  const {size,mtimeMs,ctimeMs,ino,dev}=fs.statSync(location);
  return {path:location,ext:path.extname(location),size,mtimeMs,ctimeMs,ino,dev};
}
test('bundled real text PDF and scanned PDF reach their respective extraction paths',async()=>{
  const root=path.resolve(__dirname,'../sample/desktop');
  const reader=createExtractor();
  const text=await reader.read(file(path.join(root,'最终版_v3.pdf')));
  assert.equal(text.method,'pdf-text');
  assert.match(text.text,/A102/);
  const scan=await reader.read(file(path.join(root,'scan001.pdf')));
  assert.equal(scan.method,'pdf-ocr');
  assert.match(scan.error,/OCR/);
});
test('shared concurrent reads, changed identity, oversized expanded XML and OCR failure',async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'TidyBound-'));
  t.after(()=>{
    if(path.dirname(dir)===os.tmpdir() && path.basename(dir).startsWith('TidyBound-')) fs.rmSync(dir,{recursive:true,force:true});
  });
  const image=path.join(dir,'example.png');
  fs.writeFileSync(image,'synthetic');
  let n=0;
  const reader=createExtractor({ocr:async()=>{n++;return {text:'X',confidence:0};}});
  const f=file(image);
  const results=await Promise.all([reader.read(f),reader.read(f)]);
  assert.equal(n,1);
  assert.equal(results[0].ok,false);
  await reader.read({...f,ino:f.ino+11});
  assert.equal(n,2);
  const zip=new JSZip();
  zip.file('word/document.xml','a'.repeat(12*1024*1024+1));
  const dst=path.join(dir,'too-big.docx');
  fs.writeFileSync(dst,await zip.generateAsync({type:'nodebuffer',compression:'DEFLATE'}));
  assert.equal((await reader.read(file(dst))).ok,false);
});

test('a corrupt image goes to review without crashing the real OCR worker queue',async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'TidyOcrRetry-'));
  const {createOcr}=require('../src/main/ocr');
  const ocr=createOcr(dir);
  t.after(async()=>{
    await ocr.terminate();
    if(path.dirname(dir)===os.tmpdir() && path.basename(dir).startsWith('TidyOcrRetry-')) {
      fs.rmSync(dir,{recursive:true,force:true,maxRetries:3});
    }
  });
  const broken=path.join(dir,'broken.png');
  const valid=path.resolve(__dirname,'../sample/desktop/IMG_0082.png');
  const original=fs.readFileSync(valid);
  fs.writeFileSync(broken,'synthetic broken image',{flag:'wx'});
  const reader=createExtractor({ocr:bytes=>ocr.recognize(bytes)});
  const [bad,good]=await Promise.all([reader.read(file(broken)),reader.read(file(valid))]);
  assert.equal(bad.ok,false);
  assert.equal(bad.unreadable,true);
  assert.ok(good.ok,good.error);
  assert.match(good.text,/B205/);
  assert.equal(fs.readFileSync(broken,'utf8'),'synthetic broken image');
  assert.deepEqual(fs.readFileSync(valid),original);
});
