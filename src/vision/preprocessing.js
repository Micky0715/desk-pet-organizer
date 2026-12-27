'use strict';
const {createCanvas,loadImage}=require('@napi-rs/canvas');
const MAX_BYTES=24*1024*1024,MAX_PIXELS=48*1000000,MAX_DIMENSION=16384;
const invalid=()=>{throw new Error('图片格式不支持或内容损坏，请选择有效的 JPG、PNG');};
function exif(b,start,end){
 if(end-start<8)return;
 const order=b.toString('ascii',start,start+2);
 if(order!=='II'&&order!=='MM')return;
 const short=p=>order==='II'?b.readUInt16LE(p):b.readUInt16BE(p);
 const long=p=>order==='II'?b.readUInt32LE(p):b.readUInt32BE(p);
 if(short(start+2)!==42)return;
 const table=start+long(start+4);
 if(table<start+8||table+2>end)return;
 const n=short(table);
 for(let i=0;i<n;i++){
  const p=table+2+i*12;
  if(p+12>end)return;
  if(short(p)===274&&short(p+2)===3&&long(p+4)===1){
   const orientation=short(p+8);
   if(orientation>=1&&orientation<=8)return {orientation,field:p+8,little:order==='II'};
  }
 }
}
function probe(input){
 if(!(input instanceof Uint8Array)||input.byteLength<24)invalid();
 if(input.byteLength>MAX_BYTES)throw new Error('图片超过 24 MB，请压缩后再试');
 const b=Buffer.from(input.buffer,input.byteOffset,input.byteLength);
 let width,height,format,meta;
 if(b.readUInt32BE(0)===0x89504e47&&b.readUInt32BE(4)===0x0d0a1a0a){
  format='png';
  if(b.readUInt32BE(8)!==13||b.toString('ascii',12,16)!=='IHDR')invalid();
  width=b.readUInt32BE(16);height=b.readUInt32BE(20);
  let end=false,data=false;
  for(let p=8;p+12<=b.length;){
   const n=b.readUInt32BE(p),key=b.toString('ascii',p+4,p+8);
   if(p+12+n>b.length||p>8&&key==='IHDR')invalid();
   if(key==='acTL')throw Error('请使用静态照片');
   if(key==='IDAT')data=true;
   if(key==='IEND'){end=true;break;}
   if(key==='eXIf')meta=exif(b,p+8,p+8+n);
   p+=12+n;
  }
  if(!end||!data)invalid();
 }else if(b.readUInt16BE(0)===0xffd8){
  format='jpeg';
  let scan=false;
  for(let p=2;p+3<b.length;){
   if(b[p++]!==255)invalid();
   while(p<b.length&&b[p]===255)p++;
   if(p+3>b.length)invalid();
   const key=b[p++],n=b.readUInt16BE(p);
   if(n<2||p+n>b.length)invalid();
   if(key===218){scan=true;break;}
   if(key===225&&b.toString('ascii',p+2,p+8)==='Exif\0\0')meta=exif(b,p+8,p+n);
   if(key>=192&&key<=207&&![196,200,204].includes(key)){
    if(n<8||width)invalid();
    height=b.readUInt16BE(p+3);width=b.readUInt16BE(p+5);
   }
   p+=n;
  }
  if(!scan||b.lastIndexOf(Buffer.from([255,217]))<0)invalid();
 }else invalid();
 if(!width||!height)invalid();
 if(Math.max(width,height)>MAX_DIMENSION||width*height>MAX_PIXELS)throw Error('图片过大，请先缩小到 4800 万像素以内，最长边不超过 16384');
 return {width,height,format,orientation:1,...meta};
}
async function decode(input,limit=1024){
 const {width:w,height:h,format,orientation,field,little}=probe(input);
 const bytes=Buffer.from(input);
 // Neutralize only the work copy, so the decoder cannot rotate JPEG twice.
 if(field&&format==='jpeg'){
   if(little)bytes.writeUInt16LE(1,field);else bytes.writeUInt16BE(1,field);
 }
 let image;
 try{image=await loadImage(bytes);}catch{invalid();}
 if(image.width!==w||image.height!==h)invalid();
 const k=Math.min(1,limit/Math.max(w,h)),x=Math.max(1,Math.round(w*k)),y=Math.max(1,Math.round(h*k));
 const width=orientation>4?y:x,height=orientation>4?x:y;
 const canvas=createCanvas(width,height),g=canvas.getContext('2d');
 const transform=[[1,0,0,1,0,0],[-1,0,0,1,x,0],[-1,0,0,-1,x,y],[1,0,0,-1,0,y],
  [0,1,1,0,0,0],[0,1,-1,0,y,0],[0,-1,-1,0,y,x],[0,-1,1,0,0,x]];
 g.setTransform(...transform[orientation-1]);
 g.imageSmoothingQuality='high';
 g.drawImage(image,0,0,x,y);
 const data=g.getImageData(0,0,width,height).data;
 canvas.width=1;
 return {width,height,data,orientation,format};
}

// Edge extension preserves aspect ratio and avoids inventing a hard border.
function tensor({width:w,height:h,data}){
 if(w*h*4!==data.length||!w||!h||Math.max(w,h)>1024)invalid();
 const side=320,k=side/Math.max(w,h),rw=Math.round(w*k)||1,rh=Math.round(h*k)||1;
 const left=Math.floor((side-rw)/2),top=Math.floor((side-rh)/2);
 const input=new Float32Array(side*side*3),mx=side*side;
 const image=createCanvas(w,h),src=image.getContext('2d'),px=src.createImageData(w,h);
 px.data.set(data);src.putImageData(px,0,0);
 const target=createCanvas(rw,rh),ctx=target.getContext('2d');
 ctx.imageSmoothingQuality='high';ctx.drawImage(image,0,0,rw,rh);
 const d=ctx.getImageData(0,0,rw,rh).data;
 let max=1;
 for(let i=0;i<d.length;i+=4)max=Math.max(max,d[i],d[i+1],d[i+2]);
 for(let y=0;y<side;y++){
  const row=Math.min(rh-1,Math.max(0,y-top))*rw;
  for(let x=0;x<side;x++){
   const j=y*side+x,i=4*(row+Math.min(rw-1,Math.max(0,x-left)));
   input[j]=(d[i]/max-.485)/.229;
   input[j+mx]=(d[i+1]/max-.456)/.224;
   input[j+mx*2]=(d[i+2]/max-.406)/.225;
  }
 }
 image.width=target.width=1;
 return {input,left,top,rw,rh,side};
}
module.exports={MAX_BYTES,MAX_PIXELS,probe,decode,tensor};
