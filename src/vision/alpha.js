'use strict';
// Continuous, edge-aware upsampling. No component selection or erosion.
function refine(map,{left,top,rw,rh,side},{width:w,height:h,data}){
 if(map.length!==side*side)throw Error('模型输出尺寸不匹配');
 let min=Infinity,max=-Infinity;
 for(let i=0;i<map.length;i++){
  if(!Number.isFinite(map[i]))throw Error('模型返回无效数值');
  min=Math.min(min,map[i]);max=Math.max(max,map[i]);
 }
 if(max-min<1e-5)throw Error('没能分离前景和背景');
 const scale=1/(max-min);
 const a=new Uint8ClampedArray(w*h);
 for(let y=0,p=0;y<h;y++){
  const sy=Math.max(0,Math.min(side-1,top+(y+.5)*rh/h-.5)),iy=Math.floor(sy),fy=sy-iy;
  for(let x=0;x<w;x++,p++){
   const sx=Math.max(0,Math.min(side-1,left+(x+.5)*rw/w-.5)),ix=Math.floor(sx),fx=sx-ix;
   const at=iy*side+ix,down=Math.min(iy+1,side-1)*side+ix,next=ix<side-1?1:0;
   const v=(1-fy)*((1-fx)*map[at]+fx*map[at+next])+fy*((1-fx)*map[down]+fx*map[down+next]);
   const u=(v-min)*scale;
   a[p]=255*Math.max(0,Math.min(1,(u-.038)/.924));
  }
 }
 const out=a.slice(),r=Math.min(3,Math.max(1,Math.round(w/rw)));
 // Color-guided refinement only in uncertain edge pixels. Equal colors keep
 // the soft transition. Across high contrast fur, favor same-side samples.
 for(let y=r;y<h-r;y++)for(let x=r;x<w-r;x++){
  const p=y*w+x,i=p*4;
  if(a[p]<5||a[p]>250)continue;
  let weight=0,sum=0;
  for(let yy=-r;yy<=r;yy++)for(let xx=-r;xx<=r;xx++){
   const q=p+yy*w+xx,j=q*4;
   const color=(data[i]-data[j])**2+(data[i+1]-data[j+1])**2+(data[i+2]-data[j+2])**2;
   const amount=1/((1+color/1200)*(1+(xx*xx+yy*yy)/(r*r)));
   weight+=amount;sum+=amount*a[q];
  }
  out[p]=.3*a[p]+.7*sum/weight;
 }
 return out;
}
function quality(a,w,h){
 if(a.length!==w*h||!w||!h)throw Error('蒙版尺寸不匹配');
 let visible=0,strong=0,edge=0,near=0;
 for(let p=0;p<a.length;p++){
   if(a[p]>16)visible++;
   if(a[p]>245)near++;
   if(a[p]<128)continue;
   strong++;
   if(p<w||p>=a.length-w||p%w===0||p%w===w-1)edge++;
 }
 const ratio=strong/a.length,warnings=[];
 if(!visible||ratio<.004)warnings.push('前景太少，请恢复原图或手动补回');
 else if(ratio>.975||near/a.length>.975)warnings.push('背景几乎没有去除，可试试基础抠图或手动擦除');
 else if(edge/(2*w+2*h)>.35)warnings.push('轮廓贴近照片边缘，请检查耳朵和尾巴');
 else if(ratio<.13)warnings.push('前景偏小，请对照原图检查是否只留下了局部');
 return {valid:visible>0&&ratio>=.004,empty:!visible,ratio,warnings};
}
module.exports={refine,quality};
