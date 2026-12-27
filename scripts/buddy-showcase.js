'use strict';
// Rebuild comparisons from the six attributed photographs in this repository.
// The automatic gallery never uses the manually marked points below.
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const crypto=require('node:crypto');
const {createCanvas}=require('@napi-rs/canvas');
const {segment,dispose}=require('../src/vision/provider');
const {createHead}=require('../src/vision/head-detector');
const model=require('../src/vision/head-model.json');
const H=require('../src/renderer/creator/head');
const {pose,drawActor}=require('../src/renderer/pet/actor');
const {paper,trolley,folder}=require('../src/renderer/pet/journey');
const {round,text,ink,green,ease}=require('./demo/desktop');
const root=path.resolve(__dirname,'..');
const preview=process.argv.includes('--draft');
const output=path.join(root,preview?'dist/pet-head-dev/previews':'docs/v0.8.0');
let destination=output;
const file=name=>path.join(destination,name);
const bg='#faf8f2',mint='#e1f2ea',sand='#f7e7d2';
const specs=[
  ['kitten','橘猫','New Kitten','cat','scarf',[709,197,808,187]],
  ['collie','边牧','Jill','dog','collar',[348,314,469,349]],
  ['black-cat','黑猫','Black cat','cat','bow',[344,228,438,224]],
  ['running','长耳狗','Running dog','dog','scarf',[373,231,474,232]],
  ['muddy','侧脸','Muddy Paws','dog','bow'],
  ['rufus','趴着的猫','Rufus','cat','collar']
];
function save(canvas,name){
  fs.writeFileSync(file(name),canvas.toBuffer('image/png'));
}
function cutBounds(alpha,w,h){
  let l=w,r=-1,b=-1,t=h;
  for(let i=0;i<alpha.length;i++)if(alpha[i]>16){
    const x=i%w,y=Math.floor(i/w);
    l=Math.min(l,x);t=Math.min(t,y);r=Math.max(r,x);b=Math.max(b,y);
  }
  assert.ok(l<=r&&t<=b,'missing foreground');
  return {x:l,y:t,w:r-l+1,h:b-t+1};
}
async function renderInput(detector,input){
  const r=await segment({bytes:input});
  const {width:w,height:h,alpha}=r;
  const original=createCanvas(w,h),g=original.getContext('2d'),im=g.createImageData(w,h);
  im.data.set(r.data);g.putImageData(im,0,0);
  const guess=await detector.locate(r),vis=cutBounds(alpha,w,h);
  const base=H.propose(guess,vis,w,h);
  const box=H.propose(guess,vis,w,h,alpha);
  const cut=createCanvas(w,h);
  for(let i=0;i<alpha.length;i++)im.data[i*4+3]=alpha[i];
  cut.getContext('2d').putImageData(im,0,0);
  const sticker=createCanvas(400,400),sz=380/Math.max(vis.w,vis.h);
  sticker.getContext('2d').drawImage(cut,vis.x,vis.y,vis.w,vis.h,200-vis.w*sz/2,398-vis.h*sz,vis.w*sz,vis.h*sz);
  function portrait(b,kind,decoration,eyes){
    const result=H.render(cut,b,0,createCanvas,kind);
    if(!result)return null;
    const marked=eyes?H.mapEyes(result,[{x:eyes[0],y:eyes[1]},{x:eyes[2],y:eyes[3]}]):null;
    return {image:H.outline(result.canvas,5,createCanvas),style:{body:kind,neck:decoration,
      pack:false,tone:result.tone,bounds:result.bounds,ratio:70,eyes:marked},source:'buddy'};
  }
  const auto=portrait(box,guess?.body||'other','scarf');
  const full={source:'photo',image:sticker};
  return {original,cut,auto,full,base,box,w,h,guess,portrait,provider:r.provider};
}
async function photo(detector,[key,label,title,body,neck,markers]){
  const input=fs.readFileSync(path.join(root,key==='kitten'?'assets/examples':'eval/pet-cutout/examples',key+'.jpg'));
  const {original,cut,auto,full,base,box,w,h,guess,portrait,provider}=await renderInput(detector,input);
  assert.equal(provider,'u2netp');
  const corrected=key==='rufus'?H.clampBox({x:420,y:282,w:504,h:436},w,h):
    key==='muddy'?H.clampBox({x:119,y:18,w:466,h:414},w,h):box;
  const buddy=portrait(corrected,body,neck,markers);
  if(markers)assert.ok(buddy?.style.eyes,'eye markers outside '+key);
  const meta={key,input:crypto.createHash('sha256').update(input).digest('hex'),w,h,
    predicted:guess?.body||null,score:guess?.score??null,base,auto:box,selected:corrected,
    manualBox:JSON.stringify(box)!==JSON.stringify(corrected),selectedBody:body,neck,tone:buddy.style.tone,markers};
  console.log(key,meta.predicted,box,body,meta.manualBox?'adjusted':'automatic crop');
  return {key,label,title,original,cut,full,auto,buddy,meta};
}
function stage(w,h){
  const c=createCanvas(w,h),g=c.getContext('2d');
  g.fillStyle=bg;g.fillRect(0,0,w,h);return [c,g];
}
function fit(g,image,x,y,width,height){
  const k=Math.min(width/image.width,height/image.height);
  const w=k*image.width,h=k*image.height,l=x-w/2,t=y-h/2;
  g.drawImage(image,l,t,w,h);
  return {k,l,t,w,h};
}
function original(g,o,x,y,w,h,box=false){
  const pic=fit(g,o.original,x,y,w,h);
  if(box){
    const b=o.meta.auto;
    g.strokeStyle='#0c392bb0';g.lineWidth=4;
    const r=[pic.l+b.x*pic.k,pic.t+b.y*pic.k,b.w*pic.k,b.h*pic.k];
    g.strokeRect(...r);g.strokeStyle='#e9ff95';g.lineWidth=2;g.strokeRect(...r);
  }
}
const actions=[
 ['IDLE','待机',0],['WALKING','散步',830],['RUNNING','小跑',83],['WAVE','挥爪',680],
 ['PICKING_UP','蹲下捡起',505],['CARRYING','抱文件跑',455],['CART','推车',188],['DROPPING','放入文件夹',526],
 ['TIRED','擦汗',559],['CELEBRATING','跳跃',440],['DRAGGING','被拎起',247],['SLEEPING','趴下睡觉',1350]
];
function play(g,costume,action,t,x,y,size,options={}){
  const cart=action==='CART',carry=action==='CARRYING',pick=action==='PICKING_UP',drop=action==='DROPPING';
  const file=pick||drop||carry;
  const p=pose(cart?'CARRYING':action,t,{duration:1000,clock:options.clock??t,seed:4,direction:options.direction??1});
  const k=size/240;
  const target={x:x+k*112,y:y-k*31};
  if(drop)folder(g,target,k*.9);
  const amount=ease((t-195)/650);
  const style=costume.style&&{...costume.style,pack:!!options.pack,ratio:options.ratio??70,eyes:options.eyes?costume.style.eyes:null};
  drawActor(g,{...costume,style,x,y,size,pose:p,hold:cart?'cart':file?'file':null,
    drawProp:(c,pos)=>{
      if(cart)trolley(c,{x,y,size,f:{dir:1,r:{count:4,fileType:'document'}},action:'CARRYING',v:t/1450},1);
      else if(file){
        const u=pick?1-amount:drop?amount:0;
        if(drop&&u>=1)return;
        const at={x:pos.x+(target.x-pos.x)*u,y:pos.y+(target.y-pos.y)*u-17*k*Math.sin(u*Math.PI)};
        paper(c,at,options.type||'document',k*(costume.source==='buddy'?.76:1)*(drop?1-u:1),.065*Math.sin(t*.016));
      }
    }});
}
function heading(g,title,note,wide){
  text(g,title,42,53,39,ink,700);text(g,note,44,105,22,green,500);
  text(g,'TidyPet',wide-42,58,39,green,800,'right');
}
function ratios(rows){
  const w=1580,[canvas,g]=stage(w,1300);
  heading(g,'同一张照片，三种头身比','4 real pets    /    同一只宠物采用相同的取景和毛色，只改变头身比例',w);
  const xs=[172,420,714,1035,1350],headers=['原片','透明贴纸','65 ∶ 35','70 ∶ 30   默认','75 ∶ 25'];
  headers.forEach((v,i)=>text(g,v,xs[i],166,25,i===3?green:ink,650,'center'));
  for(const [i,o] of rows.entries()){
    const y=196+i*270;
    round(g,26,y,w-52,258,23,i%2?mint:sand);
    round(g,886,y+8,296,242,16,'#fffdf6ab');
    original(g,o,xs[0],y+128,245,218);
    play(g,o.full,'IDLE',0,xs[1],y+235,212);
    for(const [i,ratio] of [65,70,75].entries())play(g,o.buddy,'IDLE',0,xs[i+2],y+238,228,{ratio});
  }
  save(canvas,'ratios.png');
}
function automatic(rows){
  const w=1460,[canvas,g]=stage(w,1310);
  heading(g,'自动取景实测','6 张实拍    /    黄框为建议范围，最右侧显示调整身体、配饰或选框后的效果',w);
  const xs=[176,452,692,971,1284];
  ['原片与自动框','主体抠图','取出的头像','默认效果','编辑后'].forEach((h,i)=>text(g,h,xs[i],164,23,ink,650,'center'));
  for(const [i,o] of rows.entries()){
    const y=195+i*183;
    round(g,24,y,w-48,174,15,i%2?mint:sand);
    original(g,o,xs[0],y+87,242,160,true);
    fit(g,o.cut,xs[1],y+87,272,156);
    if(o.auto){
      fit(g,o.auto.image,xs[2],y+87,174,152);
      play(g,o.auto,'IDLE',0,xs[3],y+162,157);
    }
    play(g,o.buddy,'IDLE',0,xs[4],y+162,157,{pack:true});
  }
  save(canvas,'automatic.png');
}
function poses(rows){
  const w=1460,[canvas,g]=stage(w,1178);
  heading(g,'一起搬文件','12 种动作预览    /    已手动标记眼睛并开启独立表情层',w);
  for(const [i,[key,label,t]] of actions.entries()){
    const x=32+351*(i%4),y=143+339*Math.floor(i/4);
    round(g,x,y,339,322,22,i%2?mint:sand);
    const cart=key==='CART',deliver=key==='DROPPING'||key==='PICKING_UP';
    play(g,rows[(i+Math.floor(i/4))%4].buddy,key,t,x+(cart||deliver?134:165),y+257,cart?211:deliver?219:228,{pack:i>=4&&i<9,eyes:true});
    text(g,label,x+169,y+293,22,ink,600,'center');
  }
  save(canvas,'actions.png');
}
// Choose a real point in the idle clock with closed lids for this sheet.
const closure=Array.from({length:250},(_,i)=>i*20).find(t=>pose('IDLE',0,{clock:t,seed:4}).close>.98);
function expressions(rows){
  assert.ok(closure>0);
  const w=1350,[canvas,g]=stage(w,1332);
  heading(g,'眨眨眼，打个招呼','左列保留原貌    /    其余三列手动标出眼睛并开启表情叠层',w);
  const show=[
    ['原貌','IDLE',0,0],['眨眼','IDLE',0,closure],['害羞挥爪','WAVE',770,770],['趴下睡觉','SLEEPING',1490,1490]
  ];
  show.forEach(([label],j)=>text(g,label,193+321*j,167,26,ink,650,'center'));
  for(const [i,o] of rows.entries()){
    const y=199+i*279;
    round(g,24,y,1302,266,26,i%2?mint:sand);
    for(const [j,[,action,t,clock]] of show.entries()){
      play(g,o.buddy,action,t,193+321*j,y+242,234,{clock,eyes:j>0});
    }
  }
  save(canvas,'expressions.png');
}
function motion(rows){
  const [canvas,g]=stage(1920,1080);
  const still=createCanvas(1920,1080),s=still.getContext('2d');
  s.fillStyle=bg;s.fillRect(0,0,1920,1080);
  text(s,'TidyPet',43,59,48,green,800);
  text(s,'实拍照片   /   全身贴纸   /   大头萌宠',283,63,30,ink,600);
  const cells=[];
  rows.forEach((o,i)=>{
    const x=32+942*(i%2),y=121+463*Math.floor(i/2);
    round(s,x,y,916,441,28,i===0||i===3?sand:mint);
    text(s,o.title,x+123,y+53,24,ink,600,'center');
    text(s,'Sticker',x+365,y+53,24,ink,600,'center');
    text(s,'Photo buddy',x+679,y+53,24,green,700,'center');
    original(s,o,x+123,y+241,197,299);
    cells.push({x,y,o});
  });
  const ends=[1.0,3.1,4.5,6.35,7.58,9.48,11.63,12.90,14.10,15.70,17.18,20];
  return function frame(t){
    const step=Math.max(0,ends.findIndex(n=>t<n));
    const [name,label]=actions[step];
    const ms=1000*(t-(ends[step-1]||0));
    g.drawImage(still,0,0);
    const eyes=['IDLE','WAVE','SLEEPING'].includes(name);
    if(eyes)text(g,'已手动标眼 · 表情开启',1570,63,24,green,500,'right');
    round(g,1614,31,268,63,31,green);
    text(g,label,1748,62,31,'#fff',600,'center');
    for(const {x,y,o} of cells){
      const cart=name==='CART',delivering=name==='DROPPING'||name==='PICKING_UP';
      const running=name==='RUNNING'||name==='CARRYING';
      const u=ms/(1000*(ends[step]-(ends[step-1]||0)));
      const dx=running?61*(ease(u)-.5):0;
      const options={clock:name==='IDLE'?closure-555+ms:1000*t,eyes,pack:step>=4&&step<9};
      play(g,o.full,name,ms,x+(cart?324:delivering?346:369)+dx*.45,y+384,cart?167:199,options);
      play(g,o.buddy,name,ms,x+(cart?632:delivering?651:680)+dx,y+384,cart?266:delivering?276:295,options);
    }
    return canvas;
  };
}
function sample(o){
  // Reuse the same crop and rig for the live, explicitly labelled example
  // shown before a photo has been selected. No model is started at launch.
  const dest=preview?destination:path.join(root,'assets/examples');
  const head=o.buddy.image,c=createCanvas(292,292);
  c.getContext('2d').drawImage(head,0,0,c.width,c.height);
  fs.writeFileSync(path.join(dest,'kitten-head.png'),c.toBuffer('image/png'));
  const small=createCanvas(282,212);
  small.getContext('2d').drawImage(o.cut,0,0,282,212);
  fs.writeFileSync(path.join(dest,'kitten-cutout.png'),small.toBuffer('image/png'));
  const style={...o.buddy.style,eyes:null,pack:true};
  fs.writeFileSync(path.join(dest,'kitten-style.json'),JSON.stringify(style,null,2)+'\n');
}
async function main(){
  // Encode into a fresh working directory. Leave the last useful set in
  // place if ffmpeg or any of the verification steps fails.
  const staging=path.join(root,'dist','pet-head-dev');
  fs.mkdirSync(staging,{recursive:true});
  destination=fs.mkdtempSync(path.join(staging,'render-'));
  const detector=await createHead(),rows=[];
  try{for(const s of specs)rows.push(await photo(detector,s));}
  finally{await detector.dispose();await dispose();}
  fs.writeFileSync(file('visual-inputs.json'),JSON.stringify({model,photos:rows.map(o=>o.meta)},null,2)+'\n');
  automatic(rows);
  const four=rows.slice(0,4);
  ratios(four);poses(four);expressions(four);
  const frame=motion(four);
  save(frame(8.22),'motion.png');
  if(!process.argv.includes('--stills')){
    const {film,validate}=require('./demo/export');
    await film(frame,'comparison',30,20,file('motion.mp4'));
    validate(file('motion.mp4'),'h264',20,30);
    await require('./buddy-clips').clips(destination);
  }
  sample(rows[0]);
  fs.mkdirSync(output,{recursive:true});
  const names=fs.readdirSync(destination);
  assert.ok(names.every(name=>/^[a-z-]+\.(?:png|json|mp4|gif)$/.test(name)));
  for(const name of names)fs.renameSync(file(name),path.join(output,name));
  fs.rmdirSync(destination);
}
// Both ONNX sessions and the encoder are closed by main. Some native builds
// keep a library event handle alive on Windows after the last image is saved.
if(require.main===module)main().then(()=>{console.log('[buddy] done');process.exit(0);},
  e=>{console.error(e);process.exit(1);});
module.exports={photo,specs,play,actions,renderInput,original};
