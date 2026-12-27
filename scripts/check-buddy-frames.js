'use strict';
// Match the actual 220 x 212 pet surface. Use two deliberately different
// head shapes at 100% size to expose clipping at extreme poses.
const {createCanvas}=require('@napi-rs/canvas');
const {pose,drawActor}=require('../src/renderer/pet/actor');
const assert=require('node:assert/strict');
const c=createCanvas(220,212),g=c.getContext('2d');
const img=createCanvas(400,400),h=img.getContext('2d');
h.fillStyle='#645';h.beginPath();h.ellipse(200,200,198,198,0,0,Math.PI*2);h.fill();
const wide=createCanvas(400,400);
wide.getContext('2d').drawImage(img,0,55,400,290);
const actions=['IDLE','WALKING','RUNNING','WAVE','PETTED','HAPPY','CELEBRATING','TIRED','SLEEPING','DRAGGING','STRETCH','SUCCESS'];
let total=0,edges=0;
const fail={};
function edge(){
  const data=g.getImageData(0,0,220,212).data;
  const solid=(x,y)=>data[(y*220+x)*4+3]>96;
  for(let x=0;x<220;x++)if(solid(x,0)||solid(x,211))return true;
  for(let y=1;y<211;y++)if(solid(0,y)||solid(219,y))return true;
  return false;
}
for(const action of actions)for(const ratio of [65,70,75])for(const direction of [1,-1]){
  for(const image of [img,wide])for(let n=0;n<20;n++){
    const t=Math.round((action==='WALKING'?4650:action==='SUCCESS'?2600:1600)*n/20);
    const bounds=image===wide?{x:0,y:.1375,w:1,h:.725}:{x:0,y:0,w:1,h:1};
    g.clearRect(0,0,220,212);
    drawActor(g,{image,source:'buddy',size:150,x:110,y:204,pose:pose(action,t,{clock:t,direction}),
      style:{body:'cat',ratio,neck:'scarf',pack:true,bounds}});
    if(edge()){edges++;fail[action]??={t,ratio,direction};}
    total++;
  }
}
console.log({total,edges,fail});
assert.equal(total,2880);assert.equal(edges,0);

// Reproduce with npm run test:buddy-frames -- --photos. Draw the same
// joints and grips as the comparison film. The paper, cart and destination
// live on a larger journey layer and are intentionally outside this check.
async function photoFrames(){
  const {photo,specs,actions:sequence}=require('./buddy-showcase');
  const {createHead}=require('../src/vision/head-detector');
  const {dispose}=require('../src/vision/provider');
  const detector=await createHead();
  const results=[];
  try{
    for(const spec of specs.slice(0,4)){
      const {key,buddy,meta}=await photo(detector,spec);
      assert.equal(meta.manualBox,false);
      let frames=0,clipped=0;
      const hits={};
      for(const [action] of sequence){
        const cart=action==='CART';
        const file=['PICKING_UP','CARRYING','DROPPING'].includes(action);
        const period=action==='WALKING'?4650:file&&action!=='CARRYING'?1000:1600;
        for(const ratio of [65,70,75])for(const direction of [1,-1])for(let n=0;n<20;n++){
          const t=Math.round(period*n/20);
          const p=pose(cart?'CARRYING':action,t,{clock:t,direction,duration:1000,seed:4});
          g.clearRect(0,0,c.width,c.height);
          drawActor(g,{...buddy,x:110,y:204,size:150,pose:p,hold:cart?'cart':file?'file':null,
            style:{...buddy.style,ratio,pack:true}});
          if(edge()){clipped++;hits[action]??={t,ratio,direction};}
          frames++;
        }
      }
      results.push({key,frames,clipped,hits});
    }
  }finally{
    await detector.dispose();
    await dispose();
  }
  console.log('[frames]',JSON.stringify(results));
  assert.equal(results.reduce((a,b)=>a+b.frames,0),5760);
  assert.ok(results.every(r=>r.clipped===0),'Visible pixels reached a pet window boundary');
}
if(process.argv.includes('--photos')){
  photoFrames().then(()=>process.exit(0),error=>{console.error(error);process.exit(1);});
}
