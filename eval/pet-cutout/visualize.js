'use strict';
const fs=require('node:fs');
const path=require('node:path');
const {createCanvas,loadImage}=require('@napi-rs/canvas');
const read=async file=>loadImage(fs.readFileSync(path.join(__dirname,file)));
function fit(c,image,x,y,w,h,trim){
  const r=trim||{x:0,y:0,w:image.width,h:image.height};
  const k=Math.min(w/r.w,h/r.h);
  c.imageSmoothingQuality='high';
  c.drawImage(image,r.x,r.y,r.w,r.h,x+(w-r.w*k)/2,y+(h-r.h*k)/2,r.w*k,r.h*k);
}
function checker(c,x,y,w,h,t=12){
  c.fillStyle='#f2f5f4';c.fillRect(x,y,w,h);c.fillStyle='#dde5e3';
  for(let a=0;a<w;a+=t)for(let b=0;b<h;b+=t)if((a/t+b/t)%2)c.fillRect(x+a,y+b,Math.min(t,w-a),Math.min(t,h-b));
}
function desk(c,x,y,w,h){
  const gr=c.createLinearGradient(x,y,x+w,y+h);gr.addColorStop(0,'#254c60');gr.addColorStop(1,'#83c9b0');
  c.fillStyle=gr;c.fillRect(x,y,w,h);
  c.save();c.beginPath();c.rect(x,y,w,h);c.clip();
  c.fillStyle='#f4fff828';
  c.beginPath();c.ellipse(x+w*.5,y+h*.95,w*.8,h*.4,-.45,0,Math.PI*2);c.fill();
  c.fillStyle='#123f4f80';c.fillRect(x,y+h-16,w,16);
  c.fillStyle='white';
  for(let i=0;i<4;i++){c.beginPath();c.roundRect(x+w/2-27+i*16,y+h-12,8,8,2);c.fill();}
  c.restore();
}
function compare(name,input,cut,bounds,label){
  const out=createCanvas(1264,294),c=out.getContext('2d');
  c.fillStyle='#f8f6ef';c.fillRect(0,0,out.width,out.height);
  c.fillStyle='#1a463d';c.font='bold 17px Arial';c.fillText(name+'  /  '+label,16,27);
  const tags=['Photo','Alpha composite','White','Black','Simulated desktop  ·  132 px'];
  for(let i=0;i<5;i++){
    const x=16+i*248,y=42,w=238,h=210;
    if(i===1)checker(c,x,y,w,h);
    else if(i===4)desk(c,x,y,w,h);
    else{c.fillStyle=['#e7ebe8','','#fff','#0f1216'][i];c.fillRect(x,y,w,h);}
    if(i!==4)fit(c,i?cut:input,x,y,w,h);
    else if(bounds)fit(c,cut,x+(w-132)/2,y+54,132,132,bounds);
    c.font='15px Arial';c.fillStyle='#335650';c.fillText(tags[i],x,277);
  }
  return out.toBuffer('image/png');
}
module.exports={compare,read,fit,checker,desk};
