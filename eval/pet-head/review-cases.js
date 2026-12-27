'use strict';
// Frozen, post-development check against all remaining licensed photos in
// the local segmentation cache. Only the numerical record is shareable.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const {createCanvas}=require('@napi-rs/canvas');
const {renderInput,play,original}=require('../../scripts/buddy-showcase');
const {text,round}=require('../../scripts/demo/desktop');
const {createHead}=require('../../src/vision/head-detector');
const {dispose}=require('../../src/vision/provider');
const model=require('../../src/vision/head-model.json');
const input=path.resolve(__dirname,'../pet-cutout');
const out=path.resolve(__dirname,'../../dist/v0.8.0-checks/head-review');
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const hash=file=>sha(fs.readFileSync(file));
const examples=new Set(require('../../docs/v0.8.0/visual-inputs.json').photos.map(p=>p.input));
const manifest=path.join(input,'manifest.jsonl');
const all=fs.readFileSync(manifest,'utf8').trim().split('\n').map(line=>JSON.parse(line));
const cases=all.filter(r=>!examples.has(r.sha256));
assert.equal(examples.size,6);
assert.equal(cases.length,76);
assert.equal(new Set(cases.map(r=>r.sha256)).size,76);
assert.equal(new Set(cases.map(r=>r.case)).size,76);
function record(canvas,index,row,result){
  const g=canvas.getContext('2d'),x=440*(index%3),y=218*Math.floor(index/3);
  const {box,auto,guess,provider}=result;
  const body=guess?.body||'other';
  const caption='#'+row.case+'    '+row.subject+'   /   '+(guess?body:'fallback')+(auto?'':'   empty');
  round(g,x+3,y+3,434,212,14,Math.floor(index/3)%2?'#fbefde':'#e0f4e9');
  text(g,caption,x+14,y+18,17,'#154d40',640);
  original(g,{original:result.original,meta:{auto:box}},x+110,y+122,205,166,true);
  if(auto)play(g,auto,'IDLE',0,x+324,y+198,173);
  return {case:row.case,subject:row.subject,provider,box,proposal:!!guess,body,rendered:!!auto,
    multipleLabels:row.masks.length>1,difficulty:row.difficulty};
}
async function main(){
  fs.mkdirSync(out,{recursive:true});
  const detector=await createHead(),results=[];
  try{
    for(let start=0;start<cases.length;start+=12){
      const rows=cases.slice(start,start+12);
      const canvas=createCanvas(1320,Math.ceil(rows.length/3)*218);
      for(const [i,row] of rows.entries()){
        assert.match(row.file,/^images\/[\da-f]{16}\.jpg$/);
        const bytes=fs.readFileSync(path.join(input,row.file));
        assert.equal(sha(bytes),row.sha256);
        const result=await renderInput(detector,bytes);
        results.push(record(canvas,i,row,result));
        for(const c of [result.original,result.cut,result.auto?.image,result.full.image])if(c)c.width=1;
      }
      fs.writeFileSync(path.join(out,'sheet-'+(1+start/12)+'.png'),canvas.toBuffer('image/png'));
      console.log('[review]',results.length,'of',cases.length);
    }
  }finally{await detector.dispose();await dispose();}
  const summary={photos:results.length,cat:results.filter(x=>x.subject==='cat').length,
    dog:results.filter(x=>x.subject==='dog').length,proposals:results.filter(x=>x.proposal).length,
    rendered:results.filter(x=>x.rendered).length,same:results.filter(x=>x.body===x.subject).length,
    different:results.filter(x=>x.body!=='other'&&x.body!==x.subject).length,
    generic:results.filter(x=>x.body==='other').length};
  const report={model:model.sha256,manifest:hash(manifest),
    crop:hash(require.resolve('../../src/renderer/creator/head')),summary,results};
  fs.writeFileSync(path.join(out,'field.json'),JSON.stringify(report,null,2)+'\n');
  console.log(summary);
}
if(require.main===module)main().then(()=>process.exit(),e=>{console.error(e);process.exit(1);});
