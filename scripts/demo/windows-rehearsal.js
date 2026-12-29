'use strict';
// No capture API or real Shell in this entry point. Run the very same UI
// sequence with actual files under TEMP and the test desktop provider.
const assert=require('node:assert/strict');
const path=require('node:path');
const fs=require('node:fs');
const {app}=require('electron');
const {isolated}=require('../isolated');
const {at,view}=require('../../test/helpers/desktop');
const {prepareFiles}=require('./fixtures');
const {inventory,verifySource}=require('./windows-safety');
const {exercise,currentRoute}=require('./windows-workflow');
const h=isolated({initial:view([at('shell-bin',0,0,'app')],{origin:{x:12,y:14}}),
  settings:{awareness:{enabled:false},workspaces:{real:{layoutMode:'pack'}}}});
const {environment,SIM}=require(path.join(h.base,'carry-surface'));
const views=[],events=[],evidence={routes:[]};
Object.assign(environment,{simulated:true,offscreen:true,foreground:()=>true,home:{x:945,y:587},
  screens:()=>({screenToDipPoint:({x,y})=>({x:Math.round(x*.56),y:Math.round(y*.56)}),
    getAllDisplays:()=>[{id:1,workArea:{x:0,y:0,width:1100,height:660}}]}),
  event:e=>events.push(e),record:data=>views.push(structuredClone(data))});

async function rehearse(){
  const first={mode:SIM,undo:false},second={mode:SIM,undo:true};
  assert.equal(currentRoute([],false,SIM),undefined);
  assert.equal(currentRoute([first],true,SIM),undefined,'previous trip is not the undo');
  assert.equal(currentRoute([first,second],true,SIM),second);
  assert.throws(()=>currentRoute([first],false,'REAL_DESKTOP_ANIMATION'));
  assert.throws(()=>currentRoute([first,first],false,SIM));
  await h.start();
  assert.equal(app.getPath('desktop'),h.desktop);
  await prepareFiles(h.desktop);
  const before=inventory(h.desktop);
  verifySource(before);
  const pet=await h.windowFor('pet');
  await pet.visible('#actor');
  await exercise({desktop:h.desktop,dir:h.root,before,pet,views,events,evidence,
    get:()=>h.fake.read(h.desktop),position:(v,m)=>h.fake.position(v,m),bin:'shell-bin',
    forWindow:h.windowFor,mode:SIM,hold:0,begin:async()=>{},end:async()=>{}});
  assert.deepEqual(h.errors,[]);
  assert.equal(evidence.routes.length,2);
  assert.ok(evidence.routes.every(r=>r.mode===SIM&&r.count===33));
  assert.equal(evidence.before.length,41);
  assert.deepEqual(inventory(h.desktop),before);
  const out=path.resolve(__dirname,'../../dist/v0.9.0-checks');
  fs.mkdirSync(out,{recursive:true});
  fs.writeFileSync(path.join(out,'windows-rehearsal-'+(process.argv.includes('--packed')?'packed':'source')+'.json'),
    JSON.stringify({screenCapture:false,desktop:'simulated',coordinates:evidence.before.length,routes:evidence.routes},null,2));
  console.log('PASS simulated Windows recording sequence. 33 moved, 33 restored, 41 icon positions and all hashes match. No desktop capture.');
}
const deadline=setTimeout(()=>{console.error('Simulation timeout');app.exit(2);},200000);
rehearse().then(()=>{
  clearTimeout(deadline);
  app.once('quit',()=>{
    if(path.dirname(h.root)===require('node:os').tmpdir()&&/^TidyIsolated-[A-Za-z0-9]+$/.test(path.basename(h.root))&&!fs.lstatSync(h.root).isSymbolicLink()){
      try{fs.rmSync(h.root,{recursive:true,force:true});}catch{}
    }
  });
  app.quit();
}).catch(e=>{console.error(e.message,e.stack,views.map(v=>[v.mode,v.undo,v.completed]),h.errors);app.exit(1);});
