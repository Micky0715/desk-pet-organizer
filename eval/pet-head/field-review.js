'use strict';
// Capture private per-image evidence. Run the old regression set BEFORE choosing
// a candidate. The held-out run requires a frozen manifest and annotations.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const {createCanvas}=require('@napi-rs/canvas');
const {renderInput,play}=require('../../scripts/buddy-showcase');
const {createHead}=require('../../src/vision/head-detector');
const {dispose}=require('../../src/vision/provider');
const project=path.resolve(__dirname,'../..');
const sha=data=>createHash('sha256').update(data).digest('hex');
function outside(directory){
  const real=fs.realpathSync(directory);
  const rel=path.relative(project,real);
  assert.ok(path.isAbsolute(rel)||rel.startsWith('..'+path.sep),'Evidence must stay outside the repository');
  return real;
}
function sourceRows(set){
  if(set==='regression'){
    const src=path.join(project,'eval/pet-cutout');
    const examples=new Set(require('../../docs/v0.8.0/visual-inputs.json').photos.map(x=>x.input));
    const rows=fs.readFileSync(path.join(src,'manifest.jsonl'),'utf8').trim().split('\n')
      .map(line=>JSON.parse(line)).filter(x=>!examples.has(x.sha256));
    assert.equal(rows.length,76);
    return rows.map(r=>({file:path.join(src,r.file),id:r.case,sha256:r.sha256,
      subjects:r.masks.length>1?Array(r.masks.length).fill(r.subject):[r.subject],group:r.subject,
      difficulty:r.difficulty,source:r.source,license:r.license}));
  }
  const dir=outside(set);
  const manifest=fs.readFileSync(path.join(dir,'selected.jsonl'));
  const lock=JSON.parse(fs.readFileSync(path.join(dir,'lock.json'),'utf8'));
  assert.equal(sha(manifest),lock.images);
  assert.equal(sha(fs.readFileSync(path.join(dir,'heads.json'))),lock.heads);
  assert.equal(sha(fs.readFileSync(path.join(dir,'candidate.json'))),lock.candidate);
  assert.equal(sha(fs.readFileSync(path.join(project,'models/experiments/field-v1.json'))),lock.candidate);
  const rows=manifest.toString('utf8').trim().split('\n').map(s=>JSON.parse(s));
  assert.equal(rows.length,200);
  assert.equal(new Set(rows.map(row=>row.sha256)).size,rows.length);
  return rows.map((r,i)=>{
    assert.match(r.id,/^[0-9a-f]{16}$/);
    return {...r,id:i+1,openImage:r.id,file:path.join(dir,'originals',r.id+'.jpg')};
  });
}
function coverage(cut,box){
  const {x,y,w,h}=box;
  const data=cut.getContext('2d').getImageData(x,y,w,h).data;
  let central=0,n=0,total=0;
  for(let i=0;i<h;i++)for(let j=0;j<w;j++){
    const a=data[4*(i*w+j)+3]/255;
    total+=a;
    if(i>h*.25&&i<h*.75&&j>w*.25&&j<w*.75){central+=a;n++;}
  }
  return {center:central/Math.max(1,n),whole:total/(w*h)};
}
function png(file,canvas){fs.writeFileSync(file,canvas.toBuffer('image/png'));}
async function review(detector,out,row){
  const {file,...meta}=row;
  const input=fs.readFileSync(file);
  assert.equal(sha(input),meta.sha256);
  const dir=path.join(out,String(row.id).padStart(3,'0'));
  fs.mkdirSync(dir);
  fs.writeFileSync(path.join(dir,'source.jpg'),input);
  let variants,headMs,recheckMs=0,candidate;
  const observe={locate:async image=>{
    const t=performance.now();
    variants=await detector.compare(image);
    headMs=performance.now()-t;
    if(row.openImage){
      const {experiment}=require('./recheck');
      const at=performance.now();
      candidate=await experiment(detector,image,variants);
      recheckMs=performance.now()-at;
    }
    return variants.selected;
  }};
  const start=performance.now();
  let record;
  try{
    const result=await renderInput(observe,input);
    const previewMs=performance.now()-start;
    const {w,h,auto,guess,original,cut,base,box,provider}=result;
    const canvas=createCanvas(220,212);
    if(auto)play(canvas.getContext('2d'),auto,'IDLE',0,110,198,154);
    record={...meta,w,h,provider,variants,proposal:guess,base,box,coverage:coverage(cut,box),
      body:guess?.body||'other',style:auto?.style,rendered:!!auto,headMs,previewMs,candidate,recheckMs,rss:process.memoryUsage.rss()};
    png(path.join(dir,'segmented.png'),cut);
    png(path.join(dir,'companion.png'),canvas);
    if(auto)png(path.join(dir,'portrait.png'),auto.image);
    const g=original.getContext('2d');
    for(const [b,color] of [[variants?.peak?.box,'#f27851'],[box,'#00edac']]){
      if(!b)continue;
      g.lineWidth=Math.max(2,Math.max(w,h)/220);
      g.strokeStyle=color;g.strokeRect(b.x,b.y,b.w,b.h);
    }
    png(path.join(dir,'regions.png'),original);
    for(const c of [original,cut,auto?.image,canvas,result.full.image])if(c)c.width=1;
  }catch(error){
    record={...meta,variants,body:'other',rendered:false,headMs,candidate,recheckMs,
      previewMs:performance.now()-start,rss:process.memoryUsage.rss(),error:error.message};
  }
  fs.writeFileSync(path.join(dir,'result.json'),JSON.stringify(record,null,2)+'\n');
  return record;
}
async function main(){
  const [set,destination]=process.argv.slice(2);
  const rows=sourceRows(set);
  const parent=outside(path.dirname(destination));
  const out=path.join(parent,path.basename(destination));
  fs.mkdirSync(out);
  const detector=await createHead();
  const records=[];
  try{
    for(const row of rows){
      const record=await review(detector,out,row);
      fs.appendFileSync(path.join(out,'results.jsonl'),JSON.stringify(record)+'\n');
      records.push(record);
      if(records.length%8===0){
        global.gc?.();
        console.log('[field]',records.length,'of',rows.length, 'RSS MiB',Math.round(record.rss/1048576));
      }
    }
  }finally{await detector.dispose();await dispose();}
  console.log('Completed',records.length,'rendered',records.filter(r=>r.rendered).length,
    'errors',records.filter(r=>r.error).length,'head model',require('../../src/vision/head-model.json').sha256);
  assert.ok(records.some(r=>r.rendered));
}
if(require.main===module)main().then(()=>process.exit(0),e=>{console.error(e);process.exit(1);});
module.exports={coverage,sourceRows,review};
