'use strict';
// Isolate native decoding and inference. Cancelling terminates this process,
// including a native session that is still busy inside run().
const {segment}=require('./provider');
const {createHead}=require('./head-detector');
let detector;
async function locate(image) {
  try {
    detector ||= await createHead();
    return await detector.locate(image);
  } catch {
    // A missing head initializer must not disable alpha editing or the manual frame.
    return null;
  }
}
const port=process.parentPort;
port.on('message',async({data})=>{
 const start=performance.now();
 try{
  const result=await segment(data,undefined,image=>port.postMessage({id:data.id,stage:'decoded',...image}));
  if(data.locate)result.head=await locate(result);
  port.postMessage({id:data.id,ok:true,...result,ms:performance.now()-start});
 }catch(e){
  port.postMessage({id:data.id,ok:false,error:/^[\u4e00-\u9fff]/.test(e.message)?e.message:'读不了这张照片，请换一张'});
 }
});
