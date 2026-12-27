'use strict';
// Capture drives the app. Composition edits its timing and camera only.
// Both mounted actors and journeys use the same Canvas code as the app.
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const {createCanvas,loadImage}=require('@napi-rs/canvas');
const {W,H,ink,green,paper,clamp,ease,mix,text,round,dot,background,desktop,cursor,stamp}=require('./desktop');
const {pose,drawActor}=require('../../src/renderer/pet/actor');
const {planTrip,sample,drawJourney,paper:sheet}=require('../../src/renderer/pet/journey');
const {home}=require('./space');
const pick=(frames,u)=>frames[Math.min(frames.length-1,Math.floor(clamp(u)*frames.length))];
const FPS=30,seconds=47;
function bubble(g,value,x,y,k=1){
  if(!value||k<.02)return;
  g.save();g.translate(x,y);g.scale(k,k);
  g.font='600 28px "Segoe UI","Microsoft YaHei UI"';
  const w=Math.ceil(g.measureText(value).width)+62;
  g.shadowColor='#0c362133';g.shadowBlur=20;g.shadowOffsetY=7;
  round(g,-w/2,-78,w,69,27,paper);g.shadowColor='transparent';
  g.beginPath();g.moveTo(-14,-15);g.lineTo(0,5);g.lineTo(14,-15);g.fill();
  text(g,value,0,-44,28,ink,600,'center');
  g.restore();
}
function scene(items,bg){
  const c=createCanvas(W,H);
  desktop(c.getContext('2d'),bg,items);
  return c;
}
async function compose(dir){
  const r=JSON.parse(fs.readFileSync(path.join(dir,'story.json'),'utf8'));
  if(!r.paintVerified||!r.synthetic||!r.simulatedShell||r.archived!==r.moved.length||r.archived!==r.restored.length)throw Error('Unverified capture set');
  assert.deepEqual(r.before,r.recovered);
  assert.deepEqual(r.initial,r.final);
  const bg=background(),before=scene(r.initial,bg),after=scene(r.tidy,bg);
  const images=new Map(),canvas=createCanvas(W,H),g=canvas.getContext('2d');
  const get=async shot=>{
    assert.match(shot.file,/^(?:\d{4}|photo|draw|buddy|cutout)\.png$/);
    if(!images.has(shot.file)){
      if(images.size>11)images.delete(images.keys().next().value);
      images.set(shot.file,await loadImage(path.join(dir,shot.file)));
    }
    return images.get(shot.file);
  };
  const photo={...r.photo,image:await get(r.photo)},hand={...r.hand,image:await get(r.hand)};
  assert.equal(r.actor.source,'buddy');
  const cutout=await get(r.cutout);
  r.actor.image=await get(r.actor);
  const original=await loadImage(path.resolve(__dirname,'../../assets/examples/kitten.jpg'));
  const trips=r.routes.map(d=>{
    assert.equal(d.mode,'SIMULATED_DESKTOP_ANIMATION');
    const route=planTrip(d.routes,d.config);
    assert.equal(route.duration,d.duration);
    return route;
  });
  const forward=trips[0],reverse=trips[1];
  const startTime=(a,n=0,t=forward)=>{
    const frame=t.frames.filter(f=>f.action===a)[n];assert.ok(frame);
    return frame.start/t.speed;
  };
  const heroA=startTime('CARRYING')+58;
  const heroB=startTime('NOTICE',1)-5;
  const batchEnd=startTime('NOTICE',2)-1;
  const clock=(a,b,u)=>mix(a,b,clamp(u));
  function lens(z,x,y){
    const cx=Math.max(W/(2*z),Math.min(W-W/(2*z),x));
    const cy=Math.max(H/(2*z),Math.min(H-H/(2*z),y));
    g.translate(W/2,H/2);g.scale(z,z);g.translate(-cx,-cy);
  }
  function actor(costume,action,ms,x,y,size,extra={}){
    return drawActor(g,{...costume,x,y,size,pose:pose(action,ms,{seed:r.seed,clock:ms,...extra}),...extra});
  }
  function petScene(costume,t,txt){
    const u=ease(t/.44),x=1328,y=867;
    g.save();lens(1.23,x-190,581);g.drawImage(before,0,0);
    // A zoomed view of the same alpha asset the app just saved.
    actor(costume,t<1.95?'HAPPY':'LOOKING',t<1.95?t*1000:(t-1.95)*1000,
      x+76*(1-u),y-160*(1-u),310,{direction:-1});
    bubble(g,txt,x,521,.95*ease((t-.38)/.27));
    g.restore();
  }
  async function panel(shot,{bg=before,focus=1,px=.5,py=.5,pointer=true,click=false,inset=1}={}){
    const im=await get(shot);
    const w=1324*inset,h=im.height/im.width*w,x=Math.round((W-w)/2),y=Math.round(505-h/2);
    g.drawImage(bg,0,0);
    g.fillStyle='#0c352b4a';g.fillRect(0,0,W,1010);
    g.save();
    if(focus>1)lens(focus,x+w*px,y+h*py);
    g.shadowColor='#1135314a';g.shadowBlur=36;g.shadowOffsetY=13;
    round(g,x,y,w,h,19,paper);g.shadowColor='transparent';
    g.clip();g.drawImage(im,x,y,w,h);g.restore();
    if(pointer&&shot.point){
      g.save();
      if(focus>1)lens(focus,x+w*px,y+h*py);
      cursor(g,{x:x+w*shot.point.x/shot.width,y:y+h*shot.point.y/shot.height},click);
      g.restore();
    }
  }
  function hook(u) {
    const v=clock(heroA,heroB,u);
    const s=sample(forward,v);
    g.save();lens(3.02,s.x-70,s.y-76);
    g.drawImage(after,0,0);
    drawJourney(g,forward,v,r.actor);
    g.restore();
  }
  function opening(t){
    g.save();
    g.fillStyle='#fcf7ed';g.fillRect(0,0,W,H);
    const light=g.createRadialGradient(1393,515,20,1393,515,814);
    light.addColorStop(0,'#ffefd1');light.addColorStop(1,'#fcf7ed');
    g.fillStyle=light;g.fillRect(0,0,W,H);
    g.save();g.beginPath();g.ellipse(904,1290,1512,494,-.06,0,Math.PI*2);
    g.fillStyle='#d5ebde';g.fill();g.restore();
    text(g,'TidyPet',114,114,74,'#12634d',800);
    text(g,'Your pet, on your desktop.',115,282,71,ink,760);
    text(g,'让你家的毛孩子，来桌面帮忙。',119,376,40,green,500);
    const phase=t<1.05?0:t<2.05?1:2;
    const z=ease((t-.58)/1.1);
    const w=594,h=w*.75;
    g.save();g.translate(443,677);g.rotate(-.08+.078*z);
    g.shadowColor='#593f292f';g.shadowBlur=31;g.shadowOffsetY=14;
    round(g,-w/2-16,-h/2-16,w+32,h+48,24,'#fffefa');
    g.shadowColor='transparent';
    g.translate(-w/2,-h/2);
    g.save();round(g,0,0,w,h,14);g.clip();
    g.fillStyle='#f3ede3';g.fillRect(0,0,w,h);
    g.fillStyle='#fffaf3';
    for(let y=0;y<h;y+=27)for(let x=0;x<w;x+=27)if(((x+y)/27)%2)g.fillRect(x,y,27,27);
    g.drawImage(cutout,0,0,w,h);
    if(z<1){
      g.save();g.beginPath();g.rect(w*z,0,w*(1-z),h);g.clip();
      g.drawImage(original,0,0,w,h);g.restore();
      if(z>0){
        g.fillStyle='#fff';g.fillRect(w*z-3,0,6,h);
        dot(g,w*z,h*.5,22,'#11684f');
        text(g,'↔',w*z,h*.5,27,'white',600,'center');
      }
    }
    g.restore();
    const frame=r.input.headFrame;
    const focus=ease((t-1.46)/.32);
    if(focus>0){
      const x0=w*frame.x/r.input.width,y0=h*frame.y/r.input.height;
      const dx=w*frame.w/r.input.width,dy=h*frame.h/r.input.height;
      g.save();g.globalAlpha=focus;g.lineCap=g.lineJoin='round';
      g.beginPath();
      for(const i of [-1,1])for(const j of [-1,1]){
        const x=x0+dx/2+i*(dx/2+10*(1-focus)),y=y0+dy/2+j*(dy/2+10*(1-focus));
        g.moveTo(x-i*34,y);g.lineTo(x,y);g.lineTo(x,y-j*34);
      }
      g.strokeStyle='#fffefa';g.lineWidth=14;g.stroke();
      g.strokeStyle='#147156';g.lineWidth=8;g.stroke();
      g.restore();
    }
    g.restore();
    // The same head PNG, joint settings and motions that were applied
    // through the editor. This shot shows the end result while the photo wipes.
    const ramp=ease((t-1.56)/.83);
    g.save();g.translate(888,676);g.rotate(-.09);
    g.strokeStyle='#33836b';g.lineWidth=12;g.lineCap=g.lineJoin='round';
    g.beginPath();g.moveTo(-43,12);g.quadraticCurveTo(13,-32,113,0);g.moveTo(84,-38);
    g.lineTo(119,2);g.lineTo(78,24);g.stroke();
    const u=ease((t-1.77)/.45);
    if(u>0&&u<1){
      const x=-43*(1-u)**2+26*u*(1-u)+113*u*u,y=12*(1-u)**2-64*u*(1-u);
      dot(g,x,y,16,'#fffefa');dot(g,x,y,11,'#e5953a');
    }
    g.restore();
    const radius=394;
    dot(g,1416,540,radius,'#fffdfaaf');
    const x=1428-10*ramp,y=895,size=680+45*ramp+24*Math.sin(Math.PI*ease((t-2.15)/.36));
    const holding=t>2.43;
    const extra=holding?{hold:'file',drawProp:(ctx,grip)=>sheet(ctx,grip,'document',size/243,.078)}:{};
    actor(r.actor,holding?'CARRYING':'WAVE',holding?(t-2.43)*1000:260+t*865,x,y,size,extra);
    const titles=['Photo   /   实拍照片','Cutout   /   本机抠图','Buddy   /   大头萌宠'];
    for(let i=0;i<3;i++){
      const on=i===phase,left=[100,495,900][i];
      if(on)round(g,left,966,354,76,38,'#135e4c');
      text(g,titles[i],left+177,1003,29,on?'white':'#306554',650,'center');
    }
    g.restore();
  }
  function leap(t){
    g.save();
    g.drawImage(before,0,0);
    const k=ease(t/.77),air=Math.sin(k*Math.PI);
    const x=mix(1330,1450,k),y=mix(870,900,k)-air*175;
    const size=mix(615,307,k);
    actor(r.actor,t<.79?'RUNNING':'LANDING',(t<.79?t:t-.79)*1000,x,y,size,{speed:.95});
    g.restore();
  }
  async function createPhoto(u){
    if(u<.13)return panel(r.pickPhoto,{click:u>.08,focus:1.04,px:.44});
    if(u<.22)return panel(r.processing,{focus:1.06,px:.38});
    if(u<.35)return panel(r.autoHead,{click:u>.31});
    if(u<.46)return panel(r.pair,{pointer:true});
    if(u<.59)return panel(pick(r.slides,(u-.46)/.13),{focus:1.665,px:.37,py:.535});
    if(u<.69)return panel(r.named,{click:u>.65});
    if(u<.77)return petScene(photo,(u-.69)/.08);
    if(u<.89)return panel(r.tailor,{click:false});
    return panel(r.character,{click:u>.96});
  }
  async function drawTime(u){
    if(u<.04)return panel(r.blank,{focus:1.23,px:.36});
    if(u<.89){
      // Hold the last third of brushwork long enough to read face and collar.
      const q=(u-.04)/.85,p=q<.46?q/.46*.68:.68+(q-.46)/.54*.32;
      return panel(pick(r.draw,p),{focus:1.21,px:.46,py:.525});
    }
    return panel(r.drawing,{click:u>.955});
  }
  async function reminder(u){
    g.drawImage(before,0,0);
    const x=1504,y=883;
    if(u<.28){
      actor(r.actor,'LOOKING',u/.28*2100,x,y,250,{direction:-1});
    }else{
      // Keep the real hit target and measured text on the production bubble.
      const s=r.reminder,im=await get(s),width=514,height=width*im.height/im.width;
      const left=x-width/2,top=y-height;
      const bubbleHeight=Math.round(im.height*.372);
      g.drawImage(im,0,0,im.width,bubbleHeight,left,top,width,height*bubbleHeight/im.height);
      actor(r.actor,'CURIOUS',(u-.28)*2450,x,y,323,{direction:-1});
      if(u>.66){
        const v=ease((u-.66)/.29);
        cursor(g,{x:left+r.checkPoint.x*width/s.width+106*(1-v),y:top+r.checkPoint.y*height/s.height+132*(1-v)},u>.935);
      }
    }
  }
  async function preview(u){
    if(u<.085)return panel(r.scan);
    if(u<.23)return panel(r.organizer,{click:u>.19});
    if(u<.30)return panel(r.reading);
    if(u<.42)return panel(r.topics,{focus:1.27,px:.57,py:.38});
    if(u<.57)return panel(pick(r.picks,(u-.42)/.15),{click:true});
    if(u<.69)return panel(r.held,{focus:1.39,px:.50,py:.78});
    if(u<.75)return panel(r.selected,{click:true});
    if(u<.86)return panel(r.collision,{focus:1.20,px:.5,py:.45});
    if(u<.92)return panel(r.consent,{click:true});
    return panel(r.confirm,{click:u>.96});
  }
  function receipts(back,u){
    const list=back?r.restored:r.moved;
    const item=pick(list,u),ms=u*2350;
    desktop(g,bg,item.items);
    const extra=back?{}:{hold:'file',drawProp:(c,g)=>sheet(c,g,'document',.88,.07)};
    actor(r.actor,back?'RESTORING':'CARRYING',ms,home.x,home.y,202,extra);
    bubble(g,item.text,home.x,home.y-230,1.1);
  }
  function travel(back,u,options={}){
    const trip=back?reverse:forward;
    const t=clock(options.start??0,options.end??trip.duration-.1,u),s=sample(trip,t);
    g.save();
    const z=options.z??(back?1.62:2.28);
    lens(z,s.x,s.y-68);
    g.drawImage(back?before:after,0,0);
    drawJourney(g,trip,t,r.actor);
    g.restore();
  }
  function finish(ms,back=false){
    g.save();lens(1.22,home.x-240,home.y-172);
    g.drawImage(back?before:after,0,0);
    actor(r.actor,back?'HAPPY':'SUCCESS',ms,home.x,home.y,238,{direction:-1});
    bubble(g,back?r.recoveredText:r.successText,home.x-35,home.y-302,ease(ms/360)*1.13);
    g.restore();
  }
  function signing(t){
    g.fillStyle='#fffaee';g.fillRect(0,0,W,H);
    g.fillStyle='#e6f2df';
    g.beginPath();g.ellipse(965,1068,1475,405,0,0,Math.PI*2);g.fill();
    for(const x of [517,936,1350])dot(g,x,687,209,'#faf8df');
    text(g,'TidyPet',960,183,148,'#165646',800,'center');
    text(g,'A little help from your favorite face.',960,331,50,ink,600,'center');
    text(g,'让你爱的它，陪你工作，也帮你整理桌面。',960,411,36,green,500,'center');
    actor(hand,'HAPPY',t,521,854,331);
    actor(r.actor,'SUCCESS',t,943,860,340);
    actor(photo,'HAPPY',t,1357,855,346,{direction:-1});
  }
  async function video(t){
    if(t<3)return opening(t);
    if(t<4.25)return leap(t-3);
    if(t<6.35)return hook((t-4.25)/2.1);
    if(t<11.98)return createPhoto((t-6.35)/5.63);
    if(t<13)return petScene(r.actor,t-11.98);
    if(t<16.78)return drawTime((t-13)/3.78);
    if(t<18)return petScene(hand,t-16.78);
    if(t<18.62)return panel(r.gallery,{click:t>18.38});
    if(t<19.18)return panel(r.buddyPick,{click:t>18.95});
    if(t<21.75)return reminder((t-19.18)/2.57);
    if(t<27.50)return preview((t-21.75)/5.75);
    if(t<29.18)return receipts(false,(t-27.50)/1.68);
    if(t<36.20)return travel(false,(t-29.18)/7.02);
    if(t<38.89)return finish((t-36.20)*1000);
    if(t<40.25)return panel(r.result,{bg:after,click:t>40.03});
    if(t<40.99)return panel(r.undo,{bg:after,click:t>40.78,focus:1.45});
    if(t<41.86)return receipts(true,(t-40.99)/.87);
    if(t<43.30)return travel(true,(t-41.86)/1.44,{end:startTime('NOTICE',1,reverse)-2});
    if(t<44.37)return finish(480+(t-43.3)*830,true);
    return signing((t-44.37)*1000);
  }
  async function hero(t){
    if(t<2.67)return opening(t*3/2.67);
    if(t<3.68)return leap((t-2.67)*1.21);
    if(t<5.50)return hook((t-3.68)/1.82);
    if(t<6.45)return panel(r.character,{click:t>6.26});
    if(t<7.46)return drawTime((t-6.45)/1.01);
    if(t<7.88)return panel(r.buddyPick,{click:true});
    if(t<8.26)return reminder(.67+.33*(t-7.88)/.38);
    if(t<8.54)return panel(r.selected,{click:true});
    if(t<8.78)return panel(r.consent,{click:true});
    if(t<9)return panel(r.confirm,{click:true});
    if(t<9.44)return receipts(false,(t-9)/.44);
    if(t<12.5)return travel(false,(t-9.44)/3.06,{end:batchEnd,z:2.35});
    if(t<14)return finish((t-12.5)*1480);
    // A moving circular matte replaces the celebration with the first
    // carry. No cross-fading duplicate pets or reversed movement.
    finish(2220+(t-14)*800);
    const k=ease((t-14.02)/.86);
    if(!k)return;
    const x=1420,y=784;
    dot(g,x,y,1810*k,'#fff4c9');
    if(k>.047){
      g.save();g.beginPath();g.arc(x,y,1810*(k-.047),0,Math.PI*2);g.clip();
      opening(0);g.restore();
    }
  }
  async function frame(t,kind='video'){
    g.resetTransform();g.globalAlpha=1;
    if(kind==='hero')await hero(t);
    else await video(t);
    if((t>=3&&t<44.37&&kind!=='hero')||(kind==='hero'&&t>=2.67&&t<14.61))stamp(g);
    return canvas;
  }
  function compare(){
    const c=createCanvas(W,690),b=c.getContext('2d');
    b.fillStyle=paper;b.fillRect(0,0,W,690);
    for(const [n,sc] of [before,after].entries()){
      const x=30+n*946;
      text(b,n?'After   /   整理后':'Before   /   整理前',x,57,37,ink,700);
      text(b,n?r.archived+' moved   ·   '+r.retained.length+' kept':r.initial.filter(a=>a.kind==='file').length+' loose files',x+903,61,27,green,600,'right');
      b.drawImage(sc,x,106,912,513);
    }
    text(b,'SIMULATED DESKTOP    ·    模拟桌面，文件清单取自实际整理记录',W/2,654,23,green,600,'center');
    return c;
  }
  return {frame,compare,reel:r};
}
module.exports={compose,FPS,seconds};
