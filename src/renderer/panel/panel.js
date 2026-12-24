(()=>{'use strict';
const { esc, toast, time, size, basename, rel } = window.ui;
const api = window.api;
const layouts = window.desktopUI;

const view = document.getElementById('view');
const titleEl = document.getElementById('title');
const subtitleEl = document.getElementById('subtitle');
const runBtn = document.getElementById('runBtn');
const runState = document.getElementById('runState');
document.getElementById('petHome').onclick = async () => {
  const result = await api.invoke('pet:home');
  toast(result.ok ? '桌宠已回到主屏幕右下方' : result.error);
};

let snap = null;
let tab = 'home';
let changing = false;
let refreshId = 0;
const choice = new Map(); // pending id -> { target, save, keyword }
let rulesDraft = null;
let rulesDirty = false;
let lastUndo = null; // { batchId, results }

// Keep the current view mounted, including filters, scroll position and
// unsaved rules. A new pet image never needs a file rescan.
const appearance = document.getElementById('appearanceDialog');
let editor = null;
function showPetImage({url}) {
  if (snap) snap.petUrl = url;
  document.getElementById('petThumb').src = url;
  const image = document.getElementById('settingsPet');
  if (image) image.src = url;
}
function openAppearance() {
  if (editor || document.querySelector('dialog[open]')) return;
  const mount = document.createElement('div');
  mount.className = 'pet-editor';
  appearance.append(mount);
  editor = window.mountCreator(mount, {
    close: () => appearance.close(),
    applied: () => {
      appearance.close();
      toast('已更换桌宠形象');
    },
  });
  appearance.showModal();
  mount.querySelector('[data-mode][aria-pressed=true]').focus({preventScroll:true});
}
appearance.addEventListener('cancel', e => { if (editor?.saving) e.preventDefault(); });
appearance.addEventListener('close', () => {
  editor?.dispose();
  editor = null;
});
document.getElementById('changePet').onclick = openAppearance;
api.on('pet:image', showPetImage);

const FIELD_LABEL = { name: '文件名', content: '内容' };

function ws() {
  return snap.workspaces[snap.activeWorkspace];
}

const preview = window.makePreview({ api, getState: () => snap, refresh, switchScope, configure, openDir, go, run });

async function refresh() {
  const seq = ++refreshId;
  const next = await api.invoke('app:snapshot');
  if (seq !== refreshId) return;
  if (!next.workspaces) return toast(next.error || '读取整理位置失败');
  if (snap && snap.activeWorkspace !== next.activeWorkspace) {
    preview.clear(true);
    choice.clear();
    rulesDirty = false;
    rulesDraft = lastUndo = null;
  }
  snap = next;
  document.getElementById('version').textContent='v'+snap.version;
  showPetImage({url:snap.petUrl});
  const active = snap.activeWorkspace;
  const isFolder = active.startsWith('folder-');
  document.querySelectorAll('#side [data-ws]').forEach(b => {
    const on = b.dataset.ws === active || (b.dataset.ws === 'pick' && isFolder);
    b.classList.toggle('on', on);
    b.setAttribute('aria-pressed', on);
    b.disabled = snap.running;
  });
  const list = document.getElementById('recentList');
  document.getElementById('recent').hidden = !snap.recent.length;
  list.innerHTML = '<option value="" disabled>最近使用</option>' + snap.recent.map(r =>
    '<option value="' + esc(r.id) + '">' + esc(r.name) + (r.count ? ' (' + r.count + ')' : '') + '  ·  ' + esc(r.path) + '</option>').join('');
  list.value = isFolder ? active : '';
  list.title = isFolder ? ws().scanDir : '最近使用的文件夹';
  list.disabled = snap.running;
  const nc = document.getElementById('navCount');
  nc.hidden = !ws().pending.length;
  nc.textContent = ws().pending.length;
  runState.textContent = snap.running ? snap.petStatus.text || '' : '';
  render();
}

function canLeaveRules() {
  if (tab === 'rules' && rulesDirty && !confirm('规则修改还没保存，确定离开吗？')) return false;
  return true;
}

function go(t) {
  if (t === 'appearance') return openAppearance();
  if (!snap || changing || document.querySelector('dialog[open]')) return;
  if (['pick','desktop','sample'].includes(t)) return switchScope(t === 'desktop' ? 'real' : t);
  if (t !== 'rules' && !canLeaveRules()) return;
  if (t !== 'rules') {
    rulesDraft = null;
    rulesDirty = false;
  }
  if (tab === 'home') preview.clear();
  tab = t;
  view.scrollTop = 0;
  render();
}

function render() {
  if (!snap) return;
  const isSample = snap.activeWorkspace === 'sample';
  runBtn.disabled = snap.running;
  runBtn.textContent = snap.running ? '整理中…' : '返回预览';
  runBtn.classList.toggle('primary', tab === 'home');
  document.querySelectorAll('#nav button').forEach(b => {
    b.classList.toggle('on', b.dataset.tab === tab);
    if (b.dataset.tab === tab) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  });
  const latest = ws().latest;
  document.getElementById('sandboxNote').hidden = !isSample;
  const layout = latest?.layout;
  const canRestore = latest?.count || layout?.undoable || layout?.retry;
  document.getElementById('restoreBar').hidden = tab !== 'confirm' || snap.running || !latest || !(canRestore || latest.undo);
  document.getElementById('restoreBar').classList.toggle('warn', !!layout?.warning || !!latest?.undo?.skipped);
  document.getElementById('restoreBtn').hidden = !canRestore;
  document.getElementById('restoreBtn').textContent = layout?.retry && !latest?.count ? '重试图标恢复' : '↶ 恢复原样';
  document.getElementById('openOutput').hidden = !latest?.count;
  document.getElementById('openOutput').textContent = latest?.topics?'打开所在位置':'打开归档目录';
  document.getElementById('restoreInfo').textContent = layout?.only
    ? (layout.phase==='restored' ? '已恢复桌面布局' : '本批只调整图标，没有移动文件')
    : latest?.count
    ? (latest.undo ? '还有 ' + latest.count + ' 个文件未恢复，原因见记录' : '本批已归档 ' + latest.count + ' 个文件')
    : (layout?.phase==='restored' && !layout.warning ? '文件和图标位置已恢复' : '文件已恢复到整理前的位置');
  const label = isSample ? '样例体验' : snap.activeWorkspace === 'real' ? '我的桌面' : '指定文件夹';
  subtitleEl.textContent = tab === 'home' ? (isSample ? '独立样例目录' : '确认后才会移动文件') :
    snap.activeWorkspace.startsWith('folder-') ? ws().scanDir : label;
  subtitleEl.title = ws().scanDir;
  ({ home: preview.render, confirm: renderConfirm, history: renderHistory, rules: renderRules, settings: renderSettings })[tab]();
}

async function openDir(target) {
  const r = await api.invoke('shell:open', { target });
  if (!r.ok) toast(r.error || '无法打开文件夹');
}

async function switchScope(id) {
  if (snap.running || changing || !canLeaveRules()) return;
  changing = true;
  const r = id === 'pick' ? await api.invoke('workspace:pick') : await api.invoke('workspace:activate', {workspace:id});
  changing = false;
  if (!r.ok) {
    const recent = document.getElementById('recentList');
    recent.value = snap.activeWorkspace.startsWith('folder-') ? snap.activeWorkspace : '';
    if (!r.canceled) toast(r.error, 4500);
    return;
  }
  preview.clear();
  rulesDirty = false;
  rulesDraft = null;
  tab = 'home';
  view.scrollTop = 0;
  await refresh();
}

async function configure(patch) {
  if (snap.running || changing) return;
  const workspace = snap.activeWorkspace;
  changing = true;
  if (patch === 'pick') {
    const pick = await api.invoke('dialog:folder', { defaultPath: ws().scanDir, title: '选择归档位置（分类文件夹会建在这里）' });
    if (!pick.ok) { changing = false; return; }
    patch = { targetRoot: pick.path };
  }
  const r = await api.invoke('settings:update', { workspace, patch });
  changing = false;
  if (!r.ok) { toast(r.error, 4000); return refresh(); }
  preview.clear();
  tab = 'home';
  await refresh();
}

async function run(opts) {
  if (changing || snap.running) return;
  changing = true;
  const workspace = snap.activeWorkspace;
  runBtn.disabled = true;
  const r = await api.invoke('organize:start', { workspace, ...opts });
  changing = false;
  preview.clear(!opts.iconsOnly);
  choice.clear();
  if (r.unchanged) {
    toast('图标已按所选方式排列，没有改动。');
    return refresh();
  }
  if (!r.ok) toast('没有完成整理：' + r.error, 5000);
  tab = r.ok ? 'confirm' : 'home';
  view.scrollTop = 0;
  await refresh();
}

document.getElementById('openOutput').onclick = () => openDir(ws().latest.targetRoot);

// ------------------------------------------------------------------ 待确认

function extTag(ext) {
  const e = (ext || '').replace('.', '');
  return `<span class="ext ${esc(e)}">${esc(e || '?')}</span>`;
}

function stem(name) {
  return name.replace(/\.[^.]+$/, '').replace(/[_\-\s]*(\(\d+\)|v\d+|\d{4,}|副本|copy)$/i, '').trim() || name;
}

const restoreDialog = document.getElementById('restoreDialog');
const restoreYes = document.getElementById('restoreYes');
let request;
function showRestore(batchId, count, layout, topics=false) {
  request = { workspace: snap.activeWorkspace, batchId };
  document.getElementById('restoreTitle').textContent = count ? '恢复到整理前？' : '恢复桌面图标位置？';
  document.getElementById('restoreSummary').textContent = count
    ? ws().scanDir + ' · 将尝试放回 ' + count + ' 个文件。' +
      (topics ? '仅移除本批新建且已清空的主题目录，已有目录和新增内容都会保留。' : '')
    : '这次只恢复图标位置，不会移动文件。';
  document.getElementById('restoreFiles').hidden = !count;
  const note=document.getElementById('restoreLayout');
  note.hidden=snap.activeWorkspace!=='real';
  note.textContent=layout?.saved
    ? '将按整理前的记录恢复本批调整过的图标，并核对坐标。新图标会保留，原位置被占用时可稍后重试。'+
      (layout.overlap?'整理前有 '+layout.overlap+' 个图标与其他图标重叠，将跳过冲突的位置。':'')
    : '本批没有图标位置记录，只恢复文件。';
  restoreDialog.showModal();
}
document.getElementById('restoreBtn').onclick = () => showRestore(ws().latest.id, ws().latest.count,ws().latest.layout,ws().latest.topics);
document.getElementById('restoreCancel').onclick = () => restoreDialog.close();
restoreDialog.addEventListener('cancel',e=>{if (restoreYes.disabled) e.preventDefault();});
restoreYes.onclick = async () => {
  restoreYes.disabled = document.getElementById('restoreCancel').disabled = true;
  restoreYes.textContent = '恢复并核对中…';
  const payload = request;
  try {
    const r = await api.invoke('history:undo', payload);
    if (!r.ok) return toast(r.error);
    lastUndo = { batchId: payload.batchId, results: r.results };
    const ok = r.results.filter(x => x.ok).length;
    const skipped = r.results.length - ok;
    if (skipped || r.layout?.warning) tab = 'history';
    preview.clear(true);
    await refresh();
    const message = ok || skipped ? '已恢复 ' + ok + ' 个文件' + (skipped ? '，跳过 ' + skipped + ' 个' : '') : '';
    toast([message,r.layout?.warning ? '图标详情见整理记录' : r.layout?.phase==='restored' ? '已恢复图标位置' : ''].filter(Boolean).join('，') || '已核对整理记录');
  } finally {
    restoreYes.disabled = document.getElementById('restoreCancel').disabled = false;
    restoreYes.textContent = '确认恢复';
    restoreDialog.close();
  }
};
function topicResults(batch) {
  if (!batch?.topics || (batch.undo && !batch.count)) return '';
  const groups=batch.topics.filter(t=>t.moved);
  const paths=groups.map(t=>'<button class="small" data-topic-path="'+esc(t.target)+'" title="'+esc(t.target)+'">'+
    esc(t.name)+' · '+t.moved+' 个 ↗</button>').join('');
  const failures=(batch.failures||[]).map(f=>'<p class="bad">'+esc(f.name)+' · '+esc(f.error)+'</p>').join('');
  return '<div class="card topic-result"><b>'+ (batch.count?'已归档到 '+groups.length+' 个主题文件夹':'没有成功归档的文件')+
    '</b><p class="muted">'+esc(batch.targetRoot)+' · 未选的 '+(batch.summary?.excluded||0)+' 个文件留在原处</p>'+
    '<div class="row">'+paths+'</div>'+failures+'</div>';
}
view.addEventListener('click',e=>{
  const button=e.target.closest('[data-topic-path]');
  if (button) openDir(button.dataset.topicPath);
});
function renderConfirm() {
  titleEl.textContent = ws().latest ? '整理结果' : '待确认';
  const list = ws().pending;
  const topics=topicResults(ws().latest);
  const info = layouts.result(ws().latest?.layout)+topics;
  if (!list.length) {
    const latest = ws().latest;
    const result = latest?.layout?.only ? '本批没有移动文件。' : latest?.count ? '已归档到 ' + latest.targetRoot :
      latest?.undo ? '文件已返回 ' + ws().scanDir :
      snap.activeWorkspace === 'sample' ? '从「样例体验」开始试用。' : '可在整理预览中查看文件去向。';
    view.innerHTML = info + (topics ? '' : '<div class="empty"><b>没有待确认的文件</b>' +
      '<p class="result-path">' + esc(result) + '</p></div>');
    return;
  }
  const root = ws().targetRoot;
  view.innerHTML = info + `<div class="bar"><span class="muted">还有 ${list.length} 个文件待确认，暂时保留在原处。</span></div>` + list.map((p) => {
    const st = choice.get(p.id) || { target: (p.candidates[0] || {}).target || '', save: false, keyword: stem(p.name) };
    choice.set(p.id, st);
    const cands = p.candidates.slice();
    if (st.target && !cands.some((c) => c.target === st.target)) cands.push({ target: st.target, label: rel(root, st.target), reason: '你选择的文件夹', custom: true });
    const tagCls = p.code === 'unreadable' || p.code === 'move-failed' ? 'bad' : p.code === 'multiple' ? 'warn' : '';
    const codeLabel = { multiple: '多个去向', 'no-match': '缺少依据', unreadable: '无法识别', 'move-failed': '移动失败' }[p.code] || p.code;
    return `<article class="card pending" data-id="${esc(p.id)}">
      <div class="row">${extTag(p.ext)}<h3>${esc(p.name)}</h3><span class="tag ${tagCls}">${esc(codeLabel)}</span>
        <div class="spacer"></div><button class="ghost small" data-act="reveal">在文件夹中显示</button></div>
      <div class="reason">${esc(p.reason)}</div>
      ${p.evidence.length ? `<ul class="evidence">${[...new Set(p.evidence.map(e => e.text))].map(text => `<li>${esc(text)}</li>`).join('')}</ul>` : ''}
      <div class="choices">
        ${cands.map((c) => `<label class="choice ${st.target === c.target ? 'on' : ''}">
          <input type="radio" name="t_${esc(p.id)}" value="${esc(c.target)}" ${st.target === c.target ? 'checked' : ''}>
          <div><div><b>${esc(c.label || c.target)}</b> ${c.byType ? '<span class="tag">按类型建议</span>' : c.custom ? '<span class="tag accent">自选</span>' : '<span class="tag ok">规则候选</span>'}</div>
          <div class="why">${esc(c.reason || '')}</div><div class="faint path" style="display:inline-block;margin-top:2px">${esc(c.target)}</div></div>
        </label>`).join('')}
        <div>${snap.activeWorkspace === 'sample' ? '' : '<button class="small" data-act="pick">选择其他文件夹…</button>'}</div>
      </div>
      <div class="saverule ${st.save ? '' : 'off'}">
        <label class="row"><input type="checkbox" data-act="save" ${st.save ? 'checked' : ''}> 下次自动归档</label>
        ${st.save ? `<span>文件名或内容包含</span><input type="text" data-act="kw" aria-label="规则关键词" value="${esc(st.keyword)}">
          <span>的 ${esc(p.ext || '同类')} 文件放入这个文件夹</span>` : ''}
      </div>
      <div class="row">
        <button class="primary" data-act="ok" ${st.target ? '' : 'disabled'}>确认移动</button>
        <button data-act="leave">留在原处</button>
        </div>
    </article>`;
  }).join('');
}

view.addEventListener('change', (e) => {
  const card = e.target.closest('.pending');
  if (!card) return;
  const st = choice.get(card.dataset.id);
  if (e.target.type === 'radio') {
    st.target = e.target.value;
    render();
  } else if (e.target.dataset.act === 'save') {
    st.save = e.target.checked;
    render();
  }
});
view.addEventListener('input', (e) => {
  const card = e.target.closest('.pending');
  if (card && e.target.dataset.act === 'kw') choice.get(card.dataset.id).keyword = e.target.value;
});

view.addEventListener('click', async (e) => {
  const btn = e.target.closest('button[data-act]');
  if (!btn) return;
  const card = btn.closest('.pending');
  if (card) return onPendingAction(btn, card);
});

async function onPendingAction(btn, card) {
  const id = card.dataset.id;
  const p = ws().pending.find((x) => x.id === id);
  const st = choice.get(id);
  const act = btn.dataset.act;
  if (act === 'reveal') return api.invoke('shell:reveal', { target: p.path });
  if (act === 'pick') {
    const r = await api.invoke('dialog:folder', { defaultPath: st.target || ws().targetRoot, title: `把「${p.name}」放到…` });
    if (r.ok) {
      st.target = r.path;
      render();
    }
    return;
  }
  if (act === 'leave') {
    await api.invoke('pending:leave', { workspace: snap.activeWorkspace, id });
    toast(`「${p.name}」留在原处`);
    return;
  }
  if (act === 'ok') {
    btn.disabled = true;
    btn.textContent = '正在移动…';
    const saveRule = st.save && st.keyword.trim() ? { keyword: st.keyword.trim(), exts: p.ext ? [p.ext] : [] } : null;
    const r = await api.invoke('pending:confirm', { workspace: snap.activeWorkspace, id, targetDir: st.target, saveRule });
    if (r.ok) {
      choice.delete(id);
      toast(r.rule ? `已移动，并保存规则「${r.rule.name}」` : `已移动到 ${rel(ws().targetRoot, st.target)}`);
    } else {
      btn.disabled = false;
      btn.textContent = '确认移动';
      toast(`没有移动：${r.error}`, 4000);
    }
  }
}

// ------------------------------------------------------------------ 整理记录

const STATUS = {
  moved: ['ok', '已归档'],
  undone: ['', '已撤回'],
  failed: ['bad', '失败'],
  moving: ['warn', '执行中'],
};

let historyLayouts = new Map();
async function renderHistory() {
  titleEl.textContent = '整理记录';
  const wsName = snap.activeWorkspace;
  const r = await api.invoke('history:list', { workspace: wsName });
  if (tab !== 'history' || snap.activeWorkspace !== wsName) return;
  const batches = r.batches || [];
  historyLayouts = new Map(batches.map(b=>[b.id,b.layout]));
  if (!batches.length) {
    view.innerHTML = `<div class="empty">还没有整理记录。</div>`;
    return;
  }
  const latestUndoable = batches[0];
  view.innerHTML = batches.map((b, batchIndex) => {
    const root = b.targetRoot || ws().targetRoot;
    const moved = b.items.filter((i) => i.status === 'moved').length;
    const undone = b.items.filter((i) => i.status === 'undone').length;
    const failed = b.items.filter((i) => i.status === 'failed').length;
    const s = b.summary || {};
    const resultMap = lastUndo && lastUndo.batchId === b.id ? Object.fromEntries(lastUndo.results.map((x) => [x.id, x])) : {};
    return `<article class="card batch" data-batch="${esc(b.id)}">
      <div class="batch-head">
        <b>${esc(b.label)}</b><span class="faint">${esc(time(b.createdAt))}</span>
        ${b === latestUndoable ? '<span class="tag accent">最近一批</span>' : ''}
        <div class="spacer"></div>
        ${moved ? `<span class="tag ok">已归档 ${moved}</span>` : ''}
        ${undone ? `<span class="tag">已撤回 ${undone}</span>` : ''}
        ${failed ? `<span class="tag bad">失败 ${failed}</span>` : ''}
        ${s.pending ? `<span class="tag warn">当时待确认 ${s.pending}</span>` : ''}
        ${s.skipped ? `<span class="tag" title="文件夹、快捷方式等">跳过 ${s.skipped}</span>` : ''}
        <button class="small" data-act="openroot" data-root="${esc(root)}" ${b.layout?.only?'hidden':''}>${b.topics?'打开所在位置':'打开归档目录'}</button>
        <button class="small danger" data-act="undo" data-topics="${!!b.topics}" data-count="${moved}" ${moved || b.layout?.undoable || b.layout?.retry ? '' : 'hidden'}>${moved?'恢复这批':b.layout?.retry?'重试图标恢复':'恢复图标位置'}</button>
      </div>
      <div class="history-path">${esc(b.scanDir)}${b.layout?.only ? '' : ' → '+esc(b.topics?b.topics.map(t=>t.name).join('、'):root)}</div>
      ${layouts.result(b.layout)}
      ${b.undo && !b.layout?.only ? `<div class="faint" style="padding:0 16px 10px">${esc(time(b.undo.at))} 撤回：恢复 ${undone} 个${b.undo.skipped ? `，跳过 ${b.undo.skipped} 个（原因见下表）` : ''}</div>` : ''}
      ${b.items.length ? `<details class="batch-files" ${!batchIndex || failed || b.undo?.skipped ? 'open' : ''}>
      <summary>文件明细 · ${b.items.length}</summary>
      <table class="items"><thead><tr><th>文件</th><th>去向</th><th>状态</th><th>依据</th><th></th></tr></thead><tbody>
        ${b.items.map((it, itemIndex) => {
          const [cls, label] = STATUS[it.status] || ['', it.status];
          const undoRes = resultMap[it.id];
          const sub = it.error || it.undoNote || it.note;
          const detailId = 'path-' + batchIndex + '-' + itemIndex;
          const destination = it.dest || it.targetDir;
          const unchanged = it.dest && basename(it.dest) === it.name;
          const folder = unchanged ? it.dest.slice(0,-it.name.length-1) : destination;
          const display = rel(root, folder);
          return `<tr data-item="${esc(it.id)}">
            <td class="name"><button class="path-toggle" data-act="paths" aria-expanded="false" aria-controls="${detailId}" title="查看完整路径和依据">${esc(it.name)}</button></td>
            <td class="where" title="${esc(destination)}">${esc(display === '.' ? '归档根目录' : display)}</td>
            <td><span class="tag ${cls}">${esc(label)}</span>${it.decidedBy === 'user' ? ' <span class="tag accent">你确认</span>' : ''}
              ${sub ? `<div class="sub ${it.error || it.undoNote ? 'bad' : ''}">${esc(it.undoNote ? `撤回跳过：${it.undoNote}` : sub)}</div>` : ''}
              ${undoRes && undoRes.ok ? '<div class="sub">刚刚已恢复</div>' : ''}</td>
            <td class="where">${esc(it.reason)}</td>
            <td>${it.status === 'moved' ? `<button class="ghost small" data-act="reveal" data-path="${esc(it.dest)}">定位</button>` : it.status === 'undone' ? `<button class="ghost small" data-act="reveal" data-path="${esc(it.src)}">定位</button>` : ''}</td>
          </tr>
          <tr class="path-detail" id="${detailId}" hidden><td colspan="5">
            <div>原位置　${esc(it.src)}</div>
            <div>归档到　${esc(destination)}</div>
            ${(it.evidence || []).map(e => `<div class="sub">${esc(e.text)}</div>`).join('')}
          </td></tr>`;
        }).join('')}
      </tbody></table></details>` : '<div class="faint" style="padding:0 16px 12px">这一批没有移动任何文件。</div>'}
    </article>`;
  }).join('');
}

view.addEventListener('click', async (e) => {
  const btn = e.target.closest('button[data-act]');
  if (!btn || !btn.closest('.batch')) return;
  const batchId = btn.closest('.batch').dataset.batch;
  if (btn.dataset.act === 'paths') {
    const detail = document.getElementById(btn.getAttribute('aria-controls'));
    detail.hidden = !detail.hidden;
    btn.setAttribute('aria-expanded', !detail.hidden);
    return;
  }
  if (btn.dataset.act === 'reveal') return api.invoke('shell:reveal', { target: btn.dataset.path });
  if (btn.dataset.act === 'openroot') {
    const r = await api.invoke('shell:open', { target: btn.dataset.root });
    if (!r.ok) toast(r.error || '打不开这个目录');
    return;
  }
  if (btn.dataset.act === 'undo') {
    showRestore(batchId, Number(btn.dataset.count), historyLayouts.get(batchId),btn.dataset.topics==='true');
  }
});

// ------------------------------------------------------------------ 规则

function blankRule() {
  return { id: `r_${Math.random().toString(36).slice(2, 9)}`, name: '新规则', enabled: true, keywords: [], fields: ['name', 'content'], exts: [], target: '' };
}

function ruleSummary(rule) {
  const keywords = (rule.keywords || []).join('、');
  const types = (rule.exts || []).join('、');
  const conditions = [keywords, types].filter(Boolean).join(' · ') || '未设置条件';
  const target = rule.target || '未设置去向';
  return '<span><b>' + esc(rule.name || '未命名规则') + '</b><small title="' + esc(conditions) + '">' +
    esc(conditions) + '</small></span><span class="rule-arrow">→</span><span class="rule-target" title="' +
    esc(target) + '">' + esc(target) + '</span>';
}

function renderRules(openIndex = -1) {
  titleEl.textContent = '分类规则';
  if (!rulesDraft) rulesDraft = JSON.parse(JSON.stringify(ws().rules));
  view.innerHTML = `
    <div class="callout">规则只在当前位置生效。匹配多个去向的文件会留给你确认。</div>
    <div class="bar rules-actions">
      <button id="addRule">＋ 新建规则</button>
      <div class="spacer"></div>
      <span id="dirtyNote" class="faint" ${rulesDirty ? '' : 'hidden'}>未保存</span>
      <button id="revertRules" ${rulesDirty ? '' : 'disabled'}>放弃修改</button>
      <button id="saveRules" class="primary" ${rulesDirty ? '' : 'disabled'}>保存规则</button>
    </div>
    ${rulesDraft.length ? '' : '<div class="empty">还没有规则。确认文件时勾选「下次自动归档」也会生成规则。</div>'}
    ${rulesDraft.map((r, i) => `
    <div class="card rule ${r.enabled ? '' : 'disabled'}" data-i="${i}">
      <label class="switch" title="允许自动执行"><input type="checkbox" aria-label="启用规则 ${esc(r.name)}" data-k="enabled" ${r.enabled ? 'checked' : ''}><span></span></label>
      <details name="editRule" ${openIndex === i ? 'open' : ''}>
        <summary>${ruleSummary(r)}</summary>
        <div class="fields">
          <label class="f">规则名称<input type="text" data-k="name" value="${esc(r.name)}"></label>
          <label class="f">目标文件夹（相对或完整路径）
            <span class="row"><input type="text" data-k="target" value="${esc(r.target)}" style="flex:1"><button class="small" data-act="pickTarget">选择…</button></span></label>
          <label class="f">关键词（匹配任一项）<input type="text" data-k="keywords" value="${esc((r.keywords || []).join(', '))}" placeholder="如：A102, 华星科技"></label>
          <label class="f">文件类型（留空不限）<input type="text" data-k="exts" value="${esc((r.exts || []).join(', '))}" placeholder="如：.pdf, .docx"></label>
        </div>
        <div class="opts" style="margin-top:8px">
          <span class="muted">查找范围</span>
          ${['name', 'content'].map((f) => `<label class="row"><input type="checkbox" data-field="${f}" ${(r.fields || []).includes(f) ? 'checked' : ''}> ${FIELD_LABEL[f]}</label>`).join('')}
          <span class="faint">多个值用逗号分隔</span>
          <div class="spacer"></div>
          <button class="ghost small danger" data-act="delRule">删除规则</button>
        </div>
      </details>
    </div>`).join('')}`;
}

function markDirty() {
  rulesDirty = true;
  const s = document.getElementById('saveRules');
  const rv = document.getElementById('revertRules');
  document.getElementById('dirtyNote').hidden = false;
  if (s) s.disabled = false;
  if (rv) rv.disabled = false;
}

view.addEventListener('input', (e) => {
  const card = e.target.closest('.rule');
  if (!card || !rulesDraft) return;
  const r = rulesDraft[Number(card.dataset.i)];
  const k = e.target.dataset.k;
  if (!k || k === 'enabled') return;
  if (k === 'keywords' || k === 'exts') r[k] = e.target.value.split(/[,，、;；]/).map((s) => s.trim()).filter(Boolean);
  else r[k] = e.target.value;
  card.querySelector('summary').innerHTML = ruleSummary(r);
  if (k === 'name') card.querySelector('[data-k=enabled]').setAttribute('aria-label','启用规则 ' + r.name);
  markDirty();
});
view.addEventListener('change', (e) => {
  const card = e.target.closest('.rule');
  if (!card || !rulesDraft) return;
  const r = rulesDraft[Number(card.dataset.i)];
  if (e.target.dataset.k === 'enabled') {
    r.enabled = e.target.checked;
    card.classList.toggle('disabled', !r.enabled);
    markDirty();
  } else if (e.target.dataset.field) {
    const f = e.target.dataset.field;
    r.fields = (r.fields || []).filter((x) => x !== f);
    if (e.target.checked) r.fields.push(f);
    markDirty();
  }
});
view.addEventListener('click', async (e) => {
  if (e.target.id === 'addRule') {
    rulesDraft.unshift(blankRule());
    markDirty();
    renderRules(0);
    view.scrollTop = 0;
    return view.querySelector('[data-k=name]').select();
  }
  if (e.target.id === 'revertRules') {
    rulesDraft = null;
    rulesDirty = false;
    return renderRules();
  }
  if (e.target.id === 'saveRules') {
    const r = await api.invoke('rules:save', { workspace: snap.activeWorkspace, rules: rulesDraft });
    if (!r.ok) return toast(r.error, 4000);
    rulesDraft = null;
    rulesDirty = false;
    toast('规则已保存');
    return refresh();
  }
  const btn = e.target.closest('button[data-act]');
  const card = e.target.closest('.rule');
  if (!btn || !card) return;
  const i = Number(card.dataset.i);
  if (btn.dataset.act === 'delRule') {
    if (!confirm(`删除规则「${rulesDraft[i].name}」？`)) return;
    rulesDraft.splice(i, 1);
    markDirty();
    renderRules();
  } else if (btn.dataset.act === 'pickTarget') {
    const res = await api.invoke('dialog:folder', { defaultPath: ws().targetRoot, title: '规则的目标文件夹' });
    if (!res.ok) return;
    const r = rel(ws().targetRoot, res.path);
    const field = card.querySelector('[data-k=target]');
    field.value = r;
    field.dispatchEvent(new Event('input', {bubbles:true}));
  }
});

// ------------------------------------------------------------------ 设置

function renderSettings() {
  titleEl.textContent = '设置';
  const w = ws();
  const isSample = snap.activeWorkspace === 'sample';
  view.innerHTML = `
    <div class="section pet-setting row">
      <img id="settingsPet" src="${esc(snap.petUrl)}" alt="">
      <h2>桌宠形象</h2><div class="spacer"></div>
      <button data-act="creator">更换形象</button>
    </div>
    <div class="card section">
      <h2>${isSample ? '样例桌面' : '扫描范围'}</h2>
      <div class="muted">只读取本层文件，跳过文件夹、快捷方式和系统项。</div>
      <div class="line"><span class="path">${esc(w.scanDir)}</span>
        <button class="small" data-act="openScan">打开</button>
        ${isSample ? '' : '<button class="small" data-act="pickScan">更换…</button><button class="small ghost" data-act="resetScan">恢复为系统桌面</button>'}</div>
    </div>
    <div class="card section">
      <h2>归档根目录</h2>
      <div class="muted">集中归档时，分类文件夹会建在这里。</div>
      <div class="line"><span class="path">${esc(w.targetRoot)}</span>
        <button class="small" data-act="openRoot">打开</button>
        ${isSample ? '' : '<button class="small" data-act="pickRoot">更换…</button>'}</div>
    </div>
    ${isSample ? `<div class="card section">
      <h2>重置样例</h2>
      <div class="muted">还原样例文件、分类规则和整理记录。</div>
      <div class="line"><button data-act="resetSample">重置样例</button></div>
    </div>` : ''}
    <div class="card section">
      <h2>隐私</h2>
      <div class="muted">文件识别和图片处理都在本机完成。整理记录会保留，重启后仍可撤回。</div>
    </div>`;
}

view.addEventListener('click', async (e) => {
  const btn = e.target.closest('.section button[data-act]');
  if (!btn) return;
  const w = ws();
  const act = btn.dataset.act;
  if (act === 'creator') return openAppearance();
  if (act === 'openScan') api.invoke('shell:open', { target: w.scanDir });
  if (act === 'openRoot') {
    const r = await api.invoke('shell:open', { target: w.targetRoot });
    if (!r.ok) toast('归档目录还不存在，第一次归档时会自动创建');
  }
  if (act === 'pickScan') return switchScope('pick');
  if (act === 'pickRoot') return configure('pick');
  if (act === 'resetScan') return switchScope('real');
  if (act === 'resetSample') {
    const r = await api.invoke('sample:reset');
    toast(r.ok ? '样例已重置' : r.error);
    choice.clear();
    rulesDraft = null;
  }
});

document.getElementById('nav').addEventListener('click', e => {
  const b = e.target.closest('button[data-tab]');
  if (b) go(b.dataset.tab);
});
document.addEventListener('click', e => {
  const b = e.target.closest('button[data-ws]');
  if (b) switchScope(b.dataset.ws);
});
document.getElementById('recentList').onchange = e => switchScope(e.target.value);
runBtn.onclick = () => tab === 'home' ? preview.submit() : go('home');

api.on('data:changed', () => {
  if (changing && !runBtn.disabled) return;
  if (tab === 'rules' && rulesDirty) return;
  refresh();
});
api.on('pet:status', s => {
  if (!snap) return;
  runState.textContent = s.state === 'working' ? s.text : '';
});
api.on('panel:goto', go);

async function init() {
  const target = new URLSearchParams(location.search).get('tab') || 'home';
  const command = ['desktop', 'sample', 'pick'].includes(target);
  if (command) {
    snap = await api.invoke('app:snapshot');
    await switchScope(target === 'desktop' ? 'real' : target);
    if (!titleEl.textContent) await refresh();
  } else {
    // A tray-only appearance change should not trigger a file preview.
    tab = target === 'appearance' ? 'settings' :
      ['history','rules','settings','confirm'].includes(target) ? target : 'home';
    await refresh();
    if (target === 'appearance') openAppearance();
  }
}
init();

})();
