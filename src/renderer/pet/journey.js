'use strict';

(function(factory){
  if(typeof module!=='undefined')module.exports=factory(require('./actor'));
  else window.TidyJourney=factory(window.TidyActor);
})(function({drawActor,pose,ease,clamp,line,oval,star}){
  const mix=(a,b,u)=>a+(b-a)*u;
  const lerp=(a,b,u)=>({x:mix(a.x,b.x,u),y:mix(a.y,b.y,u)});
  const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);

  // Allow for the corners of a tilted 100% photo, the additional lift at
  // full stride, and the lip of a trolley. The visual destination remains
  // at the real icon. Only the approach and the actor's feet are inset.
  function inside(pos,unit,area,cartDir=0,near=false){
    // A Shell folder may switch sides mid-route. The short local route is fixed.
    const edge=cartDir&&!near ? 0.825 : 0.575;
    return {
      x:clamp(pos.x,unit*(cartDir<0 ? 0.825 : edge),area.width-unit*(cartDir>0 ? 0.825 : edge)),
      y:clamp(pos.y,unit*1.10,area.height-9)
    };
  }

  // Represent the confirmed results in a bounded time. Absolute timestamps
  // keep movement independent of refresh rate, dropped frames and wall time.
  function planTrip(routes,{home,area,near=false,fast=false,simple=false,size=150}={}){
    if(near){area={width:220,height:212};home={x:110,y:204};}
    const width=area.width,height=area.height;
    const unit=near?(simple?94:84):Math.min(size,width*.22,height*.30);
    const limit=(r,dir=0)=>inside(r,unit,area,dir,near);
    home=limit(home);
    const frames=[];
    let duration=0,from=home;
    for(const r of routes.slice(0,simple?1:3)){
      const undo=!!r.undo;
      const screenA=near?{x:28,y:156}:r.sourcePosition;
      const screenB=near?{x:192,y:155}:r.targetPosition;
      const source=near&&undo?screenB:screenA,target=near&&undo?screenA:screenB;
      if(!source||!target)continue;
      const dir=target.x<source.x?-1:1;
      const cart=r.count>1;
      const heavy=!cart&&r.fileSizeCategory==='heavy';
      const targetFoot=limit({x:target.x-dir*unit*(cart?.88:.56),y:target.y+unit*.2},cart?dir:0);
      const sourceFoot=limit({x:source.x-dir*unit*.45,y:source.y+unit*.14},cart?dir:0);
      const route={r,source,target,dir,cart,heavy,unit,near};
      function add(action,ms,to=from,direction=dir) {
        frames.push({...route,action,duration:ms,start:duration,from,to,direction});
        duration+=ms;
        from=to;
      }
      const approach=sourceFoot.x<from.x?-1:1;
      add('NOTICE',190,from,approach);
      add('PREPARE',150,from,approach);
      add('RUNNING',clamp(distance(from,sourceFoot)*.48,425,895),sourceFoot,approach);
      add('PICKING_UP',345,from,cart?dir:source.x<from.x?-1:1);
      add('CARRYING',clamp(distance(from,targetFoot)*.59,610,1020)*(heavy?1.21:1),targetFoot);
      add('DROPPING',355);
      add('DELIVERED',202);
      if(r===routes[Math.min(routes.length,simple?1:3)-1]){
        add('RETURNING',clamp(distance(from,home)*.44,335,765),home,home.x<from.x?-1:1);
      }
    }
    const maxTime=simple?2000:near?4780:8180;
    const speed=Math.max(near?1.32:1,duration/maxTime)*(fast?1.9:1);
    return {frames,duration:duration/speed,speed,home,area};
  }
  function sample(trip,ms){
    if(!trip||ms<0||ms>=trip.duration)return null;
    const time=ms*trip.speed;
    const f=trip.frames.find(x=>time<x.start+x.duration);
    if(!f)return null;
    const t=time-f.start,u=clamp(t/f.duration),v=ease(u);
    const {action,from,to,unit,dir,cart}=f;
    const travel=['RUNNING','CARRYING','RETURNING'].includes(action);
    const a=lerp(from,to,v);
    const arc=4*u*(1-u);
    if(travel)a.y-=Math.min(unit*.18,distance(from,to)*.065,Math.max(0,a.y-unit*1.10))*arc;
    const picking=action==='PICKING_UP',dropping=action==='DROPPING';
    const hold=action==='CARRYING'||picking&&u>.39||dropping&&u<.7 ? (cart?'cart':'file'):null;
    const steps=distance(from,to)/unit;
    const actorPose=pose(action==='RETURNING'?'RUNNING':action,t,{direction:f.direction,
      heavy:f.heavy,undo:f.r.undo,duration:f.duration,clock:time,
      stride:v*clamp(steps*1.27,1.55,6),speed:travel?Math.min(1,arc*2.2):0});
    if(picking||dropping)actorPose.gaze=f.direction*.76;
    let size=unit;
    if(f.near){
      if(action==='NOTICE'&&f.start===0)size=mix(150,unit,v);
      if(action==='RETURNING')size=mix(unit,150,v);
    }
    return {...a,action,hold,size,t,u,v,pose:actorPose,f};
  }

  // A second Shell read can find a newly created folder in a different
  // grid cell. Re-aim only future motion, preserving time and contact.
  function reaim(trip,taskId,target,ms){
    const frames=trip.frames.filter(f=>f.r.taskId===taskId);
    const leg=frames.find(f=>f.action==='CARRYING');
    const now=ms*trip.speed;
    if(!leg||!target||!Number.isFinite(target.x)||!Number.isFinite(target.y)||
       now>=leg.start+leg.duration-50)return false;
    if(now>leg.start){
      const current=sample(trip,ms);
      leg.from={x:current.x,y:current.y};leg.duration-=now-leg.start;leg.start=now;
    }
    const {unit,cart}=leg;
    const dir=target.x<leg.from.x?-1:1;
    // Frames share the contact point. The folder may even have crossed
    // to the other side of the character while Explorer refreshed.
    Object.assign(leg.to,inside({
      x:target.x-dir*unit*(cart?.88:.56),y:target.y+.2*unit
    },unit,trip.area,cart?dir:0));
    for(const frame of frames){
      frame.target=target;
      frame.dir=dir;
      if(['CARRYING','DROPPING','DELIVERED'].includes(frame.action))frame.direction=dir;
    }
    // The changed drop point is also the start of the next approach.
    for(const f of trip.frames){
      if(f.from!==leg.to)continue;
      if(f.action==='RETURNING'||f.action==='RUNNING')f.direction=f.to.x<f.from.x?-1:1;
    }
    return true;
  }
  // Copy the painted rectangles before a re-aim can replace frame.target.
  // Clearing a mutable frame on the next tick can leave a ghost folder.
  function clearRegions(a){
    const s=Math.max(a.f.unit,a.size);
    return [a,a.f.source,a.f.target].map(({x,y})=>[x-s*1.25,y-s*1.50,s*2.5,s*2.25]);
  }
  const colors={image:'#237c91',sheet:'#218258',archive:'#8158b6',report:'#d7534b',document:'#4578c7'};
  function paper(c,at,type,k,angle=0){
    if(k<=0)return;
    c.save();c.translate(at.x,at.y);c.scale(k,k);c.rotate(angle);
    const accent=colors[type]||colors.document;
    line(c,[[-28,-34],[10,-34],[28,-16],[28,35],[-28,35],[]],'white','#403831',3.8);
    line(c,[[10,-33],[10,-16],[27,-16]],'#c2e0ec','#403831',2.8);
    line(c,[[-18,23],[12,23]],null,'#aec8d8',4);
    line(c,[[-33,-12],[12,-12],[12,15],[-33,15],[]],accent,accent,4);
    if(type==='image'){
      oval(c,-4,-6,3,3,'#fff1a2');
      line(c,[[-27,11],[-15,-5],[-7,6],[-2,1],[7,11],[]],'white',null);
    }else {
      c.textAlign='center';c.textBaseline='middle';c.fillStyle='white';
      c.font='bold 17px Segoe UI,Arial,sans-serif';
      c.fillText(({sheet:'X',archive:'ZIP',report:'P',document:'D'})[type]||'D',-10,1,40);
    }
    c.restore();
  }
  function folder(c,at,k,pulse=0){
    if(k<=0)return;
    c.save();c.translate(at.x,at.y-10*pulse);c.scale(k*(1+.12*pulse),k*(1+.12*pulse));
    line(c,[[-42,25],[-42,-30],[-12,-30],[-4,-20],[39,-20],[39,25],[]],'#efa237','#684728',3.6);
    line(c,[[-31,10],[-31,-13],[30,-13],[30,10]],'#fff9da',null);
    line(c,[[-42,30],[-37,-5],[45,-5],[38,30],[]],'#ffd15e','#684728',3.6);
    line(c,[[-30,3],[16,3]],null,'#ffeb9b',4);
    if(pulse>.02){
      star(c,31,-39,pulse*15);
      star(c,50,-21,pulse*7);
    }
    c.restore();
  }

  function trolley(c,a,load){
    const {x,y,f,v,size}=a;
    const {dir,r}=f;
    c.save();c.translate(x,y);c.scale(dir*size/240,size/240);
    const arriving=a.action==='PICKING_UP',leaving=a.action==='DROPPING';
    c.globalAlpha=arriving?ease(v*4):leaving?ease((1-v)*4):1;
    for(const wx of [101,166]){
      oval(c,wx,-12,12,12,'#40544b','#302a29',4);
      oval(c,wx,-12,6,6,'#fff5d7');
      const spin=a.action==='CARRYING'?v*20:0;
      oval(c,wx+2*Math.cos(spin),-12+3*Math.sin(spin),2,2,'#226a54');
    }
    line(c,[[51,-59],[72,-59],[87,-27],[184,-27]],null,'#44352a',7);
    if(load>.01)for(let n=0;n<3;n++){
      c.save();c.translate(113+23*n,-61-6*(n%2));c.scale(dir,1);
      paper(c,{x:0,y:0},r.fileType,.83*load,(n-1)*.26);
      c.restore();
    }
    line(c,[[79,-57],[193,-57],[183,-21],[87,-21],[]],'#6bc7a7','#453731',4.5);
    line(c,[[89,-50],[180,-50]],null,'#b5ecd6',4);
    c.translate(136,-37);c.scale(dir,1);
    c.fillStyle='#133c31';c.textAlign='center';c.textBaseline='middle';c.font='bold 23px Segoe UI,Arial,sans-serif';
    c.fillText('×'+r.count,0,1,80);
    c.restore();
  }
  function drawJourney(c,trip,ms,costume={}){
    const a=sample(trip,ms);
    if(!a)return null;
    const scale=costume.source==='buddy'?Math.max(.55,Math.min(1,(costume.size||92)/100)):1;
    a.size*=scale;
    const {f,x,y,size,v,u,action,hold}=a;
    const {target,source,r,unit,dir,cart}=f;
    const picking=action==='PICKING_UP',carrying=action==='CARRYING',dropping=action==='DROPPING';
    const delivered=action==='DELIVERED';
    const showSource=!delivered&&!dropping&&!carrying&&action!=='RETURNING';
    const k=unit/222;
    const pulse=delivered?Math.sin(u*Math.PI):0;
    c.save();c.lineJoin=c.lineCap='round';
    if(showSource){
      const glow=action==='NOTICE'?v:picking?1-v:1;
      oval(c,source.x,source.y,unit*.245,unit*.245,'rgba(255,233,140,.36)','#fff3af',3.2*glow+.1);
      if(r.undo)folder(c,source,k*(picking?1-v:1));
      else if(!picking)paper(c,source,r.fileType,k,-.075);
    }
    if(action!=='RETURNING'&&(f.near||carrying||dropping||delivered)){
      const show=f.near?1:carrying?ease(u*4):1;
      if(!r.undo)folder(c,target,k*show,pulse);
      else if(delivered)paper(c,target,r.fileType,k*(1+.12*pulse));
      if(delivered){
        oval(c,target.x,target.y,k*(48+14*v),k*(48+14*v),null,'rgba(255,252,188,'+(1-v)+')',5*k);
        star(c,target.x-37*k,target.y-24*k,11*pulse);
      }
    }
    const result=drawActor(c,{...costume,x,y,size,pose:a.pose,hold,
      drawProp:(c,grip)=>{
        if(!picking&&!carrying&&!dropping)return;
        const base=cart?{x:x+dir*unit*.56*scale,y:y-unit*.3*scale}:grip;
        if(cart)trolley(c,a,picking?v:dropping?1-v:1);
        if(carrying&&cart)return;
        let paperPoint=base,scalePaper=k*(f.heavy?1.12:.95)*(picking?1+(scale-1)*v:dropping?scale+(1-scale)*v:scale);
        if(picking){
          paperPoint=lerp(source,base,v);
          paperPoint.y-=Math.sin(v*Math.PI)*unit*.036;
          if(cart)scalePaper*=1-v;
        }
        if(dropping){
          const d=ease(clamp((u-.08)/.85));
          paperPoint=lerp(base,target,d);
          paperPoint.y-=Math.sin(d*Math.PI)*unit*(cart?.31:.115);
          scalePaper*=r.undo?1:1-d*.98;
          if(cart)scalePaper*=ease(4*v);
        }
        const tilt=dir*(Math.sin(a.t*.014-.5)*.065+(carrying?.05:dropping?.27*v:-.14*(1-v)));
        paper(c,paperPoint,r.fileType,scalePaper,tilt);
      }});
    c.restore();
    return {...a,grip:result.grip};
  }
  return {planTrip,sample,reaim,clearRegions,drawJourney,paper,folder,trolley};
});
