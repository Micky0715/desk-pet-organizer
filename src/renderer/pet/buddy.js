'use strict';
// One articulated body for photo characters. Local +X faces the destination.
// The head joint cancels the body's reflection so markings stay on their side.
(function(root,factory){
  if(typeof module!=='undefined')module.exports=factory;
  else root.makeTidyBuddy=factory;
})(globalThis,function({line,oval,star,clamp}) {
  const {sin,cos,PI}=Math;
  const edge='#49352f', milk='#fff4da';
  function tint(a,b,t){
    const channel=(hex,i)=>parseInt(hex.slice(i,i+2),16);
    return '#'+[1,3,5].map(i=>Math.round(channel(a,i)*(1-t)+channel(b,i)*t).toString(16).padStart(2,'0')).join('');
  }
  // Coordinates are in a 240-unit rig and +X is forward. The arms and
  // payload share one grip. Changes to the gait never reshape a photo.
  function gait(p,style={},hold){
    const dog=style.body==='dog',cat=style.body==='cat',cart=hold==='cart';
    const running=p.action==='RUNNING'||p.action==='CARRYING';
    const rate=dog?1.09:cat?.96:1;
    const phase=(p.phase||0)*rate;
    const step=p.stride*sin(phase),beat=p.stride*cos(phase);
    const joy=p.joy||0;
    const wag=sin((p.clock||0)*.015-1.1);
    const bounce=dog?1.14:cat?.77:1;
    const lift=p.stride?Math.abs(step)*(running?10:4)*bounce*(p.heavy?.58:1):p.lift;
    return {...p,step,beat,lift:cart?0:lift,
      angle:cart?0:p.angle+p.dir*(dog?.035*joy*wag:.009*step),
      tail:p.tail+(dog?.18*wag*(.45+joy+p.stride*.45):.064*beat),
      dx:p.dx+(dog?2.5*wag*joy:0)};
  }
  function frame(p,style={},hold){
    const {body='other',neck='scarf',pack=false}=style;
    const fur=/^#[a-f\d]{6}$/i.test(style.tone)?style.tone:'#e4b27d';
    const ink=tint(fur,'#211411',.74), light=tint(fur,'#ffedd2',.42);
    const dark=tint(fur,'#3e231c',.24);
    const ratio=[65,70,75].includes(style.ratio)?style.ratio/100:.70;
    const b=style.bounds||{x:0,y:0,w:1,h:1};
    const bounds=b.w>.01&&b.h>.01?b:{x:0,y:0,w:1,h:1};
    const width=body==='cat'?41:body==='dog'?50:49;
    const height=224*(1-ratio);
    const sit=1-.25*p.crouch+.09*p.stretch+.025*p.breath-.57*p.sleep;
    const hip=-14+6*p.sleep+(body==='cat'?2:1)*p.crouch;
    // Keep a minimum chest depth. On settling, the shoulders rest over
    // the front paws and the chin cannot push them below the floor.
    const neckY=Math.min(-30,hip-(height-10)*sit);
    const bob=(body==='dog'?2.55:1.45)*p.beat-1.2*p.breath+1.6*p.reach;
    const look=3*p.gaze*p.dir+p.reach*13;
    const tilt=p.head*p.dir+.023*p.step+.025*p.breath+.027*p.swing;
    const grip=hold==='cart'?{x:58,y:-59}:{
      x:24+23*p.reach-1.7*p.beat,y:Math.max(neckY+23,-38)+4*p.reach+(p.heavy?2:0)-1.25*p.step
    };
    return {body,neck,pack,fur,ink,light,dark,width,height,hip,neckY,look,bob,
      tilt,bounds,eyes:style.eyes,grip,hold,headHeight:224*ratio};
  }

  function tail(c,p,s){
    c.save();c.translate(-s.width+9,s.hip-16);
    c.rotate(-.10-p.tail*.49+p.sleep*.37+.062*p.step);
    if(s.body==='cat'){
      const tip=-53+6*sin((p.clock||0)*.005-.9)+3*p.beat;
      const curve=[[4,1],[-39,4,-49,-21,-41,-45],[-36,-70,tip,-78,tip,-62]];
      line(c,curve,null,s.ink,25);line(c,curve,null,s.fur,17);
      line(c,[[-42,-31],[-35,-30]],null,s.dark,6);
      line(c,[[-45,-17],[-35,-21]],null,s.dark,5);
      line(c,[[tip,-62],[tip,-68,tip+4,-69]],null,milk,15);
    }else if(s.body==='dog'){
      const wag=9*sin(4*p.tail+.15*p.joy);
      line(c,[[5,-3],[-33,7,-58,-25,-47,-42+wag],[-42,-50+wag,-33,-53+wag,-30,-36+wag],
        [-25,-15,0,-29,5,-12],[]],s.fur,s.ink,4);
      line(c,[[-46,-34+wag],[-47,-47+wag,-36,-51+wag,-33,-38+wag],[-39,-39+wag,-40,-33+wag],[]],milk,null);
    }else{
      oval(c,-16,-4,21,19,s.light,s.ink,4);
      oval(c,-21,-9,11,9,milk);
    }
    c.restore();
  }
  function backpack(c,p,s){
    if(!s.pack)return;
    c.save();c.translate(-s.width+4,Math.min(-30,s.neckY+20-s.bob*1.5));c.rotate(-.22+.095*p.step-.068*p.beat);
    line(c,[[13,24],[-34,24,-37,19,-36,-7],[-36,-27,-23,-34,4,-28],[22,-23,17,16,13,24],[]],
      '#367b70',edge,4);
    line(c,[[-34,-10],[-22,-3,-2,-9]],null,'#b4ead7',4);
    oval(c,-25,9,9,7,'#f4b84a',edge,2.8);
    c.restore();
  }
  function foot(c,p,s,d){
    const air=Math.max(0,p.beat*d);
    const swing=p.action==='DRAGGING'?p.swing*d:0;
    const dog=s.body==='dog',cat=s.body==='cat';
    const stride=(dog?25:cat?20:22)*p.step;
    const xx=(26-8*p.sleep)*d+stride*d+11*swing;
    // The planted foot counteracts both body lift and forward lean.
    const support=p.stride?(1-clamp(air*2))*clamp(p.stride*3):0;
    const yy=-(dog?12.7:11.7)-air*(dog?16:14)+p.sleep*3+
      support*(p.lift*.76-xx*p.angle*p.dir)+(p.action==='DRAGGING'?(10+4*swing)*clamp(p.lift/14):0);
    c.save();
    line(c,[[d*20,s.hip-22],[xx,yy]],null,s.ink,22);
    line(c,[[d*20,s.hip-22],[xx,yy]],null,s.dark,15);
    c.translate(xx,yy);c.rotate(.41*p.step*d*(1-support)+.33*swing);
    oval(c,0,0,dog?18.2:cat?14.6:16,dog?11.1:9.9,milk,s.ink,4.1);
    for(const x of [2,8])line(c,[[x,8],[x+1,5]],null,'#bb8b68',2);
    c.restore();
  }
  function torso(c,p,s){
    tail(c,p,s);backpack(c,p,s);
    foot(c,p,s,-1);foot(c,p,s,1);
    const w=s.width+p.crouch*3+p.sleep*8;
    const h=s.hip-s.neckY+6;
    c.save();c.translate(0,s.hip);
    c.scale(w/46,h/64);
    const coat=c.createLinearGradient(0,-64,0,1);
    coat.addColorStop(0,s.dark);coat.addColorStop(.52,s.fur);coat.addColorStop(1,s.light);
    const back=s.body==='cat'?[-54,-47,-52,-23,-39,-10]:[-49,-48,-52,-24,-39,-10];
    line(c,[[-32,-64],back,[-27,4,27,4,39,-10],[50,-23,47,-46,32,-64],
      [9,-78,-9,-78,-32,-64],[]],coat,s.ink,4);
    const bib=tint(milk,s.fur,.14);
    if(s.body==='dog'){
      line(c,[[-25,-49],[0,-38,28,-51],[25,-30],[30,-22],[20,-23],[17,-5,5,-5],
        [-13,-5,-19,-19],[-27,-16],[-24,-29],[-30,-29],[]],bib,null);
    }else oval(c,3,-23,22,19,bib);
    if(s.body==='cat') {
      line(c,[[-42,-37],[-30,-33]],null,s.dark,5);
      line(c,[[-41,-26],[-34,-24]],null,s.dark,4);
    }
    if(s.pack)line(c,[[-34,-60],[-26,-42,-28,-23]],null,'#286454',7);
    c.restore();
  }
  function trim(c,p,s){
    if(s.neck==='none'||p.sleep>.74)return;
    c.save();c.globalAlpha*=clamp((.74-p.sleep)/.36);
    c.translate(s.look*.52,s.neckY+3+s.bob*.28);c.rotate(.018*p.step+s.tilt*.18);
    if(s.neck==='scarf'){
      c.save();c.translate(-29,2);c.rotate(.13*p.step+.22*p.stride);
      line(c,[[6,0],[-20,1,-25,24,-46,11],[-44,23],[-48,27],[-25,43,-4,24,6,11],[]],
        '#dc5145','#73372d',3.4);
      line(c,[[-36,22],[-32,25]],null,'#ffdb8d',4);
      c.restore();
      const border=[[-37,-1],[-5,12,37,-1]];
      line(c,border,null,'#79372d',19);
      line(c,border,null,'#f06455',13);
      line(c,[[-22,1],[-10,4,6,3]],null,'#ffac80',3);
      oval(c,-26,7,11,10,'#eb5349','#80332b',3);
    }else if(s.neck==='bow'){
      line(c,[[-33,1],[0,12,33,1]],null,'#82394b',9);
      for(const d of [-1,1]){
        c.save();c.scale(d,1);
        line(c,[[1,7],[26,-13,32,-12,30,7],[30,29,24,28,1,10],[]],
          '#f4859c','#79384d',3.3);
        line(c,[[10,6],[18,4]],null,'#ffdce0',3);c.restore();
      }
      oval(c,0,7,9,9,'#ffce64','#79384d',3.2);
    }else{
      const band=[[-35,0],[2,12,35,0]];
      line(c,band,null,'#21483c',13);line(c,band,null,'#56c8a5',7.5);
      const tag=5*sin(p.step*.9+p.tail);
      oval(c,tag,13,10,10,'#ffd675',edge,3.1);
      line(c,[[tag-4,15],[tag+4,15]],null,'#754631',2.3);
      oval(c,tag,16,1.9,1.9,edge);
    }
    c.restore();
  }
  // Optional expressive marks are a separate pass. Both centres are explicit
  // user input; animated pixels never get baked into the saved photo.
  function expression(c,p,s,extent){
    if(!s.eyes||s.eyes.length!==2)return;
    const [a,b]=s.eyes;
    const distance=Math.hypot(b.x-a.x,b.y-a.y)*extent;
    if(!Number.isFinite(distance)||distance<8)return;
    // The lids move over the eye rather than dissolving into the pupil.
    // Hold them shut briefly at the top of a wave, leaving the original
    // iris fully visible between expressions.
    const blink=clamp(Math.max(p.close,p.sleep,(p.joy-.36)*4.6));
    const shy=p.action==='PETTED'||p.action==='WAVE'||p.action==='HAPPY'?p.joy:0;
    if(blink<.03&&shy<.02)return;
    const slope=Math.atan2(b.y-a.y,b.x-a.x);
    for(let j=0;j<2;j++){
      const e=s.eyes[j], d=j?1:-1;
      c.save();c.translate(e.x*extent,e.y*extent);c.rotate(slope);
      const r=clamp(distance*.214,4.5,18.5);
      if(blink>.03){
        c.save();
        const color=e.shade||s.fur;
        const bend=(shy>.22?-.79:.68)*r;
        const arc=[[-r,0],[0,bend,r,0]];
        const feather=c.createRadialGradient(0,0,r*.94,0,0,r*1.52);
        feather.addColorStop(0,color);feather.addColorStop(1,color+'00');
        c.save();
        c.globalAlpha*=clamp(blink*3.5);
        if(blink<1){
          const gap=(1-blink)*r*2.8;
          const span=1.45*r-.45*blink*r;
          c.beginPath();c.rect(-2*r,-2*r,4*r,4*r);
          c.moveTo(-span,0);
          c.quadraticCurveTo(0,bend*blink-gap,span,0);
          c.quadraticCurveTo(0,bend*blink+gap,-span,0);
          c.closePath();c.clip('evenodd');
        }
        oval(c,0,0,r*1.56,r*1.50,feather);
        c.restore();
        const value=parseInt(color.slice(1),16);
        const luma=((value>>16)*.27+((value>>8)&255)*.63+(value&255)*.1);
        // Use one restrained line, with a lower contrast on dark fur.
        const lid=luma<77?tint(color,'#d3b8ae',.57):tint(color,'#271917',.89);
        c.globalAlpha*=clamp((blink-.77)/.2);
        line(c,arc,null,lid,r*.28);
        c.restore();
      }
      if(shy>.02){
        c.globalAlpha*=.59*shy;
        c.translate(d*r*.68,r*1.55);
        oval(c,0,0,r*1.03,r*.54,'#ff8f9b');
        for(const m of [-.42,.12])line(c,[[m*r,r*.19],[(m+.2)*r,-.19*r]],null,'#ffded0',r*.17);
      }
      c.restore();
    }
  }

  function head(c,p,s,image){
    if(!image)return;
    const b=s.bounds;
    // Cap ear span while retaining the original aspect ratio. Keep wide
    // heads close to the scarf, including when the pet is asleep.
    const limit=s.body==='dog'?207:198;
    const extent=Math.min(s.headHeight/b.h,limit/b.w);
    c.save();
    c.translate(s.look,s.neckY+7+s.bob+Math.min(4,p.headY*.43));
    c.rotate(s.tilt);
    // Restore the original photo orientation, including off-centre markings.
    c.scale(p.dir,1);
    c.translate(-(b.x+b.w*.5)*extent,-(b.y+b.h)*extent);
    c.drawImage(image,0,0,extent,extent);
    expression(c,p,s,extent);
    c.restore();
  }
  function body(c,p,s,image){
    torso(c,p,s);
    // Feather the shadow onto the shoulders behind the chin.
    c.save();c.translate(s.look*.47,s.neckY+s.bob*.5+5);c.scale(1,.34);
    const shadow=c.createRadialGradient(0,0,1,0,0,42);
    shadow.addColorStop(0,'rgba(48,22,12,.42)');shadow.addColorStop(1,'rgba(48,22,12,0)');
    oval(c,0,0,42,42,shadow);
    c.restore();
    head(c,p,s,image);
    trim(c,p,s);
  }

  function arms(c,p,s){
    for(const d of [-1,1]){
      const raise=(p.action==='SUCCESS'||p.action==='CELEBRATING')?p.joy:p.stretch;
      const sx=d*(s.width-10), sy=s.neckY+19;
      let x=sx+d*8+p.step*d*11+18*p.reach;
      let y=sy+14-14*p.step*d+9*p.reach;
      if(raise>0){x+=d*23*raise;y-=53*raise;}
      if(p.action==='DRAGGING'){x+=d*(17+7*p.swing);y+=-12+20*p.swing*d;}
      if(p.sleep>0){x+=(d*25-x)*p.sleep;y+=(-11-y)*p.sleep;}
      if(d===1&&p.wave){
        x+=(29+11*p.waveBeat)*p.wave;
        y-=(53-7*p.waveBeat)*p.wave;
      }
      if(d===1&&p.wipe){
        x+=(34+14*sin(PI*p.wipe))*p.wipe;
        y-=p.wipe*85;
      }
      const grasp=p.grasp??1;
      if(s.hold==='file'){
        x+=(s.grip.x+d*(p.heavy?26:23)-x)*grasp;
        y+=(s.grip.y+3+d*1.8*p.step-y)*grasp;
      }
      if(s.hold==='cart'&&d===1){x+=(s.grip.x-x)*grasp;y+=(s.grip.y-y)*grasp;}
      const arm=[[sx,sy],[(sx+x)*.5+d*5,(sy+y)*.5+2,x,y]];
      line(c,arm,null,s.ink,24);
      line(c,arm,null,s.fur,17);
      oval(c,sx,sy,9,11,s.fur);
      c.save();c.translate(x,y);
      c.rotate(.09*d+.28*p.step-.24*p.waveBeat*p.wave);
      const pad=s.body==='cat'?.88:s.body==='dog'?1.10:1;
      c.scale(pad,pad);oval(c,0,0,14,12,milk,s.ink,4);
      if(d===1&&p.wave>.4){
        oval(c,0,3,5,4,'#ec9086');
        for(const t of [-1,0,1])oval(c,6*t,-4+Math.abs(t),2.25,2.25,'#f3a19a');
      }else{
        for(const t of [-1,1])line(c,[[t*3,9],[t*3,6]],null,'#b3856e',2);
      }
      c.restore();
    }
  }
  return {gait,frame,body,arms};
});
