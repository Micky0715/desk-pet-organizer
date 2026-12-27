'use strict';
// Development-only motion reel. Uses the same clocks and captured alpha assets
// as the app plus the real warning frame from the edited-file E2E test.
const fs=require('node:fs'),path=require('node:path');
const {createCanvas,loadImage}=require('@napi-rs/canvas');
const {readSession,film,validate}=require('./export');
const {compose}=require('./composition');
const {text,round}=require('./desktop');
const {pose,drawActor}=require('../../src/renderer/pet/actor');
const {planTrip,drawJourney}=require('../../src/renderer/pet/journey');
async function run(){
  const dir=readSession(),{reel:r,frame}=await compose(dir);
  const out=path.join(__dirname,'../../dist/v0.8.0-checks/review');
  fs.mkdirSync(out,{recursive:true});
  const c=createCanvas(1920,1080),g=c.getContext('2d');
  const roles=[r.actor,r.photo,r.hand];
  for(const a of roles)if(a.file)a.image=await loadImage(path.join(dir,a.file));
  const warning=await loadImage(path.join(out,'../carry-source/05-warning.png'));
  const local=planTrip(r.routes[0].routes.slice(0,2),{near:true});
  async function draw(t){
    const part=Math.floor(t/2.6);
    const ms=t*1000-part*2600;
    if(part>=4){
      const v=(t-10.4)/5.6;
      const k=v<.18?5.8:v<.36?23.9:v<.5?20.8:v<.93?29.19+(v-.5)/.43*4.6:37.65;
      return frame(k);
    }
    g.fillStyle='#fffaed';g.fillRect(0,0,1920,1080);
    text(g,'TidyPet    /    Motion review',84,95,54,'#225645',700);
    text(g,['IDLE','PICK UP   /   CARRY   /   DROP','SUCCESS','PARTIAL SUCCESS'][part],1825,95,33,'#347a5e',600,'right');
    for(const [i,a] of roles.entries()){
      const x=375+585*i;
      round(g,x-276,206,550,710,48,i===1?'#c7e1d5':'#f0ecd6');
      text(g,['Photo buddy','Full sticker','Drawing'][i],x,289,38,'#23493e',600,'center');
      if(part===1){
        g.save();g.translate(x-264,330);g.scale(2.4,2.4);
        drawJourney(g,local,ms/2600*local.duration,a);g.restore();
      }else if(part===3&&!i){
        const h=470*warning.height/warning.width;g.drawImage(warning,x-235,356,470,h);
      }else drawActor(g,{...a,x,y:821,size:370,pose:pose(['IDLE',null,'SUCCESS','PARTIAL_SUCCESS'][part],ms,{clock:t*1000,seed:23})});
    }
    text(g,'ISOLATED TEST    /    SIMULATED DESKTOP',960,995,33,'#346554',600,'center');
    return c;
  }
  const saved=createCanvas(1440,1080),ctx=saved.getContext('2d');
  for(const [i,t] of [.5,3.28,4.48,6.68,8.4,10.9,11.9,13.33,13.98,14.52,15.26,15.41].entries()){
    const img=await draw(t);
    ctx.drawImage(img,i%3*480,Math.floor(i/3)*270,480,270);
  }
  fs.writeFileSync(path.join(out,'motion-sheet.jpg'),saved.toBuffer('image/jpeg',92));
  await film(draw,'review',30,16,path.join(out,'motion-review.mp4'));
  validate(path.join(out,'motion-review.mp4'),'h264',16,30);
}
run().catch(e=>{console.error(e);process.exitCode=1;});
