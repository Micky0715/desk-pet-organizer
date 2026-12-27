'use strict';
const {delay,until}=require('./isolated');
const assert=require('node:assert/strict');
async function fresh(p,delayMs=50){
    const surface=p.win.webContents;
    const marker=async show=>p.js(show?`(()=>{
      const el=document.createElement('i');
      el.id='paintCheck';
      Object.assign(el.style,{position:'fixed',left:'0',top:'0',width:'9px',height:'9px',
        background:'rgb(192,17,217)',pointerEvents:'none',zIndex:2147483647});
      (document.querySelector('dialog[open]') || document.body).appendChild(el);
    })()`:`document.getElementById('paintCheck')?.remove()`);
    const read=()=>surface.capturePage(undefined,{stayAwake:true});
    const painted=async present=>{
      await marker(present);
      return until(async()=>{
        const shot=await read();
        if (shot.isEmpty()) return false;
        const px=shot.crop({x:2,y:2,width:2,height:2}).toBitmap();
        // Monitor profiles can shift the bright magenta marker even on a
        // software compositor. Match its range and require its removal.
        const seen=px[0]>172&&px[1]<55&&px[2]>147&&px[3]>244;
        return seen===present && shot;
      },'fresh, redacted compositor frame',6000);
    };
    await delay(delayMs);
    await painted(true);
    const img=await painted(false);
    assert.ok(!img.isEmpty(),'empty UI capture');

    return img;
}
module.exports={fresh};
