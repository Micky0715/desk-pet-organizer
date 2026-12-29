'use strict';
// One verified editor session, three saved characters, one shared clock.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {createHash}=require('node:crypto');
const {createCanvas,loadImage}=require('@napi-rs/canvas');
const {readSession,run,validate}=require('./export');
const {round,text,ink,green,ease}=require('./desktop');
const {play}=require('../buddy-showcase');
const {verifyReel}=require('./validate-demo');

const W=960,H=380,fps=15,seconds=7.2;
const beats=[
  [0,'WAVE','打招呼','Wave'],
  [1600,'PICKING_UP','捡起文件','Pick up'],
  [2600,'CARRYING','抱文件跑','Carry'],
  [4400,'DROPPING','送进文件夹','Deliver'],
  [5600,'CELEBRATING','开心跳跃','Celebrate']
];
const titles=[['大头萌宠','Photo buddy'],['全身贴纸','Full sticker'],['手绘桌宠','Drawing']];
const files=['buddy.png','photo.png','draw.png'];
const root=path.resolve(__dirname,'../..');
const digest=buf=>createHash('sha256').update(buf).digest('hex');

async function prepare(){
  const dir=readSession(),record=JSON.parse(fs.readFileSync(path.join(dir,'story.json'),'utf8'));
  verifyReel(record);
  const roles=[record.actor,record.photo,record.hand];
  for(const [i,role] of roles.entries()){
    assert.equal(role.file,files[i]);
    const bytes=fs.readFileSync(path.join(dir,files[i]));
    assert.equal(digest(bytes),role.sha);
    role.image=await loadImage(bytes);
    assert.deepEqual([role.image.width,role.image.height],[400,400]);
  }
  const canvas=createCanvas(W,H),g=canvas.getContext('2d');
  const base=createCanvas(W,H),b=base.getContext('2d');
  b.fillStyle='#fcfaf5';b.fillRect(0,0,W,H);
  text(b,'TidyPet',22,28,28,green,800);
  for(const [i,[title,en]] of titles.entries()){
    const x=170+i*310;
    round(b,x-150,54,300,312,23,['#dcefe5','#f8e8d3','#e8ebf8'][i]);
    text(b,title,x,313,23,i?ink:green,700,'center');
    text(b,en,x,340,16,i?'#526964':'#366856',500,'center');
  }
  return function frame(now){
    const clock=(now+600)%(seconds*1000);
    const i=beats.findLastIndex(row=>row[0]<=clock);
    const [start,action,label,en]=beats[i],t=clock-start;
    g.drawImage(base,0,0);
    text(g,label+'   /   '+en,W-22,29,20,green,600,'right');
    // Hold both endpoints while the prop is on the ground.
    const dx=[-32*ease((t-1160)/440),-32,36*ease(t/1800)-32,4,4-4*ease(t/600)][i];
    for(const [j,role] of roles.entries()){
      play(g,role,action,t,170+j*310+dx,283,[202,193,184][j],{clock,pack:true});
    }
    return canvas;
  };
}
async function main(){
  const frame=await prepare();
  const base=path.join(root,'dist','v0.9.0-checks','role-comparison');
  fs.mkdirSync(base,{recursive:true});
  const sheet=createCanvas(W,6*H/2),s=sheet.getContext('2d');
  for(const [i,ms] of [0,1420,2370,4140,5470,6510].entries()){
    s.drawImage(frame(ms),0,i*H/2,W/2,H/2);
    s.drawImage(frame(ms+350),W/2,i*H/2,W/2,H/2);
  }
  fs.writeFileSync(path.join(base,'contact.png'),sheet.toBuffer('image/png'));
  if(process.argv.includes('--draft'))return;
  const dir=fs.mkdtempSync(path.join(base,'frames-'));
  const palette=path.join(dir,'palette.png'),dest=path.join(dir,'three-modes.gif');
  const input=['-framerate',String(fps),'-i',path.join(dir,'%03d.png')];
  for(let i=0;i<seconds*fps;i++){
    fs.writeFileSync(path.join(dir,String(i).padStart(3,'0')+'.png'),frame(1000*i/fps).toBuffer('image/png'));
  }
  run([...input,'-filter_threads','2','-vf','palettegen=max_colors=252','-frames:v','1',palette]);
  run([...input,'-i',palette,'-filter_complex_threads','2','-lavfi',
    '[0:v]setsar=1[frames];[frames][1:v]paletteuse=diff_mode=rectangle:dither=bayer:bayer_scale=4',
    '-loop','0','-final_delay','7','-an',dest]);
  const info=validate(dest,'gif',seconds,fps);
  assert.deepEqual([info.width,info.height,info.frames],[W,H,108]);
  assert.ok(info.bytes<5e6&&fs.readFileSync(dest).includes('NETSCAPE2.0'));
  fs.mkdirSync(require('./export').media,{recursive:true});
  fs.renameSync(dest,path.join(require('./export').media,'three-modes.gif'));
}
if(require.main===module)main().catch(error=>{console.error(error);process.exitCode=1;});
