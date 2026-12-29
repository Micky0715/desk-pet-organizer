'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {createHash}=require('node:crypto');
const {media,readSession,cuts,validate}=require('./export');
const {inputs}=require('./fixtures');
const {verifyDuration}=require('./timing');
const digest=file=>createHash('sha256').update(fs.readFileSync(file)).digest('hex');
function verifyReel(r){
  assert.equal(r.version,require('../../package.json').version);
  assert.ok(r.synthetic&&r.simulatedShell&&r.paintVerified);
  assert.ok(r.archived===r.moved.length&&r.archived===r.restored.length);
  assert.equal(r.initial.filter(i=>i.kind==='file').length,inputs.length);
  assert.ok(inputs.length>=25&&inputs.length<=45&&r.retained.length>0);
  assert.equal(r.initial.length,r.final.length);
  assert.deepEqual(r.initial,r.final);
  assert.deepEqual(r.before,r.recovered);
  assert.equal(r.input.hash,digest(path.resolve(__dirname,'../../assets/examples/kitten.jpg')));
  assert.equal(r.input.engine,'u2netp');
  const kitten=require('../../docs/v0.8.0/visual-inputs.json').photos.find(p=>p.key==='kitten');
  assert.equal(kitten.input,r.input.hash);
  assert.equal(kitten.manualBox,false);
  assert.deepEqual(kitten.auto,r.input.headFrame);
  assert.ok(r.input.solid>50000&&r.input.clear>80000);
  assert.equal(r.photo.source,'photo');assert.equal(r.hand.source,'draw');
  assert.equal(r.actor.source,'buddy');assert.equal(r.actor.style.body,'cat');
  assert.equal(r.actor.style.ratio,70);assert.equal(r.actor.style.neck,'scarf');assert.equal(r.actor.style.pack,true);
  assert.ok(r.draw.length>=30&&r.slides.length>=6);
  for(const key of ['character','autoHead','buddyPick','tailor','consent','confirm','collision','selected','held','undo','result','report','named'])assert.ok(r[key].file);
  assert.equal(r.moved.length+r.retained.length,inputs.length);
  assert.equal(new Set(r.moved.map(x=>x.dest)).size,r.archived);
  const conflict=path.join('简历','Resume.pdf');
  assert.equal(r.after[conflict],r.before[conflict]);
  assert.equal(r.after[path.join('简历','Resume (2).pdf')],r.before['Resume.pdf']);
  for(const name of r.retained)assert.equal(r.after[name],r.before[name]);
  for(const [i,l] of [r.moved,r.restored].entries()){
    const undo=i===1,trip=r.routes[i];
    assert.equal(trip.mode,'SIMULATED_DESKTOP_ANIMATION');
    assert.equal(trip.undo,undo);
    assert.equal(trip.completed,r.archived);
    verifyDuration(trip,r.motionRevision===undefined?1:r.motionRevision);
    assert.equal(r.events.filter(e=>e.eventType===(undo?'FILE_RESTORED':'FILE_MOVE_SUCCEEDED')).length,l.length);
    for(const [j,it] of l.entries()){
      assert.equal(it.completed,j+1);
      assert.ok(it.text.includes(it.completed+' / '+it.total));
      assert.equal(r.before[it.name],r.after[it.dest]);
      assert.ok(r.before[it.name]);
      assert.equal(r.after[it.name],undefined);
    }
    const actions=new Set(r.live.filter(f=>f.undo===undo).map(f=>f.action+'-'+(f.hold||'')));
    require('./timing').verifyCargo(trip,actions,r.motionRevision===undefined?1:r.motionRevision);
    for(const action of ['PICKING_UP','RUNNING','DROPPING','DELIVERED'])assert.ok(r.live.some(f=>f.action===action&&f.undo===undo));
  }
}
function verify(){
 require('../buddy-clips').audit();
 const recordFile=path.resolve(__dirname,'../../docs/v0.8.0/demo-validation.json');
 const last=path.resolve(__dirname,'../../dist/demo-v0.9.0/latest.txt');
 if(process.argv.includes('--archived')||!fs.existsSync(last)){
   const saved=JSON.parse(fs.readFileSync(recordFile,'utf8'));
   assert.equal(saved.desktop,'SIMULATED_DESKTOP_ANIMATION');
   assert.equal(saved.version,'0.8.0'); // Archived simulated tour, independent of the running release.
   const kitten=require('../../docs/v0.8.0/visual-inputs.json').photos[0];
   assert.equal(kitten.input,saved.input.hash);
   assert.deepEqual(kitten.auto,saved.input.headFrame);
   assert.deepEqual(saved.before,saved.restored);
   assert.deepEqual(saved.initialIcons,saved.restoredIcons);
   for(const name of [...Object.keys(cuts).map(k=>k+'.gif'),'demo.mp4']){
     const file=path.resolve(__dirname,'../../docs/media',name);
     assert.equal(digest(file),saved.media[name].sha256);
     const movie=name==='demo.mp4';
     const actual=validate(file,movie?'h264':'gif',movie?47:cuts[name.slice(0,-4)][1],movie?30:undefined);
     for(const key of ['format','width','height','duration','frames','pixel','rate','bytes']){
       assert.equal(actual[key],saved.media[name][key],name+' '+key);
     }
   }
   console.log('[demo] PASS archived metadata and media hashes. Run demo:record to repeat execution.');
   return;
 }
 const dir=readSession();
 const r=JSON.parse(fs.readFileSync(path.join(dir,'story.json'),'utf8'));
 verifyReel(r);
 for(const a of [r.photo,r.hand,r.actor,r.cutout]){
   assert.match(a.file,/^(photo|draw|buddy|cutout)\.png$/);
   assert.equal(digest(path.join(dir,a.file)),a.sha);
 }
 const summary={};
 for(const [name,[,sec,,limit]] of Object.entries(cuts)){
   const file=path.join(media,name+'.gif');
   const v=validate(file,'gif',sec);
   const fps=v.frames/v.duration;
   assert.ok(v.bytes<limit*1e6,name+' exceeds target size');
   assert.ok(fps>=11.9&&fps<=18.1);
   assert.ok(fs.readFileSync(file).includes('NETSCAPE2.0'),'missing loop extension');
   if(name==='hero')assert.ok(v.width>=960&&v.width<=1200);
   else assert.ok(v.duration>=5&&v.duration<=10);
   summary[name+'.gif']={...v,sha256:digest(file)};
 }
 const mp4=path.join(media,'demo.mp4');
 summary['demo.mp4']={...validate(mp4,'h264',47,30),sha256:digest(mp4)};
 const record={version:r.version,desktop:'SIMULATED_DESKTOP_ANIMATION',seed:r.seed,media:summary,
    input:r.input,photo:r.photo.sha,head:r.actor.sha,cutout:r.cutout.sha,drawing:r.hand.sha,receipts:r.events.length,moved:r.moved.length,
    before:r.before,after:r.after,restored:r.recovered,retained:r.retained,initialIcons:r.initial,tidyIcons:r.tidy,restoredIcons:r.final};
 if(r.motionRevision===undefined){
   // An older take is only evidence for the matching archived assets.
   assert.deepEqual(record,JSON.parse(fs.readFileSync(recordFile,'utf8')));
   assert.deepEqual(record,JSON.parse(fs.readFileSync(path.join(dir,'validated.json'),'utf8')));
   console.log('[demo] Verified the saved source-preview capture with its original timing.');
 }else{
   record.motionRevision=r.motionRevision;
   fs.writeFileSync(path.join(dir,'validated.json'),JSON.stringify(record,null,2)+'\n');
   fs.copyFileSync(path.join(dir,'validated.json'),path.join(media,'demo-validation.json'));
 }
 console.log('[demo] PASS decoded MP4 and GIFs, silent, new photo, drawing, consent, both trips, exact file digests and simulated layout');
}
if(require.main===module)verify();
module.exports={verifyReel,verify};
