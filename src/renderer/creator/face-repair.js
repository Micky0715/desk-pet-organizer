'use strict';
// Compare alpha only. No landmarks, no face retouching and no guesses about
// species. The user decides whether to bring pixels back from the source.
(function(root,factory){
  const api=factory();
  if(typeof module!=='undefined')module.exports=api;
  else root.TidyFace=api;
})(globalThis,function(){
  function inside(a,b,w,h,box){
    if(a.length!==w*h||b.length!==a.length||a===b||
       ![w,h,box.x,box.y,box.w,box.h].every(Number.isInteger)||
       box.x<0||box.y<0||box.w<1||box.h<1||box.x+box.w>w||box.y+box.h>h)
      throw new RangeError('Invalid head selection');
  }
  function review(original,mask,w,h,box){
    inside(original,mask,w,h,box);
    // A general integrity check for the central half of the selected area.
    // Count lost source alpha, so existing transparent gaps are not flagged.
    const {x,y,w:width,h:height}=box;
    const a=new Float64Array(4),lost=new Float64Array(4);
    const ox=x+width/2,oy=y+height/2;
    const l=x+Math.floor(width/4),r=x+Math.ceil(width*.75);
    const t=y+Math.floor(height/4),b=y+Math.ceil(height*.75);
    for(let j=t;j<b;j++)for(let i=l;i<r;i++){
      const index=j*w+i,k=(j>=oy?2:0)+(i>=ox?1:0);
      const source=original[index];
      a[k]+=source;
      lost[k]+=Math.max(0,source-mask[index]);
    }
    const sum=values=>values.reduce((n,v)=>n+v,0);
    const missing=sum(lost)>sum(a)/2;
    const partial=lost.some((v,i)=>v>a[i]/2);
    return {missing,partial};
  }
  // On a mostly intact head, only patch holes surrounded by foreground.
  // Flood inwards from the four edges so a repair does not add a halo of
  // original background between the ears. A sparse crop has no such rim.
  function outside(original,mask,w,box){
    const {x,y,w:width,h:height}=box;
    const seen=new Uint8Array(width*height);
    const queue=new Uint32Array(seen.length);
    let start=0,end=0;
    function visit(p){
      if(seen[p])return;
      const i=(y+Math.floor(p/width))*w+x+p%width;
      if(mask[i]*2>original[i])return;
      seen[p]=1;queue[end++]=p;
    }
    for(let i=0;i<width;i++){visit(i);visit((height-1)*width+i);}
    for(let j=1;j<height-1;j++){visit(j*width);visit(j*width+width-1);}
    while(start<end){
      const p=queue[start++],col=p%width;
      if(col>0)visit(p-1);
      if(col<width-1)visit(p+1);
      if(p>=width)visit(p-width);
      if(p+width<seen.length)visit(p+width);
    }
    return seen;
  }
  function restore(original,mask,w,h,box){
    inside(original,mask,w,h,box);
    const {x,y,w:width,h:height}=box;
    // Restore the inscribed oval around the centre of the user's frame.
    // Feather its outer quarter. Never reduce opacity or paint over original
    // transparency. Leave the ears and outside background to the brush.
    const exterior=review(original,mask,w,h,box).missing?null:outside(original,mask,w,box);
    const result=mask.slice();
    let changed=false;
    for(let j=0;j<height;j++){
      const dy=((j+.5)/height-.5)*2;
      for(let i=0;i<width;i++){
        const index=(j+y)*w+i+x;
        if(original[index]<=mask[index])continue;
        if(exterior&&(exterior[j*width+i]||mask[index]*2>original[index]))continue;
        const dx=((i+.5)/width-.5)*2,d=dx*dx+dy*dy;
        if(d>=1)continue;
        const k=Math.min(1,(1-Math.sqrt(d))*4);
        const value=Math.round(original[index]*k*k*(3-2*k));
        if(value>mask[index]){result[index]=value;changed=true;}
      }
    }
    return changed?result:null;
  }
  return {review,restore};
});
