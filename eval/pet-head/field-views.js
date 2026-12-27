'use strict';
// Paired experiments on the 76 retrospective cases. Save raw votes even when
// a crop is too far away to safely vote on the proposed face.
const fs=require('node:fs');
const path=require('node:path');
const {decode}=require('../../src/vision/preprocessing');
const {createHead}=require('../../src/vision/head-detector');

const {crop,overlap,zoom}=require('../../src/vision/head-review');
async function main(){
  const dir=path.resolve(process.argv[2]);
  const rows=fs.readFileSync(path.join(dir,'results.jsonl'),'utf8').trim().split('\n').map(JSON.parse);
  if(rows.length!==76)throw Error('Retrospective set only');
  const detector=await createHead();
  try{
    for(const row of rows){
      const img=await decode(fs.readFileSync(path.join(dir,String(row.id).padStart(3,'0'),'source.jpg')));
      for(const k of [1.4,1.8,2.2])row.variants['crop'+k]=await zoom(detector,img,row.proposal,k);
    }
  }finally{await detector.dispose();}
  fs.writeFileSync(path.join(dir,'views.json'),JSON.stringify(rows,null,2)+'\n');
  for(const method of ['selected','peak','local','flip','fused','crop1.4','crop1.8','crop2.2']){
    let right=0,wrong=0,other=0;
    const corrected=[],regressed=[];
    for(const row of rows){
      const g=row.variants[method];
      const use=g&&(g.overlap===undefined||g.overlap>=.36)?g:row.proposal;
      const res=use?.body||'other';
      if(res===row.group){right++;if(row.body!==row.group)corrected.push(row.id);}
      else{
        if(res==='other')other++;else wrong++;
        if(row.body===row.group)regressed.push(row.id);
      }
    }
    console.log(method,{right,wrong,other,corrected,regressed});
  }
}
if(require.main===module)main().then(()=>process.exit(0),e=>{console.error(e);process.exit(1);});
module.exports={crop,overlap,zoom};
