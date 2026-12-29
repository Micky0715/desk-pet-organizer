'use strict';

// The welcome screen and the main panel use the same editor. All
// listeners belong to this mount, so closing it releases drafts and undo data.
window.mountCreator = function mountCreator(root, { close, applied } = {}) {
const { esc } = window.ui;
const api = window.api;
const embedded = !!close;
const $ = (id) => root.querySelector('#' + id);
root.dataset.mode = embedded ? 'builtin' : 'buddy';
root.innerHTML = `
  <div class="editor-header">
    <h2 id="editorTitle">${embedded ? '更换形象' : '创建你的桌宠'}</h2>
    ${embedded ? '<button id="closeEditor" class="ghost" aria-label="关闭形象编辑器" title="关闭 (Esc)"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M6 18 18 6"/></svg></button>' : ''}
  </div>
  <div class="editor-body">
    <div class="work">
      <div class="tabs" role="group" aria-label="形象来源">
        <button data-mode="buddy"><svg viewBox="0 0 24 24"><path d="M4 10 5 3l5 3a11 11 0 0 1 4 0l5-3 1 7C25 24-1 24 4 10Z"/><path d="M8 12v1m8-1v1m-5 2q1 1 2 0"/></svg>大头萌宠</button>
        <button data-mode="photo"><svg viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8" cy="8" r="1.5"/><path d="m3 17 5-5 4 4 4-6 5 7"/></svg>全身贴纸</button>
        <button data-mode="draw"><svg viewBox="0 0 24 24"><path d="m4 15 12-12a2 2 0 0 1 3 0l2 2a2 2 0 0 1 0 3L9 20l-6 1 1-6ZM14 5l5 5"/></svg>画一只</button>
        <button data-mode="builtin"><svg viewBox="0 0 24 24"><rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/></svg>形象库</button>
      </div>
      <div class="pane" data-pane="builtin" hidden>
        <div class="library-shelf">
          <div id="petChoices" class="builtin-grid" role="group" aria-label="已保存的形象"></div>
          <div class="companion-log" id="companionLog" hidden></div>
        </div>
        <div class="library-buttons">
          <button id="restoreDefault" class="ghost">选回团子猫</button>
          <button id="editPhoto" hidden>继续编辑照片</button>
          <button id="editDrawing" hidden>继续画</button>
          <button id="removePet" class="ghost" hidden>删除这个形象</button>
          <div id="removeAsk" hidden>删除形象及专用草稿？源文件保留。 <button id="confirmRemove">删除</button> <button id="cancelRemove">取消</button></div>
        </div>
      </div>
      <div class="pane" data-pane="draw" hidden>
        <div class="toolbar">
          <div class="tool-row draw-tools">
            <div class="seg" role="group" aria-label="绘画工具">
              <button data-tool="brush" title="画笔 (B)" aria-keyshortcuts="B"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 14 19 4q2-2 2 1l-7 11m-4-2c-5-1-3 5-7 6q8 3 11-4Z"/></svg>画笔</button>
              <button data-tool="fill" title="填充相连的同色区域 (G)" aria-keyshortcuts="G"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12 11 4l8 8-8 8q-1 1-2 0l-6-6q-1-1 0-2ZM5 2l7 7M3 13h15"/><path d="M20 15q4 5 0 6-4-1 0-6Z" fill="currentColor" stroke="none"/></svg>填充</button>
              <button data-tool="eraser" title="橡皮 (E)" aria-keyshortcuts="E"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m4 12 9-9q1-1 2 0l6 6q1 1 0 2l-9 9H8l-5-5q-1-1 1-3ZM8 9l8 8M12 20h9"/></svg>橡皮</button>
            </div>
            <div class="spacer"></div>
            <button id="undo" class="ghost" title="撤销 (Ctrl+Z)" aria-label="撤销" disabled><svg viewBox="0 0 24 24"><path d="M9 5 3 11l6 6M4 11h10q7 0 7 8"/></svg></button>
            <button id="redo" class="ghost" title="重做 (Ctrl+Y)" aria-label="重做" disabled><svg viewBox="0 0 24 24"><path d="m15 5 6 6-6 6m5-6H10q-7 0-7 8"/></svg></button>
            <button id="clear" class="ghost" disabled>清空</button>
          </div>
          <div class="tool-row colors">
            <div class="swatches" id="swatches"></div>
            <input type="color" id="color" value="#2f2622" title="自定义颜色" aria-label="自定义颜色">
            <div class="spacer"></div>
            <label class="size" id="brushControl">粗细<input type="range" id="brushSize" min="2" max="48" value="10"><span id="brushSizeVal">10</span></label>
            <span id="fillHint" hidden>点击区域填色</span>
          </div>
        </div>
        <div class="canvas-area"><div class="checker draw-wrap"><canvas id="draw" width="480" height="480" tabindex="0" aria-label="透明画布"></canvas></div></div>
      </div>
      <div class="pane" data-pane="photo" hidden>
        <input type="file" id="photoFile" hidden accept=".jpg,.jpeg,.png,image/jpeg,image/png">
        <div class="photo-welcome" id="photoWelcome">
          <button class="choosePhoto" id="photoEmpty">
            <span class="sample-strip" aria-hidden="true">
              <img src="../../../assets/examples/kitten.jpg" alt="">
              <svg viewBox="0 0 58 28"><path d="M3 18Q25-2 53 15m-12-1 13 2-5-11"/></svg>
              <img src="../../../assets/examples/kitten-cutout.png" alt="">
            </span>
            <b>选一张你家毛孩子的照片</b>
            <span id="photoPrompt"></span>
            <strong>选择照片</strong>
            <span>也可以拖到这里或按 Ctrl + V 粘贴</span>
            <small>JPG、PNG 或透明 PNG · 最大 24 MB</small>
          </button>
          <button id="tryKitten"><img src="../../../assets/examples/kitten.jpg" alt="">先用小橘猫试试 <span aria-hidden="true">→</span></button>
        </div>
        <div class="photo-area" id="buddyArea" hidden></div>
        <div class="photo-area" id="photoArea" hidden>
          <div class="photo-actions">
            <button class="choosePhoto">换照片</button>
            <select id="photoMethod" aria-label="处理方式"><option value="auto">智能抠图</option><option value="traditional">基础抠图</option><option value="original">使用原图</option></select>
            <button id="pRetry">重试</button>
            <div class="spacer"></div>
            <button id="pUndo" title="撤销 Ctrl+Z">撤销</button>
            <button id="pRedo" title="重做 Ctrl+Y">重做</button>
            <button id="pInitial" title="恢复初次分离的透明图">初次抠图</button>
            <button id="pReset" title="恢复原始照片，清除裁剪">原图</button>
          </div>
          <div class="compare-tools">
            <div id="viewMode" class="seg">
              <button data-view="pair">并排</button><button data-view="slider">滑动</button><button data-view="edit">细修</button>
            </div>
            <div class="spacer"></div>
            <div class="mat-options" aria-label="预览底色">
              <button data-mat="grid" class="checker" title="透明格" aria-label="透明格"></button>
              <button data-mat="paper" title="浅色" aria-label="浅色"></button>
              <button data-mat="ink" title="深色" aria-label="深色"></button>
              <button data-mat="desk" title="模拟桌面" aria-label="模拟桌面"></button>
            </div>
            <label class="size" title="放大缩小"><input id="pZoom" aria-label="缩放照片" type="range" min="100" max="400" value="100"></label>
            <button id="pHome" title="重置缩放和位置">适配</button>
          </div>
          <div id="comparison" data-view="pair" data-mat="grid">
            <div class="before-wrap"><canvas id="photoBefore"></canvas><small>原图</small></div>
            <div class="photo-wrap" id="photoWrap">
              <canvas id="photo" tabindex="0" aria-label="编辑蒙版"></canvas>
              <canvas id="photoOverlay"></canvas><small id="resultLabel">效果</small>
            </div>
            <div class="slider-line"></div>
            <input id="slideCompare" aria-label="比较原图与结果" type="range" min="0" max="100" value="50">
          </div>
          <div id="photoToolbar">
            <div class="seg" id="photoTools">
              <button data-ptool="crop" title="在右图拖出裁剪范围">裁剪</button>
              <button data-ptool="move" title="移动放大后的画布">平移</button>
              <button data-ptool="erase">擦除</button>
              <button data-ptool="restore">补回</button>
              <button data-ptool="magic" title="点击去除相邻相似色">魔棒</button>
            </div>
            <div id="paintTools" hidden>
              <label class="size">笔宽<input type="range" id="pBrush" min="4" max="140" value="35"></label>
              <label class="size">柔和<input type="range" id="pSoft" min="0" max="100" value="55"></label>
            </div>
            <label class="size" id="tolEdit" hidden>容差<input type="range" id="tolerance" min="0" max="140" value="46"></label>
          </div>
          <span id="photoInfo" role="status"></span>
        </div>
        <div id="photoProgress" hidden>
          <canvas id="processingImage"></canvas>
          <div id="processingCard">
           <i></i><b id="progressTitle">正在读取照片</b><small>本机处理 · 无需上传</small>
           <button id="stopPhoto">取消处理</button>
          </div>
        </div>
      </div>
        <div id="retryPanel" hidden><button id="retrySmart">重试</button><button id="retryBasic">基础抠图</button><button id="retryPlain">保留原图</button></div>
    </div>
    <aside class="live-preview">
      <b id="previewTitle">桌面预览</b>
      <div class="desk" id="desk">
        <div class="jump-note" role="status">它要跳出来啦</div>
        <div class="mini" data-state="idle" id="mini" hidden>
          <div class="mini-bubble" id="miniBubble" hidden></div>
          <div class="mini-pet"><img id="previewImg" alt="预览形象"><canvas id="rolePreview" width="400" height="400" aria-hidden="true"></canvas><span class="mini-badge" hidden>3</span></div>
        </div>
        <div class="empty-preview" id="emptyPreview"></div>
        <div id="faceNotice" hidden>
          <strong role="status">脸部可能被抠掉了</strong>
          <span>先确认框住了脸，再补回</span>
          <div><button id="repairFace" class="primary">补回脸部</button><button id="showCut">仍看预览</button></div>
        </div>
      </div>
      <div class="states" id="states" role="group" aria-label="预览动作">
        <button data-s="idle" class="on" aria-pressed="true">待机</button>
        <button data-s="working">整理中</button>
        <button data-s="confirm">待确认</button>
        <button data-s="done">完成</button>
      </div>
      <div id="buddyActions" hidden>
        <label for="actionPreview">动作</label>
        <select id="actionPreview">
          <option value="IDLE">日常待机</option><option value="WAVE">挥爪打招呼</option>
          <option value="WALKING">散步</option><option value="RUNNING">小跑</option>
          <option value="PICKING_UP">蹲下捡文件</option><option value="CARRYING">抱文件跑</option>
          <option value="CART">推小车</option><option value="DROPPING">放进文件夹</option>
          <option value="TIRED">擦汗</option><option value="CELEBRATING">开心跳跃</option>
          <option value="DRAGGING">被拎起</option><option value="SLEEPING">趴下睡觉</option>
        </select>
        <button id="replay" class="ghost" title="重播动作" aria-label="重播动作"><svg viewBox="0 0 24 24"><path d="m9 3-6 6 6 5M4 9h9a6 6 0 1 1 0 12"/></svg></button>
      </div>
      <label class="size pet-size">大小<input type="range" id="petSize" min="55" max="100" value="92"><span id="petSizeVal">92%</span></label>
      <div class="name-line">
        <label for="petName">名字</label><input type="text" id="petName" maxlength="20" placeholder="给它起个名字" autocomplete="off">
      </div>
      <div class="pet-place"><label for="startPlace">上桌位置</label><select id="startPlace"><option value="keep">保持当前位置</option><option value="br">右下角</option><option value="bl">左下角</option><option value="tr">右上角</option><option value="tl">左上角</option></select></div>
      <details id="petAdjust"><summary>位置与道具</summary>
        <div>
        <div id="bodyOffset">
          <label class="size">左右<input id="subjectX" type="range" min="0" max="100" value="50"></label>
          <label class="size">上下<input id="subjectY" type="range" min="0" max="100" value="100"></label>
        </div>
        <label class="size">拿取位置<input id="carryX" type="range" min="15" max="85" value="68"></label>
        <label class="size">拿取高度<input id="carryY" type="range" min="20" max="90" value="70"></label>
        <button id="resetAnchor" class="ghost">恢复默认</button>
        </div>
      </details>
    </aside>
  </div>
  <div class="editor-footer">
    <span class="editor-note">用过的形象会保存在本机，随时可换回</span>
    <button id="saveDrawing" class="ghost" title="保存到形象库，可继续画" hidden>保存画稿</button>
    <label id="jumpOption" hidden><input type="checkbox" id="drawMotion" checked>起跳动画</label>
    <button id="stopJump" class="ghost" title="取消起跳 (Esc)">取消起跳</button>
    <span id="editorError" role="alert" hidden></span>
    <div class="spacer"></div>
    ${embedded ? '<button id="cancelEditor">取消</button>' : ''}
    <button class="primary" id="go" disabled>${embedded ? '应用形象' : '让它上桌'}</button>
  </div>`;

let mode = root.dataset.mode;
let previewTimer = null, noticeTimer = null;
let saving = false, disposed = false;
let choices = [], current = null, chosen = null;
function toast(message) {
  $('editorError').textContent = message;
  $('editorError').hidden = false;
  root.querySelector('.editor-note').hidden = true;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => {
    $('editorError').hidden = true;
    root.querySelector('.editor-note').hidden = false;
  }, 4200);
}

function showProfile(snapshot){
 const p=snapshot.profile;
 $('companionLog').hidden=!p?.days;
 if(!p?.days)return;
 const date=t=>new Date(t).toLocaleDateString('zh-CN');
 $('companionLog').innerHTML='<b>我们的第 '+p.days+' 天</b><small>从 '+date(p.since)+' 起 · '+choices.length+' 个形象</small>'+
   '<span>已整理 '+p.batches+' 批 · 累计归档 '+p.moved+' 个文件</span>'+
   '<small>撤回后仍归档 '+p.current+' 个'+(p.last?' · 最近一次 '+date(p.last):'')+' · 不含样例</small>';
}
function chooseEntry(){
 $('removeAsk').hidden=true;
 $('editPhoto').hidden=!chosen?.editable;
 $('editDrawing').hidden=chosen?.source!=='draw'||chosen.id==='pet.png';
 $('removePet').hidden=!chosen||chosen.id==='builtin'||chosen.id==='pet.png'||chosen.id===current;
 if(mode!=='builtin')return;
 $('petName').value=chosen?.name||'';
 $('petName').placeholder=chosen?.label||'给它起个名字';
 $('carryX').value=Math.round((chosen?.anchor?.x??.68)*100);
 $('carryY').value=Math.round((chosen?.anchor?.y??.7)*100);
 $('startPlace').value='keep';
 updateAnchor();
}
function updateAnchor(){
 const isBuddy=mode==='buddy'||mode==='builtin'&&chosen?.source==='buddy';
 $('petAdjust').hidden=isBuddy||mode==='builtin'&&chosen?.id==='builtin';
 $('buddyActions').hidden=!isBuddy;
 $('states').hidden=isBuddy;
 $('mini').classList.toggle('is-buddy',isBuddy);
 $('miniBubble').hidden=isBuddy||!BUBBLES[$('mini').dataset.state];
 $('mini').querySelector('.mini-badge').hidden=isBuddy||$('mini').dataset.state!=='confirm';
}
function changed(){
 return chosen&&($('petName').value.trim()!==(chosen.name||'')||$('startPlace').value!=='keep'||
  +$('carryX').value!==Math.round((chosen.anchor?.x??.68)*100)||+$('carryY').value!==Math.round((chosen.anchor?.y??.7)*100));
}
$('restoreDefault').onclick=()=>root.querySelector('[data-pet=builtin]')?.click();
$('removePet').onclick=()=>{$('removeAsk').hidden=false;$('removePet').hidden=true;};
$('cancelRemove').onclick=()=>{$('removeAsk').hidden=true;$('removePet').hidden=false;};
$('confirmRemove').onclick=async()=>{
 if(saving||!chosen||chosen.id===current)return;
 const id=chosen.id;
 $('confirmRemove').disabled=true;
 try{
  const r=await api.invoke('creator:remove',{id,confirmed:true});
  if(!r.ok)return toast(r.error);
  const snapshot=await api.invoke('pet:choices');if(disposed)return;
  choices=snapshot.entries;chosen=choices.find(e=>e.id===current)||choices[0];
  renderChoices();chooseEntry();showProfile(snapshot);updatePreview();
 }catch{if(!disposed)toast('不能删除此形象');}
 finally{if(!disposed)$('confirmRemove').disabled=false;}
};
const draftNames={draw:'',photo:''};
const isPhoto=tab=>tab==='photo'||tab==='buddy';
const draftKey=tab=>isPhoto(tab)?'photo':tab;
$('editPhoto').onclick=()=>openProject(chosen?.source);
async function openProject(target){
  if(!chosen?.editable||saving||$('editPhoto').disabled)return;
  const entry=chosen,serial=photoEditor.version;
  $('editPhoto').disabled=true;
  switchMode(target);
  try{
    const r=await api.invoke('creator:openProject',{id:entry.id});
    // A newer file selection, drop or paste wins while the older photo loads.
    if(disposed||entry!==chosen||!isPhoto(mode)||serial!==photoEditor.version)return;
    if(!r.ok)return toast(r.error||'无法打开原始照片');
    const loaded=await photoEditor.loadProject(r.draft);
    if(!loaded||disposed||!isPhoto(mode))return;
    $('petName').value=entry.name||'';
    $('petSize').value=entry.size||92;
    $('petSizeVal').textContent=$('petSize').value+'%';
    $('carryX').value=Math.round(100*(entry.anchor?.x??.68));
    $('carryY').value=Math.round(100*(entry.anchor?.y??.7));
    updatePreview();
  }catch{if(!disposed)toast('无法读取照片草稿');}
  finally{if(!disposed)$('editPhoto').disabled=false;}
}
for(const field of ['petName','startPlace','carryX','carryY','subjectX','subjectY']){
 $(field).oninput=()=>{updateAnchor();updatePreview();};
}
function defaultGrip(type){
  // Keep a large document below the middle of a fresh drawing. Saved
  // placement remains authoritative when re-opening an existing drawing.
  $('carryX').value=type==='draw'?75:68;
  $('carryY').value=type==='draw'?78:70;
}
$('resetAnchor').onclick=()=>{
 defaultGrip(mode==='builtin'?chosen?.source:mode);$('subjectX').value=50;$('subjectY').value=100;
 updateAnchor();updatePreview();
};

function switchMode(next) {
  if(isPhoto(mode)&&!isPhoto(next))photoEditor.leave();
  if(mode!=='builtin')draftNames[draftKey(mode)]=$('petName').value;
  if(next!=='builtin'){
    $('petName').placeholder='给它起个名字';$('petName').value=draftNames[draftKey(next)];
    if(next!==mode&&(!isPhoto(next)||!isPhoto(mode)))defaultGrip(next);
  }
  $('bodyOffset').hidden=next!=='photo';
  $('petAdjust').open=false;
  mode = root.dataset.mode = next;
  $('go').textContent=goText();
  $('saveDrawing').hidden=$('jumpOption').hidden=mode!=='draw';
  $('startPlace').options[0].textContent=mode==='draw'&&$('drawMotion').checked?'自动选择落点':'保持当前位置';
  root.querySelectorAll('.tabs button').forEach(b => b.setAttribute('aria-pressed', b.dataset.mode === mode));
  root.querySelectorAll('.pane').forEach(p => { p.hidden = p.dataset.pane !== (isPhoto(mode)?'photo':mode); });
  if(mode==='builtin')chooseEntry();
  if(isPhoto(mode))photoEditor.show();
  root.querySelector('.editor-note').textContent=isPhoto(mode)?'仅在本机处理 · 应用时保留原片和抠图，可继续编辑':'用过的形象会保存在本机，随时可换回';
  $('petSize').closest('label').hidden = mode === 'builtin';
  updatePreview();
}
root.querySelector('.tabs').addEventListener('click', e => {
  const b = e.target.closest('button[data-mode]');
  if(!b||saving||mode===b.dataset.mode)return;
  if(mode==='builtin'&&isPhoto(b.dataset.mode)&&chosen?.editable&&!photoEditor.ready){
    openProject(b.dataset.mode);
  }else switchMode(b.dataset.mode);
});
function renderChoices() {
  $('petChoices').innerHTML = choices.map(entry => {
    const date = entry.updatedAt ? new Date(entry.updatedAt).toLocaleString('zh-CN') : '';
    return '<button class="builtin" data-pet="' + esc(entry.id) + '" title="' + esc(entry.label + ' ' + date) +
      '" aria-pressed="' + (entry.id === chosen?.id) + '"><img src="' + esc(entry.url) + '" alt="" draggable="false">' +
      '<span>' + esc(entry.label) + '</span>' + (embedded && entry.id === current ? '<small>使用中</small>' : '') + '</button>';
  }).join('');
  choices.forEach((entry,i)=>{
    if(entry.source!=='buddy')return;
    const img=$('petChoices').children[i].querySelector('img');
    const paint=()=>{
      if(!img.isConnected||!img.naturalWidth)return;
      const icon=document.createElement('canvas');
      icon.width=icon.height=200;icon.className='buddy-thumb';
      TidyActor.drawActor(icon.getContext('2d'),{x:100,y:188,size:180,pose:TidyActor.pose('IDLE',0),
        image:img,style:entry.style,source:'buddy'});
      img.replaceWith(icon);
    };
    if(img.complete)paint();else img.onload=paint;
  });
}
$('petChoices').onclick = e => {
  const button = e.target.closest('[data-pet]');
  if (!button || saving) return;
  chosen = choices.find(entry => entry.id === button.dataset.pet);
  chooseEntry();
  for (const b of $('petChoices').children) b.setAttribute('aria-pressed', b === button);
  updatePreview();
};
root.addEventListener('click',e=>{if(e.target.closest('.choosePhoto'))$('photoFile').click();});

// ------------------------------------------------------------------ drawing board

const draw = $('draw');
const display = draw.getContext('2d', {willReadFrequently:true});
function makeLayer() {
  const canvas=document.createElement('canvas');
  canvas.width=draw.width; canvas.height=draw.height;
  return canvas.getContext('2d',{willReadFrequently:true});
}
const ink=makeLayer(), paint=makeLayer();
const layers={ink,paint};
const snapshot=ctx=>ctx.getImageData(0,0,draw.width,draw.height);
function compose() {
  display.clearRect(0,0,draw.width,draw.height);
  display.drawImage(paint.canvas,0,0);
  display.drawImage(ink.canvas,0,0);
}
const SWATCHES = ['#2f2622', '#ffffff', '#f4b860', '#e8794a', '#e0606a', '#f7a6a0', '#6aa6d8', '#4f9d69', '#8a5cc2', '#9a8f88'];
let tool = 'brush';
let color = '#2f2622';
let brush = 10;
const undoStack = [];

function renderSwatches() {
  $('swatches').innerHTML = SWATCHES.map((c) => `<button data-c="${c}" aria-label="颜色 ${c}" style="background:${c}" class="${c === color ? 'on' : ''}" title="${c}"></button>`).join('');
}
renderSwatches();
$('swatches').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-c]');
  if (!b) return;
  color = b.dataset.c;
  $('color').value = color;
  if(tool==='eraser')setTool('brush');
  renderSwatches();
});
$('color').addEventListener('input', (e) => {
  color = e.target.value;
  if(tool==='eraser')setTool('brush');
  renderSwatches();
});
$('brushSize').addEventListener('input', (e) => {
  brush = Number(e.target.value);
  $('brushSizeVal').textContent = brush;
});
function setTool(t) {
  tool = t;
  draw.dataset.tool=t;
  $('brushControl').hidden=t==='fill';
  $('fillHint').hidden=t!=='fill';
  root.querySelectorAll('[data-tool]').forEach(b=>{
    b.classList.toggle('on',b.dataset.tool===t);
    b.setAttribute('aria-pressed',b.dataset.tool===t);
  });
}
root.querySelectorAll('[data-tool]').forEach((b) => b.addEventListener('click', () => setTool(b.dataset.tool)));

setTool(tool);

// Record only the layers changed by this operation. There are at most
// 40 full-size snapshots across undo and redo, also after repeated erasing.
const redoStack=[];
function controls() {
  $('undo').disabled=!undoStack.length;
  $('redo').disabled=!redoStack.length;
  $('clear').disabled=!window.cutout.opaqueBounds(draw);
}
function pushUndo(frame) {
  undoStack.push(frame);
  redoStack.length=0;
  let cost=undoStack.reduce((sum,item)=>sum+Object.keys(item).length,0);
  while(cost>40)cost-=Object.keys(undoStack.shift()).length;
}
function redraw() {
  compose();controls();updatePreview();
}
function swap(from,to) {
  if(stroke||!from.length)return;
  const frame=from.pop(), current={};
  for(const [key,image] of Object.entries(frame)){
    current[key]=snapshot(layers[key]);
    layers[key].putImageData(image,0,0);
  }
  to.push(current);
  redraw();
}
function undoDraw() { swap(undoStack,redoStack); }
function redoDraw() { swap(redoStack,undoStack); }
$('undo').addEventListener('click', undoDraw);
$('redo').addEventListener('click', redoDraw);
$('clear').addEventListener('click', () => {
  if(stroke)return;
  pushUndo({ink:snapshot(ink),paint:snapshot(paint)});
  for(const ctx of [ink,paint])ctx.clearRect(0,0,draw.width,draw.height);
  redraw();
});
function fillAt(p) {
  const a=snapshot(ink), b=snapshot(paint);
  const target=window.TidyFill.floodFill(a,b,p.x,p.y,color);
  if(!target)return;
  pushUndo({[target]:snapshot(layers[target])});
  layers[target].putImageData(target==='ink'?a:b,0,0);
  redraw();
}

function canvasPoint(canvas, e) {
  const r = canvas.getBoundingClientRect();
  return { x: ((e.clientX - r.left) / r.width) * canvas.width, y: ((e.clientY - r.top) / r.height) * canvas.height };
}

// Chromium can deliver many pen / mouse samples together if a frame is slow.
// The last pointer-up position can also be newer than the last pointermove.
function samples(e) {
  const events = e.getCoalescedEvents?.();
  return events?.length ? events : [e];
}

let stroke = null;
draw.addEventListener('pointerdown', (e) => {
  if (e.button !== 0 || stroke || e.isPrimary===false) return;
  draw.focus({preventScroll:true});
  const p = canvasPoint(draw, e);
  if(tool==='fill')return fillAt(p);
  draw.setPointerCapture(e.pointerId);
  const erase=tool==='eraser';
  pushUndo(erase?{ink:snapshot(ink),paint:snapshot(paint)}:{ink:snapshot(ink)});
  stroke = { id: e.pointerId, last: p, mid: p, contexts:erase?[ink,paint]:[ink] };
  const w = brush * (erase ? 1.6 : 1);
  for(const ctx of stroke.contexts){
    ctx.globalCompositeOperation = erase ? 'destination-out' : 'source-over';
    ctx.strokeStyle = ctx.fillStyle = color;
    ctx.lineCap = ctx.lineJoin = 'round';
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.arc(p.x, p.y, w / 2, 0, Math.PI * 2);
    ctx.fill();
  }
  compose();
});
function addPoint(e) {
  const p = canvasPoint(draw, e);
  if (p.x === stroke.last.x && p.y === stroke.last.y) return;
  const mid = { x: (stroke.last.x + p.x) / 2, y: (stroke.last.y + p.y) / 2 };
  for(const ctx of stroke.contexts){
    ctx.beginPath();
    ctx.moveTo(stroke.mid.x, stroke.mid.y);
    ctx.quadraticCurveTo(stroke.last.x, stroke.last.y, mid.x, mid.y);
    ctx.stroke();
  }
  stroke.last = p;
  stroke.mid = mid;
}
draw.addEventListener('pointermove', (e) => {
  if (stroke?.id !== e.pointerId) return;
  for (const sample of samples(e)) addPoint(sample);
  compose();
});
function endStroke(e) {
  if (stroke?.id !== e.pointerId) return;
  if (e.type === 'pointerup') addPoint(e);
  for(const ctx of stroke.contexts){
    ctx.beginPath();
    ctx.moveTo(stroke.mid.x, stroke.mid.y);
    ctx.lineTo(stroke.last.x, stroke.last.y);
    ctx.stroke();
    ctx.globalCompositeOperation = 'source-over';
  }
  stroke = null;
  redraw();
}
draw.addEventListener('pointerup', endStroke);
draw.addEventListener('pointercancel', endStroke);
draw.addEventListener('lostpointercapture', endStroke);

root.addEventListener('keydown', (e) => {
  if (e.isComposing || e.target.matches('textarea,select,input[type=text],[contenteditable=true]')) return;
  const key=e.key.toLowerCase();
  if (e.ctrlKey || e.metaKey) {
    if((isPhoto(mode)||mode==='draw') && (key==='z'||key==='y')){
      e.preventDefault();
      const redo=key==='y'||e.shiftKey;
      if(mode==='buddy')redo?buddy.redo():buddy.undo();
      else if(mode==='photo')redo?photoEditor.redo():photoEditor.undo();
      else redo?redoDraw():undoDraw();
    }
    return;
  }
  if(mode==='draw'&&!e.altKey){
    const value=({b:'brush',e:'eraser',g:'fill'})[key];
    if(value)setTool(value);
  }
});

// ------------------------------------------------------------------ photo

const buddy=window.mountBuddyEditor(root,updatePreview,toast);
const photoEditor=window.mountPhotoEditor(root,updatePreview,toast,buddy);
// ------------------------------------------------------------------ preview + save

const mini = $('mini');
const previewImg = $('previewImg');
const canvasMini=$('rolePreview'),miniContext=canvasMini.getContext('2d');
let previewMotion,previewStart=performance.now(),still=false,exampleStyle=null,showcase=false;
const exampleUrl=new URL('../../../assets/examples/kitten-head.png',document.baseURI).href;
function previewBuddy(g,time,frozen) {
  const saved=mode==='builtin',style=showcase?exampleStyle:saved?chosen?.style:buddy.style;
  const scale=+(saved?chosen?.size||92:$('petSize').value)/100;
  const selected=$('actionPreview').value;
  const value=showcase&&selected==='IDLE'&&time%8000<2050?'WAVE':selected;
  const v=value==='CART'?'CARRYING':value,cart=value==='CART';
  const pick=v==='PICKING_UP',drop=v==='DROPPING',deliver=pick||drop;
  const duration=({WAVE:2350,WALKING:5100,CELEBRATING:2450,TIRED:1820,PICKING_UP:1640,DROPPING:1640})[v];
  const elapsed=value!==selected?time%8000:duration?time%duration:time;
  const t=frozen?0:elapsed;
  const p=TidyActor.pose(v,t,{clock:time,duration:1000,still:frozen});
  const size=(cart?233:deliver?254:300)*scale,x=cart?155:deliver?150:200,y=350;
  const file=!cart&&(deliver||v==='CARRYING');
  const target={x:310,y:309},k=size/235;
  const amount=TidyActor.ease(Math.max(0,Math.min(1,(t-195)/650)));
  if(drop)TidyJourney.folder(g,target,k);
  const res=TidyActor.drawActor(g,{x,y,size,pose:p,image:previewImg,source:'buddy',style,
    hold:cart?'cart':file?'file':null,
    drawProp:(c,grip)=>{
      if(cart)TidyJourney.trolley(c,{x,y,size,f:{dir:1,r:{count:5,fileType:'document'}},action:v,v:t/1100},1);
      else if(file){
        const part=pick?1-amount:drop?amount:0;
        const at={x:grip.x*(1-part)+target.x*part,y:grip.y*(1-part)+target.y*part-18*Math.sin(part*Math.PI)};
        if(!drop||part<1)TidyJourney.paper(c,at,'document',k*.76*(drop?1-part:1),.05);
      }
    }});
  canvasMini.dataset.grip=file||cart?JSON.stringify(res.grip):'';
  canvasMini.dataset.action=value;
  if(!frozen)previewMotion=setTimeout(playPreview, v==='IDLE'||v==='SLEEPING'&&t>1200?85:33);
}
function replay(){
  previewStart=performance.now();playPreview();
}
$('actionPreview').onchange=$('replay').onclick=replay;
function playPreview(){
  clearTimeout(previewMotion);
  if(disposed||root.dataset.jump||mini.hidden||!previewImg.complete||!previewImg.naturalWidth)return;
  const clock=performance.now(),time=clock-previewStart;
  const source=mode==='builtin'?(chosen?.source||'builtin'):mode;
  const action=({working:'CARRYING',confirm:'WAITING_CONFIRMATION',done:'SUCCESS'})[mini.dataset.state]||'IDLE';
  const paperOn=action==='CARRYING'||($('petAdjust').open&&source!=='builtin');
  const frozen=still||matchMedia('(prefers-reduced-motion: reduce)').matches;
  if(source==='buddy'){
    canvasMini.dataset.source=source;
    miniContext.clearRect(0,0,400,400);
    previewBuddy(miniContext,time,frozen);return;
  }
  const p=TidyActor.pose(action,time,{clock,still:frozen});
  const g=miniContext;
  g.clearRect(0,0,400,400);
  const {grip}=TidyActor.drawActor(g,{x:200,y:350,size:300,pose:p,image:previewImg,source,
    anchor:{x:+$('carryX').value/100,y:+$('carryY').value/100},hold:paperOn?'file':null,
    drawProp:paperOn?(c,pos)=>TidyJourney.paper(c,pos,'document',300*TidyJourney.propScale(source)/222,.05):null});
  canvasMini.dataset.source=source;
  canvasMini.dataset.grip=paperOn?JSON.stringify(grip):'';
  if(!frozen)previewMotion=setTimeout(playPreview,action==='CARRYING'||action==='SUCCESS'&&time<2450?33:124);
}
previewImg.onload=playPreview;
$('petAdjust').ontoggle=playPreview;
const BUBBLES = { idle: '', working: '正在整理文件…', confirm: '还有 3 个待确认', done: '都整理好了！' };

function currentDataUrl() {
  const size = Number($('petSize').value);
  if (mode === 'draw') return window.cutout.exportPet(draw, null, size);
  if (mode === 'buddy') return photoEditor.busy?null:buddy.exportDataUrl();
  if (mode === 'photo') return photoEditor.exportPhoto(size,{x:+$('subjectX').value/100,y:+$('subjectY').value/100});
  return chosen?.url;
}

function updatePreview() {
  clearTimeout(previewTimer);
  if (disposed) return;
  const url = currentDataUrl();
  showcase=mode==='buddy'&&!photoEditor.ready&&!photoEditor.busy&&!!exampleStyle;
  const preview=showcase?exampleUrl:url;
  $('previewTitle').textContent=showcase?'示例预览 · 小橘':'桌面预览';
  const review=mode==='buddy'&&photoEditor.ready&&!photoEditor.busy&&buddy.needsReview;
  $('faceNotice').hidden=!review;
  $('showCut').hidden=!buddy.canPreview;
  $('emptyPreview').hidden = !!preview||review;
  $('emptyPreview').textContent = isPhoto(mode) ? (photoEditor.busy?'正在处理…':photoEditor.ready?'没有可见内容，请补回或还原':'先选一张照片') :
    mode === 'draw' ? '先画点什么吧' : '正在读取形象…';
  mini.hidden = !preview;
  if (preview && previewImg.src !== preview) previewImg.src = preview;
  updateAnchor();playPreview();
  if(mode==='draw'){
    $('saveDrawing').textContent='保存画稿';
    $('saveDrawing').disabled=saving||!url;
  }
  $('go').disabled = saving || !url || (embedded && mode === 'builtin' && chosen.id === current && !changed());
}
function schedulePreview() {
  clearTimeout(previewTimer);
  previewTimer = setTimeout(updatePreview, 120);
}
$('petSize').addEventListener('input', (e) => {
  $('petSizeVal').textContent = `${e.target.value}%`;
  schedulePreview();
});

$('states').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-s]');
  if (!b) return;
  root.querySelectorAll('#states button').forEach(x => x.setAttribute('aria-pressed', x === b));
  mini.dataset.state = b.dataset.s;
  previewStart=performance.now();playPreview();
  $('miniBubble').hidden = !BUBBLES[b.dataset.s];
  $('miniBubble').textContent = BUBBLES[b.dataset.s];
  mini.querySelector('.mini-badge').hidden = b.dataset.s !== 'confirm';
});

const pauseFrame=()=>new Promise(requestAnimationFrame);
const goText=()=>mode==='draw'?'让它活过来':embedded?'应用形象':'让它上桌';
function drawingProfile(){
  return {name:$('petName').value.trim(),size:mode==='builtin'?chosen.size:+$('petSize').value,
    anchor:{x:+$('carryX').value/100,y:+$('carryY').value/100}};
}
function recordDrawing(url,draft){
  return api.invoke('creator:saveDrawing',{dataUrl:url,profile:drawingProfile(),draft,
    motion:$('drawMotion').disabled?undefined:$('drawMotion').checked,place:$('startPlace').value,
    drawing:{ink:ink.canvas.toDataURL(),paint:paint.canvas.toDataURL()}});
}
async function refreshGallery(id){
  const r=await api.invoke('pet:choices');
  if(disposed||!r.entries)return;
  choices=r.entries;
  chosen=choices.find(e=>e.id===(id||chosen?.id))||choices[0];
  renderChoices();showProfile(r);
}
$('saveDrawing').onclick=async()=>{
  if(saving||stroke||mode!=='draw')return;
  const data=currentDataUrl();
  if(!data)return;
  saving=root.inert=true;
  $('saveDrawing').textContent='保存中…';
  try{
    const r=await recordDrawing(data,true);
    if(!r.ok)return toast(r.error);
    await refreshGallery(r.id);
    if(!disposed){
      $('saveDrawing').textContent='已保存 ✓';
      $('saveDrawing').disabled=true;
    }
  }catch{if(!disposed)toast('保存画稿失败，请重试');}
  finally{
    saving=root.inert=false;
    if(!disposed&&$('saveDrawing').textContent==='保存中…')$('saveDrawing').textContent='保存画稿';
  }
};

$('editDrawing').onclick=async()=>{
  if(saving||chosen?.source!=='draw')return;
  const entry=chosen;
  const load=async url=>{const im=new Image();im.src=url;await im.decode();return im;};
  saving=root.inert=true;
  try{
    const r=await api.invoke('creator:openDrawing',{id:entry.id});
    if(!r.ok)return toast(r.error);
    const [lines,tint]=r.legacy?[await load(r.legacy)]:await Promise.all([load(r.drawing.ink),load(r.drawing.paint)]);
    if(disposed)return;
    // Loading a different saved drawing is reversible, even with an
    // unfinished picture still in the editor.
    if(window.cutout.opaqueBounds(draw))pushUndo({ink:snapshot(ink),paint:snapshot(paint)});
    else {undoStack.length=0;redoStack.length=0;}
    ink.clearRect(0,0,480,480);paint.clearRect(0,0,480,480);
    const inset=r.legacy?40:0;
    ink.drawImage(lines,inset,inset);
    if(tint)paint.drawImage(tint,0,0);
    switchMode('draw');
    $('petName').value=entry.name||'';
    $('petSize').value=entry.size||92;
    $('petSizeVal').textContent=$('petSize').value+'%';
    $('carryX').value=Math.round(100*entry.anchor.x);
    $('carryY').value=Math.round(100*entry.anchor.y);
    setTool('brush');redraw();
    if(r.legacy)toast('旧版画稿将作为单层副本编辑');
  }catch{if(!disposed)toast('读取画稿失败，原画仍在形象库');}
  finally{saving=root.inert=false;if(!disposed)updatePreview();}
};

const offJump=api.on('birth:step',async({id,step})=>{
  if(disposed||!saving||mode!=='draw')return;
  try{
    let value;
    if(step==='measure'){
      await pauseFrame();await pauseFrame();
      const {x,y,width,height}=draw.getBoundingClientRect();
      value={rect:{x,y,width,height},box:window.cutout.opaqueBounds(draw),
        viewport:{width:innerWidth,height:innerHeight}};
    }else if(step==='yield'){
      root.dataset.jump='air';
      $('go').textContent='正在上桌…';
      await pauseFrame();await pauseFrame();
    }else return;
    api.send('birth:reply',{id,step,value});
  }catch{api.send('birth:reply',{id,step,failed:true});}
});
$('drawMotion').onchange=()=>{
  $('startPlace').options[0].textContent=$('drawMotion').checked?'自动选择落点':'保持当前位置';
};
$('stopJump').onclick=()=>api.invoke('creator:cancelJump');

$('go').addEventListener('click', async () => {
  if(stroke||saving)return;
  const url = currentDataUrl();
  if (!url || saving || (embedded && mode === 'builtin' && chosen.id === current && !changed())) return;
  const selection = mode === 'builtin'
    ? chosen.id === 'builtin' ? {kind:'builtin'} : {kind:'saved', id:chosen.id}
    : {kind:'custom', source:mode, dataUrl:url};
  selection.profile=drawingProfile();
  if(isPhoto(mode))selection.project=photoEditor.project();
  if(mode==='buddy')selection.profile.style=buddy.style;
  selection.place=$('startPlace').value;
  saving = true;
  $('go').disabled = true;
  if(mode==='draw'){
    root.dataset.jump='preparing';
    root.querySelector('.editor-body').inert=true;
    $('go').textContent='准备上桌…';
    $('editorError').hidden=true;
  }else root.inert = true;
  try {
    const result = mode==='draw'?await recordDrawing(url,false):
      await api.invoke(isPhoto(mode)?'creator:apply':'pet:save', selection);
    if (!result.ok) throw new Error(result.error || '保存失败');
    photoEditor.leave();
    if (embedded) applied(result.url);
    else window.location.replace('../panel/index.html');
  } catch (err) {
    if(disposed)return;
    saving = false;
    root.inert = false;
    root.querySelector('.editor-body').inert=false;
    delete root.dataset.jump;
    $('go').textContent=goText();
    if(mode==='draw')refreshGallery().catch(()=>{});
    updatePreview();
    toast(err.message);
  }
});

if (embedded) $('closeEditor').onclick = $('cancelEditor').onclick = () => {
  if(root.dataset.jump)api.invoke('creator:cancelJump');
  else if(!saving)close();
};
switchMode(mode);
api.invoke('pet:choices').then(result => {
  if (disposed) return;
  if (!result.entries) return toast(result.error || '读取形象失败');
  choices = result.entries;
  still=!!result.still;
  $('drawMotion').checked=result.motion!==false;
  if(result.reduced){
    $('drawMotion').disabled=true;
    $('drawMotion').checked=false;
    $('jumpOption').title='系统或桌宠已减少动态效果';
  }
  if(mode==='draw')$('drawMotion').onchange();
  exampleStyle=result.example;
  current = result.current;
  chosen = choices.find(entry => entry.id === current) || choices[0];
  renderChoices();chooseEntry();showProfile(result);
  updatePreview();
}).catch(err => { if (!disposed) toast(err.message); });

return {
  get saving() { return saving; },
  dispose() {
    disposed = true;offJump();
    clearTimeout(previewMotion);previewImg.onload=null;
    clearTimeout(previewTimer);
    clearTimeout(noticeTimer);
    photoEditor.dispose();
    root.remove();
  }
};
};

const startupEditor = document.getElementById('startupEditor');
if (startupEditor) window.mountCreator(startupEditor);
