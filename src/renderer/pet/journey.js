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
  function planTrip(routes,{home,area,near=false,fast=false,simple=false,drawn=false,size=150}={}){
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
      const route={r,source,target,dir,cart,heavy,unit,near,drawn};
      function add(action,ms,to=from,direction=dir) {
        frames.push({...route,action,duration:ms,start:duration,from,to,direction});
        duration+=ms;
        from=to;
      }
      const approach=sourceFoot.x<from.x?-1:1;
      add('NOTICE',drawn?405:190,from,approach);
      add('PREPARE',drawn?205:150,from,approach);
      const run=clamp(distance(from,sourceFoot)*.48,425,895);
      add('RUNNING',drawn?run+240:run,sourceFoot,approach);
      // Turn before reaching so the cargo stays in the same paw through takeoff.
      add('PICKING_UP',drawn?(heavy?855:625):430,from,dir);
      add('CARRYING',(clamp(distance(from,targetFoot)*.59,610,1020)+(drawn?440:0))*(heavy?1.21:1),targetFoot);
      add('DROPPING',drawn?530:410);
      const unload=frames.at(-1),ride=frames.at(-2);
      unload.wheelDistance=distance(ride.from,ride.to);
      add('DELIVERED',drawn?450:202);
      if(r===routes[Math.min(routes.length,simple?1:3)-1]){
        add('RETURNING',clamp(distance(from,home)*.44,335,765),home,home.x<from.x?-1:1);
      }
    }
    const maxTime=simple?2000:near?4780:drawn?9600:8180;
    const speed=Math.max(near?1.32:1,duration/maxTime)*(fast?1.9:1);
    return {frames,duration:duration/speed,speed,home,area};
  }
  // Keep the work-area origin fixed even on a negative monitor. On
  // Windows a layered HWND can incur a copy of its full bitmap on every
  // presentation. Leave off the unused right and bottom of the work area.
  function viewport(trip){
    const {area}=trip;
    let width=420,height=300;
    for(const {source,target,from,to} of trip.frames){
      // Include the cart, hand, shadow and desktop icon. Jumps only move
      // up and travel stays between the two planned horizontal endpoints.
      width=Math.max(width,source.x+92,target.x+92,from.x+226,to.x+226);
      height=Math.max(height,source.y+92,target.y+92,from.y+108,to.y+108);
    }
    return {width:Math.min(area.width,Math.ceil(width)),height:Math.min(area.height,Math.ceil(height))};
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
    const hold=action==='CARRYING'||picking&&u>.24||dropping&&u<.81 ? (cart?'cart':'file'):null;
    const steps=distance(from,to)/unit;
    const actorPose=pose(action==='RETURNING'?'RUNNING':action,t,{direction:f.direction,
      heavy:f.heavy,undo:f.r.undo,duration:f.duration,clock:time,
      stride:v*clamp(steps*1.27,1.55,6),speed:travel?Math.min(1,arc*2.2):0});
    if(picking||dropping){
      actorPose.gaze=f.direction*.76;
      actorPose.grasp=picking?ease((u-.24)/.34):1-ease((u-.53)/.28);
    }
    if(travel){
      const launch=Math.max(0,1-u/.16),land=Math.max(0,(u-.83)/.17);
      // Carry the anticipation and landing into the adjacent keyframes.
      actorPose.crouch+=.13*launch+.18*Math.sin(land*Math.PI);
      actorPose.angle+=f.direction*(.031*launch-.048*land)*actorPose.stride;
    }
    if(f.drawn){
      // A real receipt starts this little performance. Never invent a
      // second file or a failed move to make the heavy lift look difficult.
      if(!f.near){
        a.x=clamp(a.x,unit*.68,trip.area.width-unit*.68);
        a.y=Math.max(a.y,unit*1.24);
      }
      if(action==='NOTICE'&&!f.r.undo)actorPose.prop='ask';
      if(action==='PREPARE')actorPose.crouch=.85*Math.sin(Math.PI*u);
      if(picking){
        const strain=f.heavy?Math.sin(clamp((u-.18)/.51)*Math.PI):0;
        actorPose.strain=strain;
        actorPose.crouch=clamp(actorPose.crouch+strain*.4);
        actorPose.sweat=u>.4&&u<.95;
        actorPose.dx+=f.direction*strain*2.6*Math.sin(10*Math.PI*u);
      }
      if(action==='CARRYING'&&!cart)actorPose.sweat=f.heavy||u<.39;
      if(action==='DELIVERED'){
        actorPose.lift=4*u*(1-u)*19;
        actorPose.prop=u>.1&&u<.89?'heart':null;
        actorPose.spark=.8*Math.sin(u*Math.PI);
      }
    }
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
  const colors={image:'#237c91',sheet:'#218258',archive:'#8158b6',report:'#d7534b',pdf:'#c4433d',document:'#4578c7'};
  function paper(c,at,type,k,angle=0,icon=null){
    if(k<=0)return;
    c.save();c.translate(at.x,at.y);c.scale(k,k);c.rotate(angle);
    if(icon){
      c.drawImage(icon,-35,-35,70,70);
      c.restore();return;
    }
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
      c.fillText(({sheet:'X',archive:'ZIP',report:'P',pdf:'PDF',document:'D'})[type]||'D',-10,1,40);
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

  function wheelAngle(a){
    // Rotate by travelled distance / wheel radius in the cart's local
    // frame. Keep rotation continuous across the hand-off to unloading.
    const {f,size,v}=a;
    const distancePx=f.wheelDistance??(f.from&&f.to?distance(f.from,f.to):size);
    const fraction=a.action==='CARRYING'?v:a.action==='DROPPING'?1:0;
    return distancePx*fraction*240/(size*12);
  }
  function propScale(source='builtin',heavy=false){
    if(source==='draw')return heavy?1.26:1;
    if(source==='builtin')return heavy?1.02:.88;
    return heavy?.85:.71;
  }
  function trolley(c,a,load,anchor=null){
    const {x,y,f,v,size}=a;
    const {dir,r}=f;
    c.save();c.translate(x,y);c.scale(dir*size/240,size/240);
    const arriving=a.action==='PICKING_UP',leaving=a.action==='DROPPING';
    c.globalAlpha=arriving?ease(v*4):leaving?ease((1-v)*4):1;
    const spin=wheelAngle(a);
    const lean=a.action==='CARRYING'?Math.sin(2*Math.PI*clamp(v))*.067:0;
    for(const wx of [101,166]){
      oval(c,wx,-12,12,12,'#40544b','#302a29',4);
      oval(c,wx,-12,6,6,'#fff5d7');
      for(const angle of [spin,spin+Math.PI]){
        line(c,[[wx,-12],[wx+9*Math.cos(angle),-12+9*Math.sin(angle)]],null,'#78bfaa',2.6);
      }
      oval(c,wx,-12,2.5,2.5,'#184b3e');
    }
    // The user-defined hand on a drawing or full-body sticker is fixed
    // to the image, even on a leftward journey. Join it to the cart with
    // a short flexible tow strap. Never flip a photograph to move its paw.
    if(anchor){
      const ax=(anchor.x-x)*dir*240/size,ay=(anchor.y-y)*240/size;
      const strap=[[ax,ay],[(ax+56)/2,Math.max(ay,-59)+9,56,-59]];
      line(c,strap,null,'#44352a',8);
      line(c,strap,null,'#f5bf69',3.5);
      oval(c,ax,ay,6,6,'#ffda91','#44352a',3);
    }
    line(c,[[51,-59],[72,-59],[87,-27],[184,-27]],null,'#44352a',7);
    if(load>.01)for(let n=0;n<Math.min(3,r.count);n++){
      const centre=n-(Math.min(3,r.count)-1)*.5;
      c.save();c.translate(136+21*centre-lean*48,-40-23*load-6*(n%2));c.scale(dir,1);
      paper(c,{x:0,y:0},r.fileType,.77*load,dir*(centre*.19+lean));
      c.restore();
    }
    line(c,[[79,-57],[193,-57],[183,-21],[87,-21],[]],'#6bc7a7','#453731',4.5);
    line(c,[[89,-50],[180,-50]],null,'#b5ecd6',4);
    c.translate(136,-37);c.scale(dir,1);
    c.fillStyle='#133c31';c.textAlign='center';c.textBaseline='middle';c.font='bold 23px Segoe UI,Arial,sans-serif';
    if(load>.50)c.fillText('×'+r.count,0,1,80);
    else line(c,[[-8,0],[8,0]],null,'#33856a',4);
    c.restore();
  }
  function drawJourney(c,trip,ms,costume={},layers=null){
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
    const iconScale=r.icon&&Number.isFinite(r.iconSize)?clamp(r.iconSize,16,96)/70:k;
    // The desktop uses a separate small canvas for the stationary icon.
    // In the pet window both icons and the actor share the same context.
    const bg=layers?layers(a,showSource?source:target):c;
    bg.save();bg.lineJoin=bg.lineCap='round';
    if(showSource){
      const glow=action==='NOTICE'?v:picking?1-v:1;
      oval(bg,source.x,source.y,unit*.245,unit*.245,'rgba(255,233,140,.36)','#fff3af',3.2*glow+.1);
      if(r.undo)folder(bg,source,k*(picking?1-v:1));
      else if(!picking)paper(bg,source,r.fileType,iconScale,-.075,r.icon);
    }
    if(action!=='RETURNING'&&(f.near||carrying||dropping||delivered)){
      const show=f.near?1:carrying?ease(u*4):1;
      if(!r.undo)folder(bg,target,k*show,pulse);
      else if(delivered)paper(bg,target,r.fileType,iconScale*(1+.12*pulse),0,r.icon);
      if(delivered){
        oval(bg,target.x,target.y,k*(48+14*v),k*(48+14*v),null,'rgba(255,252,188,'+(1-v)+')',5*k);
        star(bg,target.x-37*k,target.y-24*k,11*pulse);
      }
    }
    bg.restore();
    c.save();c.lineJoin=c.lineCap='round';
    const result=drawActor(c,{...costume,x,y,size,pose:a.pose,hold,
      drawProp:(c,grip)=>{
        if(!picking&&!carrying&&!dropping)return;
        const base=cart?{x:x+dir*unit*.56*scale,y:y-unit*.3*scale}:grip;
        const flat=costume.source==='photo'||costume.source==='draw';
        if(cart)trolley(c,a,picking?v:dropping?1-v:1,flat?grip:null);
        if(carrying&&cart)return;
        const handScale=propScale(costume.source,f.heavy);
        let paperPoint=base,scalePaper=k*handScale*scale;
        if(picking){
          const effort=f.drawn&&f.heavy;
          const grasp=effort?ease((u-.49)/.45):ease((u-.25)/.5);
          paperPoint=lerp(source,base,grasp);
          if(effort)paperPoint.y-=Math.sin(Math.PI*clamp((u-.11)/.34))*unit*.075;
          paperPoint.y-=Math.sin(grasp*Math.PI)*unit*.051;
          scalePaper=mix(r.undo?k:iconScale,scalePaper,grasp);
          if(cart)scalePaper*=1-grasp;
        }
        if(dropping){
          const d=ease((u-.27)/.66);
          paperPoint=lerp(base,target,d);
          paperPoint.y-=Math.sin(d*Math.PI)*unit*(cart?.31:.115);
          scalePaper=r.undo?mix(scalePaper,iconScale,d):scalePaper*(1-d*.98);
          if(cart)scalePaper*=ease(4*v);
        }
        const tilt=dir*(carrying?.057*a.pose.step-.058*Math.sin(v*2*Math.PI):dropping?.18*v:-.075*(1-v));
        paper(c,paperPoint,r.fileType,scalePaper,tilt,r.icon);
      }});
    c.restore();
    return {...a,grip:result.grip};
  }
  return {planTrip,viewport,sample,reaim,clearRegions,drawJourney,paper,folder,trolley,wheelAngle,propScale};
});
