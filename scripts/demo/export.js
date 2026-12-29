'use strict';
const fs=require('node:fs');
const path=require('node:path');
const {spawn,execFileSync}=require('node:child_process');
const {once}=require('node:events');
const assert=require('node:assert/strict');
const {compose,FPS,seconds}=require('./composition');
const root=path.resolve(__dirname,'../..');
const captures=path.join(root,'dist/demo-v0.9.0');
const media=path.join(captures,'preview');
const ffmpeg=require.resolve('@ffmpeg-installer/win32-x64/ffmpeg.exe');
const probe=require.resolve('@ffprobe-installer/win32-x64/ffprobe.exe');
const cuts={
  'hero':[0,15,1000,8],
  'photo-to-pet':[0,6.35,920,5],
  'draw-to-pet':[13,5,920,5],
  'pet-carrying-files':[29.2,7,950,5],
  'batch-organization':[27.4,9.6,900,5],
  'undo':[39,5.4,920,5],
};
function readSession(){
  const latest=fs.readFileSync(path.join(captures,'latest.txt'),'utf8').trim();
  assert.match(latest,/^session-[a-zA-Z0-9]+$/);
  return path.join(captures,latest);
}
async function film(frame,kind,fps,sec,output){
  const total=sec*fps;
  const args=['-hide_banner','-nostdin','-loglevel','error','-y','-f','rawvideo','-pixel_format','rgba','-video_size','1920x1080',
    '-framerate',String(fps),'-i','pipe:0','-map_metadata','-1','-an','-c:v','libx264','-threads','4','-preset','veryfast','-crf',kind==='hero'?'13':'16',
    '-filter_threads','2','-vf','scale=out_color_matrix=bt709,format=yuv420p','-color_primaries','bt709','-color_trc','bt709','-colorspace','bt709',
    '-r',String(fps),'-movflags','+faststart',output];
  const p=spawn(ffmpeg,args,{windowsHide:true,stdio:['pipe','ignore','inherit']});
  const closed=once(p,'close');let error;
  p.stdin.on('error',e=>{error=e;});
  try{
    for(let i=0;i<total;i++){
      if(error)throw error;
      const c=await frame(i/fps,kind);
      // Snapshot the pixel buffer before the next render can mutate the surface.
      const data=Buffer.from(c.getContext('2d').getImageData(0,0,1920,1080).data.buffer);
      if(!p.stdin.write(data))await once(p.stdin,'drain');
      if(i%150===0)console.log('[film]',kind,i+'/'+total);
    }
    p.stdin.end();
    const [code]=await closed;if(code!==0)throw Error('ffmpeg exited '+code);
  }finally{if(p.exitCode==null)p.kill();}
}
function inspect(file){
 const d=JSON.parse(execFileSync(probe,['-v','error','-count_frames','-show_streams','-show_format','-of','json',file],
   {encoding:'utf8',windowsHide:true,timeout:120000}));
 assert.equal(d.streams.length,1,'one silent visual stream expected');
 const s=d.streams[0],duration=+d.format.duration;
 return {format:s.codec_name,width:s.width,height:s.height,duration,rate:s.r_frame_rate,pixel:s.pix_fmt,frames:+s.nb_read_frames,bytes:fs.statSync(file).size};
}
function validate(file,kind,sec,rate){
 const v=inspect(file);
 assert.equal(v.format,kind);
 assert.ok(Math.abs(v.duration-sec)<.115,'unexpected duration '+v.duration);
 if(rate)assert.ok(Math.abs(v.frames-sec*rate)<1.1,'frames '+v.frames+' / '+sec*rate);
 if(kind==='h264')assert.deepEqual([v.width,v.height,v.pixel,v.rate],[1920,1080,'yuv420p',rate+'/1']);
 console.log(path.basename(file),kind,v.width+'x'+v.height,v.duration.toFixed(2)+'s',v.frames+' frames',(v.bytes/1e6).toFixed(2)+' MB');
 return v;
}
function run(args){
 execFileSync(ffmpeg,['-hide_banner','-loglevel','error','-nostdin','-threads','3','-y',...args],{windowsHide:true,stdio:['ignore','ignore','inherit'],timeout:300000});
}
function gif(source,name,dir){
  const [start,sec,width,limit]=cuts[name];
  const dest=path.join(dir,name+'.gif'),palette=path.join(dir,name+'-palette.png');
  const hero=name==='hero',min=hero?960:800;
  let v;
  const settings=[...(hero?[[960,15,230,'bayer:bayer_scale=4']]:[[width,15,240,'bayer:bayer_scale=4']]),[width,15,224,'none'],[min,15,184,'none'],[min,12,160,'none'],[min,12,112,'none']];
  for(const [w,fps,colors,dither] of settings){
    const input=['-ss',String(start),'-t',String(sec),'-i',source];
    const filter='fps='+fps+',scale='+w+':-2:flags=lanczos,setsar=1';
    run([...input,'-filter_threads','2','-vf',filter+',palettegen=max_colors='+colors,'-frames:v','1',palette]);
    run([...input,'-i',palette,'-filter_complex_threads','2','-lavfi',
      '[0:v]'+filter+'[v];[v][1:v]paletteuse=diff_mode=rectangle:dither='+dither,'-loop','0','-final_delay',String(fps===15?7:8),'-an',dest]);
    v=validate(dest,'gif',sec,fps);
    if(v.bytes<limit*1e6)break;
  }
  return v;
}
async function render(){
  const dir=readSession();
  const {frame,compare,reel:r}=await compose(dir);
  assert.equal(r.version,require('../../package.json').version,'Record the current build first');
  const out=fs.mkdtempSync(path.join(dir,'export-'));
  const target=name=>path.join(out,name);
  const files=[],flags=new Set(process.argv.slice(2));
  const onlyPhoto=flags.has('--photo'),onlyCarry=flags.has('--carry');
  const full=!onlyPhoto&&!onlyCarry;
  console.log('[film] '+path.basename(dir)+' / '+path.basename(out));
  if(full){
    for(const [shot,name] of [[r.organizer,'organizer.png'],[r.topics,'topic-preview.png'],[r.gallery,'pet-gallery.png'],[r.pair,'photo-editor.png'],[r.character,'buddy-editor.png']]){
      assert.match(shot.file,/^\d{4}\.png$/);
      fs.copyFileSync(path.join(dir,shot.file),target(name));
      files.push(name);
    }
    fs.writeFileSync(target('before-after.png'),compare().toBuffer('image/png'));
    files.push('before-after.png');
    await require('./paint-sheet').paintSheet(dir,r,target('paint-bucket.png'));
    files.push('paint-bucket.png');
    for(const [t,name] of [[.37,'hero.png'],[20.79,'desktop-preview.png']]){
      fs.writeFileSync(target(name),(await frame(t)).toBuffer('image/png'));
      files.push(name);
    }
    await film(frame,'hero',15,15,target('hero-source.mp4'));
    validate(target('hero-source.mp4'),'h264',15,15);
    gif(target('hero-source.mp4'),'hero',out);
    files.push('hero.gif');
  }
  if(!flags.has('--hero')){
    await film(frame,'video',FPS,seconds,target('demo.mp4'));
    validate(target('demo.mp4'),'h264',seconds,FPS);
    if(full)files.push('demo.mp4');
    for(const name of Object.keys(cuts)){
      if(name==='hero'||onlyPhoto&&name!=='photo-to-pet'||onlyCarry&&!['pet-carrying-files','batch-organization'].includes(name))continue;
      gif(target('demo.mp4'),name,out);files.push(name+'.gif');
    }
  }
  if(flags.has('--draft'))return;
  fs.mkdirSync(media,{recursive:true});
  for(const name of files)fs.copyFileSync(target(name),path.join(media,name));
  if(full&&!flags.has('--hero')){
    fs.writeFileSync(path.join(dir,'published-local.txt'),path.basename(out));
    require('./validate-demo').verify();
  }
  console.log('[demo] '+files.length+' local assets. Desktop scenes use synthetic data and a simulated Shell.');
}
if(require.main===module)render().catch(e=>{console.error(e);process.exitCode=1;});
module.exports={film,gif,inspect,render,validate,readSession,cuts,media,run};
