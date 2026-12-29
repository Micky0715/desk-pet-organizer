'use strict';
// Optional check using licensed originals in the gitignored evaluation cache.
const {app}=require('electron');
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict');
const {isolated,until}=require('./isolated');
const {choose,processed,stats,gesture,capture}=require('./photo-driver');
const h=isolated({first:true});
const out=path.resolve(__dirname,'../dist/v0.9.0-checks',process.argv.includes('--packed')?'edge-photos-packed':'edge-photos');
const photo=n=>fs.readFileSync(path.join(__dirname,'../eval/pet-cutout/cases',n+(n===121?'.png':'.jpg')));
async function main(){
 await h.start();const c=await h.windowFor('creator');
 await c.click('[data-mode=photo]');
 await choose(c,'transparent.png','select',photo(121));await processed(c,'transparent');
 await capture(c,out,'121');
 await choose(c,'phone','drop',photo(123));await processed(c);
 const prev=await stats(c);assert.deepEqual([prev.width,prev.height],[768,1024]);
 await capture(c,out,'123-original');
 await c.click('#pReset');
 const plain=await stats(c);assert.ok(plain.clear===0);
 await c.click('[data-ptool=crop]');
 await gesture(c,[[.30,.16],[.724,.554]]);
 await c.click('#pRetry');await processed(c);
 await until(()=>c.js('document.querySelector("#resultLabel").textContent.includes("框内")'),'region accepted');
 const region=await stats(c);assert.notEqual(region.sum,prev.sum);assert.notEqual(region.sum,plain.sum);
 await capture(c,out,'123-region');
 await c.click('#pUndo');assert.equal((await stats(c)).sum,plain.sum);
 await c.click('#pRedo');assert.equal((await stats(c)).sum,region.sum);
 await c.click('#pUndo');await c.click('#pUndo');await c.click('#pUndo');assert.equal((await stats(c)).sum,prev.sum);
 console.log('PASS original alpha PNG, EXIF 6, selection retry and three-step undo');
 // Frozen real-world regression set. Read only the licensed, hashed cache.
 const root=path.resolve(__dirname,'../eval/pet-cutout');
 const manifest=fs.readFileSync(path.join(root,'manifest.jsonl'),'utf8').trim().split(/\r?\n/).map(line=>JSON.parse(line));
 const {digest}=require('./photo-driver');
 for(const id of [21,30,76]){
   const sample=manifest.find(row=>row.case===id);
   assert.match(sample.file,/^images\/[\da-f]{16}\.jpg$/);
   const bytes=fs.readFileSync(path.join(root,sample.file));
   assert.equal(digest(bytes),sample.sha256);
   await choose(c,'issue-'+id,'select',bytes);await processed(c);
   const full=(await stats(c)).sum;
   await c.click('.tabs [data-mode=buddy]');await c.visible('#headCanvas');
   const missing=await c.js('!document.getElementById("faceNotice").hidden');
   await capture(c,out,'before-'+id);
   if(id===21)assert.ok(missing);
   if(missing)await c.click('#repairFace');
   else{await c.click('[data-htool=restore]');await c.click('#repairBrush');}
   await until(()=>c.js('document.getElementById("faceNotice").hidden&&!document.getElementById("go").disabled'),'optional repair');
   await capture(c,out,'after-'+id);
   assert.equal(await c.js('document.getElementById("headUndo").disabled'),false);
   await c.click('#headUndo');
   assert.equal(await c.js('!document.getElementById("faceNotice").hidden'),missing);
   if(id===76){
     // Branches obscured this dog's head. Prompt confirmation doesn't locate
     // it. Exercise a manual box separately, after undoing the repair.
     await c.click('#newFrame');
     await gesture(c,[[.284,.315],[.719,.773]],'#headCanvas');
     await c.input('#headRotation',-24);
     if(await c.js('!document.getElementById("faceNotice").hidden'))await c.click('#repairFace');
     await until(()=>c.js('!document.getElementById("go").disabled'),'manual reframe');
     await capture(c,out,'manual-'+id);
   }
   await c.click('.tabs [data-mode=photo]');assert.equal((await stats(c)).sum,full);
   assert.equal(digest(fs.readFileSync(path.join(root,sample.file))),sample.sha256);
   console.log('PASS case',id,'review prompt',missing,'repair + undo, original and sticker unchanged');
 }
}
main().then(()=>app.quit()).catch(e=>{console.error(e,h.errors);app.exit(1);});
