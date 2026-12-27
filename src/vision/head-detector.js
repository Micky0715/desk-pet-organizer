'use strict';
const fs=require('node:fs/promises');
const path=require('node:path');
const {createHash}=require('node:crypto');
const {createCanvas}=require('@napi-rs/canvas');
const side=160, grid=20, cells=grid*grid;
const sigmoid=x=>1/(1+Math.exp(-x));
function modelFile(){
  const app=path.resolve(__dirname,'../..');
  return path.join(path.basename(app)==='app.asar'?path.dirname(app):app,'models','pet-head','pet-head.onnx');
}
function inputFor({width,height,data}){
  const scale=side/Math.max(width,height);
  const rw=Math.max(1,Math.round(scale*width)),rh=Math.max(1,Math.round(scale*height));
  const left=(side-rw)>>1,top=(side-rh)>>1;
  const original=createCanvas(width,height),src=original.getContext('2d');
  const pixels=src.createImageData(width,height);pixels.data.set(data);src.putImageData(pixels,0,0);
  const target=createCanvas(side,side),g=target.getContext('2d');
  g.fillStyle='#7f7f7f';g.fillRect(0,0,side,side);g.imageSmoothingQuality='high';
  g.drawImage(original,left,top,rw,rh);
  const rgba=g.getImageData(0,0,side,side).data,input=new Float32Array(3*side*side);
  for(let i=0;i<side*side;i++)for(let c=0;c<3;c++)input[i+c*side*side]=rgba[4*i+c]/127.5-1;
  original.width=target.width=1;
  return {input,width,height,rw,rh,left,top};
}
function species(probability){
  return probability>.62?'dog':probability<.38?'cat':'other';
}
function decodeProposals(data,{width,height,rw,rh,left,top},pool=false){
  if(data.length!==6*cells||Math.min(width,height)<32)return null;
  let peak=0;
  for(let i=1;i<cells;i++)if(data[i]>data[peak])peak=i;
  const score=sigmoid(data[peak]);
  if(!Number.isFinite(score)||score<.30)return null;
  // Neighbouring cells regress the same centre. Blend close votes in grid
  // space without averaging two different animals into a box between them.
  const u=peak%grid,v=Math.floor(peak/grid),radius=pool?1:0;
  let sum=0,x=0,y=0,lw=0,lh=0,logit=0;
  for(let j=Math.max(0,v-radius);j<=Math.min(grid-1,v+radius);j++){
    for(let i=Math.max(0,u-radius);i<=Math.min(grid-1,u+radius);i++){
      const value=k=>data[j*grid+i+k*cells];
      const weight=Math.exp(1.55*(value(0)-data[peak]));
      if(weight<.04)continue;
      x+=weight*(i+.5+2*value(1));y+=weight*(j+.5+2*value(2));
      lw+=weight*value(3);lh+=weight*value(4);logit+=weight*value(5);sum+=weight;
    }
  }
  const probability=sigmoid(logit/sum);
  const cx=(x*8/sum-left)*width/rw,cy=(y*8/sum-top)*height/rh;
  const w=.3*side*Math.exp(lw/sum)*width/rw,h=.3*side*Math.exp(lh/sum)*height/rh;
  if(![cx,cy,w,h,probability].every(Number.isFinite)||cx<0||cy<0||cx>width||cy>height||
     w>width*1.35||h>height*1.35||Math.min(w,h)<5)return null;
  return {box:{x:cx-w/2,y:cy-h/2,w,h},score,body:species(probability),probability};
}
function reflect({input,...meta}){
  const out=new Float32Array(input.length);
  for(let i=0;i<input.length;i+=side)for(let x=0;x<side;x++)out[i+x]=input[i+side-x-1];
  return {...meta,input:out,left:side-meta.left-meta.rw};
}
function combine(direct,reverse,width){
  if(!reverse)return direct;
  const b={...reverse.box,x:width-reverse.box.x-reverse.box.w};
  const reflected={...reverse,box:b};
  if(!direct)return reflected;
  const a=direct.box;
  const dx=Math.abs((b.x+b.w/2)-(a.x+a.w/2)),dy=Math.abs((b.y+b.h/2)-(a.y+a.h/2));
  if(dx>.38*(a.w+b.w)||dy>.38*(a.h+b.h))return reverse.score>direct.score?reflected:direct;
  const t=reverse.score**2/(direct.score**2+reverse.score**2);
  const blend=(x,y)=>x+(y-x)*t;
  const probability=blend(direct.probability,reverse.probability);
  const box=Object.fromEntries(['x','y','w','h'].map(k=>[k,blend(a[k],b[k])]));
  return {box,score:blend(direct.score,reverse.score),body:species(probability),probability};
}
async function createHead(file=modelFile(),{review=true}={}){
  const {sha256,bytes}=require('./head-model.json');
  const raw=await fs.readFile(file);
  if(raw.length!==bytes||createHash('sha256').update(raw).digest('hex')!==sha256)throw Error('头部模型校验失败');
  const ort=require('onnxruntime-node');
  const session=await ort.InferenceSession.create(raw,{executionProviders:['cpu'],intraOpNumThreads:2,
    interOpNumThreads:1,executionMode:'sequential',enableMemPattern:false,logSeverityLevel:3});
  async function forward(inputs,measurements){
    const rgb=new ort.Tensor('float32',inputs.input,[1,3,side,side]);
    let out;
    try{
      out=(await session.run({rgb})).proposals;
      if(out.dims.join()!=='1,6,20,20')throw Error('头部模型输出无效');
      if(measurements)measurements.push(require('./head-evidence').measure(out.data));
      return {peak:decodeProposals(out.data,inputs),local:decodeProposals(out.data,inputs,true)};
    }finally{out?.dispose();rgb.dispose();}
  }
  async function compare(image,measurements){
    const inputs=inputFor(image),direct=await forward(inputs,measurements),reverse=await forward(reflect(inputs),measurements);
    const fused=combine(direct.local,reverse.local,image.width);
    // On the development set a second view improves the rectangle, while
    // the unreflected local vote classifies cats and dogs more accurately.
    // Transfer only when both rectangles refer to the same region.
    const a=fused?.box,b=direct.local?.box;
    const same=a&&b&&Math.abs(a.x+a.w/2-b.x-b.w/2)<.35*Math.min(a.w,b.w)&&
      Math.abs(a.y+a.h/2-b.y-b.h/2)<.35*Math.min(a.h,b.h);
    const selected=same?{...fused,body:direct.local.body,probability:direct.local.probability}:fused;
    return {...direct,flip:combine(direct.peak,reverse.peak,image.width),fused,selected};
  }
  async function locate(image){
    const maps=review?[]:undefined;
    const variants=await compare(image,maps);
    if(!review||!variants.selected)return variants.selected;
    try{
      const {indicators,prompt}=require('./head-evidence');
      const hint=prompt(indicators(maps));
      const selected=await require('./head-review').recheck({compare},image,variants);
      return hint?{...selected,hint}:selected;
    }catch{
      // Memory pressure on a secondary pass must not erase a usable proposal.
      return variants.selected;
    }
  }
  return {compare,locate,dispose:()=>session.release()};
}
module.exports={modelFile,inputFor,decodeProposals,combine,createHead};
