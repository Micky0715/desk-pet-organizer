'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const os=require('node:os');
const {delay,until}=require('../isolated');

// Keep CSS and behavior clocks at the event being filmed. Advancing this clock
// only runs production callbacks. It never sets a pet state or a file result.
function presentationClock() {
  const timers=new Map();
  let now=0,n=0;
  return {now:()=>now,set:(fn,ms)=>{timers.set(++n,{fn,at:now+ms});return n;},clear:key=>timers.delete(key),
    tick(ms) {
      const end=now+ms;
      for (;;) {
        const next=[...timers].sort((a,b)=>a[1].at-b[1].at)[0];
        if (!next || next[1].at>end) break;
        now=next[1].at;timers.delete(next[0]);next[1].fn();
      }
      now=end;
    }};
}
function capture(h,out) {
  let seq=0;
  const clock=presentationClock();
  const behaviors=require(path.join(h.base,'../core/pet-behavior'));
  const original=behaviors.PetBehaviorController;
  behaviors.PetBehaviorController=class extends original {
    constructor(opts){super({...opts,clock,random:()=>.23});}
  };
  // Redact the temporary profile prefix from visible path labels. Preserve
  // every folder and file component below the synthetic source directory.
  async function privacy(p) {
    await p.js('('+function(prefix) {
      function redact() {
        const w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);
        let n;
        while ((n=w.nextNode())) {
          if (/^(SCRIPT|STYLE)$/.test(n.parentElement?.tagName)) continue;
          if (n.data.includes(prefix)) n.data=n.data.split(prefix).join('演示环境');
        }
      }
      if (!window.recordingFilter) {
        window.recordingFilter=new MutationObserver(redact);
        window.recordingFilter.observe(document.body,{subtree:true,childList:true,characterData:true});
      }
      redact();
    }.toString()+')('+JSON.stringify(h.root)+')');
  }
  async function shot(p,{time,expected,point,delayMs=46}={}) {
    if (p.win.webContents.getURL().includes('/renderer/panel/')) await privacy(p);
    const info=await p.js('('+function(ms) {
      if (ms!=null) {
        for(const a of document.getAnimations()) {
          a.pause();
          a.currentTime=a.constructor.name==='CSSTransition'?1000:ms;
        }
      }
      return {text:document.body.innerText,behavior:document.getElementById('stage')?.dataset.behavior,w:innerWidth,h:innerHeight};
    }.toString()+')('+JSON.stringify(time??null)+')');
    const text=info.text.toLowerCase();
    assert.ok(!/([a-z]:[\\/]|file:\/\/|\\users\\)/i.test(info.text),'unmasked path in capture');
    const user=os.userInfo().username.toLowerCase();
    assert.ok(!text.includes(h.root.toLowerCase()) && (!user || user.length<4 || !text.includes(user)),'personal label detected');
    if (expected) assert.equal(info.behavior,expected);
    // On a hidden Windows compositor capturePage may return an earlier frame,
    // even after the DOM changed. Check a rendered marker and its subsequent
    // removal before saving any UI, including the first redacted frame.
    const img=await require('../fresh-frame').fresh(p,delayMs);
    const file=String(++seq).padStart(4,'0')+'.png';
    fs.writeFileSync(path.join(out,file),img.toPNG());
    return {file,width:info.w,height:info.h,point,behavior:info.behavior};
  }
  async function pose(pet,state,time=0) {
    await until(()=>pet.js('document.querySelector("#stage").dataset.behavior==='+JSON.stringify(state)),state,20000);
    return shot(pet,{time,expected:state,delayMs:38});
  }
  async function desktop() {
    const state=await h.fake.read(h.desktop);
    const list=fs.readdirSync(h.desktop,{withFileTypes:true}).map(e=>{
      const item=state.icons.find(i=>i.id===h.fake.id(e.name));
      assert.ok(item);
      return {name:e.name,kind:item.kind,x:item.x,y:item.y};
    });
    const bin=state.icons.find(i=>i.id==='shell-bin');
    if(bin)list.push({name:'回收站',kind:'bin',x:bin.x,y:bin.y});
    return list;
  }
  async function target(p,selector) {
    const r=await p.rect(selector);
    return {x:r.x+r.width/2,y:r.y+r.height/2};
  }
  return {shot,clock,pose,desktop,target,privacy};
}
module.exports={capture};
