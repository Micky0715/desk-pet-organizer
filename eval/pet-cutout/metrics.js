'use strict';
function boundary(a,w,h){
  const pts=[];
  for(let p=0;p<a.length;p++){
    if(!a[p])continue;
    const x=p%w;
    if(x>0&&!a[p-1]||x<w-1&&!a[p+1]||p>=w&&!a[p-w]||p<(h-1)*w&&!a[p+w]) pts.push(p);
  }
  return pts;
}
function matched(points,reference,w,h,radius){
  if(!points.length)return 0;
  const map=new Uint8Array(w*h);
  for(const p of reference)map[p]=1;
  let hits=0;
  search:for(const p of points){
    const x=p%w,y=Math.floor(p/w);
    for(let dy=-radius;dy<=radius;dy++){
      if(y+dy<0||y+dy>=h)continue;
      const edge=Math.floor(Math.sqrt(radius*radius-dy*dy));
      for(let dx=Math.max(-x,-edge);dx<=Math.min(edge,w-1-x);dx++)
        if(map[p+dy*w+dx]){hits++;continue search;}
    }
  }
  return hits/points.length;
}
function metrics(p,g,w,h){
  if(p.length!==w*h||g.length!==p.length)throw Error('mask shape mismatch');
  let fg=0,found=0,tp=0;
  for(let i=0;i<g.length;i++){
    if(g[i])fg++;
    if(p[i]){found++;if(g[i])tp++;}
  }
  if(!fg)throw Error('invalid truth');
  const bp=boundary(p,w,h),bg=boundary(g,w,h);
  const r=Math.max(1,Math.round(.01*Math.min(w,h)));
  const pr=matched(bp,bg,w,h,r),rc=matched(bg,bp,w,h,r);
  return {iou:tp/(fg+found-tp),dice:2*tp/(fg+found),precision:found?tp/found:0,recall:tp/fg,
    missing:(fg-tp)/fg,residue:fg===g.length?null:(found-tp)/(g.length-fg),boundaryF1:!bg.length?null:pr+rc?2*pr*rc/(pr+rc):0,
    area:found/g.length,truthArea:fg/g.length};
}
function stats(values){
  if(!values.length||!values.every(Number.isFinite))throw Error('empty or invalid measurements');
  const a=[...values].sort((a,b)=>a-b);
  const p=k=>a[Math.ceil(k*a.length)-1];
  return {p50:p(.5),p95:p(.95),mean:a.reduce((a,b)=>a+b,0)/a.length};
}
module.exports={metrics,boundary,stats};
