'use strict';
const path=require('node:path');
const fs=require('node:fs');
const assert=require('node:assert/strict');
const {app,BrowserWindow}=require('electron');
const {isolated,until,coords,delay,driver}=require('../isolated');
const {processed,stats,digest,bytes}=require('../photo-driver');
const {populate,inputs}=require('./fixtures');
const {capture}=require('./capture');
const {draw}=require('./draw');
const {project,stage,home}=require('./space');

app.commandLine.appendSwitch('force-color-profile','srgb');
app.commandLine.appendSwitch('force-device-scale-factor','1.25');
const h=isolated({root:process.env.TIDYPET_DEMO_ROOT,first:true,
  settings:{awareness:{enabled:true,threshold:25},workspaces:{real:{layoutMode:'pack'}}}});
const output=path.resolve(__dirname,'../../dist/demo-v0.9.0');
fs.mkdirSync(output,{recursive:true});
const dir=fs.mkdtempSync(path.join(output,'session-'));
console.log('[demo] recording to '+path.basename(dir));
const cap=capture(h,dir);
const reel={motionRevision:require('./timing').motionRevision,version:require('../../package.json').version,synthetic:true,simulatedShell:true,paintVerified:true,
  seed:23,draw:[],picks:[],moved:[],restored:[],read:[],events:[],routes:[],live:[],slides:[]};
const world=require(path.join(h.base,'carry-surface')).environment;
Object.assign(world,{simulated:true,offscreen:true,foreground:()=>true,home,
  screens:()=>({screenToDipPoint:project,getAllDisplays:()=>[{id:7,workArea:stage}]}),
  event:e=>reel.events.push(e),record:d=>reel.routes.push(structuredClone(d))});
let pet,panel,pending,scanHook,readHook;
const journal=require(path.join(h.base,'../core/journal')).Journal;
const scanner=require(path.join(h.base,'../core/scanner'));
const extractors=require(path.join(h.base,'../core/extractors'));
const events=require(path.join(h.base,'task-events'));
const inventory=()=>Object.fromEntries(h.tree().map(([k,b])=>[k,b===null?null:digest(Buffer.from(b,'base64'))]));
const find=name=>reel.before[name];
async function shot(d,sel,delayMs=70){
  return cap.shot(d,{point:sel&&await cap.target(d,sel),delayMs});
}
async function readPet(expected){
  await until(()=>pet.js('document.getElementById("stage").dataset.rig==='+JSON.stringify(expected)),'rig '+expected);
  const state=await pet.invoke('pet:get');
  const {source,anchor,name}=state;
  const prop={source,anchor,name,style:state.style,size:state.size,status:state.status.behavior,text:state.status.text};
  if(source!=='builtin'){
    const file=JSON.parse(fs.readFileSync(h.config)).pet.file;
    assert.ok(path.relative(h.profile,file).startsWith('pets'+path.sep)||path.resolve(file).startsWith(h.profile+path.sep));
    prop.file=source+'.png';
    fs.copyFileSync(file,path.join(dir,prop.file),fs.constants.COPYFILE_EXCL);
    prop.sha=digest(fs.readFileSync(file));
  }
  return prop;
}
async function liveTravel(undo){
  const w=await until(()=>BrowserWindow.getAllWindows().find(w=>!w.isDestroyed()&&w.webContents.getURL().includes('/renderer/trip/')),'live trip',8000);
  const d=driver(w),seen=new Set(),n=undo?1:0;
  await until(()=>d.js('document.querySelector("#layer")?.dataset.frames>0'),'first live frame');
  const message=reel.routes[n];
  assert.equal(message.mode,'SIMULATED_DESKTOP_ANIMATION');assert.equal(message.undo,undo);
  const untilMs=Date.now()+13000;
  while(!w.isDestroyed()&&Date.now()<untilMs){
    const fr=await d.js('(()=>{const c=document.querySelector("#layer"),a=c.dataset;return [a.action,a.hold,+a.frames]})()').catch(()=>null);
    if(!fr)break;
    const [action,hold,index]=fr;
    const key=action+'-'+(hold||'');
    if(action&&!seen.has(key)&&['RUNNING','PICKING_UP','CARRYING','DROPPING','DELIVERED'].includes(action)){
      const data=await d.js('document.querySelector("#layer").toDataURL().split(",")[1]').catch(()=>null);
      if(data){
        const file=(undo?'restore-':'live-')+key+'.png';
        fs.writeFileSync(path.join(dir,file),Buffer.from(data,'base64'));
        reel.live.push({file,index,action,hold,undo});
      }
    }
    seen.add(key);await delay(22);
  }
  await until(async()=>!w.isDestroyed()?false:!(await pet.snapshot()).traveling,'clean stop',5000);
  require('./timing').verifyCargo(message,seen,reel.motionRevision);
  return message;
}
// Pause at actual operations for capture, without changing their outputs.
// There are no recording delays or test channels in the shipping application.
const scan=scanner.scanDesktop,makeExtractor=extractors.createExtractor,save=journal.prototype.save;
scanner.scanDesktop=async function(...args) {
  if (scanHook) {const once=scanHook;scanHook=null;await once();}
  return scan(...args);
};
extractors.createExtractor=function(...args) {
  const reader=makeExtractor(...args);
  return {...reader,async read(file,...rest){
    const value=await reader.read(file,...rest);
    if (value.ok) reel.read.push({name:file.name,method:value.method});
    if (readHook && value.ok) {const once=readHook;readHook=null;await once();}
    return value;
  }};
};
const failures=[];
function queueFrame(event) {
  if (['moveFailed','restoreFailed'].includes(event.phase)) failures.push(event.phase);
  if (!['moved','restored'].includes(event.phase)) return;
  if (pending) failures.push('progress arrived before previous event was captured');
  pending=async()=>{
    const back=event.phase==='restored';
    const name=event.name;
    const items=await cap.desktop();
    const count=items.filter(i=>i.kind==='file').length;
    assert.equal(count,back?reel.retained.length+event.completed:inputs.length-event.completed);
    const source=path.join(h.desktop,name);
    assert.equal(fs.existsSync(source),back);
    const planned=back?reel.moved.find(m=>m.name===name):null;
    const dest=back?planned?.dest:Object.entries(inventory()).find(([rel,hash])=>
      rel.includes(path.sep)&&hash===find(name)&&!Object.hasOwn(reel.before,rel))?.[0];
    assert.ok(dest,'missing actual destination for '+name);
    assert.equal(fs.existsSync(path.join(h.desktop,dest)),!back);
    const target=path.dirname(dest);
    assert.equal(digest(fs.readFileSync(path.join(h.desktop,back?name:dest))),find(name));
    await until(()=>pet.js('document.getElementById("bubbleText").textContent.includes('+JSON.stringify(event.completed+' / '+event.total)+')'),'displayed count '+event.completed,4000);
    const text=await pet.js('document.getElementById("bubbleText").textContent');
    const selected=[1,7,16,24,event.total].includes(event.completed);
    const pose=selected?await cap.pose(pet,back?'RESTORING':'CARRYING',event.completed*(back?99:198)):null;
    reel[event.phase].push({name,target,dest,completed:event.completed,total:event.total,items,pose,text});
    cap.clock.tick(195);
  };
}
async function drain() {
  if (!pending) return;
  const task=pending;
  pending=null;
  try {await task();} catch(e) {failures.push(e.message);console.error('Frame rejected',e.message);}
}
journal.prototype.save=async function(...args) {
  await drain();
  return save.apply(this,args);
};


async function record() {
  const ready=h.start();
  const original=await populate(h);
  reel.before=inventory();
  reel.initial=await cap.desktop();
  await ready;
  const remove=events.subscribe(queueFrame);
  const c=panel=await h.windowFor('creator');
  c.win.setContentSize(1064,738);
  await c.visible('#tryKitten');
  reel.pickPhoto=await shot(c,'#tryKitten',200);
  const hash=digest(bytes('kitten'));
  await c.click('#tryKitten');
  await c.visible('#stopPhoto');
  reel.processing=await shot(c,null,0);
  await c.visible('#headCanvas');
  await until(()=>c.js('document.getElementById("rolePreview").dataset.source==="buddy"&&!document.getElementById("go").disabled'),'initial buddy');
  reel.autoHead=await shot(c,'.tabs [data-mode=photo]',180);
  await c.click('.tabs [data-mode=photo]');
  await processed(c);
  const mask=Buffer.from(await c.js('document.getElementById("photo").toDataURL("image/png").split(",")[1]'),'base64');
  fs.writeFileSync(path.join(dir,'cutout.png'),mask,{flag:'wx'});
  reel.cutout={file:'cutout.png',sha:digest(mask)};
  const data=await stats(c);
  assert.ok(data.solid>50000&&data.clear>80000&&data.engine==='u2netp');
  reel.input={...data,hash};
  reel.pair=await shot(c,'[data-view=slider]',240);
  await c.click('[data-view=slider]');
  for(const v of [97,91,82,72,61,50,39,28,18,9,2]){
    await c.input('#slideCompare',v);
    reel.slides.push(await shot(c,null,28));
  }
  await c.click('[data-view=pair]');
  await c.input('#petName','奶盖');
  reel.named=await shot(c,'#go',150);
  await c.click('#go');
  pet=await h.windowFor('pet');
  panel=await h.windowFor('panel');await panel.visible('#fileRows');
  reel.photo=await readPet('PHOTO_CUTOUT');
  assert.equal(reel.photo.name,'奶盖');
  assert.equal(hash,digest(bytes('kitten')));
  reel.welcome=await cap.pose(pet,'HAPPY',440);
  console.log('[demo] photo ready',data.engine,data.width,data.height,data.ms+'ms');
  await panel.click('#changePet');
  await panel.visible('[data-pet=builtin]');
  await panel.click('#editPhoto');
  await processed(panel,'original');
  await panel.click('.tabs [data-mode=buddy]');
  await panel.visible('#headCanvas');
  await panel.input('#bodyType','cat','change');
  await panel.click('#backpack');
  await panel.input('#actionPreview','WAVE','change');
  reel.tailor=await shot(panel,'#backpack',450);
  await panel.input('#actionPreview','CARRYING','change');
  reel.character=await shot(panel,'#go',270);
  await panel.click('#go');
  reel.actor=await readPet('PHOTO_PUPPET');
  assert.equal(reel.actor.name,'奶盖');assert.equal(reel.actor.style.ratio,70);
  assert.equal(reel.actor.style.pack,true);
  // Record the actual saved crop in the photo's upright coordinates. The
  // opening shot uses these corners to explain where the real head came from.
  {
    const {PhotoProjects}=require('../../src/main/photo-project');
    const projects=new PhotoProjects(path.join(h.profile,'photo-projects'));
    const state=JSON.parse(fs.readFileSync(h.config));
    const key=state.companions[path.basename(state.pet.file)].project;
    const draft=projects.read(key);
    assert.equal(digest(draft.bytes),hash);
    assert.deepEqual(draft.initial,draft.head);
    assert.equal(draft.settings.rotation,0);
    assert.equal(draft.settings.expressions,false);
    assert.ok(draft.settings.box);
    reel.input.headFrame=draft.settings.box;
    console.log('[demo] saved automatic crop',draft.settings.box);
  }
  reel.buddyLand=await cap.pose(pet,'HAPPY',450);
  await panel.click('#changePet');await panel.visible('[data-pet=builtin]');
  await panel.click('.tabs [data-mode=draw]');
  reel.blank=await shot(panel,null,240);
  reel.draw=await draw(panel,cap);
  reel.drawing=await shot(panel,'#go');
  await panel.click('#go');
  reel.hand=await readPet('HAND_DRAWN');
  assert.notEqual(reel.photo.sha,reel.hand.sha);
  reel.handLand=await cap.pose(pet,'HAPPY',260);
  console.log('[demo] real canvas strokes, '+reel.draw.length+' intermediate frames');
  await panel.click('#changePet');
  await panel.visible('[data-pet=builtin]');
  const buddyPick='[data-pet^="pet-buddy-"]';
  await panel.visible(buddyPick);
  reel.gallery=await shot(panel,buddyPick,220);
  await panel.click(buddyPick);
  reel.buddyPick=await shot(panel,'#go',130);
  await panel.click('#go');
  await until(()=>pet.js('document.getElementById("stage").dataset.rig==="PHOTO_PUPPET"'),'restored photo buddy');
  assert.deepEqual((await pet.invoke('pet:get')).style,reel.actor.style);
  assert.equal(digest(fs.readFileSync(JSON.parse(fs.readFileSync(h.config)).pet.file)),reel.actor.sha);
  panel.win.close();
  cap.clock.tick(4700);
  await until(()=>pet.js('document.querySelector("#stage").dataset.behavior==="CURIOUS"'),'real desktop reminder',45000);
  assert.deepEqual(reel.before,inventory());
  assert.equal(h.fake.writes.length,0);
  reel.prompt=await pet.js('document.getElementById("bubbleText").textContent');
  console.log('[demo]',reel.prompt);
  assert.ok(reel.prompt.includes(inputs.length+' 个散文件'));
  reel.reminder=await cap.pose(pet,'CURIOUS',500);
  reel.checkPoint=await cap.target(pet,'#check');
  scanHook=async()=>{
    panel=await h.windowFor('panel');
    panel.win.setContentSize(1064,738);
    await panel.visible('#progressLabel');
    await delay(170);
    reel.scan=await cap.shot(panel);
    reel.lens=await cap.pose(pet,'SCANNING',550);
  };
  await pet.click('#check');
  panel=await h.windowFor('panel');
  await panel.visible('#fileRows');
  assert.ok(reel.scan);
  await cap.privacy(panel);
  const topicSelector='[data-archive-mode=topics]';
  reel.organizer=await cap.shot(panel,{point:await cap.target(panel,topicSelector)});
  reel.idle=await cap.pose(pet,'IDLE',1700);
  readHook=async()=>{
    await panel.visible('#progressLabel');
    reel.reading=await cap.shot(panel);
    reel.thinking=await cap.pose(pet,'THINKING',230);
  };
  cap.clock.tick(1000);
  await panel.click(topicSelector);
  await panel.visible('#newTopic');
  assert.ok(reel.reading);
  const groupCount=await panel.js('document.querySelectorAll("[data-whole]").length');
  console.log('[demo] actual groups',await panel.js('Array.from(document.querySelectorAll("[data-name]"),e=>e.value)'));
  assert.ok(groupCount>=4);
  assert.ok(reel.read.some(x=>x.method==='pdf-text') && reel.read.some(x=>x.method==='docx') && reel.read.some(x=>x.method==='xlsx'));
  const evidence=await panel.js('Array.from(document.querySelectorAll("[data-name]")).find(e=>e.value==="A102").dataset.name');
  const detail='[data-group="'+evidence+'"] summary';
  await panel.click(detail);
  await panel.js('document.querySelector('+JSON.stringify(detail)+').scrollIntoView({block:"start",behavior:"instant"})');
  reel.topics=await cap.shot(panel,{delayMs:220});
  await panel.click(detail);
  await panel.js('document.getElementById("view").scrollTop=0');
  for(let i=0;i<groupCount;i++) {
    const sel='[data-whole="'+i+'"]';
    await panel.js('document.querySelector('+JSON.stringify(sel)+').scrollIntoView({block:"nearest",behavior:"instant"})');
    await panel.click(sel);
    reel.picks.push(await cap.shot(panel,{point:await cap.target(panel,sel),delayMs:85}));
  }
  const button=await panel.js('document.getElementById("runBtn").innerText');
  const count=await panel.js('document.querySelectorAll("[data-member]:checked").length');
  assert.ok(count>20 && count<inputs.length&&button.includes(count+' 个'),button+' '+count);
  assert.deepEqual(inventory(),reel.before);
  await panel.click('.topic-other summary');
  await panel.js('document.querySelector(".topic-other").scrollIntoView({block:"end",behavior:"instant"})');
  reel.held=await shot(panel,'.topic-other summary',180);
  await panel.click('.topic-other summary');
  await panel.js('document.getElementById("view").scrollTop=0');
  reel.selected=await shot(panel,'#runBtn',160);
  await panel.click('#runBtn');await panel.visible('#moveDialog[open]');
  await panel.visible('#allowExisting');
  assert.ok(await panel.js('document.querySelector("#moveYes").disabled'));
  assert.ok((await panel.js('document.querySelector("#moveSummary").innerText')).includes('Resume (2).pdf'));
  reel.collision=await shot(panel,null,330);
  await panel.js('document.querySelector("#allowExisting").scrollIntoView({block:"center",behavior:"instant"})');
  reel.consent=await shot(panel,'#allowExisting',180);
  assert.ok(reel.consent.point.y<reel.consent.height-30&&reel.consent.point.y>40);
  await panel.click('#allowExisting');
  await until(()=>panel.js('!document.querySelector("#moveYes").disabled'),'preview approved');
  reel.confirm=await shot(panel,'#moveYes');
  assert.deepEqual(inventory(),reel.before);
  assert.equal(h.fake.writes.length,0);
  cap.clock.tick(1500);
  await panel.click('#moveYes');
  await panel.visible('#resultStats');
  await drain();
  assert.deepEqual(failures,[]);
  const snap=await panel.snapshot(),batch=snap.workspaces.real.latest;
  assert.equal(batch.count,count);
  assert.equal(batch.failures.length,0);
  assert.equal(reel.moved.length,batch.count);
  assert.ok(h.fake.writes.length>0,'no icon placement observed');
  reel.tidy=await cap.desktop();
  reel.archived=batch.count;
  reel.after=inventory();
  reel.retained=reel.tidy.filter(i=>i.kind==='file').map(i=>i.name);
  assert.ok(reel.retained.includes('随手记.txt'));
  assert.equal(reel.after[path.join('简历','Resume.pdf')],find(path.join('简历','Resume.pdf')));
  assert.equal(reel.after[path.join('简历','Resume (2).pdf')],find('Resume.pdf'));
  assert.equal(reel.tidy.length,reel.initial.length-count+groupCount-1);
  console.log('[demo] journal-confirmed moves '+batch.count+', held '+reel.retained.join(' / '));
  await liveTravel(false);
  await until(()=>pet.js('document.getElementById("stage").dataset.celebrating==="true"'),'celebration',6000);
  reel.success=await cap.pose(pet,'SUCCESS',1560);
  reel.successText=await pet.js('document.getElementById("bubbleText").textContent');
  await panel.js('document.getElementById("view").scrollTop=0');
  reel.result=await shot(panel,'#restoreBtn');
  await panel.click('#restoreBtn');
  await panel.visible('#restoreDialog[open]');
  reel.undo=await shot(panel,'#restoreYes',180);
  cap.clock.tick(1500);
  await panel.click('#restoreYes');
  await until(()=>panel.js('!document.getElementById("restoreDialog").open'),'complete undo');
  await drain();remove();
  assert.deepEqual(failures,[]);
  assert.equal(reel.restored.length,batch.count);
  await liveTravel(true);
  reel.recovered=inventory();
  assert.deepEqual(reel.recovered,reel.before);
  assert.deepEqual(coords(await h.fake.read(h.desktop)),coords(original));
  reel.final=await cap.desktop();
  assert.deepEqual(reel.initial,reel.final);
  reel.recoveredText=await pet.js('document.getElementById("bubbleText").textContent');
  reel.report=await shot(panel,null,320);
  assert.deepEqual(h.errors,[]);
  const info=JSON.stringify(reel);
  assert.ok(!info.includes(h.root) && !/([A-Za-z]:\\\\|file:\/\/)/.test(info));
  fs.writeFileSync(path.join(dir,'story.json'),info);
  fs.writeFileSync(path.join(output,'latest.txt'),path.basename(dir));
  console.log('[demo] verified '+reel.restored.length+' restores, exact bytes, names and simulated icon coordinates');
}
async function fail(e){
  console.error(e,h.errors,failures.slice(0,3));
  try{
    if(panel&&!panel.win.isDestroyed()){
      const shot=await cap.shot(panel);
      fs.copyFileSync(path.join(dir,shot.file),path.join(dir,'failure.png'));
      console.log('Failure screenshot saved in '+path.basename(dir));
    }
  }catch{console.error('Screenshot unavailable or redaction failed');}
  app.exit(1);
}
const guard=setTimeout(()=>fail(Error('Demo timed out')),600000);
record().then(()=>{clearTimeout(guard);app.quit();}).catch(fail);
