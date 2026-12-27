'use strict';
// Private contact sheets of the actual animation renderer. Fixed synthetic
// positions for inspecting paw / cargo contact. Never used as Explorer footage.
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict');
const {createCanvas}=require('@napi-rs/canvas');
const {once}=require('node:events');
const {spawn}=require('node:child_process');
const {planTrip,drawJourney}=require('../src/renderer/pet/journey');
const {createHead}=require('../src/vision/head-detector');
const {dispose}=require('../src/vision/provider');
const {photo,specs}=require('./buddy-showcase');
const {strokes}=require('./demo/draw');
const {floodFill}=require('../src/renderer/creator/fill');
const out=path.join(__dirname,'..','dist','journey-review');

function drawing(){
  const c=createCanvas(480,480),g=c.getContext('2d'),ink=createCanvas(480,480),pen=ink.getContext('2d');
  pen.lineJoin=pen.lineCap='round';
  for(const [color,width,points] of strokes){
    if(width){
      pen.beginPath();
      pen.moveTo(...points[0]);
      points.slice(1).forEach(p=>pen.lineTo(...p));
      pen.strokeStyle=color;pen.lineWidth=width;pen.stroke();
    }else{
      const paint=g.getImageData(0,0,480,480);
      const layer=floodFill(pen.getImageData(0,0,480,480),paint,...points[0],color);
      assert.equal(layer,'paint');g.putImageData(paint,0,0);
    }
  }
  g.drawImage(ink,0,0);
  return {image:c,source:'draw'};
}

async function actors(){
  const detector=await createHead();
  try{
    const [cat,dog]=[await photo(detector,specs[0]),await photo(detector,specs[1])];
    const unmarked=b=>({...b,style:{...b.style,eyes:null,pack:true}});
    const neutral=unmarked(cat.buddy);
    neutral.style.body='other';neutral.style.neck='bow';
    return {cat:unmarked(cat.buddy),dog:unmarked(dog.buddy),neutral,
      drawing:drawing(),sticker:cat.full,builtin:{source:'builtin'}};
  }finally{await detector.dispose();await dispose();}
}
const area={width:788,height:520},home={x:517,y:470};
function plan(dir,count,heavy=false,undo=false){
  const left={x:75,y:409},right={x:713,y:423};
  return planTrip([{taskId:'t1',count,sourcePosition:dir===1?left:right,
    targetPosition:dir===1?right:left,undo,fileType:count===1?'document':'sheet',
    fileSizeCategory:heavy?'heavy':'normal'}],{home,area,size:150});
}
function render(frame,trip,t,costume) {
  const g=frame.getContext('2d');
  g.fillStyle='#e6f3ed';g.fillRect(0,0,frame.width,frame.height);
  const a=drawJourney(g,trip,t,costume);
  assert.ok(a&&Number.isFinite(a.grip.x)&&Number.isFinite(a.grip.y));
  return a;
}
function sheet(costumes,dir){
  const c=createCanvas(240*4,205*6),g=c.getContext('2d');
  const frame=createCanvas(area.width,area.height);
  for(const [index,costume] of Object.values(costumes).entries()){
    for(const [i,trip] of [plan(dir,1),plan(dir,1,true),plan(dir,6),plan(dir,1,false,true)].entries()){
      const phase=trip.frames.find(f=>f.action==='CARRYING');
      const a=render(frame,trip,(phase.start+phase.duration*.49)/trip.speed,costume);
      g.drawImage(frame,Math.floor(a.x-120+dir*18),Math.floor(a.y-185),240,205,i*240,index*205,240,205);
    }
  }
  fs.writeFileSync(path.join(out,dir>0?'right.png':'left.png'),c.toBuffer('image/png'));
}

async function movie(costumes){
  const encoder=spawn(require.resolve('@ffmpeg-installer/win32-x64/ffmpeg.exe'),[
    '-loglevel','error','-f','rawvideo','-pix_fmt','rgba','-s','1576x840','-r','30','-i','-',
    '-an','-vcodec','libx264','-preset','veryfast','-crf','15','-threads','2','-pix_fmt','yuv420p',
    '-y',path.join(out,'renderer-only.mp4')
  ],{stdio:['pipe','ignore','inherit'],windowsHide:true});
  const done=once(encoder,'exit'),frame=createCanvas(area.width,area.height);
  const c=createCanvas(1576,840),g=c.getContext('2d');
  let n=0;
  try{
    for(const trip of [plan(1,1),plan(-1,1,true),plan(1,6),plan(-1,6),plan(-1,1,false,true)]){
      console.log('from frame',n,'duration',trip.duration);
      for(let i=0;i*1000/30<trip.duration;i++){
        for(const [j,costume] of Object.values(costumes).entries()){
          render(frame,trip,i*1000/30,costume);
          g.drawImage(frame,0,240,788,280,j%2*788,Math.floor(j/2)*280,788,280);
        }
        if(!encoder.stdin.write(c.data()))await once(encoder.stdin,'drain');
        n++;
      }
    }
  }finally{encoder.stdin.end();}
  assert.equal((await done)[0],0);
  console.log(n,'frames at 30 fps × 6 costumes');
}
async function main(){
  fs.mkdirSync(out,{recursive:true});
  const costumes=await actors();
  for(const dir of [-1,1])sheet(costumes,dir);
  if(process.argv.includes('--record'))await movie(costumes);
}
if(require.main===module)main().then(()=>process.exit(0),e=>{console.error(e);process.exit(1);});
module.exports={actors,plan};
