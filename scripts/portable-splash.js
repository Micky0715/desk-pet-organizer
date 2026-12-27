'use strict';
// NSIS reads a Windows bitmap before Electron is available. Encode a
// bottom-up opaque 24-bit DIB with padded rows, using the runtime icon.
const fs=require('node:fs');
const path=require('node:path');
const {createCanvas,loadImage}=require('@napi-rs/canvas');
function bitmap(canvas){
  const {width,height}=canvas;
  const data=canvas.getContext('2d').getImageData(0,0,width,height).data;
  const stride=(width*3+3)&~3;
  const out=Buffer.alloc(54+height*stride);
  out.write('BM');
  for(const [offset,value] of [[2,out.length],[10,54],[14,40],[18,width],[22,height],[34,out.length-54],[38,3780],[42,3780]]){
    out.writeUInt32LE(value,offset);
  }
  out.writeUInt16LE(1,26);
  out.writeUInt16LE(24,28);
  for(let y=0;y<height;y++){
    let dest=54+(height-1-y)*stride;
    for(let x=0;x<width;x++){
      const i=(y*width+x)*4;
      out[dest++]=data[i+2];
      out[dest++]=data[i+1];
      out[dest++]=data[i];
    }
  }
  return out;
}
async function paint(){
  const c=createCanvas(456,172),g=c.getContext('2d');
  const rect=(x,y,w,h,r,ink)=>{
    g.fillStyle=ink;
    g.beginPath();g.roundRect(x,y,w,h,r);g.fill();
  };
  rect(0,0,456,172,0,'#accdbc');
  const wash=g.createLinearGradient(0,0,415,134);
  wash.addColorStop(0,'#e0f5e9');wash.addColorStop(0.56,'#fffdf6');wash.addColorStop(1,'#fffbec');
  rect(1,1,454,170,0,wash);
  rect(29,30,112,112,56,'#c0e6d0');
  rect(125,26,14,14,7,'#ffbc63');
  rect(23,116,8,8,4,'#49a08b');
  g.drawImage(await loadImage(path.resolve(__dirname,'../assets/icon.png')),31,32,108,108);
  g.fillStyle='#214e43';g.font='bold 34px "Segoe UI", Arial';
  g.fillText('TidyPet',167,65);
  g.font='bold 17px "Microsoft YaHei UI", "Microsoft YaHei", sans-serif';
  g.fillText('正在准备桌宠，请稍候…',168,99);
  g.fillStyle='#506960';g.font='14px "Segoe UI", Arial';
  g.fillText('Unpacking your desktop companion…',168,125);
  return c;
}
async function prepare(file){
  const result=await paint();
  fs.mkdirSync(path.dirname(file),{recursive:true});
  fs.writeFileSync(file,bitmap(result));
}
module.exports={bitmap,paint,prepare};