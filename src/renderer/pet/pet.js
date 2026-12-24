'use strict';
const stage = document.getElementById('stage');
const pet = document.getElementById('pet');
const wrap = document.getElementById('petWrap');
const bubble = document.getElementById('bubble');
const bubbleText = document.getElementById('bubbleText');
const progress = document.getElementById('progress');
const badge = document.getElementById('badge');

let status = { state: 'idle', text: '' };
let hintTimer = null;

function render() {
  stage.dataset.state = status.state;
  const text = status.text || '';
  bubble.hidden = !text;
  bubbleText.textContent = text;
  progress.hidden = status.state !== 'working' || !status.progress;
  progress.firstElementChild.style.width = `${Math.round((status.progress || 0) * 100)}%`;
  const showBadge = status.state === 'confirm' && status.count > 0;
  badge.hidden = !showBadge;
  badge.textContent = status.count > 99 ? '99+' : String(status.count || 0);
}

function flashHint(text) {
  if (status.text || status.state !== 'idle') return;
  bubble.hidden = false;
  bubbleText.textContent = text;
  clearTimeout(hintTimer);
  hintTimer = setTimeout(render, 2200);
}

window.api.invoke('pet:get').then((r) => {
  pet.src = r.url;
  status = r.status || status;
  render();
});
window.api.on('pet:image', ({ url }) => { pet.src = url; });
window.api.on('pet:status', (s) => {
  clearTimeout(hintTimer);
  status = s;
  // Restart the "done" animation even if we were already done.
  if (s.state === 'done') {
    stage.dataset.state = 'idle';
    void stage.offsetWidth;
  }
  render();
});

// The main process owns both the cursor coordinates and click threshold.
let pointer = null;
wrap.addEventListener('pointerdown', (e) => {
  if (e.button !== 0 || !e.isPrimary || pointer !== null) return;
  wrap.setPointerCapture(e.pointerId);
  pointer = e.pointerId;
  // Capture the grip before IPC. A fast drag can finish before the main
  // process first reads the cursor. Only this initial local offset is used.
  window.api.send('pet:dragStart', {x:e.clientX, y:e.clientY});
});
function endDrag(id, cancelled) {
  if (pointer === null || id !== pointer) return;
  pointer = null;
  if (wrap.hasPointerCapture(id)) wrap.releasePointerCapture(id);
  window.api.send('pet:dragEnd', { cancelled });
}
wrap.addEventListener('pointermove', (e) => {
  if (e.pointerId !== pointer) return;
  if (!(e.buttons & 1)) return endDrag(e.pointerId, true);
  window.api.send('pet:dragMove');
});
wrap.addEventListener('pointerup', e => endDrag(e.pointerId, false));
wrap.addEventListener('pointercancel', e => endDrag(e.pointerId, true));
wrap.addEventListener('lostpointercapture', e => endDrag(e.pointerId, true));
window.addEventListener('blur', () => endDrag(pointer, true));
wrap.addEventListener('contextmenu', (e) => {
  e.preventDefault();
  window.api.send('pet:menu');
});
wrap.addEventListener('mouseenter', () => flashHint('点我预览 · 右键选文件夹'));
bubble.addEventListener('click', () => {
  window.api.send('pet:click');
});
bubble.addEventListener('contextmenu', (e) => {
  e.preventDefault();
  window.api.send('pet:menu');
});
