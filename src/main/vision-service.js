'use strict';
const path=require('node:path');
function fork(){
 const {utilityProcess}=require('electron');
 return utilityProcess.fork(path.join(__dirname,'../vision/inference-worker.js'),[],{
  serviceName:'TidyPet · 本地照片处理',stdio:'ignore'
 });
}
class VisionService{
 constructor({spawn=fork,timeout=30000,idle=40000}={}){
  this.spawn=spawn;this.timeout=timeout;this.idle=idle;
 }
 get active(){return !!this.worker;}
 stop(){
  clearTimeout(this.unload);
  const w=this.worker;this.worker=null;
  try{w?.kill();}catch{}
 }
 settle(value,close=false){
  const work=this.work;
  this.work=null;
  if(work)clearTimeout(work.timer);
  if(close)this.stop();
  else{
   clearTimeout(this.unload);
   this.unload=setTimeout(()=>this.stop(),this.idle);
   this.unload.unref?.();
  }
  work?.resolve(value);
 }
 cancel(id){
  if(this.work&&(!id||id===this.work.id))this.settle({ok:false,cancelled:true},true);
 }
 release(){this.cancel();this.stop();}
 close(){this.closed=true;this.release();}
 async run(req,onDecoded){
  if(this.closed||!req||typeof req.id!=='string'||!req.id||req.id.length>80||
   !['auto','original','traditional'].includes(req.mode)||!(req.bytes instanceof Uint8Array)||
   !req.bytes.length||req.bytes.byteLength>24*1024*1024)return {ok:false,error:'照片无效或超过 24 MB'};
  this.cancel();
  clearTimeout(this.unload);
  return new Promise(resolve=>{
   const fail=code=>this.settle({ok:false,code,error:code==='timeout'?
    '处理超时，可以使用原图或基础抠图':'本地处理进程不可用，可重试或使用原图'},true);
   this.work={id:req.id,resolve,onDecoded,timer:setTimeout(()=>fail('timeout'),this.timeout)};
   try{
    if(!this.worker){
     const w=this.worker=this.spawn();
     w.on('message',r=>{
      if(this.worker!==w||!this.work||r?.id!==this.work.id)return;
      if(r.stage==='decoded'){
       try{this.work.onDecoded?.(r);}catch{}
      }else this.settle(r);
     });
     for(const event of ['exit','error'])w.on(event,()=>{if(w===this.worker)fail(event);});
    }
    this.worker.postMessage({id:req.id,mode:req.mode,bytes:req.bytes,locate:req.locate===true,tolerance:Number(req.tolerance??46)});
   }catch{fail('startup');}
  });
 }
}
module.exports={VisionService};
