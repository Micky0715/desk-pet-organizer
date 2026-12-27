'use strict';
const fs=require('node:fs'),path=require('node:path');
const {createHash}=require('node:crypto');
const {fresh}=require('./fresh-frame');
const {until,delay}=require('./isolated');
const samples={kitten:'assets/examples/kitten.jpg',...Object.fromEntries(['collie','muddy','rufus','black-cat','running'].map(k=>[k,'eval/pet-cutout/examples/'+k+'.jpg']))};
const bytes=key=>fs.readFileSync(path.join(__dirname,'..',samples[key]));
const digest=b=>createHash('sha256').update(b).digest('hex');
async function choose(c,key,method='select',input=bytes(key)){
 const name=key.endsWith('.png')?key:key+'.jpg';
 await c.js(`(()=>{
 const file=new File([Uint8Array.from(atob('${input.toString('base64')}'),s=>s.charCodeAt(0))],${JSON.stringify(name)},{type:'${name.endsWith('.png')?'image/png':'image/jpeg'}'});
 const dt=new DataTransfer();dt.items.add(file);
 const el=document.getElementById('photoFile');
 const method=${JSON.stringify(method)};
 if(method==='paste'){
   el.focus();document.dispatchEvent(new ClipboardEvent('paste',{bubbles:true,clipboardData:dt}));
 }else if(method==='drop'){
   el.dispatchEvent(new DragEvent('drop',{bubbles:true,cancelable:true,dataTransfer:dt}));
 }else{el.files=dt.files;el.dispatchEvent(new Event('change',{bubbles:true}));}
 return true;})()`);
}
async function processed(c,provider='u2netp'){
 await until(()=>c.js(`(()=>{
   const p=document.querySelector('#photo');
   return !!p&&document.querySelector('#photoProgress').hidden&&p.dataset.provider===${JSON.stringify(provider)}&&p.getClientRects().length>0&&!document.querySelector('#go').disabled;
 })()`),'processed '+provider,42000);
 await c.js('document.querySelector("#previewImg").decode().then(()=>true)');
}
async function stats(c){
 return c.js(`(()=>{
 const p=document.querySelector('#photo'),g=p.getContext('2d'),d=g.getImageData(0,0,p.width,p.height).data;
 let clear=0,solid=0,soft=0,sum=0;
 for(let i=3;i<d.length;i+=4){const a=d[i];sum+=a;if(a===0)clear++;else if(a===255)solid++;else soft++;}
 const b=window.cutout.opaqueBounds(p);
 return {width:p.width,height:p.height,clear,solid,soft,sum,box:b,ms:Number(p.dataset.processingMs),engine:p.dataset.provider};
 })()`);
}
async function gesture(c,points,which='#photo'){
 const r=await c.rect(which);
 for(const [i,[u,v]] of points.entries()){
  const last=i===points.length-1;
  c.win.webContents.sendInputEvent({type:i===0?'mouseDown':last?'mouseUp':'mouseMove',
    x:Math.round(r.x+r.width*u),y:Math.round(r.y+r.height*v),button:'left',clickCount:1,modifiers:last?[]:['leftButtonDown']});
  await delay(36);
 }
 await delay(170);
}
async function capture(c,folder,file){
 fs.mkdirSync(folder,{recursive:true});
 const prefix=path.dirname(require('electron').app.getPath('userData'));
 if(!/^Tidy(?:Story|Isolated|Demo|Viewport|Benchmark)-/.test(path.basename(prefix)))throw Error('not isolated');
 await c.js('('+function(prefix){
  const walk=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);
  let n;while((n=walk.nextNode()))if(n.data.includes(prefix))n.data=n.data.split(prefix).join('测试环境');
  if(/[a-z]:[\\/]/i.test(document.body.innerText))throw Error('Unredacted path');
 }.toString()+')('+JSON.stringify(prefix)+')');
 const shot=await fresh(c,60);
 if(shot.isEmpty())throw Error('Cannot capture '+file);
 fs.writeFileSync(path.join(folder,file+'.png'),shot.toPNG());
}
module.exports={samples,bytes,digest,choose,processed,stats,gesture,capture};
