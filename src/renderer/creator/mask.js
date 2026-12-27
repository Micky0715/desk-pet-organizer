'use strict';
(function(root){
 class MaskHistory{
  constructor(original,alpha){
   this.original=original.slice();
   this.alpha=alpha.slice();
   this.crop=null;
   this.undo=[];this.redo=[];
  }
  snap(){return {alpha:this.alpha.slice(),crop:this.crop&&{...this.crop}};}
  push(){
   this.undo.push(this.snap());
   if(this.undo.length>20)this.undo.shift();
   this.redo.length=0;
  }
  swap(from,to){
   if(!from.length)return;
   to.push(this.snap());
   const {alpha,crop}=from.pop();
   this.alpha=alpha;this.crop=crop;
  }
  replaceRegion(width,mask,{x,y,w,h}){
   if(![width,x,y,w,h].every(Number.isInteger)||width<=0||x<0||y<0||w<1||h<1||
      x+w>width||y+h>this.alpha.length/width||mask.length!==w*h)throw Error('选区与蒙版不一致');
   this.push();
   for(let r=0;r<h;r++)this.alpha.set(mask.subarray(r*w,(r+1)*w),(y+r)*width+x);
  }
  back(){this.swap(this.undo,this.redo);}
  forward(){this.swap(this.redo,this.undo);}
 }
 function stroke(alpha,original,w,h,a,b,r,soft,restore){
  const dx=b.x-a.x,dy=b.y-a.y,len=dx*dx+dy*dy;
  const minX=Math.max(0,Math.floor(Math.min(a.x,b.x)-r)),minY=Math.max(0,Math.floor(Math.min(a.y,b.y)-r));
  const maxX=Math.min(w-1,Math.ceil(Math.max(a.x,b.x)+r)),maxY=Math.min(h-1,Math.ceil(Math.max(a.y,b.y)+r));
  for(let y=minY;y<=maxY;y++)for(let x=minX;x<=maxX;x++){
   const t=len?Math.max(0,Math.min(1,((x-a.x)*dx+(y-a.y)*dy)/len)):0;
   const d=Math.hypot(x-a.x-t*dx,y-a.y-t*dy);
   if(d>=r)continue;
   const m=soft?Math.min(1,(r-d)/(r*soft)):1,p=y*w+x;
   alpha[p]=alpha[p]*(1-m)+(restore?original[p]:0)*m;
  }
 }
 const api={MaskHistory,stroke};
 if(typeof module!=='undefined')module.exports=api;
 else root.maskEditor=api;
})(globalThis);
