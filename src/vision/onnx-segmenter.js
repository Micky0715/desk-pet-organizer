'use strict';
const path=require('node:path');
const fs=require('node:fs/promises');
const {createHash}=require('node:crypto');
const {tensor}=require('./preprocessing');
const {refine,quality}=require('./alpha');
const digest='309c8469258dda742793dce0ebea8e6dd393174f89934733ecc8b14c76f4ddd8';
function modelFile(){
 const appRoot=path.resolve(__dirname,'../..');
 const root=path.basename(appRoot)==='app.asar'?path.dirname(appRoot):appRoot;
 return path.join(root,'models','u2netp','u2netp.onnx');
}
async function create(name='u2netp',{file=modelFile(),arena=true,pattern=false}={}){
 if(name!=='u2netp')throw Error('未安装本地模型');
 const bytes=await fs.readFile(file);
 if(bytes.length!==4574861||createHash('sha256').update(bytes).digest('hex')!==digest)throw Error('模型校验失败');
 const ort=require('onnxruntime-node');
 const session=await ort.InferenceSession.create(bytes,{
  executionProviders:['cpu'],intraOpNumThreads:2,interOpNumThreads:1,executionMode:'sequential',
  graphOptimizationLevel:'all',enableCpuMemArena:arena,enableMemPattern:pattern,logSeverityLevel:3
 });
 const input=session.inputNames[0],output=session.outputNames[0];
 return {
  async segment(image){
   const view=tensor(image);
   const data=new ort.Tensor('float32',view.input,[1,3,320,320]);
   let result;
   try{
    result=(await session.run({[input]:data},[output]))[output];
    if(result.dims.join()!=='1,1,320,320')throw Error('分割结果尺寸错误');
    const alpha=refine(result.data,view,image);
    return {alpha,provider:name,...quality(alpha,image.width,image.height)};
   }finally{result?.dispose();data.dispose();}
  },
  dispose:()=>session.release()
 };
}
module.exports={create,digest,modelFile};
