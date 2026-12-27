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
  function frame(p,style={},hold){
    const {body='other',neck='scarf',pack=false}=style;
    const fur=/^#[a-f\d]{6}$/i.test(style.tone)?style.tone:'#e4b27d';
    const ink=tint(fur,'#211411',.74), light=tint(fur,'#ffedd2',.42);
    const dark=tint(fur,'#3e231c',.24);
    const ratio=[65,70,75].includes(style.ratio)?style.ratio/100:.70;
    const b=style.bounds||{x:0,y:0,w:1,h:1};
    const bounds=b.w>.01&&b.h>.01?b:{x:0,y:0,w:1,h:1};
    const width=body==='cat'?44:body==='dog'?48:51;
    const height=224*(1-ratio);
    const sit=1-.25*p.crouch+.09*p.stretch+.025*p.breath-.57*p.sleep;
    const hip=-10+4*p.sleep;
    // Keep a minimum chest depth. On settling, the shoulders rest over
    // the front paws and the chin cannot push them below the floor.
    const neckY=Math.min(-30,hip-(height-10)*sit);
    const bob=1.9*p.beat-1.2*p.breath;
    const look=3*p.gaze*p.dir+p.reach*13;
    const tilt=p.head*p.dir+.023*p.step+.025*p.breath+.027*p.swing;
    const grip=hold==='cart'?{x:57,y:-59}:{x:10+23*p.reach,y:-38+6*p.reach};
    return {body,neck,pack,fur,ink,light,dark,width,height,hip,neckY,look,bob,
      tilt,bounds,eyes:style.eyes,grip,hold,headHeight:224*ratio};
  }

  function tail(c,p,s){
    c.save();c.translate(-s.width+9,s.hip-16);
    c.rotate(-.25-p.tail*.85+p.sleep*.45+.08*p.step);
    if(s.body==='cat'){
      const curve=[[4,1],[-39,4,-41,-21,-38,-44],[-35,-68,-50,-65,-52,-55]];
      line(c,curve,null,s.ink,25);line(c,curve,null,s.fur,17);
      line(c,[[-42,-31],[-35,-30]],null,s.dark,6);
      line(c,[[-45,-17],[-35,-21]],null,s.dark,5);
      line(c,[[-52,-55],[-51,-62,-46,-61]],null,milk,15);
    }else if(s.body==='dog'){
      const wag=8*sin(5*p.tail);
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
    c.save();c.translate(-s.width+4,Math.min(-30,s.neckY+20-s.bob*1.5));c.rotate(-.22+.11*p.step);
    line(c,[[13,24],[-34,24,-37,19,-36,-7],[-36,-27,-23,-34,4,-28],[22,-23,17,16,13,24],[]],
      '#367b70',edge,4);
    line(c,[[-34,-10],[-22,-3,-2,-9]],null,'#b4ead7',4);
    oval(c,-25,9,9,7,'#f4b84a',edge,2.8);
    c.restore();
  }
  function foot(c,p,s,d){
    const air=Math.max(0,p.beat*d);
    const swing=p.action==='DRAGGING'?p.swing*d:0;
    const xx=(26-8*p.sleep)*d+17*p.step*d+11*swing;
    const yy=-11-air*15+p.sleep*3+(p.action==='DRAGGING'?(11+4*swing)*clamp(p.lift/14):0);
    c.save();
    line(c,[[d*20,s.hip-22],[xx,yy]],null,s.ink,22);
    line(c,[[d*20,s.hip-22],[xx,yy]],null,s.dark,15);
    c.translate(xx,yy);c.rotate(.5*p.step*d+.33*swing);
    oval(c,0,0,16.8,10.4,milk,s.ink,4.1);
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
    line(c,[[-32,-64],[-50,-44,-51,-23,-39,-10],[-27,4,27,4,39,-10],
      [50,-23,47,-46,32,-64],[9,-78,-9,-78,-32,-64],[]],coat,s.ink,4);
    oval(c,3,-24,24,20,tint(milk,s.fur,.12));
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
    c.translate(s.look*.5,s.neckY+2);c.rotate(.025*p.step);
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
    const extent=Math.min(s.headHeight/b.h,202/b.w);
    const tiny=1-.008*p.crouch;
    c.save();
    c.translate(s.look,s.neckY+6+s.bob+Math.min(6,p.headY*.54));
    c.rotate(s.tilt);
    // Restore the original photo orientation, including off-centre markings.
    c.scale(p.dir*tiny,tiny);
    c.translate(-(b.x+b.w*.5)*extent,-(b.y+b.h)*extent);
    c.drawImage(image,0,0,extent,extent);
    expression(c,p,s,extent);
    c.restore();
  }
  function body(c,p,s,image){
    torso(c,p,s);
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
      if(s.hold==='file'){x=s.grip.x+d*30;y=s.grip.y+5;}
      if(s.hold==='cart'&&d===1){x=s.grip.x;y=s.grip.y;}
      const arm=[[sx,sy],[(sx+x)*.5+d*5,(sy+y)*.5+2,x,y]];
      line(c,arm,null,s.ink,24);
      line(c,arm,null,s.fur,17);
      oval(c,sx,sy,9,11,s.fur);
      c.save();c.translate(x,y);
      c.rotate(.09*d+.28*p.step-.24*p.waveBeat*p.wave);
      oval(c,0,0,14,12,milk,s.ink,4);
      if(d===1&&p.wave>.4){
        oval(c,0,3,5,4,'#ec9086');
        for(const t of [-1,0,1])oval(c,6*t,-4+Math.abs(t),2.25,2.25,'#f3a19a');
      }else{
        for(const t of [-1,1])line(c,[[t*3,9],[t*3,6]],null,'#b3856e',2);
      }
      c.restore();
    }
  }
  return {frame,body,arms};
});
