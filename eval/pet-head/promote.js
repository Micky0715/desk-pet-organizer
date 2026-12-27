'use strict';
// Development only. Use a locally trained candidate after choosing the
// checkpoint on the validation partition and before scoring the held-out set.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {createHash}=require('node:crypto');
const ort=require('onnxruntime-node');
const root=path.resolve(__dirname,'../..');
async function main(){
  const raw=fs.readFileSync(path.join(root,'dist/pet-head-dev/v2/pet-head.onnx'));
  const session=await ort.InferenceSession.create(raw,{executionProviders:['cpu'],intraOpNumThreads:1});
  const rgb=new ort.Tensor('float32',new Float32Array(3*160*160),[1,3,160,160]);
  try{
    assert.deepEqual(session.inputNames,['rgb']);assert.deepEqual(session.outputNames,['proposals']);
    const {proposals}=await session.run({rgb});
    try{
      assert.deepEqual(proposals.dims,[1,6,20,20]);
      assert.ok(proposals.data.every(Number.isFinite));
    }finally{proposals.dispose();}
  }finally{rgb.dispose();await session.release();}
  const info={sha256:createHash('sha256').update(raw).digest('hex'),bytes:raw.length};
  console.log(info);
  if(!process.argv.includes('--install'))return;
  fs.writeFileSync(path.join(root,'models/pet-head/pet-head.onnx'),raw);
  fs.writeFileSync(path.join(root,'src/vision/head-model.json'),JSON.stringify(info,null,2)+'\n');
}
main().catch(e=>{console.error(e);process.exitCode=1;});
