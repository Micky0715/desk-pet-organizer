'use strict';
// Make one small looping example per pet, using the same frames as motion.mp4.
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const {createCanvas,loadImage}=require('@napi-rs/canvas');
const {run,validate}=require('./demo/export');

const pets=['kitten','collie','black-cat','running'];
function audit(){
  const file=name=>path.resolve(__dirname,'../docs/v0.8.0',name);
  const hash=source=>require('node:crypto').createHash('sha256').update(fs.readFileSync(source)).digest('hex');
  const data=JSON.parse(fs.readFileSync(file('visual-inputs.json'),'utf8'));
  assert.deepEqual(data.model,require('../src/vision/head-model.json'));
  assert.equal(hash(path.resolve(__dirname,'../models/pet-head/pet-head.onnx')),data.model.sha256);
  assert.deepEqual(data.photos.map(r=>r.key),[...pets,'muddy','rufus']);
  for(const p of data.photos){
    const dir=p.key==='kitten'?'../assets/examples':'../eval/pet-cutout/examples';
    assert.equal(hash(path.resolve(__dirname,dir,p.key+'.jpg')),p.input);
    assert.equal(p.manualBox,!pets.includes(p.key));
    if(!p.manualBox)assert.deepEqual(p.auto,p.selected);
  }
  const hashes=new Set();
  function still(name,w,h){
    const buf=fs.readFileSync(file(name+'.png'));
    assert.equal(buf.toString('ascii',1,4),'PNG');
    assert.deepEqual([buf.readUInt32BE(16),buf.readUInt32BE(20)],[w,h]);
    hashes.add(hash(file(name+'.png')));
  }
  for(const card of [['ratios',1580,1300],['motion',1920,1080],['automatic',1460,1310],
      ['actions',1460,1178],['expressions',1350,1332]])still(...card);
  for(const pet of pets){
    still(pet,1580,330);
    const target=file(pet+'.gif'),v=validate(target,'gif',8.6,15);
    assert.deepEqual([v.width,v.height,v.frames],[724,350,129]);
    assert.ok(v.bytes<5e6&&fs.readFileSync(target).includes('NETSCAPE2.0'));
    hashes.add(hash(target));
  }
  assert.equal(hashes.size,13,'A pet card was duplicated');
  validate(file('motion.mp4'),'h264',20,30);
  const modes=file('three-modes.gif'),info=validate(modes,'gif',7.2,15);
  assert.deepEqual([info.width,info.height,info.frames],[960,380,108]);
  assert.ok(info.bytes<5e6&&fs.readFileSync(modes).includes('NETSCAPE2.0'));
  console.log('[buddy] PASS 6 credited inputs, model, 9 stills, 4 pet loops, 3-mode loop, 20-second film');
}

async function clips(dir){
  const file=n=>path.join(dir,n);
  const visual=JSON.parse(fs.readFileSync(file('visual-inputs.json'),'utf8'));
  assert.deepEqual(visual.photos.slice(0,4).map(p=>[p.key,p.manualBox]),pets.map(k=>[k,false]));
  const board=await loadImage(file('ratios.png'));
  assert.deepEqual([board.width,board.height],[1580,1300]);
  const stage=path.resolve(__dirname,'../dist/pet-head-dev');
  fs.mkdirSync(stage,{recursive:true});
  const palette=path.join(stage,'motion-palette.png');
  for(const [i,key] of pets.entries()){
    const row=createCanvas(1580,330),g=row.getContext('2d');
    g.drawImage(board,0,134,1580,62,0,0,1580,62);
    g.drawImage(board,0,196+270*i,1580,258,0,62,1580,258);
    g.fillStyle='#faf8f2';g.fillRect(0,320,1580,10);
    fs.writeFileSync(file(key+'.png'),row.toBuffer('image/png'));

    const seconds=8.6,fps=15;
    const input=['-ss','4.4','-t',String(seconds),'-i',file('motion.mp4')];
    const crop='crop=916:442:'+(32+942*(i%2))+':'+(120+464*Math.floor(i/2));
    const filter=crop+',fps='+fps+',scale=724:-2:flags=lanczos,setsar=1';
    run([...input,'-filter_threads','2','-vf',filter+',palettegen=max_colors=240','-frames:v','1',palette]);
    const dest=file(key+'.gif');
    run([...input,'-i',palette,'-filter_complex_threads','2','-lavfi',
      '[0:v]'+filter+'[v];[v][1:v]paletteuse=diff_mode=rectangle:dither=bayer:bayer_scale=4',
      '-loop','0','-final_delay','7','-an',dest]);
    const info=validate(dest,'gif',seconds,fps);
    assert.ok(info.bytes<5e6&&fs.readFileSync(dest).includes('NETSCAPE2.0'),key);
  }
}
if(require.main===module)clips(path.resolve(__dirname,'../docs/v0.8.0')).catch(e=>{console.error(e);process.exitCode=1;});
module.exports={clips,audit};
