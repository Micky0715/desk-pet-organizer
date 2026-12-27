'use strict';
// Small, synthetic Office packages. Never read a file from the actual desktop.
const fs=require('node:fs/promises');
const path=require('node:path');
const JSZip=require('jszip');
const {createExtractor}=require('../../src/core/extractors');
const {fileIdentity}=require('../../src/core/locations');
const {folderName}=require('../../src/core/topics');

async function office(text,ext) {
  const zip=new JSZip();
  const xml='http://schemas.openxmlformats.org/';
  const rel=xml+'officeDocument/2006/relationships';
  const esc=t=>t.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  const relation=(type,target)=>'<Relationships xmlns="'+xml+'package/2006/relationships"><Relationship Id="rId1" Type="'+rel+'/'+type+'" Target="'+target+'"/></Relationships>';
  const rows=text.split('\n').map(esc);
  const word=ext==='.docx';
  const doc=word?'word/document.xml':'xl/workbook.xml';
  const content=(part,type)=>'<Override PartName="/'+part+'" ContentType="application/vnd.openxmlformats-officedocument.'+type+'+xml"/>';
  zip.file('[Content_Types].xml','<Types xmlns="'+xml+'package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>'+
    content(doc,word?'wordprocessingml.document.main':'spreadsheetml.sheet.main')+
    (word?'':content('xl/worksheets/sheet1.xml','spreadsheetml.worksheet'))+'</Types>');
  zip.file('_rels/.rels',relation('officeDocument',doc));
  if (word) {
    zip.file(doc,'<w:document xmlns:w="'+xml+'wordprocessingml/2006/main"><w:body>'+
      rows.map(t=>'<w:p><w:r><w:t>'+t+'</w:t></w:r></w:p>').join('')+'</w:body></w:document>');
  } else {
    const ns=xml+'spreadsheetml/2006/main';
    zip.file(doc,'<workbook xmlns="'+ns+'" xmlns:r="'+rel+'"><sheets><sheet name="Sheet" sheetId="1" r:id="rId1"/></sheets></workbook>');
    zip.file('xl/_rels/workbook.xml.rels',relation('worksheet','worksheets/sheet1.xml'));
    zip.file('xl/worksheets/sheet1.xml','<worksheet xmlns="'+ns+'"><sheetData>'+
      rows.map((s,i)=>'<row r="'+(i+1)+'"><c r="A'+(i+1)+'" t="inlineStr"><is><t>'+s+'</t></is></c></row>').join('')+'</sheetData></worksheet>');
  }
  zip.forEach((_,entry)=>{entry.date=new Date(2025,0,1);});
  return zip.generateAsync({type:'nodebuffer',compression:'DEFLATE'});
}

async function build(dir,list) {
  const files=[],bytes=new Map(),mockOcr=new Map();
  await fs.mkdir(dir);
  for(const c of list) {
    const name=folderName(c.name),file=path.join(dir,name),ext=path.extname(name);
    const data=!c.broken && ['.docx','.xlsx'].includes(ext)?await office(c.body,ext):Buffer.from(c.body);
    // Images are OCR boundary fixtures, never passed to an image decoder.
    // Executable extensions are inert strings. No fixture is ever launched.
    await fs.writeFile(file,data,{flag:'wx'});
    const when=new Date(Date.UTC(2025,0,1,0,c.minute));
    await fs.utimes(file,when,when);
    files.push({name,ext,path:file,...fileIdentity(await fs.stat(file))});
    bytes.set(name,data);
    if (c.ocr) mockOcr.set(name,c.ocr==='injected'?
      {ok:true,method:'ocr',label:'OCR',text:c.body,confidence:81}:
      {ok:false,method:'ocr',label:'OCR',error:'内容无法识别'});
  }
  return {files,bytes,getExtractor:()=>{
    const reader=createExtractor();
    return {canRead:e=>e!=='.png'?reader.canRead(e):true,
      read:async (f,l)=>f.ext!=='.png'?reader.read(f,l):
        mockOcr.get(f.name)||{ok:false,unsupported:true,method:'none'}};
  }};
}
module.exports={build,office};
