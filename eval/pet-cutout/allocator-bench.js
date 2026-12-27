'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {fork}=require('node:child_process');
const {create}=require('../../src/vision/onnx-segmenter');
const {decode}=require('../../src/vision/preprocessing');
const hash=buf=>require('node:crypto').createHash('sha256').update(buf).digest('hex');
const round=n=>Math.round(n*100)/100;
const run=async mode=>{
 const start=performance.now();
 const model=await create('u2netp',{arena:['base','arena-dynamic'].includes(mode),pattern:!['no-cache','arena-dynamic'].includes(mode)});
 const loadMs=performance.now()-start;
 const dev=fs.readFileSync(path.join(__dirname,'manifest.jsonl'),'utf8').trim().split('\n').map(JSON.parse).filter(i=>i.split==='development');
 const rows=[];
 for(const d of dev){
   const raw=fs.readFileSync(path.join(__dirname,d.file));
   assert.equal(hash(raw),d.sha256);
   const image=await decode(raw);
   const t=performance.now();
   const prediction=await model.segment(image);
   process.stderr.write(' #'+d.case);
   rows.push({id:d.case,ms:round(performance.now()-t),alpha:hash(prediction.alpha),rss:round(process.memoryUsage().rss/2**20)});
 }
 await model.dispose();process.stderr.write(' released');
 return {mode,loadMs:round(loadMs),peakMiB:round(process.resourceUsage().maxRSS/1024),rows};
};
// Measure each native session in its own process, as in the app. Wait for
// explicit completion of all cases AND session.release() before retiring it.
function measure(mode){
 return new Promise((resolve,reject)=>{
   const child=fork(__filename,[mode],{windowsHide:true,stdio:['ignore','ignore','inherit','ipc']});
   const limit=setTimeout(()=>{child.kill();reject(Error('Allocator timed out: '+mode));},90000);
   let result;
   child.once('message',payload=>{result=payload;child.kill();});
   child.once('error',reject);
   child.once('exit',code=>{
     clearTimeout(limit);
     if(!result||result.rows?.length!==12)reject(Error('Incomplete run: '+mode+' exit '+code));
     else resolve(result);
   });
 });
}
async function main(){
 const results=[];
 const hashes=rows=>rows.map(r=>r.alpha);
 for(const mode of ['base','no-arena','no-cache','arena-dynamic']){
   const r=await measure(mode);
   const ms=r.rows.slice(1).map(i=>i.ms).sort((a,b)=>a-b);
   console.log(mode,'peak MiB',r.peakMiB,'cold',r.rows[0].ms,'warm P50',ms[Math.floor(ms.length/2)],'P95',ms.at(-1));
   if(results.length)assert.deepEqual(hashes(r.rows),hashes(results[0].rows));
   results.push(r);
 }
 fs.mkdirSync(path.join(__dirname,'reports'),{recursive:true});
 fs.writeFileSync(path.join(__dirname,'reports','allocator.json'),JSON.stringify(results,null,2)+'\n');
 console.log('PASS four configurations, identical alpha bytes across all development photographs');
}
(process.send?run(process.argv[2]).then(r=>process.send(r)):main()).catch(e=>{console.error(e);process.exit(1);});
