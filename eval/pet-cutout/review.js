'use strict';
// Offline visual QA for a frozen comparison. This reads the same white,
// black and 132 px renders as the single-case sheets, without re-inference.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {createCanvas,loadImage}=require('@napi-rs/canvas');
const root=__dirname;
const reports=path.join(root,'reports');
const out=path.join(root,'comparisons','review');

function cases(){
  const get=engine=>JSON.parse(fs.readFileSync(path.join(reports,engine+'.json'),'utf8'));
  const first=get('baseline'),second=get('u2netp');
  assert.equal(first.checksum,second.checksum);
  assert.equal(first.measured.length,82);
  const ids=r=>r.measured.map(x=>[x.case,x.id,x.split,x.w,x.h]);
  assert.deepEqual(ids(first),ids(second));
  const keys=first.measured.map(r=>r.case);
  assert.equal(new Set(keys).size,keys.length);
  assert.ok(keys.every(x=>Number.isSafeInteger(x)&&x>0));
  return keys;
}

function form(ids){
  const headers=['case','method','body','ears','tail','paws','fur','edge_colour',
    'background_removal','transparency','recognisable_132px','ready_as_is','manual_fix','notes'];
  const lines=[headers,...ids.flatMap(id=>['baseline','u2netp'].map(method=>
    [id,method,...Array(headers.length-2).fill('')]))];
  return lines.map(line=>line.join(',')).join('\r\n')+'\r\n';
}

async function sheet(ids,page){
  const width=204,height=180;
  const canvas=createCanvas(52+7*width,40+ids.length*height);
  const g=canvas.getContext('2d');
  g.fillStyle='#f4f3ea';g.fillRect(0,0,canvas.width,canvas.height);
  g.fillStyle='#10463e';g.font='bold 16px Arial';
  const tags=['Photo','Old / white','Old / black','Old / 132px','U2NetP / white','U2NetP / black','U2NetP / 132px'];
  for(const [n,label] of tags.entries())g.fillText(label,60+n*width,25);
  for(const [i,id] of ids.entries()){
    const y=i*height+37;
    g.fillText('#'+id,8,y+height/2);
    for(const [j,engine] of ['baseline','u2netp'].entries()){
      const src=await loadImage(path.join(root,'comparisons',engine,id+'.png'));
      assert.deepEqual([src.width,src.height],[1264,294]);
      const put=(col,slot)=>{
        const x=52+slot*width;
        // Preserve the desktop crop at native size, including the edge pixels.
        if(col===4)g.drawImage(src,16+4*248+19,42+34,200,176,x,y,200,176);
        else g.drawImage(src,16+col*248,42,238,210,x,y,200,176);
      };
      if(!j)put(0,0);
      put(2,1+j*3);put(3,2+j*3);put(4,3+j*3);
    }
  }
  fs.writeFileSync(path.join(out,'pair-'+String(page).padStart(2,'0')+'.jpg'),canvas.toBuffer('image/jpeg',95));
  canvas.width=1;
}

async function main(){
  const keys=cases();
  fs.mkdirSync(out,{recursive:true});
  for(let i=0;i<keys.length;i+=6)await sheet(keys.slice(i,i+6),1+i/6);
  const file=path.join(reports,'review-form.csv');
  // A reviewer may have added observations since the last run.
  if(!fs.existsSync(file))fs.writeFileSync(file,form(keys),{flag:'wx'});
  console.log('Paired',keys.length,'cases. Review sheets in comparisons/review. The optional form is never overwritten.');
}
if(require.main===module)main().catch(e=>{console.error(e);process.exitCode=1;});
module.exports={form,cases};
