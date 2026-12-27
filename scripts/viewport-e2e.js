'use strict';
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const {spawnSync}=require('node:child_process');
if(!process.versions.electron) {
  const env={...process.env};
  delete env.ELECTRON_RUN_AS_NODE;
  for(const scale of [1,1.25,1.5]) {
    const r=spawnSync(require('electron'),[__filename,String(scale),'--force-device-scale-factor='+scale,...process.argv.slice(2)],{env,stdio:'inherit',windowsHide:true,timeout:210000});
    if (r.error) throw r.error;
    if (r.status!==0) process.exit(r.status||1);
  }
  process.exit(0);
}
const {app}=require('electron');
const {isolated,until,delay}=require('./isolated');
const scale=Number(process.argv[2]);
app.commandLine.appendSwitch('force-device-scale-factor',String(scale));
const h=isolated({forceVisible:false,settings:{awareness:{enabled:false}}});
for (const name of ['面试第一轮.txt','面试第二轮.md','项目 A102.txt','项目 A102 概要.txt','未识别.bin','截图.png','很长的测试文件名'.repeat(14)+'.txt']) {
  fs.writeFileSync(path.join(h.desktop,name),name);
}
h.scatter();
const checks=[];
let p;
async function check(label,actions) {
  await p.js('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true))))');
  const result=await p.js('('+function(selectors) {
    const issues=[];
    for(const host of document.querySelectorAll('main,#view,#top,.preview-tools,.preview-head,.file-row,.topic-card,.dict-item,.editor-body,.editor-footer,.move-body,dialog[open]')) {
      if(host.clientWidth && host.scrollWidth-host.clientWidth>2) issues.push('overflow '+(host.id||host.className)+' '+(host.scrollWidth-host.clientWidth));
    }
    for(const sel of selectors) {
      const el=document.querySelector(sel);
      if (!el) {issues.push('missing '+sel);continue;}
      const r=el.getBoundingClientRect();
      const mid=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);
      if(!r.width || r.top<-.5 || r.bottom>innerHeight+.5 || r.left<-.5 || r.right>innerWidth+.5 || !el.contains(mid)) {
        issues.push('action covered '+sel+' at '+[r.x,r.y,r.width,r.height].join(','));
      }
    }
    return {width:innerWidth,height:innerHeight,ratio:devicePixelRatio,issues};
  }.toString()+')('+JSON.stringify(actions)+')');
  if (result.issues.length) {
    const dest=path.join(h.root,label+'.png');
    fs.writeFileSync(dest,(await p.win.webContents.capturePage()).toPNG());
    console.log('See '+dest);
  }
  assert.deepEqual(result.issues,[],label);
  assert.ok(Math.abs(result.ratio-scale)<.02,'wrong deviceScaleFactor '+result.ratio);
  checks.push(label);
}
async function exercise() {
  await h.start();
  const pet=await h.windowFor('pet');
  await pet.js('window.api.send("pet:click")');
  p=await h.windowFor('panel');
  const before=h.tree();
  p.win.setMinimumSize(480,330);
  for (const [w,y] of [[1366,768],[1920,1080],[2560,1440]]) {
    const size=[Math.min(1064,Math.floor(w/scale)-16),Math.min(740,Math.floor(y/scale)-88)];
    p.win.setContentSize(...size);
    await delay(160);
    const dimensions=await p.js('[innerWidth,innerHeight,devicePixelRatio]');
    assert.ok(dimensions.slice(0,2).every((n,i)=>Math.abs(n-size[i])<=3),JSON.stringify({dimensions,size}));
    await p.visible('#fileRows');
    await check('home',['#runBtn','#changePet','#query','#retarget']);
    await p.click('#runBtn');
    await p.visible('#moveDialog[open]');
    await check('confirm',['#moveCancel','#moveYes']);
    await p.click('#moveCancel');
    await p.click('[data-archive-mode=topics]');
    await p.visible('#newTopic');
    await check('topics',['#runBtn','#newTopic']);
    await p.click('#newTopic');
    await check('picker',['#pickerCancel','#pickerYes']);
    await p.click('#pickerCancel');
    await p.click('#changePet');
    await p.click('[data-mode=draw]');
    await check('draw',['#cancelEditor','#go','#draw']);
    await p.click('#cancelEditor');
    await p.click('[data-tab=settings]');
    await p.click('[data-habit=dictionary]');
    await p.visible('#learningDialog[open]');
    await check('words',['#learnSave','#addTopic','#learnCancel']);
    await p.click('#learnCancel');
    await p.click('[data-tab=home]');
    await until(()=>p.js('!!document.querySelector("#newTopic,#fileRows")'),'home view');
    if(!await p.js('!!document.querySelector("#fileRows")'))await p.click('[data-archive-mode=central]');
    await p.visible('#fileRows');
    console.log('PASS '+w+'x'+y+' at '+scale*100+'% ('+dimensions.slice(0,2).join('x')+' DIP), '+checks.splice(0).join(', '));
  }
  assert.deepEqual(h.tree(),before);
  assert.equal(h.fake.writes.length,0);
  assert.deepEqual(h.errors,[]);
}
const guard=setTimeout(()=>app.exit(2),180000);
exercise().then(()=>{clearTimeout(guard);app.quit();}).catch(e=>{console.error(e,h.errors);app.exit(1);});
