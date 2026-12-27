'use strict';
// Visual QA, never a training input. Keep private contact sheets outside the
// working tree. Use the same segmentation, crop, styling and drawing as the UI.
const {createCanvas}=require('@napi-rs/canvas');
const path=require('node:path');
const fs=require('node:fs');
const {createHash}=require('node:crypto');
const {renderInput,play,original}=require('./buddy-showcase');
const {createHead}=require('../src/vision/head-detector');
const face=require('../src/renderer/creator/face-repair');
const {dispose}=require('../src/vision/provider');
const poses=['IDLE','WALKING','RUNNING','CARRYING','CART','SLEEPING','WAVE'];
const phases=[0,830,83,455,188,1350,680];
function board(row,clock=null,high=false){
  const w=high?280:184,h=high?211:155;
  const canvas=createCanvas(w*7,h*3+34);
  const g=canvas.getContext('2d');
  g.fillStyle='#244637';
  g.fillRect(0,0,canvas.width,canvas.height);
  g.font='bold 14px "Segoe UI", Arial';
  for(const [i,ratio] of [65,70,75].entries()){
    for(const [j,action] of poses.entries()){
      const x=j*w,y=i*h+34;
      g.fillStyle='#ffffff';g.fillText(action,x+12,22);
      g.fillStyle=['#fffcf6','#e3f4ea','#243348'][i];
      g.fillRect(x,y,w,h);
      g.fillStyle=['#987343','#336446','#f9d992'][i];
      if(j===0)g.fillText(String(ratio),x+6,y+17);
      const t=clock===null?phases[j]:clock;
      play(g,row.buddy,action,t,x+w*(action==='CART'?.32:.49),y+h-9,high?195:136,{ratio});
    }
  }
  return canvas;
}
function contact(rows){
  const out=createCanvas(1170,214*rows.length),g=out.getContext('2d');
  g.font='bold 16px "Segoe UI", Arial';
  rows.forEach((r,i)=>{
    const y=i*214;
    g.fillStyle=i%2?'#faf7ed':'#e4f4ef';
    g.fillRect(0,y,out.width,214);
    original(g,r,134,y+105,246,196,true);
    if(r.auto)play(g,r.auto,'IDLE',0,384,y+201,175);
    play(g,r.buddy,'CARRYING',455,583,y+201,175);
    play(g,r.buddy,'CART',220,785,y+201,175);
    g.fillStyle='#2d473f';
    g.fillText(r.key,974,y+69);
    g.fillText('Auto '+r.meta.prediction,974,y+94);
    g.fillText(r.meta.review.missing?'Face repair':'Body '+r.meta.body,974,y+119);
    g.fillStyle=r.buddy.style.tone;g.fillRect(974,y+138,117,25);
  });
  return out;
}
async function generate(profile){
  const {inputs,out}=JSON.parse(fs.readFileSync(profile,'utf8'));
  const target=path.resolve(out);
  if(!path.isAbsolute(out)||!path.relative(path.resolve(__dirname,'..'),target).startsWith('..')&&
     !path.isAbsolute(path.relative(path.resolve(__dirname,'..'),target)))throw Error('Use an external output directory');
  fs.mkdirSync(target);
  const detector=await createHead(),rows=[];
  try{
    for(const {key,file,body,neck='scarf',crop} of inputs){
      if(!/^[\w-]+$/.test(key))throw Error('Unsafe name');
      const input=fs.readFileSync(file);
      const r=await renderInput(detector,input);
      const b=crop||r.box;
      const channel=canvas=>{
        const data=canvas.getContext('2d').getImageData(0,0,r.w,r.h).data;
        const alpha=new Uint8ClampedArray(r.w*r.h);
        for(let i=0;i<alpha.length;i++)alpha[i]=data[4*i+3];
        return alpha;
      };
      const original=channel(r.original), mask=channel(r.cut);
      const review=face.review(original,mask,r.w,r.h,b);
      if(review.missing){
        // Match the optional "补回脸部" action and label the result.
        const fixed=face.restore(original,mask,r.w,r.h,b);
        const pixels=r.original.getContext('2d').getImageData(0,0,r.w,r.h);
        for(let i=0;i<fixed.length;i++)pixels.data[i*4+3]=fixed[i];
        r.cut.getContext('2d').putImageData(pixels,0,0);
      }
      const buddy=r.portrait(b,body,neck);
      if(r.provider!=='u2netp'||!buddy)throw Error('Review '+key);
      const meta={key,sha256:createHash('sha256').update(input).digest('hex'),prediction:r.guess?.body,
        auto:r.box,selected:b,review,body,tone:buddy.style.tone,neck,w:r.w,h:r.h};
      const row={...r,key,meta,buddy};
      rows.push(row);
      fs.writeFileSync(path.join(target,key+'.png'),board(row).toBuffer('image/png'));
      console.log(key,meta.prediction,meta.tone);
    }
    fs.writeFileSync(path.join(target,'index.png'),contact(rows).toBuffer('image/png'));
    fs.writeFileSync(path.join(target,'results.json'),JSON.stringify(rows.map(r=>r.meta),null,2));
  }finally{await detector.dispose();await dispose();}
}
if(require.main===module)generate(process.argv[2]).then(()=>process.exit(0),e=>{console.error(e);process.exit(1);});
module.exports={board,contact,poses};