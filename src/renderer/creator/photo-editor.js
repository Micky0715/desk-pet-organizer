'use strict';
window.mountPhotoEditor=function(root,refresh,toast,buddy){
 const $=id=>root.querySelector('#'+id),api=window.api;
 const {MaskHistory,stroke}=window.maskEditor;
 const canvas=$('photo'),before=$('photoBefore'),cover=$('photoOverlay'),view=$('comparison');
 const g=canvas.getContext('2d',{willReadFrequently:true}),o=cover.getContext('2d');
 const ctx=before.getContext('2d',{willReadFrequently:true});
 const abort=new AbortController();
 const opts={signal:abort.signal};
 let request=null,alive=true,serial=0,source=null,history=null,bytes=null,tool='crop',drag=null;
 let zoom=1,pan={x:0,y:0},mode='pair',caption='',label='';
 let paint,initialCut,frame=0;
 function onPhoto(){return alive&&['buddy','photo'].includes(root.dataset.mode);}
 function clearRequest(){
  if(request){const id=request;request=null;api.invoke('creator:cancel',{id}).catch(()=>{});}
 }
 function selectors(key,value){
  root.querySelectorAll('[data-'+key+']').forEach(el=>{
   if(el.tagName!=='BUTTON')return;
   el.classList.toggle('on',el.dataset[key]===value);
   el.setAttribute('aria-pressed',el.dataset[key]===value);
  });
 }
 function transform(){
  view.style.setProperty('--zoom',zoom);
  const c=canvas.getBoundingClientRect(),wrap=$('photoWrap').getBoundingClientRect();
  const maxX=Math.max(0,(c.width-wrap.width)/2),maxY=Math.max(0,(c.height-wrap.height)/2);
  pan.x=Math.max(-maxX,Math.min(maxX,pan.x));pan.y=Math.max(-maxY,Math.min(maxY,pan.y));
  view.style.setProperty('--moveX',pan.x+'px');view.style.setProperty('--moveY',pan.y+'px');
 }
 function resetView(){
  zoom=1;pan={x:0,y:0};$('pZoom').value=100;transform();
 }
 function selectView(next){
  mode=view.dataset.view=next;selectors('view',mode);
  $('slideCompare').hidden=mode!=='slider';$('photoToolbar').hidden=mode==='slider';
  resetView();
 }
 function selectTool(next){
  tool=next;selectors('ptool',tool);
  canvas.style.cursor=tool==='move'?'grab':'crosshair';
  const brush=['erase','restore'].includes(tool);
  $('paintTools').hidden=!brush;
  $('tolEdit').hidden=brush||!(tool==='magic'||$('photoMethod').value==='traditional');
 }
 root.querySelectorAll('[data-ptool]').forEach(b=>b.onclick=()=>{
  if(mode!=='edit')selectView('edit');
  selectTool(b.dataset.ptool);
 });
 root.querySelectorAll('button[data-view]').forEach(b=>b.onclick=()=>selectView(b.dataset.view));
 root.querySelectorAll('button[data-mat]').forEach(b=>b.onclick=()=>{
  view.dataset.mat=b.dataset.mat;selectors('mat',view.dataset.mat);
 });
 $('slideCompare').oninput=e=>view.style.setProperty('--compare',e.target.value+'%');
 $('pZoom').oninput=e=>{zoom=Number(e.target.value)/100;transform();};
 view.addEventListener('wheel',e=>{
  if(!history)return;
  e.preventDefault();zoom=Math.max(1,Math.min(4,zoom+(e.deltaY>0?-.2:.2)));
  $('pZoom').value=Math.round(zoom*100);transform();
 },{passive:false});
 $('pHome').onclick=resetView;
 function show(){
  $('photoProgress').hidden=!request;
  $('photoWelcome').hidden=!!history||!!request;
  const hero=root.dataset.mode==='buddy';
  $('photoArea').hidden=hero||!history||!!request;
  $('buddyArea').hidden=!hero||!history||!!request;
  if(!$('buddyArea').hidden)buddy.show();
  $('photoPrompt').textContent=hero?'推荐单只宠物、脸和耳朵清晰的照片':'保留完整身形，自动去掉背景';
  if(!$('photoArea').hidden)transform();
  if(!request){$('processingImage').width=1;$('processingImage').height=1;}
 }
 function overlay(){
  o.clearRect(0,0,canvas.width,canvas.height);
  const r=history?.crop;
  if(r){
   o.fillStyle='rgba(22,43,38,.48)';o.fillRect(0,0,canvas.width,canvas.height);
   o.clearRect(r.x,r.y,r.w,r.h);o.strokeStyle='white';o.lineWidth=3;o.setLineDash([9,5]);
   o.strokeRect(r.x+1,r.y+1,r.w-2,r.h-2);
  }
 }
 function render(){
  cancelAnimationFrame(frame);frame=0;
  if(!history)return;
  for(let i=0;i<history.alpha.length;i++)paint.data[i*4+3]=history.alpha[i];
  g.putImageData(paint,0,0);
  overlay();
  $('pRetry').textContent=history.crop?'框内重试':'重试';
  $('pRetry').title=history.crop?'仅重新识别裁剪框中的原图，可撤销':'重新识别整张照片。也可以先裁剪，再只识别框内的宠物';
  $('pUndo').disabled=!history.undo.length;
  $('pRedo').disabled=!history.redo.length;
 }
 function change(){render();refresh();}
 function undo(){if(history){history.back();change();}}
 function redo(){if(history){history.forward();change();}}
 $('pUndo').onclick=undo;$('pRedo').onclick=redo;
 function undoToOriginal(){
  if(history){
   history.push();history.alpha=history.original.slice();history.crop=null;
   $('photoMethod').value='original';caption='已恢复原图 · 可以手动擦除背景';
   $('photoInfo').textContent=caption;selectTool('crop');resetView();change();
  }
 }
 $('pReset').onclick=undoToOriginal;
 $('pInitial').onclick=()=>{
   if(!history||request)return;
   history.push();history.alpha=initialCut.slice();history.crop=null;
   $('photoInfo').textContent='已恢复第一次抠图，可继续细修';
   $('resultLabel').textContent='初次抠图';
   $('photoMethod').value='auto';selectTool('crop');resetView();change();
 };
 $('tryKitten').onclick=async()=>{
   try{
     const r=await api.invoke('creator:example');
     if(!onPhoto()||request)return;
     if(!r.ok)return toast(r.error||'无法打开示例照片');
     await processPhoto(new File([r.bytes],'kitten.jpg',{type:'image/jpeg'}));
   }catch{if(alive)toast('无法打开示例照片');}
 };
 function decoded(c,r){
  c.width=r.width;c.height=r.height;
  const context=c.getContext('2d'),img=context.createImageData(r.width,r.height);
  img.data.set(r.data);context.putImageData(img,0,0);
  return img;
 }
 const off=api.on('creator:decoded',r=>{
  if(!alive||r.id!==request)return;
  decoded($('processingImage'),r);
  $('progressTitle').textContent=$('photoMethod').value==='original'?'正在准备原图':'正在分离主体和背景';
  $('photoProgress').dataset.stage='segment';
 });
 async function selectionBytes({x,y,w,h}){
  const tile=document.createElement('canvas');
  tile.width=w;tile.height=h;
  tile.getContext('2d').drawImage(before,x,y,w,h,0,0,w,h);
  const blob=await new Promise(resolve=>tile.toBlob(resolve,'image/png'));
  tile.width=tile.height=1;
  return new Uint8Array(await blob.arrayBuffer());
 }
 async function processPhoto(file,method,alternate,region,draft){
  clearRequest();$('editorError').hidden=true;root.querySelector('.editor-note').hidden=false;drag=null;pending=null;$('retryPanel').hidden=true;
  if(file){
   if(!file.size||file.size>24*1024*1024||!(/\.(?:jpe?g|png)$/i.test(file.name)||!file.name&&/^image\/(png|jpeg)$/.test(file.type))){
    show();refresh();return toast('请选择 24 MB 以内的 JPG 或 PNG 照片');
   }
   method='auto';
  }
  if(!file&&!bytes&&!alternate)return;
  const id=request=Date.now()+'-'+(++serial)+'-'+Math.random().toString(36).slice(2);
  $('progressTitle').textContent='正在读取照片';
  $('photoProgress').dataset.stage='read';$('processingImage').width=1;
  $('photoMethod').value=method;
  show();refresh();
  try{
   const incoming=region?await selectionBytes(region):file?new Uint8Array(await file.arrayBuffer()):(alternate||bytes);
   if(!alive||id!==request)return;
   const result=await api.invoke('creator:segment',{bytes:incoming,id,mode:method,locate:!region&&incoming!==bytes,tolerance:+$('tolerance').value});
   if(!alive||request!==id)return;
   if(!result.ok){
    if(!result.cancelled){
      if(!region&&['timeout','exit','startup'].includes(result.code)){
       // Keep the newly chosen bytes for retry without silently changing the draft.
       pending=incoming;$('retryPanel').hidden=false;
      }
      toast(result.error||'无法读取照片');
    }
    return;
   }
   pending=null;$('retryPanel').hidden=true;
   const already=bytes===incoming&&!!history;
   if(region){
    if(result.width!==region.w||result.height!==region.h)throw Error('选区尺寸已变化');
    history.replaceRegion(canvas.width,result.alpha,region);
   }else if(!already){
    if(draft&&(draft.width!==result.width||draft.height!==result.height))throw Error('照片尺寸发生变化');
    bytes=incoming;
    source=decoded(before,result);
    paint=ctx.getImageData(0,0,before.width,before.height);
    const initial=new Uint8ClampedArray(result.width*result.height);
    for(let i=0;i<initial.length;i++)initial[i]=source.data[i*4+3];
    initialCut=Uint8ClampedArray.from(draft?.initial||result.alpha);
    history=new MaskHistory(initial,Uint8ClampedArray.from(draft?.full||initialCut));
    history.crop=draft?.settings?.crop||null;
    $('subjectX').value=Math.round(100*(draft?.settings?.offset?.x??.5));
    $('subjectY').value=Math.round(100*(draft?.settings?.offset?.y??1));
    buddy.load(before,initialCut,result.head,draft);
    canvas.width=cover.width=before.width;canvas.height=cover.height=before.height;
    view.style.setProperty('--aspect',before.width/before.height);
    selectView('pair');
   }else{
    history.push();history.alpha.set(result.alpha);
   }
   label=({u2netp:'智能抠图',transparent:'保留透明背景',traditional:'基础抠图',original:'原图'})[result.provider];
   if(draft){label='已保存的抠图';$('photoMethod').value='auto';}
   $('resultLabel').textContent=region?'框内 · '+label:label;
   canvas.dataset.provider=result.provider;
   canvas.dataset.processingMs=String(Math.round(result.ms));
   caption=result.warnings?.join(' · ')|| (region?'已重新识别框内原图。可撤销，裁剪框外的内容不会导出。':Math.min(result.width,result.height)<96?'图片很小，请仔细检查细节或换原始照片。':result.provider==='transparent'?'已保留透明通道。需要裁剪时，在右图拖出范围。':'请检查耳朵、尾巴和其他宠物。选错主体时可先裁剪，再点「框内重试」。');
   if(draft)caption='已恢复上次的细修。可随时切换到大头萌宠或恢复初次抠图。';
   $('photoInfo').textContent=caption;$('photoInfo').title=caption;
   $('photoInfo').classList.toggle('caution',!!result.warnings?.length||Math.min(result.width,result.height)<96);
   selectTool('crop');render();return true;
  }catch(e){if(alive&&request===id)toast('照片处理失败，请重新选择');}
  finally{if(alive&&id===request){request=null;show();refresh();}}
 }
 let pending=null;
 $('retryPlain').onclick=()=>processPhoto(null,'original',pending);
 $('retryBasic').onclick=()=>processPhoto(null,'traditional',pending);
 $('retrySmart').onclick=()=>processPhoto(null,'auto',pending);
 $('pRetry').onclick=()=>processPhoto(null,'auto',null,history?.crop&&{...history.crop});
 $('photoMethod').onchange=e=>e.target.value==='original'?undoToOriginal():processPhoto(null,e.target.value);
 $('tolerance').onchange=()=>{if($('photoMethod').value==='traditional'&&tool!=='magic')processPhoto(null,'traditional');};
 $('stopPhoto').onclick=()=>{clearRequest();show();refresh();toast('已取消处理');};
 $('photoFile').onchange=e=>{
  const file=e.target.files[0];e.target.value='';if(file)processPhoto(file);
 };
 root.addEventListener('dragover',e=>{
  if(!onPhoto())return;e.preventDefault();root.classList.add('over-photo');
 });
 root.addEventListener('dragleave',e=>{if(!root.contains(e.relatedTarget))root.classList.remove('over-photo');});
 root.addEventListener('drop',e=>{
  e.preventDefault();root.classList.remove('over-photo');
  if(!onPhoto())return;
  const file=e.dataTransfer.files?.[0];if(file)processPhoto(file);
 });
 document.addEventListener('paste',e=>{
  if(!onPhoto()||e.target?.tagName==='INPUT'&&e.target.type==='text')return;
  const file=[...e.clipboardData.items].find(x=>x.type.startsWith('image/'))?.getAsFile();
  if(file){e.preventDefault();processPhoto(file);}
 },opts);
 function at(e){
  const b=canvas.getBoundingClientRect();
  return {x:Math.max(0,Math.min(canvas.width-1,(e.clientX-b.x)*canvas.width/b.width)),
          y:Math.max(0,Math.min(canvas.height-1,(e.clientY-b.y)*canvas.height/b.height))};
 }
 function applyStroke(from,to){
  const size=Number($('pBrush').value)*canvas.width/canvas.getBoundingClientRect().width/2;
  stroke(history.alpha,history.original,canvas.width,canvas.height,from,to,size,+$('pSoft').value/100,drag.action==='restore');
  if(!frame)frame=requestAnimationFrame(render);
 }
 canvas.onpointerdown=e=>{
  if(!history||drag||request||e.button!==0||mode==='slider')return;
  canvas.focus({preventScroll:true});
  const p=at(e);
  const action=e.shiftKey?'move':tool;
  if(action!=='move')history.push();
  if(action==='magic'){
   const d=g.getImageData(0,0,canvas.width,canvas.height);
   window.cutout.removeAt(d,Math.round(p.x),Math.round(p.y),+$('tolerance').value);
   for(let i=0;i<history.alpha.length;i++)history.alpha[i]=d.data[4*i+3];
   change();return;
  }
  drag={action,p,origin:p,id:e.pointerId,sx:e.clientX-pan.x,sy:e.clientY-pan.y};
  canvas.setPointerCapture(e.pointerId);
  if(['erase','restore'].includes(action))applyStroke(p,p);
 };
 function move(e){
  if(drag?.id!==e.pointerId)return;
  if(drag.action==='move'){pan={x:e.clientX-drag.sx,y:e.clientY-drag.sy};transform();return;}
  const p=at(e);
  if(drag.action==='crop'){
   const a=drag.origin;
   history.crop={x:Math.floor(Math.min(a.x,p.x)),y:Math.floor(Math.min(a.y,p.y)),w:Math.round(Math.abs(a.x-p.x)),h:Math.round(Math.abs(a.y-p.y))};
   overlay();
  }else applyStroke(drag.p,p);
  drag.p=p;
 }
 canvas.onpointermove=e=>{
  const samples=['erase','restore'].includes(drag?.action)&&e.getCoalescedEvents?.();
  if(samples?.length)for(const event of samples)move(event);
  else move(e);
 };
 canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=e=>{
  if(drag?.id!==e.pointerId)return;
  if(e.type==='pointerup')move(e);
  if(drag.action==='crop'&&history.crop&&(history.crop.w<10||history.crop.h<10))history.crop=null;
  drag=null;change();
 };
 function exportPhoto(size,offset){
  if(!history||request)return null;
  const b=window.cutout.opaqueBounds(canvas,history.crop);
  if(!b)return null;
  const out=document.createElement('canvas');out.width=out.height=400;
  const ctx=out.getContext('2d');ctx.imageSmoothingQuality='high';
  const scale=(396*size/100)/Math.max(b.w,b.h);
  const w=b.w*scale,h=b.h*scale;
  ctx.drawImage(canvas,b.x,b.y,b.w,b.h,2+(396-w)*offset.x,2+(396-h)*offset.y,w,h);
  return out.toDataURL('image/png');
 }
 selectTool('crop');selectors('mat','grid');show();
 return {
  undo,redo,exportPhoto,show,
  loadProject:draft=>processPhoto(null,'original',draft.bytes,null,draft),
  project(){
    if(!history||request)return null;
    return {bytes,width:canvas.width,height:canvas.height,initial:initialCut,full:history.alpha,
      head:buddy.alpha,settings:{...buddy.settings,crop:history.crop,
        offset:{x:+$('subjectX').value/100,y:+$('subjectY').value/100}}};
  },
  get ready(){return !!history;},get busy(){return !!request;},get version(){return serial;},
  leave(){clearRequest();show();api.invoke('creator:release').catch(()=>{});},
  dispose(){
   alive=false;abort.abort();off();clearRequest();cancelAnimationFrame(frame);
   api.invoke('creator:release').catch(()=>{});
   bytes=history=source=paint=pending=initialCut=null;buddy.dispose();
  }
 };
};
