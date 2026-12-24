'use strict';

// The welcome screen and the main panel use the same editor. All
// listeners belong to this mount, so closing it releases drafts and undo data.
window.mountCreator = function mountCreator(root, { close, applied } = {}) {
const { esc } = window.ui;
const api = window.api;
const embedded = !!close;
const $ = (id) => root.querySelector('#' + id);
root.dataset.mode = embedded ? 'builtin' : 'draw';
root.innerHTML = `
  <div class="editor-header">
    <h2 id="editorTitle">${embedded ? '更换形象' : '创建你的桌宠'}</h2>
    ${embedded ? '<button id="closeEditor" class="ghost" aria-label="关闭形象编辑器" title="关闭 (Esc)"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M6 18 18 6"/></svg></button>' : ''}
  </div>
  <div class="editor-body">
    <div class="work">
      <div class="tabs" role="group" aria-label="形象来源">
        <button data-mode="builtin"><svg viewBox="0 0 24 24"><rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/></svg>我的形象</button>
        <button data-mode="draw"><svg viewBox="0 0 24 24"><path d="m4 15 12-12a2 2 0 0 1 3 0l2 2a2 2 0 0 1 0 3L9 20l-6 1 1-6ZM14 5l5 5"/></svg>画一只</button>
        <button data-mode="photo"><svg viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8" cy="8" r="1.5"/><path d="m3 17 5-5 4 4 4-6 5 7"/></svg>导入照片</button>
      </div>
      <div class="pane" data-pane="builtin" hidden>
        <div id="petChoices" class="builtin-grid" role="group" aria-label="已保存的形象"></div>
      </div>
      <div class="pane" data-pane="draw" hidden>
        <div class="toolbar">
          <div class="tool-row">
            <div class="seg">
              <button data-tool="brush" class="on" title="画笔 (B)">画笔</button>
              <button data-tool="eraser" title="橡皮 (E)">橡皮</button>
            </div>
            <label class="size">粗细<input type="range" id="brushSize" min="2" max="48" value="10"><span id="brushSizeVal">10</span></label>
            <div class="spacer"></div>
            <button id="undo" class="ghost" title="撤销 (Ctrl+Z)">撤销</button>
            <button id="clear" class="ghost">清空</button>
          </div>
          <div class="tool-row colors">
            <div class="swatches" id="swatches"></div>
            <input type="color" id="color" value="#2f2622" title="自定义颜色" aria-label="自定义颜色">
          </div>
        </div>
        <div class="canvas-area"><div class="checker draw-wrap"><canvas id="draw" width="480" height="480" tabindex="0" aria-label="透明画布"></canvas></div></div>
      </div>
      <div class="pane" data-pane="photo" hidden>
        <div class="toolbar" id="photoToolbar" hidden>
          <div class="tool-row">
            <button class="choosePhoto">换照片</button>
            <div class="seg" id="photoTools">
              <button data-ptool="crop" class="on" title="拖出一个框来裁切">裁切</button>
              <button data-ptool="magic" title="点击去掉颜色相近的连片区域">点击去除</button>
              <button data-ptool="erase" title="手动擦除">擦除</button>
            </div>
            <div class="spacer"></div>
            <button id="pUndo" class="ghost" title="撤销 (Ctrl+Z)">撤销</button>
            <button id="pReset" class="ghost">还原</button>
          </div>
          <div class="tool-row">
            <label class="size">容差<input type="range" id="tolerance" min="0" max="140" value="46"><span id="tolVal">46</span></label>
            <span id="photoInfo"></span>
          </div>
        </div>
        <input type="file" id="photoFile" hidden accept=".jpg,.jpeg,.png,image/jpeg,image/png">
        <div class="canvas-area">
          <button class="choosePhoto" id="photoEmpty">
            <svg viewBox="0 0 24 24"><path d="M4 7h4l2-3h4l2 3h4a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2Z"/><circle cx="12" cy="13" r="4"/></svg>
            <b>选择照片</b>
            <span>JPG 或 PNG，在本机自动去背景</span>
          </button>
          <div class="photo-wrap" id="photoWrap" hidden>
            <canvas id="photo" class="checker" tabindex="0" aria-label="编辑照片"></canvas>
            <canvas id="photoOverlay"></canvas>
          </div>
        </div>
      </div>
    </div>
    <aside class="live-preview">
      <b>桌面预览</b>
      <div class="desk" id="desk">
        <div class="mini" data-state="idle" id="mini" hidden>
          <div class="mini-bubble" id="miniBubble" hidden></div>
          <div class="mini-shadow"></div>
          <div class="mini-pet"><img id="previewImg" alt="预览形象"><span class="mini-badge" hidden>3</span></div>
        </div>
        <div class="empty-preview" id="emptyPreview"></div>
      </div>
      <div class="states" id="states" role="group" aria-label="预览动作">
        <button data-s="idle" class="on" aria-pressed="true">待机</button>
        <button data-s="working">整理中</button>
        <button data-s="confirm">待确认</button>
        <button data-s="done">完成</button>
      </div>
      <label class="size pet-size">大小<input type="range" id="petSize" min="55" max="100" value="92"><span id="petSizeVal">92%</span></label>
    </aside>
  </div>
  <div class="editor-footer">
    <span class="editor-note">用过的形象会保存在本机，随时可换回</span>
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

function switchMode(next) {
  mode = root.dataset.mode = next;
  root.querySelectorAll('.tabs button').forEach(b => b.setAttribute('aria-pressed', b.dataset.mode === mode));
  root.querySelectorAll('.pane').forEach(p => { p.hidden = p.dataset.pane !== mode; });
  $('petSize').closest('label').hidden = mode === 'builtin';
  updatePreview();
}
root.querySelector('.tabs').addEventListener('click', e => {
  const b = e.target.closest('button[data-mode]');
  if (b && !saving) switchMode(b.dataset.mode);
});
function renderChoices() {
  $('petChoices').innerHTML = choices.map(entry => {
    const date = entry.updatedAt ? new Date(entry.updatedAt).toLocaleString('zh-CN') : '';
    return '<button class="builtin" data-pet="' + esc(entry.id) + '" title="' + esc(entry.label + ' ' + date) +
      '" aria-pressed="' + (entry.id === chosen?.id) + '"><img src="' + esc(entry.url) + '" alt="" draggable="false">' +
      '<span>' + esc(entry.label) + '</span>' + (embedded && entry.id === current ? '<small>使用中</small>' : '') + '</button>';
  }).join('');
}
$('petChoices').onclick = e => {
  const button = e.target.closest('[data-pet]');
  if (!button || saving) return;
  chosen = choices.find(entry => entry.id === button.dataset.pet);
  for (const b of $('petChoices').children) b.setAttribute('aria-pressed', b === button);
  updatePreview();
};
root.querySelectorAll('.choosePhoto').forEach(b => b.onclick = () => $('photoFile').click());

// ------------------------------------------------------------------ drawing board

const draw = $('draw');
const dctx = draw.getContext('2d', { willReadFrequently: true });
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
  setTool('brush');
  renderSwatches();
});
$('color').addEventListener('input', (e) => {
  color = e.target.value;
  setTool('brush');
  renderSwatches();
});
$('brushSize').addEventListener('input', (e) => {
  brush = Number(e.target.value);
  $('brushSizeVal').textContent = brush;
});
function setTool(t) {
  tool = t;
  root.querySelectorAll('[data-tool]').forEach((b) => b.classList.toggle('on', b.dataset.tool === t));
}
root.querySelectorAll('[data-tool]').forEach((b) => b.addEventListener('click', () => setTool(b.dataset.tool)));

function pushUndo() {
  undoStack.push(dctx.getImageData(0, 0, draw.width, draw.height));
  if (undoStack.length > 40) undoStack.shift();
}
$('undo').addEventListener('click', undoDraw);
function undoDraw() {
  const img = undoStack.pop();
  if (!img) return;
  dctx.putImageData(img, 0, 0);
  updatePreview();
}
$('clear').addEventListener('click', () => {
  pushUndo();
  dctx.clearRect(0, 0, draw.width, draw.height);
  updatePreview();
});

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
  if (e.button !== 0 || stroke) return;
  draw.focus({preventScroll:true});
  draw.setPointerCapture(e.pointerId);
  pushUndo();
  const p = canvasPoint(draw, e);
  stroke = { id: e.pointerId, last: p, mid: p };
  dctx.globalCompositeOperation = tool === 'eraser' ? 'destination-out' : 'source-over';
  dctx.strokeStyle = color;
  dctx.fillStyle = color;
  dctx.lineCap = 'round';
  dctx.lineJoin = 'round';
  const w = brush * (tool === 'eraser' ? 1.6 : 1);
  dctx.lineWidth = w;
  dctx.beginPath();
  dctx.arc(p.x, p.y, w / 2, 0, Math.PI * 2);
  dctx.fill();
});
function addPoint(e) {
  const p = canvasPoint(draw, e);
  if (p.x === stroke.last.x && p.y === stroke.last.y) return;
  const mid = { x: (stroke.last.x + p.x) / 2, y: (stroke.last.y + p.y) / 2 };
  dctx.beginPath();
  dctx.moveTo(stroke.mid.x, stroke.mid.y);
  dctx.quadraticCurveTo(stroke.last.x, stroke.last.y, mid.x, mid.y);
  dctx.stroke();
  stroke.last = p;
  stroke.mid = mid;
}
draw.addEventListener('pointermove', (e) => {
  if (stroke?.id !== e.pointerId) return;
  for (const sample of samples(e)) addPoint(sample);
});
function endStroke(e) {
  if (stroke?.id !== e.pointerId) return;
  if (e.type === 'pointerup') addPoint(e);
  dctx.beginPath();
  dctx.moveTo(stroke.mid.x, stroke.mid.y);
  dctx.lineTo(stroke.last.x, stroke.last.y);
  dctx.stroke();
  stroke = null;
  dctx.globalCompositeOperation = 'source-over';
  updatePreview();
}
draw.addEventListener('pointerup', endStroke);
draw.addEventListener('pointercancel', endStroke);
draw.addEventListener('lostpointercapture', endStroke);

root.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT') return;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
    e.preventDefault();
    if (mode === 'draw') undoDraw();
    else if (mode === 'photo') undoPhoto();
  }
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (mode === 'draw' && e.key.toLowerCase() === 'b') setTool('brush');
  if (mode === 'draw' && e.key.toLowerCase() === 'e') setTool('eraser');
});

// ------------------------------------------------------------------ photo

const photo = $('photo');
const pctx = photo.getContext('2d', { willReadFrequently: true });
const overlay = $('photoOverlay');
const octx = overlay.getContext('2d');
let original = null; // ImageData of the loaded photo
let ptool = 'crop';
let crop = null; // {x,y,w,h} in photo pixels
const photoUndo = [];
let tolerance = 46;
let photoIsTransparent = false;

function setPtool(t) {
  ptool = t;
  root.querySelectorAll('[data-ptool]').forEach((b) => b.classList.toggle('on', b.dataset.ptool === t));
  photo.style.cursor = t === 'crop' ? 'crosshair' : t === 'magic' ? 'cell' : 'pointer';
}
root.querySelectorAll('[data-ptool]').forEach((b) => b.addEventListener('click', () => setPtool(b.dataset.ptool)));

$('photoFile').addEventListener('change', async (e) => {
  const f = e.target.files[0];
  e.target.value = '';
  if (!f) return;
  if (!/\.(jpe?g|png)$/i.test(f.name)) return toast('请选择 JPG 或 PNG');
  const url = URL.createObjectURL(f);
  const img = new Image();
  img.onload = () => {
    URL.revokeObjectURL(url);
    if (!disposed) loadPhoto(img);
  };
  img.onerror = () => { URL.revokeObjectURL(url); if (!disposed) toast('读不了这张图片'); };
  img.src = url;
});

function loadPhoto(img) {
  const MAX = 720;
  const k = Math.min(1, MAX / Math.max(img.naturalWidth, img.naturalHeight));
  photo.width = overlay.width = Math.max(1, Math.round(img.naturalWidth * k));
  photo.height = overlay.height = Math.max(1, Math.round(img.naturalHeight * k));
  pctx.clearRect(0, 0, photo.width, photo.height);
  pctx.drawImage(img, 0, 0, photo.width, photo.height);
  original = pctx.getImageData(0, 0, photo.width, photo.height);
  photoIsTransparent = window.cutout.hasTransparency(original);
  photoUndo.length = 0;
  crop = null;
  $('photoEmpty').hidden = true;
  $('photoToolbar').hidden = $('photoWrap').hidden = false;
  if (!photoIsTransparent) autoRemove();
  $('photoInfo').textContent = photoIsTransparent ? '已保留透明背景' : '已自动去背景';
  setPtool('crop');
  drawOverlay();
  schedulePreview();
}

function autoRemove() {
  const img = new ImageData(new Uint8ClampedArray(original.data), original.width, original.height);
  const ratio = tolerance > 0 ? window.cutout.removeBackground(img, tolerance) : 0;
  pctx.putImageData(img, 0, 0);
  if (ratio > 0.92) toast('背景和主体颜色太接近，去得太多了，试试调低容差');
}

$('tolerance').addEventListener('input', (e) => {
  tolerance = Number(e.target.value);
  $('tolVal').textContent = tolerance;
});
$('tolerance').addEventListener('change', () => {
  if (!original || photoIsTransparent) return;
  pushPhotoUndo();
  autoRemove();
  schedulePreview();
});

function pushPhotoUndo() {
  photoUndo.push({ img: pctx.getImageData(0, 0, photo.width, photo.height), crop: crop && { ...crop } });
  if (photoUndo.length > 30) photoUndo.shift();
}
function undoPhoto() {
  const s = photoUndo.pop();
  if (!s) return;
  pctx.putImageData(s.img, 0, 0);
  crop = s.crop;
  drawOverlay();
  schedulePreview();
}
$('pUndo').addEventListener('click', undoPhoto);
$('pReset').addEventListener('click', () => {
  if (!original) return;
  pushPhotoUndo();
  pctx.putImageData(original, 0, 0);
  crop = null;
  drawOverlay();
  schedulePreview();
});

function drawOverlay() {
  octx.clearRect(0, 0, overlay.width, overlay.height);
  if (!crop) return;
  octx.fillStyle = 'rgba(30, 20, 15, .45)';
  octx.fillRect(0, 0, overlay.width, overlay.height);
  octx.clearRect(crop.x, crop.y, crop.w, crop.h);
  octx.strokeStyle = '#fff';
  octx.lineWidth = 2;
  octx.setLineDash([6, 4]);
  octx.strokeRect(crop.x + 1, crop.y + 1, crop.w - 2, crop.h - 2);
}

let pdrag = null;
photo.addEventListener('pointerdown', (e) => {
  if (!original || e.button !== 0 || pdrag) return;
  photo.focus({preventScroll:true});
  photo.setPointerCapture(e.pointerId);
  const p = canvasPoint(photo, e);
  const x = Math.max(0, Math.min(photo.width - 1, Math.round(p.x)));
  const y = Math.max(0, Math.min(photo.height - 1, Math.round(p.y)));
  pushPhotoUndo();
  if (ptool === 'magic') {
    const img = pctx.getImageData(0, 0, photo.width, photo.height);
    window.cutout.removeAt(img, x, y, Math.max(tolerance, 12));
    pctx.putImageData(img, 0, 0);
    schedulePreview();
    return;
  }
  if (ptool === 'erase') {
    pdrag = { id: e.pointerId, erase: true, last: p };
    eraseAt(p, p);
    return;
  }
  pdrag = { id: e.pointerId, x0: x, y0: y };
});
function editPhoto(e) {
  const p = canvasPoint(photo, e);
  if (pdrag.erase) {
    eraseAt(pdrag.last, p);
    pdrag.last = p;
    return;
  }
  const x = Math.max(0, Math.min(photo.width, Math.round(p.x)));
  const y = Math.max(0, Math.min(photo.height, Math.round(p.y)));
  crop = { x: Math.min(pdrag.x0, x), y: Math.min(pdrag.y0, y), w: Math.abs(x - pdrag.x0), h: Math.abs(y - pdrag.y0) };
  drawOverlay();
}
photo.addEventListener('pointermove', (e) => {
  if (pdrag?.id !== e.pointerId) return;
  if (pdrag.erase) for (const sample of samples(e)) editPhoto(sample);
  else editPhoto(e);
});
function endPhotoDrag(e) {
  if (pdrag?.id !== e.pointerId) return;
  if (e.type === 'pointerup') editPhoto(e);
  if (!pdrag.erase && crop && (crop.w < 12 || crop.h < 12)) crop = null;
  pdrag = null;
  drawOverlay();
  schedulePreview();
}
photo.addEventListener('pointerup', endPhotoDrag);
photo.addEventListener('pointercancel', endPhotoDrag);
photo.addEventListener('lostpointercapture', endPhotoDrag);

function eraseAt(a, b) {
  pctx.save();
  pctx.globalCompositeOperation = 'destination-out';
  pctx.lineCap = 'round';
  pctx.lineWidth = Math.max(8, photo.width / 30);
  pctx.beginPath();
  pctx.moveTo(a.x, a.y);
  pctx.lineTo(b.x + 0.01, b.y);
  pctx.stroke();
  pctx.restore();
}

// ------------------------------------------------------------------ preview + save

const mini = $('mini');
const previewImg = $('previewImg');
const BUBBLES = { idle: '', working: '正在整理文件…', confirm: '还有 3 个待确认', done: '都整理好了！' };

function currentDataUrl() {
  const size = Number($('petSize').value);
  if (mode === 'draw') return window.cutout.exportPet(draw, null, size);
  if (mode === 'photo') return original ? window.cutout.exportPet(photo, crop, size) : null;
  return chosen?.url;
}

function updatePreview() {
  clearTimeout(previewTimer);
  if (disposed) return;
  const url = currentDataUrl();
  $('emptyPreview').hidden = !!url;
  $('emptyPreview').textContent = mode === 'photo' ? (original ? '没有可见内容，请还原或重选' : '先选一张照片') :
    mode === 'draw' ? '先画点什么吧' : '正在读取形象…';
  mini.hidden = !url;
  if (url && previewImg.src !== url) previewImg.src = url;
  $('go').disabled = saving || !url || (embedded && mode === 'builtin' && chosen.id === current);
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
  $('miniBubble').hidden = !BUBBLES[b.dataset.s];
  $('miniBubble').textContent = BUBBLES[b.dataset.s];
  mini.querySelector('.mini-badge').hidden = b.dataset.s !== 'confirm';
});

$('go').addEventListener('click', async () => {
  const url = currentDataUrl();
  if (!url || saving || (embedded && mode === 'builtin' && chosen.id === current)) return;
  const selection = mode === 'builtin'
    ? chosen.id === 'builtin' ? {kind:'builtin'} : {kind:'saved', id:chosen.id}
    : {kind:'custom', source:mode, dataUrl:url};
  saving = true;
  $('go').disabled = true;
  root.inert = true;
  try {
    const result = await api.invoke('pet:save', selection);
    if (!result.ok) throw new Error(result.error || '保存失败');
    if (embedded) applied(result.url);
    else window.location.replace('../panel/index.html');
  } catch (err) {
    saving = false;
    root.inert = false;
    updatePreview();
    toast(err.message);
  }
});

if (embedded) $('closeEditor').onclick = $('cancelEditor').onclick = () => { if (!saving) close(); };
setPtool('crop');
switchMode(mode);
api.invoke('pet:choices').then(result => {
  if (disposed) return;
  if (!result.entries) return toast(result.error || '读取形象失败');
  choices = result.entries;
  current = result.current;
  chosen = choices.find(entry => entry.id === current) || choices[0];
  renderChoices();
  updatePreview();
}).catch(err => { if (!disposed) toast(err.message); });

return {
  get saving() { return saving; },
  dispose() {
    disposed = true;
    clearTimeout(previewTimer);
    clearTimeout(noticeTimer);
    root.remove();
  }
};
};

const startupEditor = document.getElementById('startupEditor');
if (startupEditor) window.mountCreator(startupEditor);
