'use strict';
// Compare raw proposals in the actual CPU runtime before mask fitting. Only
// aggregate numbers are written. Training pictures stay in the ignored cache.
const path=require('node:path');
const fs=require('node:fs');
const {spawnSync}=require('node:child_process');
const {createHead}=require('../../src/vision/head-detector');
const manifest=require('../../src/vision/head-model.json');
const cache=path.resolve(process.env.TIDYPET_HEAD_CACHE||path.join(__dirname,'../../dist/pet-head-dev'));
const test=process.argv.includes('--test');
const group=test?'test':'dev';
const side=160, stride=side*side*3+20;
function rows(){
  const program=`
import sys, numpy as np, zipfile
path=sys.argv[2]
with np.load(path) as arr:
    labels=arr['labels']
    selected=np.where(arr['splits']==int(sys.argv[1]))[0]
with zipfile.ZipFile(path) as z, z.open('inputs.npy') as f:
    assert np.lib.format.read_magic(f)==(1,0)
    shape,order,dtype=np.lib.format.read_array_header_1_0(f)
    assert shape[1:]==(160,160,3) and dtype==np.uint8 and not order
    start=f.tell()
    for i in selected:
        f.seek(start+int(i)*160*160*3)
        sys.stdout.buffer.write(labels[i].astype('<f4').tobytes())
        sys.stdout.buffer.write(f.read(160*160*3))
`;
  const r=spawnSync('python',['-B','-c',program,test?'2':'1',path.join(cache,'boxes.npz')],{cwd:path.resolve(__dirname,'../..'),
    env:{...process.env,OPENBLAS_NUM_THREADS:'1'},maxBuffer:40*1024*1024,windowsHide:true});
  if(r.status!==0)throw r.error||Error(r.stderr.toString());
  if(!r.stdout.length||r.stdout.length%stride!==0)throw Error('Invalid validation rows');
  return r.stdout;
}
function score(row,proposal){
  const [cx,cy,w,h,animal]=row.map((v,i)=>i===4?v:v*side);
  if(!proposal)return {iou:0,animal,right:false,missing:true,unknown:true};
  const {box:b}=proposal;
  const axis=(a,w,b,h)=>Math.max(0,Math.min(a+w,b+h)-Math.max(a,b));
  const common=axis(cx-w/2,w,b.x,b.w)*axis(cy-h/2,h,b.y,b.h);
  return {iou:common/(w*h+b.w*b.h-common),animal,
    right:(proposal.probability>=.5)===!!animal,unknown:proposal.body==='other',missing:false};
}
function summary(all){
  const mean=f=>+(all.reduce((s,row)=>s+Number(f(row)),0)/all.length).toFixed(5);
  return {n:all.length,iou:mean(r=>r.iou),at50:mean(r=>r.iou>=.5),species:mean(r=>r.right),
    unknown:all.filter(r=>r.unknown).length,missing:all.filter(r=>r.missing).length};
}
async function main(){
  const data=rows(),n=data.length/stride,head=await createHead();
  const result={};
  const rgba=new Uint8ClampedArray(side*side*4).fill(255);
  const t0=performance.now();
  try{
    for(let k=0;k<n;k++){
      const start=k*stride,row=Array.from({length:5},(_,i)=>data.readFloatLE(start+4*i));
      for(let j=0;j<side*side;j++){
        const i=start+20+j*3;
        rgba[j*4]=data[i];rgba[j*4+1]=data[i+1];rgba[j*4+2]=data[i+2];
      }
      const image={width:side,height:side,data:rgba};
      const p=await head.compare(image);
      p.reviewed=await head.locate(image);
      for(const [key,guess] of Object.entries(p))(result[key]??=[]).push(score(row,guess));
    }
  }finally{await head.dispose();}
  const report={group,model:manifest.sha256,msPerImage:+((performance.now()-t0)/n).toFixed(3)};
  for(const [key,values] of Object.entries(result)){
    report[key]={all:summary(values),cats:summary(values.filter(r=>!r.animal)),dogs:summary(values.filter(r=>r.animal))};
    console.log(key,report[key].all);
  }
  const output=path.join(cache,'onnx-'+group+'.json');
  fs.writeFileSync(output,JSON.stringify(report,null,2)+'\n');
  console.log(group,report.msPerImage,'ms per validation input including baseline and production passes');
}
main().catch(e=>{console.error(e);process.exitCode=1;});
