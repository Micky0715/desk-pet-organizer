'use strict';

// The crop and the landmarks share a single coordinate system: pixels in
// the upright, decoded photograph. Changing the crop never resamples a mask.
window.mountBuddyEditor=function(root,refresh,toast){
  const $=id=>root.querySelector('#'+id);
  const host=$('buddyArea'),H=window.TidyHead;
  host.innerHTML=`
    <div class="head-line head-tools">
      <button class="choosePhoto">换照片</button>
      <div class="seg" role="group" aria-label="头像工具">
        <button data-htool="frame">框选</button><button data-htool="erase">擦除</button><button data-htool="restore">补回</button><button data-htool="eyes">标眼睛</button>
      </div>
      <div class="spacer"></div>
      <button id="headUndo" title="撤销 (Ctrl+Z)" aria-label="撤销" disabled><svg viewBox="0 0 24 24"><path d="M9 5 3 11l6 6M4 11h10q7 0 7 8"/></svg></button>
      <button id="headRedo" title="重做 (Ctrl+Y)" aria-label="重做" disabled><svg viewBox="0 0 24 24"><path d="m15 5 6 6-6 6m5-6H10q-7 0-7 8"/></svg></button>
      <button id="autoFrame" title="恢复最初的取景和抠图，可撤销">还原</button>
    </div>
    <div id="headStage" class="checker">
      <canvas id="headCanvas" tabindex="0" aria-label="头像选区，拖动边角可调整大小"></canvas>
      <div id="headTag" role="status"></div><span id="headCursor" hidden></span>
    </div>
    <div class="head-line" id="headGeometry">
      <label class="size">缩放<input id="headZoom" type="range" min="50" max="230" step="1" value="100"></label>
      <label class="size">旋转<input id="headRotation" type="range" min="-45" max="45" step="1" value="0"><output id="angleLabel">0°</output></label>
      <button id="newFrame" title="也可以按住 Shift 拖动，重新框出整个头部">重新框选</button>
    </div>
    <div class="head-line" id="headBrushTools" hidden>
      <label class="size">笔宽<input id="headBrush" type="range" min="3" max="100" value="20"></label>
      <span id="brushTip"></span>
      <button id="repairBrush" title="从原片补回框内缺失的脸部，可撤销" hidden>补回脸部</button>
    </div>
    <div class="head-line" id="eyeTools" hidden>
      <label><input type="checkbox" id="expressions" disabled>表情叠层</label>
      <span id="eyeTip" role="status"></span><div class="spacer"></div>
      <button id="clearEyes">重标</button>
    </div>
    <div class="head-line head-options">
      <label>身体<select id="bodyType"><option value="cat">猫咪</option><option value="dog">狗狗</option><option value="other">通用萌宠</option></select></label>
      <label>毛色<input type="color" id="bodyTone" title="选择身体颜色" value="#d8ad7f"></label>
      <button id="autoTone" title="自动匹配头像毛色" aria-pressed="true">自动</button>
      <div class="spacer"></div>
      <label>头身比<select id="headRatio"><option value="65">65 ∶ 35</option><option value="70" selected>70 ∶ 30</option><option value="75">75 ∶ 25</option></select></label>
    </div>
    <div class="head-line head-options">
      <span>配饰</span>
      <div class="seg" role="group" aria-label="颈部配饰">
        <button data-neck="none">无</button><button data-neck="scarf">围巾</button><button data-neck="bow">蝴蝶结</button><button data-neck="collar">项圈</button>
      </div>
      <div class="spacer"></div>
      <label><input id="backpack" type="checkbox">小背包</label>
    </div>`;
  const c=$('headCanvas'),g=c.getContext('2d');
  const work=document.createElement('canvas'),ctx=work.getContext('2d',{willReadFrequently:true});
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  const undo=[],redo=[];
  let original,mask,initial,paint,src,draft,auto,zoomBase,rendered,imageUrl;
  let tool='frame',view,drag=null,redraw=0,range=null,placing=false,mapped=null,detected=false;
  let review=null,accepted=false,proposalHint=null;
  const needsReview=()=>!!review?.missing&&!accepted;
  const buttons=(key,val)=>host.querySelectorAll('[data-'+key+']').forEach(b=>{
    const on=b.dataset[key]===val;
    b.classList.toggle('on',on);b.setAttribute('aria-pressed',on);
  });
  function sync(){
    const d=draft;
    if(!d)return;
    c.dataset.viewTool=tool;buttons('htool',tool);buttons('neck',d.neck);
    $('bodyType').value=d.body;$('headRatio').value=d.ratio;$('backpack').checked=d.pack;
    $('bodyTone').value=d.tone||rendered?.tone||'#d8ad7f';
    $('autoTone').setAttribute('aria-pressed',!d.tone);
    $('headRotation').value=d.rotation;$('angleLabel').value=d.rotation+'°';
    $('headUndo').disabled=!undo.length;$('headRedo').disabled=!redo.length;
    $('headGeometry').hidden=tool!=='frame';
    $('headBrushTools').hidden=!['erase','restore'].includes(tool);
    if($('headBrushTools').hidden)$('headCursor').hidden=true;
    $('repairBrush').hidden=tool!=='restore';
    $('brushTip').textContent=tool==='restore'?'沿原图补回毛发':'在头像上擦除多余部分';
    $('eyeTools').hidden=tool!=='eyes';
    $('expressions').disabled=!mapped;$('expressions').checked=!!mapped&&d.expressions;
    $('clearEyes').disabled=!d.eyes?.length;
    $('eyeTip').textContent=mapped?(d.expressions?'眨眼、困倦、害羞':'仅保留原来的眼睛'):
      d.eyes?.length===2?'眼位不合适，请重新标记':d.eyes?.length?'再点另一只眼睛':'依次点两只眼睛的中心';
    $('headTag').textContent=tool==='frame'?(placing?'拖出一个新选框':detected?'拖动选框或四角微调':'请框住耳朵和下巴'):
      tool==='eyes'?'可选 · 不改原片':tool==='erase'?'擦除':'补回';
    const needsCheck=tool==='frame'&&!placing&&proposalHint&&
      ['x','y','w','h'].every(k=>d.box[k]===auto[k]);
    $('headTag').classList.toggle('check',!!needsCheck||!!review?.partial);
    if(needsCheck)$('headTag').textContent=proposalHint==='check-subject'?
      '选框可能偏了，请只框一只宠物':'没看清头部，请检查选框';
    if(tool==='frame'&&!placing&&review?.partial)$('headTag').textContent='检查脸部 · 可点「补回」';
    c.style.cursor=tool==='frame'&&!placing?'move':'crosshair';
  }
  function updateMask(){
    for(let i=0;i<mask.length;i++)paint.data[4*i+3]=mask[i];
    ctx.putImageData(paint,0,0);
  }
  function snapshot(){return {d:structuredClone(draft),mask};}
  function push(copyMask=false){
    undo.push(snapshot());
    if(undo.length>18)undo.shift();
    redo.length=0;
    if(copyMask)mask=mask.slice();
  }
  function swap(from,to){
    if(!draft||!from.length||drag)return;
    range=null;placing=false;
    to.push(snapshot());
    const a=from.pop();
    draft=a.d;mask=a.mask;updateMask();resetZoom();update();
  }
  function resetZoom(){zoomBase={...draft.box};$('headZoom').value=100;}
  function fit(){
    if(!draft)return;
    const b=draft.box;
    const margin=Math.round(.04*Math.max(b.w,b.h)),x=Math.max(0,b.x-margin),y=Math.max(0,b.y-margin);
    view=tool==='frame'?{x:0,y:0,w:work.width,h:work.height}:
      {x,y,w:Math.min(work.width,b.x+b.w+margin)-x,h:Math.min(work.height,b.y+b.h+margin)-y};
    // Use at least 500 pixels along the long edge for precise handles on small photos.
    const k=Math.max(1,500/Math.max(view.w,view.h));
    const w=Math.round(k*view.w),h=Math.round(k*view.h);
    if(c.width!==w||c.height!==h){
      c.width=w;c.height=h;c.style.setProperty('--head-aspect',w/h);
    }
  }
  function unit(){return view.w/Math.max(1,c.getBoundingClientRect().width||view.w);}
  function draw(){
    if(!draft)return;
    fit();
    const u=unit(),b=draft.box;
    g.setTransform(c.width/view.w,0,0,c.height/view.h,-view.x*c.width/view.w,-view.y*c.height/view.h);
    g.clearRect(view.x,view.y,view.w,view.h);
    g.save();
    if(tool==='frame'){
      g.drawImage(src,0,0);
      g.fillStyle='rgba(10,30,31,.51)';g.fillRect(0,0,work.width,work.height);
    }else{
      g.globalAlpha=tool==='restore'?.44:.13;g.drawImage(src,0,0);g.globalAlpha=1;
    }
    g.translate(b.x,b.y);
    H.maskPath(g,b.w,b.h,draft.body);
    g.clip();g.drawImage(work,-b.x,-b.y);
    g.restore();
    if(tool==='frame'){
      g.strokeStyle='#04382e9e';g.lineWidth=3*u;g.strokeRect(b.x,b.y,b.w,b.h);
      g.strokeStyle='#fffff7';g.lineWidth=1.4*u;g.strokeRect(b.x,b.y,b.w,b.h);
      for(const x of [b.x,b.x+b.w])for(const y of [b.y,b.y+b.h]){
        g.beginPath();g.arc(x,y,4.2*u,0,2*Math.PI);g.fillStyle='#fff';g.fill();
        g.strokeStyle='#117e66';g.stroke();
      }
    }else if(tool==='eyes'){
      for(const p of draft.eyes||[]){
        g.beginPath();g.arc(p.x,p.y,u*6.5,0,Math.PI*2);
        g.lineWidth=3*u;g.strokeStyle='#135343';g.stroke();
        g.lineWidth=1.3*u;g.strokeStyle='#fff';g.stroke();
        g.fillStyle='#fff';g.beginPath();g.arc(p.x,p.y,1.5*u,0,2*Math.PI);g.fill();
      }
    }
  }
  function update(shape=true,notify=true){
    cancelAnimationFrame(redraw);redraw=0;
    if(!draft)return;
    if(shape){
      review=window.TidyFace.review(original,mask,work.width,work.height,draft.box);
      if(!review.missing)accepted=false;
      rendered=H.render(work,draft.box,draft.rotation,undefined,draft.body);
      imageUrl=null;
    }
    mapped=H.mapEyes(rendered,draft.eyes);
    sync();draw();
    if(notify)refresh();
  }
  function mark(){
    if(!redraw)redraw=requestAnimationFrame(()=>{
      redraw=0;
      if(!draft)return;
      if(drag?.brush)updateMask();
      update();
    });
  }
  function at(e){
    const b=c.getBoundingClientRect();
    return {x:clamp(view.x+(e.clientX-b.x)*view.w/b.width,0,work.width-.001),
      y:clamp(view.y+(e.clientY-b.y)*view.h/b.height,0,work.height-.001)};
  }
  function corner(p,b){
    const tol=Math.min(12*unit(),Math.min(b.w,b.h)*.45);
    const opposite=(a,l,w)=>Math.abs(a-l)<=tol?l+w:Math.abs(a-l-w)<=tol?l:null;
    const x=opposite(p.x,b.x,b.w),y=opposite(p.y,b.y,b.h);
    return x!==null&&y!==null?{x,y}:null;
  }
  function inside(p,b){return p.x>=b.x&&p.y>=b.y&&p.x<=b.x+b.w&&p.y<=b.y+b.h;}
  function stroke(p){
    window.maskEditor.stroke(mask,original,work.width,work.height,drag.prev,p,
      +$('headBrush').value*unit()/2,.48,tool==='restore');
    drag.prev=p;
  }
  c.onpointerdown=e=>{
    if(!draft||drag||e.button!==0)return;
    const p=at(e),b=draft.box;
    c.focus({preventScroll:true});
    if(tool==='eyes'){
      if(!inside(p,b))return toast('请点在头像内的眼睛上');
      push();
      draft.eyes=draft.eyes?.length===1?[draft.eyes[0],p]:[p];
      // Marking landmarks does not opt the pet into facial changes.
      draft.expressions=false;
      update(false);return;
    }
    const brush=tool!=='frame';
    const a=placing||e.shiftKey?null:corner(p,b);
    const moving=!a&&!placing&&!e.shiftKey&&inside(p,b);
    push(brush);
    drag={id:e.pointerId,prev:p,p:a||p,b:{...b},moving,brush};
    c.setPointerCapture(e.pointerId);
    if(brush){stroke(p);mark();}
  };
  function move(e){
    if(!draft)return;
    const p=at(e);
    if(!drag){
      if(tool==='frame'&&!placing){
        const a=corner(p,draft.box);
        c.style.cursor=a?(p.x-a.x)*(p.y-a.y)>0?'nwse-resize':'nesw-resize':
          inside(p,draft.box)&&!e.shiftKey?'move':'crosshair';
      }
      return;
    }
    if(e.pointerId!==drag.id)return;
    const {b,p:start}=drag;
    if(drag.brush)stroke(p);
    else{
      const w=Math.abs(p.x-start.x),h=Math.abs(p.y-start.y);
      if(!drag.moving&&Math.min(w,h)<Math.min(8,work.width,work.height))return;
      draft.box=H.clampBox(drag.moving?{...b,x:b.x+p.x-start.x,y:b.y+p.y-start.y}:
        {x:Math.min(start.x,p.x),y:Math.min(start.y,p.y),w,h},work.width,work.height);
      resetZoom();
    }
    mark();
  }
  c.onpointermove=e=>{
    const samples=drag?.brush&&e.getCoalescedEvents?.();
    if(samples?.length)for(const event of samples)move(event);
    else move(e);
    if($('headBrushTools').hidden)return;
    const b=$('headStage').getBoundingClientRect(),cursor=$('headCursor');
    cursor.hidden=false;
    cursor.style.width=cursor.style.height=$('headBrush').value+'px';
    cursor.style.left=(e.clientX-b.x)+'px';cursor.style.top=(e.clientY-b.y)+'px';
  };
  c.onpointerleave=()=>{$('headCursor').hidden=true;};
  c.onpointerup=c.onpointercancel=c.onlostpointercapture=e=>{
    if(drag?.id!==e.pointerId)return;
    if(e.type==='pointerup')move(e);
    if(drag.brush)updateMask();
    drag=null;placing=false;update();
  };
  function select(t){
    if(!draft||drag)return;
    placing=false;tool=t;sync();draw();
  }
  host.querySelectorAll('[data-htool]').forEach(b=>b.onclick=()=>select(b.dataset.htool));
  host.querySelectorAll('[data-neck]').forEach(b=>b.onclick=()=>{
    if(b.dataset.neck===draft.neck)return;
    push();draft.neck=b.dataset.neck;update(false);
  });
  $('newFrame').onclick=()=>{placing=!placing;sync();};
  $('headUndo').onclick=()=>swap(undo,redo);
  $('headRedo').onclick=()=>swap(redo,undo);
  $('showCut').onclick=()=>{
    if(!rendered||!draft||drag)return;
    accepted=true;update(false);
  };
  $('repairFace').onclick=$('repairBrush').onclick=()=>{
    if(!draft||drag)return;
    const next=window.TidyFace.restore(original,mask,work.width,work.height,draft.box);
    if(!next)return toast('没有找到可补回的孔洞，请用画笔局部补回');
    push();mask=next;accepted=false;updateMask();update();
  };
  $('autoFrame').onclick=()=>{
    accepted=false;
    push();mask=initial;updateMask();draft.box={...auto};draft.rotation=0;
    draft.eyes=null;draft.expressions=false;resetZoom();tool='frame';placing=false;update();
  };
  $('clearEyes').onclick=()=>{push();draft.eyes=null;draft.expressions=false;update(false);};
  $('autoTone').onclick=()=>{if(draft.tone){push();draft.tone=null;update(false);}};
  for(const [id,fn] of [
    ['headZoom',v=>{draft.box=H.zoom(zoomBase,+v/100,work.width,work.height);}],
    ['headRotation',v=>{draft.rotation=+v;}],['bodyTone',v=>{draft.tone=v;}]
  ]){
    $(id).oninput=e=>{
      if(range!==id)push();
      range=id;fn(e.target.value);update(id!=='bodyTone');
    };
    $(id).onchange=$(id).onblur=()=>{range=null;};
  }
  for(const [id,key] of [['bodyType','body'],['headRatio','ratio'],['backpack','pack'],['expressions','expressions']]){
    $(id).onchange=e=>{
      push();
      draft[key]=e.target.type==='checkbox'?e.target.checked:key==='ratio'?+e.target.value:e.target.value;
      update(key==='body');
    };
  }
  function load(source,initialCut,guess,project){
    const settings=project?.settings;
    accepted=false;
    cancelAnimationFrame(redraw);redraw=0;drag=range=null;placing=false;
    src=source;work.width=src.width;work.height=src.height;
    initial=initialCut;
    original=new Uint8ClampedArray(initial.length);
    paint=src.getContext('2d').getImageData(0,0,src.width,src.height);
    for(let i=0;i<original.length;i++)original[i]=paint.data[i*4+3];
    mask=initial;updateMask();
    auto=H.propose(guess,window.cutout.opaqueBounds(work),src.width,src.height,initial);
    detected=!!guess?.box||!!settings?.box;
    proposalHint=settings?null:guess?.hint;
    draft={body:guess?.body||'other',neck:'scarf',ratio:70,pack:false,tone:null,
      eyes:null,expressions:false,rotation:0,...settings,box:{...(settings?.box||auto)}};
    if(project){mask=Uint8ClampedArray.from(project.head);updateMask();}
    tool='frame';undo.length=redo.length=0;resetZoom();update(true,false);
  }
  const observer=new ResizeObserver(()=>{if(!host.hidden)draw();});
  observer.observe($('headStage'));
  return {
    load,show(){if(draft)draw();},undo:$('headUndo').onclick,redo:$('headRedo').onclick,
    get needsReview(){return needsReview();},
    get canPreview(){return !!rendered;},
    exportDataUrl(){
      if(!rendered||needsReview())return null;
      return imageUrl??=H.outline(rendered.canvas).toDataURL('image/png');
    },
    get settings(){return draft;},
    get alpha(){return mask;},
    get style(){
      if(!rendered)return null;
      const {body,tone,neck,ratio,pack,expressions}=draft;
      return {body,neck,ratio,pack,tone:tone||rendered.tone,bounds:rendered.bounds,eyes:expressions?mapped:null};
    },
    dispose(){
      cancelAnimationFrame(redraw);observer.disconnect();
      original=mask=initial=paint=src=draft=rendered=imageUrl=null;
      undo.length=redo.length=0;c.width=work.width=1;
    }
  };
};
