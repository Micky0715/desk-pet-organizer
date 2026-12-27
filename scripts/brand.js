'use strict';
// Only these three explicitly credited photos are used in the public comparison.
// Regenerate all masks via the same local provider, never edit the cutouts.
const fs=require('node:fs'),path=require('node:path');
const {createCanvas,loadImage}=require('@napi-rs/canvas');
const assert=require('node:assert/strict');
const {segment,dispose}=require('../src/vision/provider');
const {drawActor,pose,star}=require('../src/renderer/pet/actor');
const {folder,paper}=require('../src/renderer/pet/journey');
const {text,round,background,icon,dot}=require('./demo/desktop');
const root=path.resolve(__dirname,'..'),media=path.join(root,'docs/media');
const green='#154f41',cream='#fffbf0';
const write=(name,c)=>fs.writeFileSync(path.join(media,name+'.png'),c.toBuffer('image/png'));
const legacy={};
require('node:vm').compileFunction(fs.readFileSync(path.join(root,'src/renderer/creator/cutout.js'),'utf8'),['window'])(legacy);
async function processPhoto(key){
 const source=path.join(root,key==='kitten'?'assets/examples':'eval/pet-cutout/examples',key+'.jpg');
 const bytes=fs.readFileSync(source);
 const {data,width,height,alpha,provider}=await segment({bytes});
 assert.equal(provider,'u2netp');
 assert.ok(alpha.some(x=>!x)&&alpha.some(x=>x===255));
 const cut=createCanvas(width,height),g=cut.getContext('2d'),pixels=g.createImageData(width,height);
 pixels.data.set(data);
 for(let i=0;i<alpha.length;i++)pixels.data[4*i+3]=alpha[i];
 g.putImageData(pixels,0,0);
 const b=legacy.cutout.opaqueBounds(cut);
 const pet=createCanvas(400,400),c=pet.getContext('2d');
 const k=396*.92/Math.max(b.w,b.h),w=b.w*k,h=b.h*k;
 c.imageSmoothingQuality='high';
 c.drawImage(cut,b.x,b.y,b.w,b.h,2+(396-w)*.5,398-h,w,h);
 console.log('[brand]',key,provider,width,height,b);
 return {original:await loadImage(bytes),cut,pet};
}
function photoBoard(rows){
 const c=createCanvas(1424,1060),g=c.getContext('2d');
 const wallpaper=background();
 g.fillStyle=cream;g.fillRect(0,0,c.width,c.height);
 for(const [i,title] of ['Your photo','Local cutout','On your desktop'].entries()){
   text(g,title,246+i*466,59,38,green,700,'center');
   if(i!==2)text(g,'→',477+i*466,57,41,'#4a816d',500,'center');
 }
 for(const [j,{original,cut,pet}] of rows.entries()){
   const y=115+305*j,w=435,h=282;
   for(let i=0;i<3;i++){
     g.save();g.translate(28+i*466,y);
     round(g,0,0,w,h,20,'#ede8dc');g.clip();
     if(i===2){
       g.drawImage(wallpaper,880,310,970,628,0,0,w,h);
       icon(g,{kind:'folder'},48,73,.72,false);
       icon(g,{kind:'file',name:'test.txt'},48,22,.72,false);
       icon(g,{kind:'file',name:'test.pdf'},48,124,.72,false);
       const hold=j===1;
       drawActor(g,{source:'photo',image:pet,x:278,y:255,size:219,pose:pose(hold?'CARRYING':'IDLE',551),
          hold:hold?'file':undefined,drawProp:hold?(ctx,grip)=>paper(ctx,grip,'document',.77,.1):undefined});
       g.fillStyle='#f3faf5';g.fillRect(0,264,w,18);
       for(const [j,color] of ['#51ace3','#f1ba49','#4da081'].entries())round(g,192+18*j,268,10,10,2,color);
     }else{
       if(i===1)for(let a=0;a<23;a++)for(let b=0;b<15;b++)g.fillStyle=(a+b)%2?'#e4ece8':'#f8fdfb',g.fillRect(19*a,19*b,19,19);
       const im=i===0?original:cut,k=Math.min(w/im.width,h/im.height);
       g.drawImage(im,(w-k*im.width)/2,(h-k*im.height)/2,k*im.width,k*im.height);
     }
     g.restore();
   }
 }
 return c;
}
function social(logo,kitten,head,style){
  const c=createCanvas(1280,640),g=c.getContext('2d');
  g.fillStyle=cream;g.fillRect(0,0,1280,640);
  dot(g,1094,207,475,'#d9efdf');
  dot(g,1157,84,98,'#ffdd8d');
  g.save();g.translate(669,101);g.rotate(.046);
  g.shadowColor='#34423838';g.shadowBlur=38;g.shadowOffsetY=16;
  round(g,0,0,526,411,28,'white');g.shadowColor='transparent';
  round(g,10,10,506,391,20,'#d6efe6');g.clip();
  g.drawImage(background(),760,130,1110,798,10,49,506,354);
  g.fillStyle='#fff';g.fillRect(0,0,526,50);
  for(const [i,color] of ['#ef896b','#f5bf4c','#63b692'].entries())dot(g,30+24*i,28,7.2,color);
  g.restore();
  g.drawImage(logo,69,77,105,105);
  text(g,'TidyPet',65,270,129,green,800);
  text(g,'One photo. Tiny paws.',76,395,43,green,600);
  text(g,'A tidier desktop.',76,453,43,'#35725d',600);
  drawActor(g,{source:'photo',image:kitten,x:768,y:459,size:204,pose:pose('IDLE',572)});
  drawActor(g,{source:'buddy',style,image:head,x:1027,y:548,size:390,pose:pose('CARRYING',242,{direction:-1}),hold:'file',
    drawProp:(ctx,grip)=>paper(ctx,grip,'document',1.59,-.086)});
  folder(g,{x:510,y:542},1.72,.48);
  star(g,813,199,17);star(g,839,164,10);star(g,614,322,16);
  return c;
}
async function makeLogo() {
  const logo=await loadImage(fs.readFileSync(path.join(media,'logo.svg')));
  for (const [size,file] of [[512,path.join(media,'logo.png')],[256,path.join(root,'assets','icon.png')]]) {
    const canvas=createCanvas(size,size);
    canvas.getContext('2d').drawImage(logo,0,0,size,size);
    fs.writeFileSync(file,canvas.toBuffer('image/png'));
  }
  return logo;
}
async function main(){
 const logo=await makeLogo(),photos=[];
 try{for(const name of ['kitten','running','black-cat'])photos.push(await processPhoto(name));}
 finally{await dispose();}
 write('real-pet-comparison',photoBoard(photos));
 const head=await loadImage(path.join(root,'assets/examples/kitten-head.png'));
 write('social-preview',social(logo,photos[0].pet,head,require('../assets/examples/kitten-style.json')));
 console.log('PASS 3 automatic cutouts, logo, social preview');
}
if(require.main===module)main().catch(e=>{console.error(e);process.exitCode=1;});
module.exports={makeLogo};
