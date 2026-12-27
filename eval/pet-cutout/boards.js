'use strict';
const {createCanvas,loadImage}=require('@napi-rs/canvas');
const {fit,checker,desk}=require('./visualize');
const {rows,dir,summary,sha}=require('./run-eval');
const fs=require('node:fs'),path=require('node:path');
const docs=dir('../../docs/v0.7.0');
const selection=[39,2,48,72,16,51,24,33,38,7,21,43];
const examples={39:'kitten',2:'collie',16:'rufus',51:'muddy',72:'running',48:'black-cat'};
const pad=n=>String(n).padStart(2,'0');
const format=n=>n===null?'—':n.toFixed(3);
const byCase=id=>rows.find(x=>x.case===id);
async function build(){
 const a=require('./reports/baseline.json'),b=require('./reports/u2netp.json');
 if(a.checksum!==b.checksum||a.measured.length!==82||b.measured.length!==82)throw Error('incomplete comparison');
 const report=['# 真实照片抠图 • 同一清单的配对评测','',
 '对照使用 [原版实现](cutout-baseline.md) 与 [轻量模型](model-selection.md)。[输入清单](../../eval/pet-cutout/manifest.jsonl) 固定了图像和标注摘要。测试与开发集分别统计，不把额外实拍或合成病例计入成绩。照片见 [署名条目](photo-credits.md)，阈值及边界口径见 [协议](vision-evaluation.md)。',
 '','|样本与算法|N|IoU|Dice|精确率|召回率|边界 F1|缺失|残留|达标数|P50 / P95 ms|','|---|---|---|---|---|---|---|---|---|---|---|'];
 function line(label,r){
  report.push('|'+[label,r.n,...['iou','dice','precision','recall','boundaryF1','missing','residue'].map(k=>format(r[k].mean)),r.proxyUsable,r.ms.p50.toFixed(1)+' / '+r.ms.p95.toFixed(1)].join('|')+'|');
 }
 for(const set of ['test','development'])for(const run of [a,b])line(set+' '+run.provider,run.subsets[set]);
 for(const [tag,check] of Object.entries({cat:r=>r.subject==='cat',dog:r=>r.subject==='dog',easy:r=>r.difficulty==='easy',mid:r=>r.difficulty==='mid',hard:r=>r.difficulty==='hard',multiple:r=>r.masks.length>1,'similar colors':r=>r.tags.includes('similar colors'),'low light':r=>r.tags.includes('low light'),'long hair':r=>r.tags.includes('long hair'),'cut off':r=>r.tags.includes('cut off')})){
  for(const run of [a,b]){
   const group=run.measured.filter(r=>r.split==='test'&&check(byCase(r.case)));
   if(group.length)line(tag+' '+run.provider,summary(group));
  }
 }
 report.push('','宏平均逐图计算。难度与场景为看过原图后、执行算法前的标签，场景可以重叠。达标为 IoU ≥ 0.80 且边界 F1 ≥ 0.55。这个自动阈值只能提示复核优先级，不能代替真人的可用率、修正率或对发丝的判断。没有招募用户打分。','',
 '轻量模型文件 4,574,861 字节，模型与会话初始化 '+b.coldMs.toFixed(1)+' ms。评测进程峰值 RSS 为 '+b.peakRssMiB.toFixed(1)+' MiB，含解码、真值掩码及对比图绘制。旧版为 '+a.peakRssMiB.toFixed(1)+' MiB。单次延迟含预处理、推理和后处理，不含写盘。会话冷启动、热处理及进程数据另见性能报告。','',
 '每例记录含尺寸、来源 ID、文件、用时、CPU 毫秒、RSS、诊断和输出位置。查看 [旧结果](baseline.json)、[新结果](u2netp.json)、[局限](cutout-bad-cases.md)。测试从同一长边上限 720 的 Canvas 开始，应用编辑器使用上限 1024，因此桌宠显示和基线图之间可能有像素差异。','');
 const credits=['# Photo credits • 真实照片署名','',
 'Images for this release come from [Open Images validation](https://storage.googleapis.com/openimages/web/download_v7.html). Each photographer’s Flickr page and the per-image license field agreed on [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/) at acquisition. Authors retain their rights. No endorsement is implied. Images shown in the comparison and marketing assets were resized, segmented locally and composited into the interface or a simulated desktop. No manual retouching was used for automatic comparisons.','',
 'The [full evaluation manifest](../../eval/pet-cutout/manifest.jsonl) lists the source, attribution, license and hashes for all 82 photographs. Instance masks are credited to Google Open Images under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Raw evaluation caches are excluded. [Eight additional cases](../../eval/pet-cutout/supplement.json) are for local testing only, with individual license and attribution information.','',
 '|Case|Photograph|Creator|File or use|','|---|---|---|---|'];
 for(const [i,id] of selection.entries()){
  const row=byCase(id);
  const name=examples[id];
  const relative=id===39?'assets/examples/kitten.jpg':name?'eval/pet-cutout/examples/'+name+'.jpg':null;
  if(relative){
    const p=dir('../../'+relative);
    fs.mkdirSync(path.dirname(p),{recursive:true});
    const image=fs.readFileSync(dir(row.file));
    if(sha(image)!==row.sha256||image.includes('Exif')||image.includes('xmpmeta'))throw Error('check image metadata');
    fs.writeFileSync(p,image);
  }
  credits.push('|'+[id,'['+row.title.replace(/[|\[\]]/g,' ')+']('+row.source+')',row.author,relative||'Comparison only'].join('|')+'|');
 }
 for(let page=0;page<3;page++){
  const canvas=createCanvas(1080,1056),c=canvas.getContext('2d');
  c.fillStyle='#f9f7f1';c.fillRect(0,0,1080,1056);c.fillStyle='#193d39';c.font='bold 24px Arial';
  c.fillText('TidyPet    /    Real photos                                     '+['Everyday portraits','Light, texture & fur','Difficult cases'][page],23,38);
  for(let j=0;j<4;j++){
   const index=page*4+j,id=selection[index],row=byCase(id),y=66+j*242;
   const one=a.measured.find(x=>x.case===id),two=b.measured.find(x=>x.case===id);
   const pics=await Promise.all([row.file,one.output,two.output].map(n=>loadImage(fs.readFileSync(dir(n)))));
   const labels=['#'+pad(id)+'  '+row.subject,'Basic   '+format(one.iou),'U²-NetP   '+format(two.iou),'Desktop preview'];
   for(let k=0;k<4;k++){
    const x=23+k*261;
    if(k===3)desk(c,x,y,250,201);
    else checker(c,x,y,250,201,10);
    if(k===3){
     const cv=createCanvas(two.w,two.h),ctx=cv.getContext('2d');ctx.drawImage(pics[2],0,0);
     const v=ctx.getImageData(0,0,cv.width,cv.height).data;
     let l=two.w,t=two.h,r=0,d=0;
     for(let p=0;p<v.length/4;p++)if(v[p*4+3]>16){const px=p%two.w,py=Math.floor(p/two.w);
      l=Math.min(l,px);t=Math.min(t,py);r=Math.max(r,px);d=Math.max(d,py);}
     if(r>=l)fit(c,pics[2],x+59,y+46,132,132,{x:l,y:t,w:r-l+1,h:d-t+1});
    }else fit(c,pics[k],x,y,250,201);
    c.fillStyle=k===2?'#007254':'#2c4c44';c.font='bold 16px Arial';c.fillText(labels[k],x,y+224);
   }
  }
  c.fillStyle='#465c57';c.font='14px Arial';c.fillText('Paired foreground IoU   /   Simulated desktop   /   CC BY 2.0 photographs, see photo-credits.md',23,1040);
  fs.writeFileSync(path.join(docs,'paired-'+(page+1)+'.jpg'),canvas.toBuffer('image/jpeg',92));
  report.push('![授权实拍照片、传统方法、新模型和实际尺寸预览 '+(page+1)+'](paired-'+(page+1)+'.jpg)','');
 }
 fs.writeFileSync(path.join(docs,'photo-credits.md'),credits.join('\n')+'\n');
 fs.writeFileSync(path.join(docs,'cutout-benchmark.md'),report.join('\n')+'\n');
 for(const file of ['u2netp.json','extra.json'])fs.copyFileSync(dir('reports/'+file),path.join(docs,file));
 console.log('Verified paired metrics, 12 paired photos, 6 offline examples');
}
build().catch(e=>{console.error(e);process.exitCode=1;});
