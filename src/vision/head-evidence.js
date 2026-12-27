'use strict';
// Compare the two independent heat maps. These are measurements of the
// detector's internal agreement, not probabilities that a photo shows a pet.
function measure(map){
  const width=20,n=width*width;
  let top=0;
  for(let i=1;i<n;i++)if(map[i]>map[top])top=i;
  const x=top%width,y=Math.floor(top/width);
  let far=-100,local=0,total=0;
  for(let i=0;i<n;i++){
    const near=Math.abs(i%width-x)<=2&&Math.abs(Math.floor(i/width)-y)<=2;
    const weight=Math.exp(map[i]-map[top]);
    if(near)local+=weight;
    else far=Math.max(far,map[i]);
    total+=weight;
  }
  return {peak:map[top],gap:map[top]-far,share:local/total,spread:Math.log(total),x,y,
    width:map[top+3*n],height:map[top+4*n],species:map[top+5*n]};
}
function indicators([a,b]){
  const average=k=>(a[k]+b[k])/2;
  const delta=k=>Math.abs(a[k]-b[k]);
  return {
    peak:average('peak'),strength:Math.min(a.peak,b.peak),difference:delta('peak'),
    gap:average('gap'),dominance:Math.min(a.gap,b.gap),mass:average('share'),
    spread:average('spread'),offset:Math.hypot(a.x+b.x-19,a.y-b.y),
    size:(average('width')+average('height'))/2,shape:Math.abs(average('width')-average('height')),
    drift:delta('width')+delta('height'),species:Math.abs(average('species')),
    disagreement:delta('species')
  };
}
// A small, weak peak often belongs to a patch of background. A very
// different maximum in the reflected view suggests multiple candidates.
// Both are advisory. Do not suppress a proposal or decide a species here.
function prompt({peak,size,offset}){
  return offset>=4?'check-subject':peak+.70*size<0?'check-frame':null;
}
module.exports={measure,indicators,prompt};
