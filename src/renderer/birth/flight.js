'use strict';

// The main process and the transparent renderer share a clock and ONE
// coordinate system: screen DIPs. Device pixels belong only to the canvas.
(function(factory) {
  const api=factory();
  if(typeof module!=='undefined')module.exports=api;
  else window.TidyBirth=api;
})(function(){
  const duration=1980, launch=430, contact=1070;
  const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x));
  const mix=(a,b,u)=>a+(b-a)*u;
  const curve=x=>clamp(x)**2*(3-2*clamp(x));
  const sin=Math.sin,pi=Math.PI;
  const ramp=(t,a,b)=>curve((t-a)/(b-a));
  const pulse=(t,a,b)=>sin(pi*clamp((t-a)/(b-a)));
  const parabola=u=>4*clamp(u)*(1-clamp(u));
  const phases=['AWAKENING','SQUASH','TAKEOFF','AIRBORNE','LANDING','BOUNCE','GREETING','IDLE'];
  const phase=t=>phases[[200,400,650,contact,1220,1500,duration,Infinity].findIndex(end=>t<end)];
  const right=r=>r.x+r.width, bottom=r=>r.y+r.height;
  const finite=r=>r&&[r.x,r.y,r.width,r.height].every(Number.isFinite)&&r.width>0&&r.height>0;
  const fail=()=>{throw new Error('画板位置已改变，请重试');};

  // Reserve one strip of real desktop. Avoid moving a panel that is already
  // suitably placed. Never allocate a huge overlay spanning mixed-DPI screens.
  function stage(area,panel,place) {
    if(!finite(area)||!finite(panel)||area.width<510||area.height<282)fail();
    const left=panel.x-area.x,rightGap=right(area)-right(panel);
    const reserve=Math.min(248,Math.max(222,area.width-760));
    const forced={tl:-1,bl:-1,tr:1,br:1}[place];
    // Drawing board is on the left of the inspector. Prefer the short arc.
    const dir=forced||(left>=reserve||left>=rightGap?-1:1);
    const width=Math.min(panel.width,area.width-reserve);
    const height=Math.min(panel.height,area.height);
    const x=clamp(panel.x,area.x+(dir<0?reserve:0),right(area)-width-(dir>0?reserve:0));
    const y=clamp(panel.y,area.y,bottom(area)-height);
    return {panel:{x,y,width,height},dir};
  }

  // The measured canvas is CSS geometry, the original brush pixels are in
  // a 480 x 480 backing store. Zoom is not Windows' scale factor.
  function sourceRect({rect,box},content,zoom,area){
    if(!finite(content)||!finite(rect)||!finite(area)||!(zoom>0&&zoom<=6)||
        !box||![box.x,box.y,box.w,box.h].every(Number.isInteger)||
        box.w<1||box.h<1||box.x<0||box.y<0||box.x+box.w>480||box.y+box.h>480||
        rect.x< -1||rect.y< -1||right(rect)*zoom>content.width+2||bottom(rect)*zoom>content.height+2)fail();
    const w=rect.width*zoom/480,h=rect.height*zoom/480;
    const out={x:content.x+rect.x*zoom+(box.x+box.w/2)*w,
      y:content.y+rect.y*zoom+(box.y+box.h)*h,width:box.w*w,height:box.h*h};
    if(out.x-out.width/2<area.x-2||out.x+out.width/2>right(area)+2||
       out.y-out.height<area.y-2||out.y>bottom(area)+2)fail();
    return out;
  }

  function landing(area,panel,dir,start,place,icons=[]){
    const gap=dir<0?panel.x-area.x:right(area)-right(panel);
    if(gap<214)fail();
    const pinned=['tl','tr','bl','br'].includes(place);
    const footX=pinned?(dir<0?area.x+130:right(area)-130):
      (dir<0?panel.x:right(panel))+dir*clamp(gap*.40,113,182);
    const footY=pinned?(place[0]==='t'?area.y+246:bottom(area)-40):
      clamp(start.y+68,area.y+area.height*.64,bottom(area)-48);
    const direct={x:Math.round(clamp(footX-110,area.x+1,right(area)-222)),
            y:Math.round(clamp(footY-242,area.y+1,bottom(area)-252))};
    if(pinned||!icons?.length)return direct;
    // Keep the sprite and the icon labels apart. Search the near strip
    // first. Prefer a longer jump across the inspector to landing on icons.
    const points=icons.filter(p=>p&&p.x>=area.x&&p.x<right(area)&&p.y>=area.y&&p.y<bottom(area));
    const hits=(x,y)=>points.reduce((sum,p)=>sum+Number(
      Math.abs(p.x-x)<118&&p.y>y-211&&p.y<y+20),0);
    if(!hits(direct.x+110,direct.y+242))return direct;
    let best=direct,cost=Infinity;
    for(const side of [dir,-dir]){
      const lo=side<0?area.x+111:right(panel)+108;
      const hi=side<0?panel.x-108:right(area)-112;
      if(hi<lo)continue;
      const preferred=clamp(footX,lo,hi);
      const last=bottom(area)-10;
      for(let i=0;i<=9;i++){
        const x=Math.round(i?mix(lo,hi,(i-1)/8):preferred);
        for(let j=0;j<=21;j++){
          const y=Math.round(j?mix(area.y+243,last,(j-1)/20):footY);
          const score=hits(x,y)*100000+Math.hypot(x-footX,y-footY)+(side===dir?0:area.width);
          if(score<cost){best={x:x-110,y:y-242};cost=score;}
        }
      }
    }
    return best;
  }

  // Match the settled actor exactly: bottom-centred 400 px export, 4 px
  // transparent baseline, 150 DIP sprite and the normal pet's 8 DIP inset.
  function plan(area,start,pet,box,size){
    if(!finite(area)||!finite(start)||!finite(pet)||!Number.isFinite(size)||size<55||size>100)fail();
    const scale=Math.min(size/100,.99)*150/Math.max(box.w,box.h);
    const end={x:pet.x+pet.width/2,y:bottom(pet)-8-1.5,width:box.w*scale,height:box.h*scale};
    const dir=end.x<start.x?-1:1;
    const rise=clamp(Math.hypot(start.x-end.x,start.y-end.y)*.42+end.height*.23,115,315);
    const arc=Math.min(rise,area.height*.31,Math.max(42,(start.y-area.y-start.height)*.79+start.height*.24));
    return {area,start,end,dir,arc};
  }
  function sample(path,elapsed){
    const t=clamp(elapsed,0,duration);
    const {start:a,end:b,area,dir}=path;
    const wake=pulse(t,0,200);
    const press=ramp(t,200,370)*(1-ramp(t,398,471));
    const stretch=pulse(t,428,628);
    const u=clamp((t-launch)/(contact-launch));
    // Small change of time near the summit, then ballistic acceleration.
    const p=u+.028*sin(2*pi*u);
    const travel=.42*p+.58*curve(p);
    const resize=curve(p/.91);
    const flight=parabola(p);
    const fall=pulse(t,853,1080);
    const land=pulse(t,contact,1208);
    const bounce=parabola((t-1190)/168), second=parabola((t-1390)/99);
    const settle=.48*pulse(t,1358,1421)+.18*pulse(t,1489,1552);
    const look=pulse(t,1510,1715)-.7*pulse(t,1715,1940);
    const sway=sin(t*.073)*wake;
    const squash=press+land+settle;
    const sx=1+.122*squash-.081*stretch-.04*fall+.012*sway-.042*bounce;
    const sy=1-.211*squash+.158*stretch+.081*fall-.015*sway+.048*bounce;
    const rotation=dir*(-.053*press+.15*flight+.032*fall-.102*look+.021*sway-.035*land);
    const width=mix(a.width,b.width,resize)*sx,height=mix(a.height,b.height,resize)*sy;
    const shift=height*sin(rotation);
    const span=width/2*Math.cos(rotation);
    const tip=width/2*Math.abs(sin(rotation));
    const ground=mix(a.y,b.y,p);
    const y=clamp(ground-path.arc*flight-28*bounce-9*second,
      area.y+height*Math.cos(rotation)+tip+1,bottom(area)-tip-1);
    const x=clamp(mix(a.x,b.x,travel)+1.9*sway+dir*(2.4*look-1.8*press),
      area.x+span-Math.min(0,shift)+1,right(area)-span-Math.max(0,shift)-1);
    return {t,phase:phase(t),dir,x,y,width,height,rotation,
      shadow:ramp(t,905,contact)*(1-.39*bounce-.23*second),
      wake,dust:clamp((t-contact)/225),ask:pulse(t,1490,1760),heart:pulse(t,1740,1974)};
  }
  // A clipped scene, not a full-screen bitmap. Bounds include leaning, the
  // dust, speech symbols and a little slack for DWM rounding.
  function scene(path){
    const r=path.area;
    let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
    for(let t=0;t<=duration;t+=10){
      const f=sample(path,t);
      const side=Math.max(112,f.width*.5+Math.abs(sin(f.rotation))*f.height+45);
      x0=Math.min(x0,f.x-side);x1=Math.max(x1,f.x+side);
      y0=Math.min(y0,f.y-f.height-f.width*.11-68);y1=Math.max(y1,f.y+f.width*.11+32);
    }
    const x=Math.max(r.x,Math.floor(x0)),y=Math.max(r.y,Math.floor(y0));
    return {x,y,width:Math.min(right(r),Math.ceil(x1))-x,height:Math.min(bottom(r),Math.ceil(y1))-y};
  }
  return {stage,sourceRect,landing,plan,sample,scene,duration,contact,launch,phases};
});
