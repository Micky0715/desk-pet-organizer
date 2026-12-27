'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {createCanvas,loadImage}=require('@napi-rs/canvas');
const {metrics,stats}=require('./metrics');
const {fit,compare}=require('./visualize');
const dir=(...parts)=>path.join(__dirname,...parts);
const sha=x=>crypto.createHash('sha256').update(x).digest('hex');
const manifest=fs.readFileSync(dir('manifest.jsonl'),'utf8').replace(/\r\n/g,'\n');
const checksum=sha(manifest);
if(checksum!=='b9cd85827a04fa466e9a9d26088cab9524a97723200720cd1210802ed7dae12f')throw Error('Frozen split changed');
const rows=manifest.trim().split('\n').map(r=>JSON.parse(r));
function input(file,hash){
 const b=fs.readFileSync(dir(file));
 if(sha(b)!==hash)throw Error('Wrong input '+file);
 return b;
}
// Run the original renderer algorithm without any changes, including its tolerance.
const browser={};
const code=fs.readFileSync(dir('../../src/renderer/creator/cutout.js'),'utf8');
require('node:vm').compileFunction(code,['window'])(browser);
const old=browser.cutout;
async function truth(row,w,h){
 const result=new Uint8Array(w*h);
 for(const mask of row.masks){
  const m=await loadImage(input('masks/'+mask.name,mask.sha256));
  if(Math.abs(m.width/m.height-w/h)>.045)throw Error('Mask aspect ratio '+row.case);
  const g=createCanvas(w,h).getContext('2d');
  g.imageSmoothingEnabled=false;g.drawImage(m,0,0,w,h);
  const data=g.getImageData(0,0,w,h).data;
  for(let i=0;i<w*h;i++)if(data[4*i])result[i]=1;
 }
 return result;
}
function diagnose(m){
 const problems=[];
 if(m.missing>.15)problems.push('subject');
 if(m.residue>.12)problems.push('background');
 if(m.boundaryF1!==null&&m.boundaryF1<.55)problems.push('outline');
 if(m.area>.985&&m.truthArea<.985)problems.push('opaque');
 if(m.area<.012)problems.push('empty');
 return {proxyUsable:m.iou>=.80&&(m.boundaryF1===null||m.boundaryF1>=.55),problems};
}
function summary(scores){
 const summarize=q=>Object.fromEntries(['iou','dice','precision','recall','boundaryF1','missing','residue','ms','cpuMs','rssMiB'].map(key=>[key,stats(q.map(r=>r[key]).filter(Number.isFinite))]));
 return {n:scores.length,proxyUsable:scores.filter(x=>x.proxyUsable).length,...summarize(scores)};
}
async function run(){
 const provider=process.argv[2]||'baseline';
 const isOld=provider==='baseline';
 const trial=process.argv.includes('--development');
 if(!['baseline','u2netp','u2net','isnet'].includes(provider))throw Error('unsupported variant');
 const verify=process.argv.includes('--verify');
 const label=provider+(trial?'-dev':'');
 for(const key of ['reports','comparisons/'+label,'predictions/'+label])fs.mkdirSync(dir(key),{recursive:true});
 const measured=[],tStart=performance.now();
 const engine=isOld?null:await require('../../src/vision/onnx-segmenter').create(provider);
 const coldMs=performance.now()-tStart;
 for(const row of rows.filter(x=>!trial||x.split==='development')){
  const pic=await loadImage(input(row.file,row.sha256));
  const k=Math.min(1,720/Math.max(pic.width,pic.height));
  const w=Math.max(1,Math.round(pic.width*k)),h=Math.max(1,Math.round(pic.height*k));
  const canvas=createCanvas(w,h),g=canvas.getContext('2d');
  g.drawImage(pic,0,0,w,h);
  const rgba=g.getImageData(0,0,w,h);
  const gt=await truth(row,w,h);
  const t=performance.now(),base=process.cpuUsage();
  let raw;
  if(isOld)old.removeBackground(rgba,46);
  else{
    raw=await engine.segment(rgba);
    for(let p=0;p<w*h;p++)rgba.data[p*4+3]=raw.alpha[p];
  }
  const ms=performance.now()-t,cost=process.cpuUsage(base);
  const rssMiB=process.memoryUsage.rss()/1048576;
  const alpha=Uint8Array.from({length:w*h},(_,i)=>Number(rgba.data[i*4+3]>=128));
  const m=metrics(alpha,gt,w,h);
  g.putImageData(rgba,0,0);
  const bounds=old.opaqueBounds(canvas);
  const file=row.case+'.png';
  const output='predictions/'+label+'/'+file;
  const board='comparisons/'+label+'/'+file;
  const png=canvas.toBuffer('image/png');
  if(verify){
    if(sha(fs.readFileSync(dir(output)))!==sha(png))throw Error('Output mismatch '+row.case);
  }else{
    fs.writeFileSync(dir(output),png);
    fs.writeFileSync(dir(board),compare('#'+row.case,pic,canvas,bounds,label));
  }
  const {id,subject,split,background,difficulty}=row;
  measured.push({case:row.case,id,subject,split,background,difficulty,output,board,w,h,ms,rssMiB,cpuMs:(cost.user+cost.system)/1e3,...m,...diagnose(m),warnings:raw?.warnings||[]});
  if(measured.length%10===0)console.log(label,measured.length);
  canvas.width=1;
 }
 const peakRssMiB=process.resourceUsage().maxRSS/1024;
 await engine?.dispose();
 const subsets={};
 for(const key of ['development','test']){
  const set=measured.filter(x=>x.split===key);
  if(set.length)subsets[key]=summary(set);
 }
 const result={provider,checksum,coldMs,peakRssMiB,sourceSha256:isOld?sha(code):undefined,all:summary(measured),subsets,measured};
 if(verify)console.log('Matched all',measured.length,'original PNGs byte for byte');
 const separate=process.argv.find(a=>a.startsWith('--report='))?.slice(9);
 const destination=separate||dir('reports',label+(verify?'-verify':'')+'.json');
 fs.writeFileSync(destination,JSON.stringify(result,null,2)+'\n',separate?{flag:'wx'}:{});
 const s=subsets.test||subsets.development;
 console.log(JSON.stringify({n:s.n,coldMs,peakRssMiB,ms:s.ms,iou:s.iou.mean,bf:s.boundaryF1.mean,proxy:s.proxyUsable}));
}
if(require.main===module)run().catch(e=>{console.error(e);process.exitCode=1;});
module.exports={rows,truth,summary,sha,dir};
