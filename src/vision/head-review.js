'use strict';
// Keep the trained model and the proposed head box fixed. Check ambiguous
// species on two nested views only when they refer to the very same head.
const spec=Object.freeze({
  crops:Object.freeze([1.4,1.8]),reviewUncertainty:.30,minOverlap:.55,minScore:.60,
  minGain:.05,strongScore:.80,confidentClass:.83,consensusClass:.68
});

function crop(image,box,k){
  const {width,height,data}=image;
  const d=Math.ceil(k*Math.max(box.w,box.h));
  const w=Math.min(width,d),h=Math.min(height,d);
  const x=Math.max(0,Math.min(width-w,Math.round(box.x+box.w/2-w/2)));
  const y=Math.max(0,Math.min(height-h,Math.round(box.y+box.h/2-h/2)));
  const output=new Uint8ClampedArray(w*h*4);
  for(let j=0;j<h;j++){
    const begin=((y+j)*width+x)*4;
    output.set(data.subarray(begin,begin+4*w),j*4*w);
  }
  return {width:w,height:h,x,y,data:output};
}

function overlap(a,b){
  if(!a||!b)return 0;
  const dx=Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x),dy=Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y);
  const i=Math.max(dx,0)*Math.max(dy,0);
  return i/(a.w*a.h+b.w*b.h-i||1);
}
async function zoom(detector,image,guess,k){
  if(!guess?.box)return null;
  const view=crop(image,guess.box,k);
  if(view.width===image.width&&view.height===image.height)return null;
  const result=(await detector.compare(view)).fused;
  if(!result)return null;
  result.box={...result.box,x:result.box.x+view.x,y:result.box.y+view.y};
  result.overlap=overlap(guess.box,result.box);
  return result;
}

function rechecked(variants){
  const guess=variants.selected;
  if(!guess||Math.abs(guess.probability-.5)>spec.reviewUncertainty)return guess;
  let best;
  for(const k of spec.crops){
    const view=variants['crop'+k];
    if(!view||view.overlap<spec.minOverlap||view.score<spec.minScore||
      (view.score<spec.strongScore&&view.score<guess.score+spec.minGain))continue;
    const confidence=Math.max(view.probability,1-view.probability);
    const consensus=guess.body==='other'&&view.body===variants.fused?.body;
    if(confidence<(consensus?spec.consensusClass:spec.confidentClass))continue;
    if(!best||view.score>best.score)best=view;
  }
  return best?{...guess,body:best.body,probability:best.probability}:guess;
}

async function recheck(detector,image,variants){
  const guess=variants.selected;
  if(!guess||Math.abs(guess.probability-.5)>spec.reviewUncertainty)return guess;
  for(const k of spec.crops)variants['crop'+k]=await zoom(detector,image,guess,k);
  return rechecked(variants);
}
module.exports={crop,overlap,zoom,recheck,rechecked,spec};
