'use strict';
(function (root, factory) {
  const api=factory();
  if (typeof module!=='undefined') module.exports=api;
  else root.TidyHead=api;
})(globalThis, function(){
  const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
  const side=400;
  function clampBox(box,width,height) {
    const w=clamp(Math.round(box.w),Math.min(width,8),width);
    const h=clamp(Math.round(box.h),Math.min(height,8),height);
    return {x:clamp(Math.round(box.x),0,width-w),y:clamp(Math.round(box.y),0,height-h),w,h};
  }
  // A good detector box can still cut off the tip of an ear. Follow the
  // foreground to a nearby gap. Never expand into a second disconnected
  // subject or chase an unbroken shoulder down the photo.
  function protectEars(box,mask,width,height){
    if(!mask||mask.length!==width*height)return box;
    const {x,y,w,h}=box;
    function extend(limit,boundary,dir,start,n,alphaAt,cap){
      const max=Math.min(Math.ceil(cap),dir<0?boundary:limit-1-boundary);
      if(max<1)return 0;
      const threshold=Math.max(2,Math.ceil(n*.036));
      for(let offset=0;offset<=max;offset++){
        let count=0;
        for(let i=start;i<start+n;i++)if(alphaAt(boundary+dir*offset,i)>96)count++;
        if(count<threshold)return offset?Math.min(max,offset+2):0;
      }
      return max===(dir<0?boundary:limit-1-boundary)?max:0;
    }
    const lateral=(col,row)=>mask[row*width+col];
    const band=Math.ceil(h*.66);
    const left=extend(width,x,-1,y,band,lateral,w*.23);
    const right=extend(width,x+w-1,1,y,band,lateral,w*.23);
    const top=extend(height,y,-1,x,w,(row,col)=>lateral(col,row),h*.25);
    return clampBox({x:x-left,y:y-top,w:w+left+right,h:h+top},width,height);
  }
  function propose(guess,visible,width,height,alpha) {
    const b=guess?.box;
    if(b && [b.x,b.y,b.w,b.h].every(Number.isFinite) && Math.min(b.w,b.h)>4) {
      // Keep space above and beside the head for ear tips. Intersect rather
      // than shift boxes touching a border (shifting would include the chest).
      const x=Math.max(0,b.x-.085*b.w),y=Math.max(0,b.y-.16*b.h);
      const box=clampBox({x,y,w:Math.min(width,b.x+1.085*b.w)-x,
        h:Math.min(height,b.y+1.045*b.h)-y},width,height);
      return protectEars(box,alpha,width,height);
    }
    const a=visible||{x:0,y:0,w:width,h:height};
    const w=Math.min(a.w,Math.max(.55*a.w,.68*a.h));
    return clampBox({x:a.x+(a.w-w)/2,y:a.y,w,h:Math.min(a.h*.88,w*1.04)},width,height);
  }
  function zoom(box,factor,w,h) {
    const rw=box.w/factor, rh=box.h/factor;
    return clampBox({x:box.x+(box.w-rw)/2,y:box.y+(box.h-rh)/2,w:rw,h:rh},w,h);
  }
  function maskPath(c,w,h,body) {
    // Preserve the top and sides for upright and floppy ears. A continuous
    // lower contour follows the jaw and hides the horizontal neck cut.
    c.beginPath();
    c.moveTo(0,h*.1);
    c.quadraticCurveTo(0,0,w*.085,0);
    c.lineTo(w*.915,0);
    c.quadraticCurveTo(w,0,w,.1*h);
    if(body==='cat'){
      // Round inwards below the ears, before a sitting cat's shoulder
      // widens the silhouette. Keep the chin tangent horizontal.
      c.lineTo(w,.27*h);
      c.bezierCurveTo(.982*w,.381*h,.921*w,.461*h,.896*w,.65*h);
      c.bezierCurveTo(.865*w,.882*h,.716*w,h,.5*w,h);
      c.bezierCurveTo(.284*w,h,.135*w,.882*h,.104*w,.65*h);
      c.bezierCurveTo(.079*w,.461*h,.018*w,.381*h,0,.27*h);
    }else{
      c.lineTo(w,.58*h);
      c.bezierCurveTo(w,.88*h,.74*w,h,w*.5,h);
      c.bezierCurveTo(w*.26,h,0,.88*h,0,.58*h);
    }
    c.closePath();
  }
  const factory=(w,h)=>Object.assign(document.createElement('canvas'),{width:w,height:h});
  // A fine two-tone edge stays legible on both light and dark wallpapers.
  // Tone comes from the photo, independently of a custom coat colour.
  // No desktop pixels are sampled and the saved mask is untouched.
  const tones=new WeakMap();
  function outline(canvas,radius=5,make=factory) {
    const w=canvas.width,h=canvas.height;
    const silhouette=make(w,h),sg=silhouette.getContext('2d');
    const out=make(w,h),g=out.getContext('2d');
    const rgb=tones.get(canvas)||[174,137,111];
    const luma=.25*rgb[0]+.65*rgb[1]+.10*rgb[2];
    const blend=(color,t)=>'rgb('+rgb.map((v,i)=>Math.round(v*(1-t)+color[i]*t)).join(',')+')';
    const ink=blend([53,35,31],luma>184?.73:.59);
    const rim=blend([255,242,212],luma<88?.7:.64);
    function edge(color,r,alpha){
      sg.globalCompositeOperation='source-over';
      sg.clearRect(0,0,w,h);
      sg.drawImage(canvas,0,0);
      sg.globalCompositeOperation='source-in';
      sg.fillStyle=color;sg.fillRect(0,0,w,h);
      g.globalAlpha=alpha;
      for(let i=0;i<14;i++){
        const a=i*Math.PI/7;
        g.drawImage(silhouette,r*Math.cos(a),r*Math.sin(a));
      }
    }
    edge(rim,radius,luma<88?.29:.14);
    edge(ink,radius*(luma<88?.44:.72),.40);
    g.globalAlpha=1;
    g.drawImage(canvas,0,0);
    silhouette.width=1;
    return out;
  }
  function render(source,box,degrees=0,make=factory,body='other') {
    const {x,y,w,h}=box;
    if(!w||!h)return null;
    const angle=degrees*Math.PI/180,cos=Math.cos(angle),sin=Math.sin(angle);
    const k=(side-10)/Math.max(Math.abs(w*cos)+Math.abs(h*sin),Math.abs(h*cos)+Math.abs(w*sin));
    const canvas=make(side,side),ctx=canvas.getContext('2d',{willReadFrequently:true});
    ctx.save();ctx.translate(side/2,side/2);ctx.rotate(angle);ctx.scale(k,k);ctx.translate(-w/2,-h/2);
    maskPath(ctx,w,h,body);ctx.clip();ctx.imageSmoothingQuality='high';
    ctx.drawImage(source,x,y,w,h,0,0,w,h);ctx.restore();
    const pixels=ctx.getImageData(0,0,side,side).data;
    const histogram=new Uint32Array(256), sum=new Uint32Array(768);
    let left=side,top=side,right=-1,bottom=-1,count=0;
    for (let row=0;row<side;row++)for(let col=0;col<side;col++){
      const j=4*(row*side+col),a=pixels[j+3];
      if(a<40)continue;
      left=Math.min(left,col);right=Math.max(right,col);
      top=Math.min(top,row);bottom=Math.max(bottom,row);
      if(a<145||(col+row)%3!==0)continue;
      const bin=Math.round(.245*pixels[j]+.64*pixels[j+1]+.115*pixels[j+2]);
      // Confidence is spatial, not an attempt to infer an animal's breed.
      // Favour dense forehead and cheek fur over fringe, iris, nose and
      // isolated saturated blue/green background pixels.
      const dx=Math.abs(col-side/2)/side,dy=row/side;
      const eye=dy>.32&&dy<.62&&dx>.055&&dx<.31;
      const core=dx<.34&&dy>.17&&dy<.81;
      const chroma=Math.max(pixels[j+1],pixels[j+2])-pixels[j];
      const weight=!core||a<224||chroma>30?1:eye||dx<.12&&dy>.54?2:6;
      histogram[bin]+=weight;count+=weight;
      for(let i=0;i<3;i++)sum[bin*3+i]+=weight*pixels[j+i];
    }
    if(right-left<3||bottom-top<3)return null;
    // Average the middle of the fur distribution, ignoring glints and shadows.
    const rgb=[0,0,0];
    let n=0,acc=0;
    for(let j=0;j<256;j++){
      const amount=Math.max(0,Math.min(acc+histogram[j],.78*count)-Math.max(acc,.31*count));
      if(amount){
        for(let i=0;i<3;i++)rgb[i]+=amount*sum[j*3+i]/histogram[j];
        n+=amount;
      }
      acc+=histogram[j];
    }
    const tone=n?'#'+rgb.map(v=>Math.round(v/n).toString(16).padStart(2,'0')).join(''):'#d8ad7f';
    if(n)tones.set(canvas,rgb.map(c=>c/n));
    const bounds={x:left/side,y:top/side,w:(right-left+1)/side,h:(bottom-top+1)/side};
    function project(point){
      const u=point.x-x-w/2,v=point.y-y-h/2;
      return {x:.5+(u*cos-v*sin)*k/side,y:.5+(v*cos+u*sin)*k/side};
    }
    return {canvas,tone,bounds,project,pixels};
  }
  function mapEyes(result,eyes){
    if(!result||!Array.isArray(eyes)||eyes.length!==2)return null;
    const p=eyes.map(result.project).sort((a,b)=>a.x-b.x);
    for(const {x,y} of p){
      if(!(x>0&&x<1&&y>0&&y<1)||result.pixels[4*(Math.floor(y*side)*side+Math.floor(x*side))+3]<85)return null;
    }
    const dx=p[1].x-p[0].x,dy=p[1].y-p[0].y;
    if(dx<result.bounds.w*.09||dx>result.bounds.w*.86||Math.abs(dy)>dx*.8)return null;
    // Sample the brow above each eye, for a soft lid in the original fur colour.
    const r=Math.floor(clamp(dx*side*.24,3,45));
    for(const e of p){
      const x=Math.floor(e.x*side),y=Math.floor(e.y*side)-r;
      let n=0;const rgb=[0,0,0];
      for(let v=y-2;v<=y+2;v++)for(let u=x-4;u<=x+4;u++){
        if(u<0||v<0||u>=side||v>=side)continue;
        const j=(v*side+u)*4;if(result.pixels[j+3]<160)continue;
        for(let k=0;k<3;k++)rgb[k]+=result.pixels[j+k];
        n++;
      }
      if(n)e.shade='#'+rgb.map(x=>Math.round(x/n).toString(16).padStart(2,'0')).join('');
    }
    return p;
  }
  return {outline,protectEars,clampBox,zoom,propose,maskPath,render,mapEyes};
});
