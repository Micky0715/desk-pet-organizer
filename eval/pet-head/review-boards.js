'use strict';
// Private boards for manual annotation (photographs only) and error review.
// Never move these to docs/media. No image is uploaded by this script.
const fs=require('node:fs');
const path=require('node:path');
const {createCanvas,loadImage}=require('@napi-rs/canvas');
const assert=require('node:assert/strict');
const dir=fs.realpathSync(process.argv[2]);
const root=path.relative(path.resolve(__dirname,'../..'),dir);
assert.ok(path.isAbsolute(root)||root.startsWith('..'+path.sep));
const blind=process.argv.includes('--blind');
const sheetName=blind?'originals':'review';
const start=Number(process.argv.find(a=>a.startsWith('--start='))?.split('=')[1]||1);
const rows=fs.readFileSync(path.join(dir,blind?'selected.jsonl':'results.jsonl'),'utf8')
  .trim().split('\n').map(s=>JSON.parse(s));
const draw=(ctx,img,x,y,w,h)=>{
  const k=Math.min(w/img.width,h/img.height),dw=k*img.width,dh=k*img.height;
  ctx.drawImage(img,x+(w-dw)/2,y+(h-dh)/2,dw,dh);
};
async function board(first,n){
  const cols=blind?4:2,cell=blind?320:650,step=blind?338:194;
  const canvas=createCanvas(cell*cols,Math.ceil(n/cols)*step);
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='#f5f4ed';ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.font='bold 14px "Segoe UI"';
  for(let i=0;i<n;i++){
    const row=rows[first+i],x=i%cols*cell,y=Math.floor(i/cols)*step;
    ctx.fillStyle=i%cols===0?'#153b36':'#224940';ctx.fillRect(x,y,cell,22);
    ctx.fillStyle='#fff';
    if(blind){
      assert.match(row.id,/^[a-f0-9]{16}$/);
      ctx.fillText('#'+(first+i+1),x+6,y+16);
      const img=await loadImage(path.join(dir,'originals',row.id+'.jpg'));
      // The 300 x 300 square starts at +10,+28 and preserves aspect ratio.
      draw(ctx,img,x+10,y+28,300,300);
      ctx.strokeStyle='rgba(200,220,217,.58)';
      ctx.lineWidth=1;
      for(let u=75;u<300;u+=75){
        ctx.beginPath();ctx.moveTo(x+10+u,y+28);ctx.lineTo(x+10+u,y+328);ctx.stroke();
        ctx.beginPath();ctx.moveTo(x+10,y+28+u);ctx.lineTo(x+310,y+28+u);ctx.stroke();
      }
      continue;
    }
    assert.ok(Number.isSafeInteger(row.id));
    const prob=a=>a==null?'-':a.toFixed(2);
    const label='#'+row.id+'  '+row.group+'   >  '+row.body+
      '    P(dog) '+prob(row.proposal?.probability)+'   peak '+prob(row.proposal?.score)+
      '    alpha '+prob(row.coverage?.center)+(row.subjects?.length>1?'     MULTIPLE':'');
    ctx.fillText(label,x+8,y+16);
    const folder=path.join(dir,String(row.id).padStart(3,'0'));
    for(const [k,f] of ['regions.png','segmented.png','companion.png'].entries()){
      if(!fs.existsSync(path.join(folder,f)))continue;
      const img=await loadImage(path.join(folder,f));
      draw(ctx,img,x+[4,222,438][k],y+23,212,169);
    }
  }
  const file=sheetName+'-'+String(Math.floor(first/12)+1).padStart(2,'0')+'.jpg';
  fs.writeFileSync(path.join(dir,file),canvas.toBuffer('image/jpeg',93));
  canvas.width=1;
  console.log(file);
}
(async()=>{
  const end=Number(process.argv.find(a=>a.startsWith('--end='))?.split('=')[1]||Math.ceil(rows.length/12));
  for(let i=12*(start-1);i<Math.min(rows.length,12*end);i+=12){
    const n=Math.min(12,rows.length-i);
    await board(i,n);global.gc?.();
  }
})().catch(e=>{console.error(e);process.exitCode=1;});
