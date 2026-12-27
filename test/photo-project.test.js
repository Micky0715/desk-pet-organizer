'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const path=require('node:path');
const fs=require('node:fs');
const os=require('node:os');
const {createCanvas}=require('@napi-rs/canvas');
const {PhotoProjects,normalize}=require('../src/main/photo-project');
const {PetGallery}=require('../src/main/pet-gallery');
const {attributes,detail}=require('../src/main/companion');

function draft(){
 const c=createCanvas(60,50),g=c.getContext('2d');
 g.fillStyle='#995633';g.fillRect(0,0,60,50);
 const initial=new Uint8Array(3000).fill(160),head=initial.slice();
 head[211]=0;
 return {bytes:c.toBuffer('image/png'),width:60,height:50,initial,full:initial.slice(),head,
   settings:{box:{x:3,y:0,w:45,h:38},rotation:12,body:'dog',neck:'scarf',pack:true,ratio:70,
     tone:'#998877',eyes:[{x:13,y:18},{x:36,y:19}],expressions:true,edge:true,
     crop:{x:7,y:9,w:44,h:40},offset:{x:.2,y:.8}}};
}
function workspace(t){
 const temporary=fs.mkdtempDisposableSync(path.join(os.tmpdir(),'TidyStudio-'));
 t.after(()=>temporary.remove());
 return temporary.path;
}

test('saved studio source, unmodified mask and both edits reopen independently after restart',t=>{
 const dir=workspace(t), first=new PhotoProjects(dir);
 const original=draft();
 const saved=first.write(original);
 assert.equal(saved.created,true);
 assert.match(saved.key,/^[a-f0-9]{64}$/);
 assert.equal(first.write(original).created,false);
 const next=new PhotoProjects(dir);
 const loaded=next.read(saved.key);
 assert.ok(Buffer.from(loaded.bytes).equals(original.bytes));
 for(const key of ['initial','head','full'])assert.deepEqual([...loaded[key]],[...original[key]]);
 loaded.initial[2]=0;
 assert.equal(loaded.full[2],160);
 assert.equal(loaded.head[2],160);
 assert.equal(loaded.head[211],0);
 assert.equal(loaded.settings.rotation,12);
 assert.equal(loaded.settings.expressions,true);
 assert.deepEqual(loaded.settings.crop,original.settings.crop);
 assert.deepEqual(loaded.settings.eyes,original.settings.eyes);
 assert.equal(next.release(saved.key,{other:{project:saved.key}}),false);
 assert.equal(next.read(saved.key).full[2],160);
 assert.equal(next.release(saved.key,{}),true);
 assert.equal(fs.readdirSync(dir).length,0);
});

test('reject invalid paths, stale dimensions, unexpected data and external modifications',t=>{
 const dir=workspace(t), projects=new PhotoProjects(dir);
 const input=draft();
 assert.throws(()=>projects.read('../file'));
 assert.throws(()=>projects.write({...input,width:59}));
 assert.throws(()=>projects.write({...input,initial:new Uint8Array(300)}));
 assert.throws(()=>projects.write({...input,bytes:Buffer.from('not a photo')}));
 assert.equal(normalize({...input.settings,body:'external',neck:'path',ratio:500,tone:'url(bad)'},60,50).body,'other');
 const entry=projects.write(input),file=path.join(dir,fs.readdirSync(dir)[0]);
 fs.appendFileSync(file,'x');
 assert.throws(()=>projects.read(entry.key));
 assert.equal(projects.release(entry.key,{}),false);
 assert.ok(fs.existsSync(file));
});

test('avatar metadata is bounded and does not expose the raw photo in display messages',t=>{
 const dir=workspace(t);
 const gallery=new PetGallery(dir,path.join(dir,'default.svg'));
 const image=createCanvas(400,400);
 const input={kind:'custom',source:'buddy',dataUrl:image.toDataURL()};
 const saved=gallery.select(input,()=>true,'0123456789abcdef');
 const second=gallery.select(input,()=>true,'0123456789abcdee');
 assert.notEqual(saved.file,second.file);
 const id=path.basename(saved.file);
 assert.equal(gallery.list(saved).current,id);
 assert.equal(gallery.files().length,2);
 const meta=attributes({style:{ratio:75,body:'cat',neck:'bow',pack:true,tone:'#aabbcc',
   bounds:{x:0,y:0,w:1,h:1},eyes:[{x:.27,y:.42},{x:.65,y:.41}],bytes:'do not send'}});
 const state=detail(saved,{[id]:{...meta,project:'a'.repeat(64)}});
 assert.equal(state.source,'buddy');
 assert.equal(state.style.ratio,75);
 assert.equal(state.style.pack,true);
 assert.equal(state.style.eyes.length,2);
 assert.equal(state.project,undefined);
 assert.equal(state.style.bytes,undefined);
 assert.equal(attributes({style:{eyes:[{x:-4,y:1},null]}}).style.eyes,null);
 assert.throws(()=>gallery.select(input,()=>true,'../bad'));
});

test('a failed draft flush can be retried without touching any existing saved photo',t=>{
 const dir=workspace(t),projects=new PhotoProjects(dir);
 const input=draft(),before=projects.write(input);
 const old=fs.readFileSync(projects.file(before.key));
 input.settings.ratio=65;
 const sync=t.mock.method(fs,'fsyncSync',()=>{throw Object.assign(Error('disk full'),{code:'ENOSPC'});});
 assert.throws(()=>projects.write(input),{code:'ENOSPC'});
 sync.mock.restore();
 assert.deepEqual(fs.readdirSync(dir),[before.key+'.tpet']);
 assert.deepEqual(fs.readFileSync(projects.file(before.key)),old);
 assert.equal(projects.write(input).created,true);
});
