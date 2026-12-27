'use strict';
const {decode}=require('./preprocessing');
const {quality}=require('./alpha');
const {create}=require('./onnx-segmenter');
const fs=require('node:fs'),path=require('node:path');
// Compile only the original bundled JS. User bytes are never evaluated.
const legacy={};
require('node:vm').compileFunction(fs.readFileSync(path.join(__dirname,'../renderer/creator/cutout.js'),'utf8'),['window'])(legacy);
let session;
function ready(){return session||=(create().catch(e=>{session=null;throw e;}));}
async function dispose(){const current=session;session=null;if(current)await (await current).dispose();}
function alphaOf(image){
 const a=new Uint8ClampedArray(image.width*image.height);
 for(let p=0;p<a.length;p++)a[p]=image.data[4*p+3];return a;
}
async function segment({bytes,mode='auto',tolerance=46},get=ready,decoded){
 if(!['auto','original','traditional'].includes(mode))throw Error('未知处理模式');
 const image=await decode(bytes);
 decoded?.(image);
 const original=alphaOf(image);
 const check=quality(original,image.width,image.height);
 if(check.empty)throw Error('照片完全透明，请换一张有可见内容的照片');
 if(mode==='original'||original.some(a=>a<255)){
  return {...image,alpha:original,provider:mode==='original'?'original':'transparent',warnings:[]};
 }
 const warnings=[];
 if(mode==='auto'){
  try{
   const model=await get(),result=await model.segment(image);
   if(result.valid)return {...image,...result};
   warnings.push('智能抠图没有找到足够的前景，已改用基础抠图');
  }catch(error){
   warnings.push(error?.code==='ERR_DLOPEN_FAILED'
    ? '已改用基础抠图，请检查 Visual C++ x64 运行库'
    : '智能抠图暂不可用，已改用基础抠图');
  }
 }
 const copy={...image,data:new Uint8ClampedArray(image.data)};
 legacy.cutout.removeBackground(copy,Math.min(140,Math.max(0,Number(tolerance)||0)));
 const mask=alphaOf(copy),q=quality(mask,image.width,image.height);
 if(!q.valid)return {...image,alpha:original,provider:'original',warnings:[...warnings,'没能分离前景，已保留原图，可手动修正']};
 return {...image,alpha:mask,provider:'traditional',warnings:warnings.concat(q.warnings)};
}
module.exports={segment,dispose};
