'use strict';
// Three windows into the recorded draw sequence, using the original toolbar
// and the original pixels. Do not synthesize a paint action for this sheet.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {createCanvas,loadImage}=require('@napi-rs/canvas');
const {text,round,green,ink}=require('./desktop');

async function paintSheet(dir,reel,dest){
  assert.ok(reel.paintVerified);
  const i=reel.draw.findIndex((a,i,rows)=>a.point?.x===rows[i+1]?.point?.x&&a.point?.y===rows[i+1]?.point?.y);
  assert.ok(i>0&&i<reel.draw.length-2);
  const c=createCanvas(1560,562),g=c.getContext('2d');
  g.fillStyle='#fbf8f0';g.fillRect(0,0,c.width,c.height);
  text(g,'画一只  /  一键填色',32,43,36,ink,760);
  text(g,'撤销  Ctrl + Z      重做  Ctrl + Y',1523,44,22,green,540,'right');
  const shots=[reel.draw[i-1],reel.draw[i],reel.drawing];
  const labels=['1   画出封闭轮廓   B','2   选色并点击轮廓内   G','3   补上眼睛和花纹   B'];
  for(const [n,shot] of shots.entries()){
    assert.match(shot.file,/^\d{4}\.png$/);
    const im=await loadImage(path.join(dir,shot.file));
    const x=22+508*n;
    round(g,x,85,498,455,20,n===1?'#dcefe5':'#f5e8d3');
    text(g,labels[n],x+249,122,24,n===1?green:ink,700,'center');
    g.save();round(g,x+13,159,472,365,12);g.clip();
    g.imageSmoothingQuality='high';
    g.drawImage(im,103*im.width/1330,182*im.height/925,766*im.width/1330,592*im.height/925,x+13,159,472,365);
    g.restore();
  }
  fs.writeFileSync(dest,c.toBuffer('image/png'));
}
if(require.main===module){
  const {readSession,media}=require('./export');
  const dir=readSession();
  paintSheet(dir,JSON.parse(fs.readFileSync(path.join(dir,'story.json'),'utf8')),path.join(media,'paint-bucket.png'))
    .catch(error=>{console.error(error);process.exitCode=1;});
}
module.exports={paintSheet};
