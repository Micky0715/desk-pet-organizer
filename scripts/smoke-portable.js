'use strict';
// A launcher exit code alone does not prove the child app passed. Require an
// independently created profile marker and read back a restored synthetic file.
const fs=require('node:fs');
const {testWorkspace}=require('./test-workspace');
const path=require('node:path');
const assert=require('node:assert/strict');
const {spawnSync}=require('node:child_process');
const {portable,hash,output,name}=require('./build-portable');
const {version}=require('../package.json');
const {createCanvas,loadImage}=require('@napi-rs/canvas');

async function pixels(file,w,h,tiles) {
  const img=await loadImage(fs.readFileSync(file));
  assert.equal(img.width,w);assert.equal(img.height,h);
  const c=createCanvas(w,h).getContext('2d');c.drawImage(img,0,0);
  const hashes=new Set(),width=w/tiles;
  for(let i=0;i<tiles;i++){
    const {data}=c.getImageData(width*i,0,width,h);
    let clear=0,opaque=0;
    for(let j=3;j<data.length;j+=4){
      if(data[j]<16)clear++;
      if(data[j]>224)opaque++;
    }
    assert.ok(opaque>width*h*.01&&clear>width*h*.05,'Empty or flat frame in '+file);
    hashes.add(require('node:crypto').createHash('sha256').update(data).digest('hex'));
  }
  assert.equal(hashes.size,tiles,'Duplicate frames');
}

async function verify(binary,packed) {
  const workspace=testWorkspace(),root=workspace.root;
  const env={...process.env,...workspace.env};
  for(const k of ['ELECTRON_RUN_AS_NODE','NODE_OPTIONS','NODE_PATH']) delete env[k];
  const opened=Date.now(),start=performance.now();
  const r=spawnSync(binary,['--demo','--quit'],{
    cwd:path.dirname(binary),env,encoding:'utf8',windowsHide:true,timeout:300000,maxBuffer:1024*1024
  });
  const elapsed=Math.round(performance.now()-start);
  if(r.error) throw r.error;
  if(r.status!==0) throw Error('Smoke exit '+r.status+' '+(r.stdout||'').slice(-1500)+' '+r.stderr?.slice(-800));
  const sandboxes=fs.readdirSync(root).filter(n=>/^TidyPet-demo-[A-Za-z0-9]+$/.test(n));
  assert.equal(sandboxes.length,1,'A new isolated demo directory must be present');
  const sandbox=path.join(root,sandboxes[0]);
  const marker=path.join(sandbox,'profile','demo-passed.json');
  const proof=JSON.parse(fs.readFileSync(marker,'utf8'));
  const profileAt=fs.statSync(sandbox).birthtimeMs;
  const timing={toSandboxMs:Math.round(profileAt-opened),demoMs:Math.round(fs.statSync(marker).mtimeMs-profileAt),childExitMs:elapsed};
  assert.equal(proof.sample.ok,true);
  assert.equal(proof.sample.moved,6);
  assert.equal(proof.sample.pending,3);
  assert.equal(proof.restored,6);
  assert.equal(proof.desktop,'pass');
  assert.equal(proof.version,version);
  assert.equal(proof.photo.provider,'u2netp');
  assert.ok(proof.photo.proposal?.score>=.3&&proof.photo.proposal.box?.w>32);
  assert.ok(proof.photo.opaque>proof.photo.pixels/50&&proof.photo.clear>proof.photo.pixels/50);
  assert.match(proof.photo.id,/^pet-photo-[a-f0-9]{64}\.png$/);
  const pet=path.join(sandbox,'profile','pets',proof.photo.id);
  assert.ok(proof.photo.id.includes(await hash(pet)));
  await pixels(pet,400,400,1);
  assert.equal(proof.move,'ORGANIZATION_COMPLETED');
  assert.equal(proof.undo,'UNDO_COMPLETED');
  const move=path.join(sandbox,'move.png'),undo=path.join(sandbox,'undo.png');
  await pixels(move,1320,212,6);await pixels(undo,1320,212,6);
  assert.notEqual(await hash(move),await hash(undo));
  const buddy=['buddy-move.png','buddy-undo.png'].map(f=>path.join(sandbox,f));
  for(const f of buddy)await pixels(f,1320,212,6);
  assert.notEqual(await hash(buddy[0]),await hash(move));
  assert.notEqual(await hash(buddy[0]),await hash(buddy[1]));
  const evidence=path.join(output,'checks',packed);
  fs.mkdirSync(evidence,{recursive:true});
  for(const f of [move,undo,pet,...buddy])fs.copyFileSync(f,path.join(evidence,f===pet?'pet.png':path.basename(f)));
  fs.writeFileSync(path.join(evidence,'proof.json'),JSON.stringify(proof,null,2)+'\n');
  fs.writeFileSync(path.join(evidence,'timing.json'),JSON.stringify(timing,null,2)+'\n');
  console.log('[smoke] Time to fresh profile includes launcher, extraction (portable only) and app startup',timing);
  console.log('[smoke] '+proof.photo.provider+' on bundled kitten. Head proposal and gallery PNG verified. 24 action checks across both modes.');
  assert.equal(fs.readFileSync(path.join(sandbox,'desktop','test-document.txt'),'utf8'),'TidyPet');
  workspace.finish();
  console.log('[smoke] PASS '+packed+' in '+elapsed+' ms. Sample 6 + 3, restored 6, desktop fixture restored and byte-checked.');
}
async function main() {
  const checksum=await hash(portable);
  assert.equal(fs.readFileSync(portable+'.sha256','utf8'),checksum+'  '+name+'\n');
  console.log('[smoke] SHA-256 '+checksum);
  await verify(portable,'portable');
  if(process.argv.includes('--both'))await verify(path.join(output,'win-unpacked','TidyPet.exe'),'unpacked');
}
main().catch(e=>{console.error(e);process.exitCode=1;});
