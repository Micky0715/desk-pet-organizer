'use strict';

// All drawing units are relative to a 240-unit square whose origin is the
// ground contact. The renderer, the overlay and the offline recorder use the
// same pure clock. No timers, IPC, file system access or mutable pose history.
(function(factory) {
  const api=factory();
  if(typeof module!=='undefined') module.exports=api;
  else window.TidyActor=api;
})(function(){
  const pi=Math.PI, sin=Math.sin, cos=Math.cos;
  const clamp=(x,min=0,max=1)=>Math.min(max,Math.max(min,x));
  const ease=t=>clamp(t)**2*(3-2*clamp(t));
  const bump=(t,lo,hi)=>t<=lo||t>=hi?0:sin(pi*(t-lo)/(hi-lo))**2;
  const rigType=source=>source==='builtin'?'RIGGED_CHARACTER':source==='buddy'?'PHOTO_PUPPET':source==='photo'?'PHOTO_CUTOUT':'HAND_DRAWN';

  function blink(t,seed=1) {
    // Irregular, reproducible intervals. A live window supplies its own seed.
    const cycle=Math.floor(t/5000);
    const offset=1000+3000*((Math.sin(67.784*cycle+seed*3.93)+1)/2);
    const phase=t%5000-offset;
    return Math.max(bump(phase,0,210),cycle%4===2?bump(phase,300,470):0);
  }

  function pose(action='IDLE',elapsed=0,opts={}) {
    const still=!!opts.still;
    const t=still?0:Math.max(0,elapsed);
    const clock=still?0:opts.clock??t;
    const dir=opts.direction<0?-1:1;
    const run=action==='RUNNING'||action==='CARRYING', walk=action==='WALKING';
    const heavy=!!opts.heavy && action==='CARRYING';
    const walking=walk?bump(t,0,2100)+bump(t,2390,4630):0;
    const stride=run?(opts.speed??1):walking;
    const phase=(opts.stride??t/(walk?640:heavy?420:325))*pi*2;
    const breath=still?0:sin(clock*.00159);
    const blinkAmount=still?0:blink(clock,opts.seed);
    const p={
      action,dir,clock,phase,dx:0,lift:0,crouch:0,breath,angle:0,head:0,
      gaze:0,headY:0,close:blinkAmount,joy:0,yawn:0,reach:0,wipe:0,stretch:0,
      step:stride*sin(phase),stride,beat:stride*cos(phase),
      earL:sin(clock*.003)*.032,earR:cos(clock*.0031)*.03,tail:sin(clock*.002)*.24,
      prop:null,sweat:heavy,spark:0,heavy,sleep:0,wave:0,waveBeat:0,swing:0
    };
    if(!still){
      const twitch=clock%11850;
      p.earL-=bump(twitch,3600,3890)*.33;
      p.earR+=bump(twitch,3690,4070)*.15+bump(twitch,7720,8030)*.33;
    }
    if(run||walk){
      p.lift=Math.abs(p.step)*(run?12:5);
      p.angle=dir*(heavy?-.095:run?.105:.038)*stride;
      p.gaze=dir*.85;
      p.head=dir*.04*stride;
      p.tail+=.45*stride+.15*stride*sin(phase-1);
      p.earL-=.13*stride*sin(phase-1.25);
      p.earR+=.09*stride*cos(phase-.9);
      p.crouch=.13*stride*(1-Math.abs(sin(phase)));
      if(walk){
        p.dx=dir*35*(ease(t/2100)-ease((t-2390)/2240));
        if(t>2250){p.gaze=-p.gaze;p.angle=-p.angle;p.dir=-p.dir;}
      }
    }
    switch(action){
      case 'LOOKING':
      case 'SCANNING':
      case 'THINKING':
        p.gaze=dir*(bump(t%3100,0,1450)-bump(t%3100,1450,3010));
        p.head=p.gaze*.08;p.angle=.018*p.gaze;
        p.prop=action==='SCANNING'?'lens':action==='THINKING'?'dots':null;
        break;
      case 'NOTICE':
        p.gaze=dir*ease(t/130);p.head=dir*.09;
        p.earL+=.13;p.earR-=.13;
        p.prop=opts.undo?'surprise':null;break;
      case 'PREPARE':
        p.crouch=sin(pi*clamp(t/165))*.88;p.angle=-dir*p.crouch*.06;p.gaze=dir;
        break;
      case 'PICKING_UP':
      case 'DROPPING':
        p.reach=bump(t,0,opts.duration||350)**.55;
        p.headY=p.reach*7;p.crouch=p.reach*.66;
        p.angle=dir*.084*p.reach;p.head=.11*dir*p.reach;p.gaze=dir*.82;
        break;
      case 'WORKING':
        p.prop='dots';p.gaze=sin(t/380)*.72;break;
      case 'RESTORING':
        p.prop=t<540?'surprise':'undo';p.gaze=-dir*.8;p.head=-dir*.086;break;
      case 'CURIOUS':
      case 'WAITING_CONFIRMATION':
      case 'ERROR':
      case 'PARTIAL_SUCCESS':
        p.prop=['ERROR','PARTIAL_SUCCESS'].includes(action)?'alert':'ask';
        p.head=-dir*.18*ease(t/330);p.gaze=-dir*.6;
        p.earL-=.12;p.earR+=.09;break;
      case 'YAWN':
        p.yawn=bump(t,250,2600);
        p.headY=-9*p.yawn;p.close=Math.max(p.yawn*1.6,p.close);
        p.angle=dir*p.yawn*.048;break;
      case 'SLEEPING':
      case 'WAKING':
        p.sleep=action==='WAKING'?1-ease(t/730):ease(t/850);
        p.stretch=action==='WAKING'?bump(t,550,2130):0;
        p.prop=p.sleep>.85?'sleep':null;
        p.crouch=p.sleep;p.close=Math.max(p.close,p.sleep);
        p.head=-.1*p.sleep;p.headY=25*p.sleep;
        p.earL-=.25*p.sleep;p.earR+=.23*p.sleep;
        p.angle=-dir*p.sleep*.04;break;
      case 'STRETCH':
        p.stretch=bump(t,130,2350);p.angle=p.stretch*dir*.065;
        p.close=Math.max(p.stretch*1.2,p.close);break;
      case 'DRAGGING':
        p.lift=14*ease(t/125)+2*sin(t/203);
        p.swing=sin(t/133);p.angle=.05*sin(t/155)-.046*dir;p.tail+=.19;p.gaze=dir*.52;break;
      case 'HAPPY':
      case 'LANDING':
        p.lift=32*(1-clamp(t/195)**2)+11*bump(t,240,570);
        p.crouch=.62*bump(t,170,300)+.19*bump(t,520,675);
        p.angle=-dir*.045*bump(t,0,630);
        if(action==='HAPPY'){p.joy=bump(t,195,1850);p.spark=bump(t,260,1450);}
        break;
      case 'WAVE':
      case 'PETTED':
        p.joy=sin(pi*clamp(t/(action==='WAVE'?1580:900)));
        p.wave=clamp(p.joy*1.7);p.waveBeat=sin(t*.017);
        p.head=dir*.16*p.joy;
        p.crouch=.54*p.joy;p.prop=p.joy>.16?'heart':null;break;
      case 'SUCCESS':
      case 'TIRED':
      case 'CELEBRATING': {
        const u=action==='CELEBRATING'?t:t-1070;
        p.wipe=action==='CELEBRATING'?0:bump(t,65,1040);
        p.sweat=p.wipe>.15;
        // A short glance at the tidy desktop between the wipe and the jump.
        // Tilt the rigid portrait and shift the shoulders, never warp the face.
        const glance=action==='SUCCESS'?bump(t,700,1200):0;
        p.gaze=-dir*glance;
        p.head=-.12*p.wipe+.105*p.gaze;
        p.headY=7*p.wipe-3*glance;
        p.close=Math.max(p.close,p.wipe);
        p.tail+=.27*sin(t*.012)*bump(t,350,3000);
        if(action==='TIRED') break;
        const flight=clamp((u-175)/510);
        p.lift=4*flight*(1-flight)*38+6*bump(u,730,985);
        p.crouch=.77*bump(u,-40,185)+.86*bump(u,648,786)+.14*bump(u,944,1066);
        p.joy=bump(u,0,1920)**.45;p.spark=bump(u,-10,1320);
        p.angle=dir*.06*sin(2*pi*flight)+.03*p.gaze;
        break;
      }
    }
    p.close=clamp(p.close);
    if(still) return {...pose('IDLE',0),prop:p.prop,dir,close:0,earL:0,earR:0};
    return p;
  }

  const ink='#412e26',orange='#f8ba63',cream='#fff4dc',ginger='#dc8735',pink='#f8938b';
  function finish(c,fill,stroke,width){
    if(fill){c.fillStyle=fill;c.fill();}
    if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.stroke();}
  }
  function oval(c,x,y,rx,ry,fill,stroke,width=5,angle=0){
    c.beginPath();c.ellipse(x,y,rx,ry,angle,0,pi*2);finish(c,fill,stroke,width);
  }
  // Small vector vocabulary shared by the character, paper and cart.
  function line(c,segments,fill,stroke=ink,width=5){
    c.beginPath();
    for(const part of segments){
      switch(part.length){
        case 0: c.closePath();break;
        case 2: if(part===segments[0]) c.moveTo(...part); else c.lineTo(...part);break;
        case 4: c.quadraticCurveTo(...part);break;
        case 6: c.bezierCurveTo(...part);break;
      }
    }
    finish(c,fill,stroke,width);
  }
  function star(c,x,y,r,color='#ffcc50'){
    c.save();c.translate(x,y);c.scale(r/10,r/10);
    line(c,[[0,-12],[1,-2,10,0],[1,1,0,12],[-1,1,-10,0],[-1,-2,0,-12],[]],color,'#fffae6',1.8);
    c.restore();
  }
  function tail(c,p){
    c.save();c.translate(-46,-41);c.rotate(-.16-p.tail);
    const tip=-65+27*p.tail;
    const curve=[[4,0],[-37,5,-66,-26,-47,tip]];
    line(c,curve,null,ink,32);
    line(c,curve,null,orange,22);
    line(c,[[-47,tip],[-51,tip+7]],null,cream,21);
    line(c,[[-61,-29],[-45,-33]],null,ginger,6);
    c.restore();
  }
  function foot(c,s,p){
    const lift=Math.max(0,p.beat*s)*17;
    const x=34*s+p.step*17*s-18*s*p.sleep;
    c.save();c.translate(x,-13-lift-p.stretch*3);
    c.rotate(.48*p.step*s);
    oval(c,0,0,20,12,cream,ink,5);
    line(c,[[6,10],[5,5]],null,'#a8754e',2.5);
    c.restore();
  }
  function ear(c,s,angle){
    c.save();c.translate(49*s,-40);c.scale(s,1);c.rotate(angle*s);
    line(c,[[-29,-1],[10,-36,16,-30],[22,-26,17,20],[4,16],[]],orange);
    line(c,[[-11,-4],[9,-24,10,-18],[13,-7,10,7],[]],pink,null);
    c.restore();
  }
  function face(c,p){
    c.save();
    c.translate(4*p.gaze,-132+p.headY+3*p.crouch-8*p.stretch-1.8*p.breath);
    c.rotate(p.head);
    ear(c,-1,p.earL);ear(c,1,p.earR);
    line(c,[[-78,6],[-78,-38,-48,-59,0,-59],[46,-59,78,-39,78,6],
      [78,43,51,55,0,55],[-51,55,-78,43,-78,6],[]],orange);
    // Ears join the silhouette just above the temples.
    for(const s of [-1,1]){
      c.save();c.scale(s,1);
      line(c,[[33,-51],[51,-48,64,-33]],null,orange,6);
      line(c,[[72,-1],[58,3]],null,ginger,6);
      line(c,[[71,11],[61,12]],null,ginger,4);
      c.restore();
    }
    for(const i of [-1,0,1])line(c,[[i*14,-52],[i*12,-34-Math.abs(i)*4]],null,ginger,7);
    oval(c,0,28,33,18,cream);
    for(const s of [-1,1]){
      const x=s*30+p.gaze*5,y=3+p.reach*6;
      oval(c,s*46+p.gaze*3,22,11,6,pink);
      if(p.joy>.28)line(c,[[x-8,y+1],[x,y-11,x+8,y+1]],null,ink,5);
      else if(p.close>.8)line(c,[[x-8,y],[x,y+6,x+8,y]],null,ink,4);
      else {
        oval(c,x,y,8,10.7*(1-p.close),ink);
        if(p.close<.36)oval(c,x+2.6,y-4,3,3,'white');
      }
      if(p.heavy)line(c,[[x-6*s,-10],[x+7*s,-17]],null,ink,3.6);
      if(p.prop==='alert')line(c,[[x-6*s,-17],[x+7*s,-11]],null,ink,3.6);
      for(const k of [0,1]){
        line(c,[[s*60,18+k*8],[s*84,14+k*17]],null,ink,3.6);
      }
    }
    c.translate(p.gaze*6,p.reach*4);
    line(c,[[-6,16],[6,16],[0,22],[]],'#e77e70',ink,2.8);
    if(p.yawn>.12||p.joy>.3){
      const h=p.yawn>.12?15*p.yawn:10*p.joy;
      oval(c,0,22+h,9,Math.max(4,h),'#703b31',ink,3.5);
      if(h>5)oval(c,0,23+h*1.4,5,3,pink);
    }else if(p.prop==='alert')line(c,[[-8,31],[0,23,8,31]],null,ink,3.6);
    else line(c,[[-14,25],[-10,33,-3,32,0,23],[3,32,10,33,14,25]],null,ink,3.5);
    c.restore();
  }
  function torso(c,p){
    c.save();c.scale(1,1-.38*p.sleep);tail(c,p);c.restore();
    for(const s of [-1,1])foot(c,s,p);
    c.save();c.scale(1+.045*p.crouch,1-.18*p.crouch-.11*p.sleep+.013*p.breath+.048*p.stretch);
    oval(c,0,-65,61,54,orange,ink);
    oval(c,0,-55,36,40,cream);
    face(c,p);
    if(p.sleep<.5){
      line(c,[[-43,-78],[0,-66,43,-78]],null,ink,12);
      line(c,[[-43,-78],[0,-66,43,-78]],null,'#43c5a4',6);
      oval(c,0,-65,9,9,'#ffcf55',ink,3.6);
      line(c,[[-1,-62],[3,-63]],null,ink,2.5);
    }
    c.restore();
  }
  function paws(c,p,hold){
    for(const s of [-1,1]){
      const up=p.action==='SUCCESS'&&p.lift>2?p.joy:p.stretch;
      let x=s*50+s*up*22+p.reach*32;
      let y=-47-52*up+p.step*13*s+p.reach*21;
      if(hold==='file'){x=s*30+11+p.reach*23;y=-45+7*p.reach;}
      if(hold==='cart'){
        if(s===1){x=59+p.reach*6;y=-55;}
        else{x=-43+p.step*8;y=-43-p.step*12;}
      }
      if(p.sleep){y+=p.sleep*34;x-=s*p.sleep*8;}
      if(s===1&&p.wipe>0){x+=26*sin(p.wipe*pi)-3*p.wipe;y-=p.wipe*97;}
      const shoulder=[s*(44+(s===1?18*p.wipe:0)),-61+p.crouch*13+p.sleep*28-(s===1?29*p.wipe:0)];
      const path=s===1&&p.wipe>0?[shoulder,[62+25*p.wipe,y+17,x,y]]:[shoulder,[x,y]];
      line(c,path,null,ink,28);
      line(c,path,null,orange,19);
      oval(c,x,y,14,12,cream,ink,4.6,.2*s);
      line(c,[[x-3,y+9],[x-4,y+5]],null,'#ac7758',2.2);
    }
  }

  function mood(c,p,flip){
    if(p.spark>.01)for(let i=0;i<5;i++){
      const a=(i-2)*.79-p.spark*.18;
      star(c,106*sin(a),-96-117*cos(a),p.spark*(i%2===0?13:9));
    }
    if(p.sweat)line(c,[[-79,-180],[-95,-157,-80,-154],[-66,-154,-79,-180]],'#9be0fa','#31546e',3.8);
    if(!p.prop)return;
    c.save();
    c.translate(-85,p.prop==='lens'?-78:-182);
    // Props track the facing side, but letters/arrows stay readable.
    if(['ask','sleep','undo'].includes(p.prop))c.scale(flip,1);
    switch(p.prop){
      case 'heart':
        line(c,[[0,16],[-43,-9,-9,-31,0,-13],[9,-31,43,-9,0,16]],'#ee746c','#fff9f4',4);break;
      case 'sleep':
        for(const n of [0,1])line(c,[[-14+n*19,2-n*21],[-1+n*19,2-n*21],[-14+n*19,17-n*21],[-1+n*19,17-n*21]],null,'#6285af',4.7);
        break;
      case 'dots':
        for(const s of [-1,0,1])oval(c,15*s,-9*s,5,5,ink,cream,2.5);break;
      case 'lens':
        c.translate(13*p.gaze,-9*p.gaze);
        line(c,[[-14,15],[-31,33]],null,ink,12);
        oval(c,0,0,23,23,'#ccf2fa',ink,5);
        line(c,[[-13,1],[-13,-10,-2,-13]],null,'white',4.5);break;
      case 'undo':
        oval(c,0,0,23,23,'#d8f6e9','#255e4b',4);
        line(c,[[-10,0],[14,-19,11,10]],null,'#255e4b',5);
        line(c,[[-10,-10],[-10,0],[1,1]],null,'#255e4b',5);break;
      default:{
        const error=p.prop==='alert';
        oval(c,0,0,22,22,error?'#ffe0cf':'#fff2c1',error?'#b54727':ink,3.8);
        if(p.prop==='ask')line(c,[[-7,-7],[-7,-16,8,-15,7,-7],[7,-1,0,-3,0,3]],null,ink,4.5);
        else line(c,[[0,-12],[0,3]],null,ink,5.6);
        oval(c,0,11,3,3,ink);
      }
    }
    c.restore();
  }

  // An arbitrary doodle has no inferred bones or face. Its original
  // silhouette, including asymmetric lettering, always faces the same way.
  // The grip experiences exactly the same squash and lean as the pixels.
  function inkMotion(p,hold){
    const running=p.action==='RUNNING', carrying=p.action==='CARRYING';
    const travel=running||carrying||p.action==='WALKING';
    const idle=p.action==='IDLE';
    const heft=carrying&&hold!=='cart';
    const hop=travel?Math.abs(p.step):0;
    const press=clamp(p.crouch+.28*p.sleep+(heft?.12:0),0,1);
    const extend=p.stretch+.48*p.yawn;
    const tilt=idle?.026*p.breath:p.action==='LOOKING'?.115*p.gaze:
      p.action==='DRAGGING'?.108*p.swing:p.action==='NOTICE'?.115*p.gaze:
      p.action==='PICKING_UP'?p.dir*(.14*p.reach-.09*(p.strain||0)):
      travel?p.dir*(running?.092:.068)*p.stride+.049*p.step:p.angle+p.head*.5;
    const lift=p.lift+(running?11:heft?3:5)*hop+11*p.joy;
    const sx=1+.115*press-.033*extend-.028*hop-.011*p.breath;
    const sy=1-.206*press+.049*extend+.026*hop+.022*p.breath;
    return {...p,angle:clamp(tilt,-.17,.17),lift,sx,sy,
      dx:p.dx+(idle?1.8*p.breath:0),
      prop:p.prop||(p.action==='LOOKING'&&p.gaze>.72?'ask':null)};
  }
  const puppet=(typeof module!=='undefined'?require('./buddy'):window.makeTidyBuddy)({line,oval,star,clamp});
  function drawActor(c,{x,y,size=150,source='builtin',image,pose:p=pose(),anchor,hold,drawProp,style}) {
    if(source==='buddy')p=puppet.gait(p,style,hold);
    const drawn=source==='draw';
    if(drawn)p=inkMotion(p,hold);
    const scale=size/240;
    const joint=source==='buddy'?puppet.frame(p,style,hold):null;
    const rig=!!joint||rigType(source)==='RIGGED_CHARACTER';
    const flip=rig?p.dir:1;
    const angle=joint?(hold==='cart'?0:p.dir*p.angle):rig||drawn?p.angle:clamp(p.angle+p.head*.28,-.09,.09)*.75;
    const dx=x+p.dx*scale,dy=y-scale*((joint&&hold==='cart'?0:p.lift)+(rig||source==='draw'?0:1.4+1.4*p.breath));
    const gripX=joint?joint.grip.x:rig?(hold==='cart'?54:11+23*p.reach):((anchor?.x??.68)-.5)*240*(drawn?p.sx:1);
    const gripY=joint?joint.grip.y:rig?(hold==='cart'?-57:-48+7*p.reach):((anchor?.y??.70)-1)*240*(drawn?p.sy:1);
    const grip={x:dx+scale*flip*(gripX*cos(angle)-gripY*sin(angle)),
      y:dy+scale*(gripY*cos(angle)+gripX*sin(angle))};
    c.save();c.lineJoin='round';c.lineCap='round';
    oval(c,dx,y+scale,(72-p.lift*.6)*scale,8*scale,'rgba(41,37,34,.17)');
    const enter=()=>{
      c.save();c.translate(dx,dy);c.scale(flip*scale,scale);c.rotate(angle);
    };
    enter();
    if(joint)puppet.body(c,p,joint,image);
    else if(rig)torso(c,p);
    else if(image){
      if(drawn)c.scale(p.sx,p.sy);
      c.drawImage(image,-120,-240,240,240);
    }
    c.restore();
    drawProp?.(c,grip,p);
    enter();
    if(joint)puppet.arms(c,p,joint);
    else if(rig)paws(c,p,hold);
    if(drawn){
      if(p.prop==='ask'||p.prop==='heart')c.translate(-8,-48);
      if(p.sweat){
        // Outside the ink. The small glint keeps the droplet legible
        // against both light and dark desktop backgrounds.
        c.save();
        c.translate(-115,-192+7*sin(p.clock*.012));
        c.rotate(-.22);
        const drop=[[0,-25],[-5,-11,-18,0,-16,10],[-13,29,16,29,16,9],[16,1,4,-12,0,-25]];
        line(c,drop,'#76d6ff','#fffdf5',9);
        line(c,drop,null,'#274f67',4);
        oval(c,-6,9,3.6,5.6,'white',null);
        c.restore();
        p={...p,sweat:false};
      }
    }
    mood(c,p,flip);
    c.restore();c.restore();
    return {grip,x:dx,y:dy};
  }
  return {pose,drawActor,inkMotion,blink,rigType,clamp,ease,oval,line,star};
});
