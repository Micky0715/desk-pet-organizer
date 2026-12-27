'use strict';
const {segment,dispose}=require('../../src/vision/provider');
const {createCanvas,loadImage}=require('@napi-rs/canvas');
const {checker,fit}=require('./visualize');
const fs=require('node:fs'),path=require('node:path');
const manifest=require('./supplement.json');
const {sha}=require('./run-eval');
async function run(){
 const page=createCanvas(1160,1080),g=page.getContext('2d');
 checker(g,0,0,page.width,page.height);
 const results=[];
 for(const [j,s] of manifest.entries()){
  const bytes=fs.readFileSync(path.join(__dirname,'cases',s.case+'.jpg'));
  const original=await loadImage(bytes);
  const old=await segment({bytes,mode:'traditional'}),start=performance.now();
  const next=await segment({bytes});
  if(next.provider!=='u2netp')throw Error('missing inference');
  const meta={case:s.case,width:original.width,height:original.height,ms:performance.now()-start,sha256:sha(bytes),provider:next.provider,warnings:next.warnings};
  results.push(meta);
  const tx=(j%2)*580,ty=Math.floor(j/2)*270;
  for(const [k,r] of [null,old,next].entries()){
   let img=original;
   if(r){
    const {width:w,height:h,data,alpha}=r;
    img=createCanvas(w,h);
    const c=img.getContext('2d'),px=c.createImageData(w,h);
    px.data.set(data);for(let i=0;i<alpha.length;i++)px.data[4*i+3]=alpha[i];c.putImageData(px,0,0);
    meta[r===old?'priorVisible':'nowVisible']=alpha.filter(a=>a>=128).length/alpha.length;
   }
   fit(g,img,tx+k*190+3,ty+4,186,228);
  }
  g.fillStyle='#164840';g.fillRect(tx,ty+235,575,34);g.fillStyle='white';g.font='bold 16px Arial';
  ['#'+s.case+'   Photo','Basic','U2-NetP'].forEach((t,k)=>g.fillText(t,tx+10+k*190,ty+258));
 }
 await dispose();
 const root=path.join(__dirname,'reports');fs.mkdirSync(root,{recursive:true});
 fs.writeFileSync(path.join(root,'extra.png'),page.toBuffer('image/png'));
 fs.writeFileSync(path.join(root,'extra.json'),JSON.stringify(results,null,2)+'\n');
 console.log('PASS',results.length,'unannotated photos, excluded from benchmarks');
}
run().catch(e=>{console.error(e);process.exitCode=1;});
