'use strict';
// Unlabelled inputs and a deliberately degraded derivative. Excluded from
// both the development set and the independently frozen evaluation set.
const {createCanvas,loadImage}=require('@napi-rs/canvas');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {checker,fit}=require('./visualize');
const {segment,dispose}=require('../../src/vision/provider');
const {probe}=require('../../src/vision/preprocessing');
const hash=(algo,data)=>require('node:crypto').createHash(algo).update(data).digest('hex');
async function run(){
 const list=require('./edge-cases.json');
 const small=createCanvas(73,55);
 small.getContext('2d').drawImage(await loadImage(path.join(__dirname,'../../assets/examples/kitten.jpg')),0,0,73,55);
 const checks=[...list,{case:126,test:'low-quality derivation of #39'}];
 const sheet=createCanvas(1032,856),ctx=sheet.getContext('2d');
 checker(ctx,0,0,sheet.width,sheet.height);
 const report=[];
 for(const [index,r] of checks.entries()){
  const file=path.join(__dirname,'cases',r.case+(r.mime==='image/png'?'.png':'.jpg'));
  const buf=r.case===126?small.toBuffer('image/jpeg',27):fs.readFileSync(file);
  if(r.sha1)assert.equal(hash('sha1',buf),r.sha1);
  const header=probe(buf),start=performance.now();
  const next=await segment({bytes:buf});
  const {width,height,orientation,data,alpha,provider}=next;
  assert.ok(Math.max(width,height)<=1024);
  if(r.case===121){
   assert.equal(provider,'transparent');
   for(let i=0;i<alpha.length;i++)assert.equal(alpha[i],data[4*i+3]);
  }else if(r.case!==125)assert.equal(provider,'u2netp');
  if(r.case===122)assert.ok(height>width);
  if(r.case===123){assert.equal(orientation,6);assert.ok(height>width);}
  if(r.case!==126)assert.equal(hash('sha256',fs.readFileSync(file)),hash('sha256',buf));
  const stats={id:r.case,test:r.test,format:header.format,source:[header.width,header.height],orientation,width,height,
   provider,visible:alpha.filter(v=>v>=128).length/alpha.length,warnings:next.warnings,ms:Math.round(performance.now()-start)};
  console.log(stats.id,stats.provider,stats.source.join('x'),orientation,width,height,stats.visible.toFixed(3));
  report.push(stats);
  const x=(index%2)*516,y=Math.floor(index/2)*285;
  for(let k=0;k<=1;k++){
   const c=createCanvas(width,height),g=c.getContext('2d'),im=g.createImageData(width,height);
   im.data.set(data);if(k)for(let i=0;i<alpha.length;i++)im.data[i*4+3]=alpha[i];
   g.putImageData(im,0,0);fit(ctx,c,x+258*k+4,y+4,250,239);
  }
  ctx.fillStyle='#185444';ctx.fillRect(x,y+248,515,35);ctx.fillStyle='#fff';
  ctx.font='16px Segoe UI';ctx.fillText('#'+r.case+'   '+r.test+'   /   '+provider,x+16,y+271);
 }
 await dispose();
 const root=path.join(__dirname,'reports');fs.mkdirSync(root,{recursive:true});
 fs.writeFileSync(path.join(root,'edge.png'),sheet.toBuffer('image/png'));
 fs.writeFileSync(path.join(root,'edge.json'),JSON.stringify(report,null,2)+'\n');
}
run().catch(err=>{console.error(err);process.exitCode=1;});
