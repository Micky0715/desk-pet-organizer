'use strict';
// All rows come from the main process. The only returned choices are IDs from
// that preview. A directory switch or rule edit retires the whole selection.
window.makePreview = ({ api, getState, refresh, switchScope, configure, openDir, go, run, restore }) => {
  const { esc, size, rel, basename, toast } = window.ui;
  const $ = id => document.getElementById(id);
  const view = $('view');
  const button = $('runBtn');
  const ws = () => getState().workspaces[getState().activeWorkspace];
  const sample = () => getState().activeWorkspace === 'sample';
  const dialog = $('moveDialog');
  let generation = 0, plan = null, loading = false, error = '', filter = 'move', query = '', page = 0;
  let chosen = new Set(), marked=new Set(), submission, remembered;
  let archiveMode='central', ocr=false, editor=null, reviewing=false;
  const byTopic=()=>archiveMode==='topics' && !sample();
  const topicUI=window.topicUI;
  let expanded = false, optionsOpen = false;
  const layouts = window.desktopUI;
  const pageSize = 80;

  function clear(resetSelection = false) {
    if (resetSelection) { remembered = null; expanded = optionsOpen = false; archiveMode='central'; ocr=false; }
    if ($('topicPicker').open) $('topicPicker').close();
    $('pickerFiles').replaceChildren();
    $('pickerFiles').onchange=$('pickerName').oninput=$('pickerQuery').oninput=$('pickerYes').onclick=null;
    reviewing=view.inert=false;
    editor=null;
    generation++;
    if (loading) api.invoke('scan:cancel');
    loading = false;
    plan = null;
    error = query = '';
    chosen.clear();
    marked.clear();
    page = 0;
    if (dialog.open) dialog.close();
    $('moveSummary').replaceChildren();
    $('moveLayout').replaceChildren();
    submission=null;
  }

  function rememberSelection() {
    remembered = { workspace: getState().activeWorkspace,
      files: new Set(plan.move.filter(row => chosen.has(row.id)).map(row => row.name)) };
  }

  function locationRow(source) {
    const w = ws();
    const dir = source ? w.scanDir : w.targetRoot;
    const icon = source
      ? '<circle cx="12" cy="10" r="3"/><path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 0 1 16 0Z"/>'
      : '<path d="M3 7V5h7l2 3h9v11H3ZM3 10h18"/>';
    const target = byTopic() && !source;
    return '<div class="location">' +
      '<svg viewBox="0 0 24 24" aria-hidden="true">' + icon + '</svg>' +
      '<span class="loc-label">' + (source ? '整理位置' : '归档到') + '</span>' +
      (target ? '<span class="loc-description">确认后在当前目录创建主题文件夹</span>' :
      '<div class="loc-path" title="' + esc(dir) + '"><bdi dir="ltr">' + esc(dir) + '</bdi></div>') +
      (sample() || target ? '' : '<div class="loc-actions">' +
        (source ? '<button class="small ghost" data-home="open">打开</button>' :
          !w.isDefaultTarget ? '<button class="small ghost" data-home="reset">恢复默认</button>' : '') +
        '<button class="small ghost" data-home="' + (source ? 'pick' : 'output') + '" aria-label="' +
        (source ? '更换整理文件夹' : '更改归档位置') + '">更改</button></div>') + '</div>';
  }

  function recent(w) {
    const b=w.latest;
    if (!b) return '';
    const undoable=b.count || b.layout?.undoable || b.layout?.retry;
    let info;
    if (b.undo) {
      const outstanding=b.undo.skipped || b.count;
      info=outstanding?outstanding+' 项未恢复':b.layout?.only?'':('已恢复 '+b.undo.restored+' 个文件');
    } else if (b.layout?.only) info='';
    else {
      info=b.count+' 个已归档';
      if (b.summary?.interrupted) info+=' · 整理中断';
      if (b.failures?.length) info+=' · '+b.failures.length+' 项需核对';
    }
    if (b.layout?.warning || b.layout?.retry) info+=(info?' · ':'')+
      (b.layout.retry && Number.isInteger(b.layout.verified)?'图标已核对 '+b.layout.verified+' / '+b.layout.total:'图标需核对');
    else if (b.layout?.only) info=b.layout.phase==='restored'?'已恢复布局':'已调整布局';
    return '<div class="recent-summary"><span>上次 · '+esc(window.ui.time(b.createdAt))+' · '+esc(info)+'</span>'+
      '<button class="small ghost" data-home="history">查看记录</button>'+
      (undoable?'<button class="small" data-home="restore">'+(b.layout?.retry && !b.count?'重试图标恢复':'恢复原样')+'</button>':'')+'</div>';
  }

  function optionBar(w, topics, busy) {
    const type = topics ? '识别图片文字' : '按类型补充分类';
    const hint = topics ? '在本机读取图片和扫描件，耗时较长。' :
      '优先使用规则，仅对未匹配的常见文件按类型归档。';
    const checkbox = topics ? 'id="themeOcr" ' + (ocr ? 'checked' : '') : 'id="byType" ' + (w.byType ? 'checked' : '');
    return '<div class="preview-tools">' + topicUI.modeBar(archiveMode, getState().activeWorkspace === 'real') +
      '<div class="spacer"></div>' +
      '<button class="small ghost" id="moreOptions" data-home="options" aria-expanded="' + optionsOpen +
      '" aria-controls="archiveOptions layoutOptions"><svg viewBox="0 0 24 24"><path d="M4 7h6m4 0h6M4 17h2m4 0h10"/><circle cx="12" cy="7" r="2"/><circle cx="8" cy="17" r="2"/></svg>整理选项</button>' +
      '<button class="small ghost" data-home="reload"><svg viewBox="0 0 24 24"><path d="M3 4v6h6m-6 0a9 9 0 1 1 1 7"/></svg>' +
      (busy ? '取消预览' : plan ? '重新预览' : '开始预览') + '</button></div>' +
      '<div class="locations">' + locationRow(true) + locationRow(false) + '</div>' +
      '<div class="preview-options" id="archiveOptions" ' + (optionsOpen ? '' : 'hidden') + '>' +
      '<div class="option-row"><label><input type="checkbox" ' + checkbox + '> ' + type + '</label>' +
      (!topics ? '<button class="ghost small" data-home="rules">已启用 ' +
        w.rules.filter(r => r.enabled).length + ' 条规则 ›</button>' : '') + '</div>' +
      '<div class="preview-tip">' + hint + ' 只整理当前层，跳过文件夹、快捷方式和系统项。</div></div>' +
      '<div id="layoutOptions">' + layouts.card(plan?.layout, w.layoutMode, expanded, optionsOpen) + '</div>' +
      recent(w)+'<div id="previewBody"></div>';
  }

  function render() {
    const w = ws();
    $('title').textContent = sample() ? '样例体验' : '整理预览';
    const busy = getState().running;
    const topics = byTopic();
    if (!sample() && plan) $('subtitle').textContent=plan.rows.length+' 个散文件 · 只读预览';
    view.innerHTML = sample() ?
      '<div class="locations">' + locationRow(true) + locationRow(false) + '</div>' +
      '<div class="card sample-intro"><h2>用 9 个样例文件试一次整理</h2>' +
      '<p>点击「整理样例」，再给报价单选择一个项目。你可以在整理结果里恢复原样。</p>' +
      '<div class="row"><button data-home="pending">查看待确认（' + w.pending.length + '）</button>' +
      '<button data-home="history">查看记录与恢复</button><button data-home="settings">重置样例…</button></div></div>' :
      optionBar(w, topics, loading);
    if (busy) {
      view.querySelectorAll('button, input').forEach(el => el.disabled = true);
      if ($('previewBody')) $('previewBody').textContent = '正在归档，请稍候…';
      return;
    }
    if (sample()) {
      button.textContent = '整理样例';
      return;
    }
    if (!plan && !loading && !error) return load();
    if (loading) return spinner();
    if (error) {
      $('previewBody').innerHTML = '<div class="preview-msg" role="alert">' + esc(error) + '</div>';
      button.textContent = '重新预览';
      button.disabled = false;
      return;
    }
    if (topics) {
      editor ||= topicUI.editor(plan,(selected,warning)=>{
        chosen=new Set(selected.flatMap(g=>g.ids));
        button.disabled=!chosen.size || !!warning;
        button.textContent=chosen.size?'核对主题 · '+chosen.size+' 个文件':'请先选择主题';
        drawPreview();
      });
      return editor.render();
    }
    table();
  }

  function spinner() {
    button.textContent = '预览中…';
    button.disabled = true;
    $('previewBody').innerHTML = '<div class="preview-msg"><span class="loader"></span><span id="progressLabel">正在检查文件夹…</span> · 不移动文件</div>';
  }

  async function load() {
    const id = getState().activeWorkspace;
    const request = ++generation;
    loading = true;
    error = '';
    view.querySelector('[data-home=reload]').lastChild.textContent = '取消预览';
    spinner();
    const r = await api.invoke('scan:preview', { workspace: id, archiveMode, ocr });
    if (request !== generation || id !== getState().activeWorkspace) return;
    loading = false;
    if (!r.ok) {
      error = '无法预览：' + r.error;
    } else {
      plan = r;
      plan.move = r.rows.filter(x => x.action === 'move');
      plan.ask = r.rows.filter(x => x.action === 'ask');
      chosen = new Set(plan.move.filter(x => !x.external &&
        (remembered?.workspace !== id || remembered.files.has(x.name))).map(x => x.id));
      marked.clear();
      filter = plan.move.length ? 'move' : plan.ask.length ? 'ask' : 'skipped';
    }
    await refresh();
  }

  api.on('scan:progress', p => {
    const label = $('progressLabel');
    if (label && loading && p.workspace === getState().activeWorkspace) label.textContent = p.text;
  });

  function table() {
    plan.kept=plan.move.filter(x=>!chosen.has(x.id));
    const groups = [['move','建议归档'],['ask','待确认'],['kept','保留原位'],['skipped','已跳过']];
    $('previewBody').innerHTML = '<div class="preview-head">' +
      groups.map(([key, title]) => '<button data-filter="' + key + '" class="' + (filter === key ? 'on' : '') +
        '" aria-pressed="' + (filter === key) + '">' + title + ' <b>' + plan[key].length + '</b></button>').join('') +
      '<input id="query" type="search" placeholder="搜索文件或去向" aria-label="搜索文件或去向" value="' + esc(query) + '"></div>' +
      '<div class="card preview-list" id="fileRows"></div>';
    rows();
  }

  function filtered() {
    const text = query.trim().toLowerCase();
    return plan[filter].filter(x => !text || [x.name,x.reason,x.dest].some(v=>v?.toLowerCase().includes(text)));
  }

  function selection() {
    drawPreview();
    button.disabled = !chosen.size && !plan.ask.length;
    button.textContent = chosen.size ? '整理选中 ' + chosen.size + ' 个' :
      (plan.ask.length ? '去确认 ' + plan.ask.length + ' 个' : '未选择文件');
    plan.kept=plan.move.filter(x=>!chosen.has(x.id));
    const n=view.querySelector('[data-filter=kept] b');
    if (n) n.textContent=plan.kept.length;
    const edit=$('retarget');
    if (edit) {
      const count=filter==='ask'?marked.size:chosen.size;
      edit.disabled=!count;
      edit.textContent='改去向'+(count?' · '+count:'');
    }
    if (filter==='ask' && $('allPending')) {
      const matches=filtered(),checked=matches.filter(x=>marked.has(x.id)).length;
      $('allPending').checked=checked===matches.length && checked>0;
      $('allPending').indeterminate=checked>0 && checked<matches.length;
      $('allPending').disabled=!matches.length;
    }
    if (filter !== 'move' || !$('allFiles')) return;
    const matches = filtered();
    const checked = matches.filter(x => chosen.has(x.id)).length;
    $('allFiles').checked = checked === matches.length && checked > 0;
    $('allFiles').indeterminate = checked > 0 && checked < matches.length;
    $('allFiles').disabled = !matches.length;
    const outside = chosen.size - checked;
    $('selection').textContent = '已选 ' + chosen.size + ' / ' + plan.move.length +
      (query ? ' · 筛选外 ' + outside + ' 个' : '');
  }

  function rows() {
    const movable = filter === 'move'||filter==='kept';
    const list = filtered();
    const maxPage = Math.max(0, Math.ceil(list.length / pageSize) - 1);
    page = Math.min(page, maxPage);
    const change='<button class="small" id="retarget" data-home="retarget" disabled>改去向</button>';
    const heading = filter==='kept'?'已取消勾选。重新选中即可加入本次整理。':movable
      ? '<label><input type="checkbox" id="allFiles"> ' + (query ? '全选筛选结果' : '全选') + '</label>' +
        (query ? '<button class="small" data-home="only">仅选筛选结果</button>' : '') + '<span id="selection"></span>'
      : filter === 'ask' ? '<div class="ask-head"><label><input id="allPending" type="checkbox">全选</label>可指定去向，未指定的留在原处。'+change+'</div>' : '这些项目不会被移动。';
    const body = list.slice(page * pageSize, (page + 1) * pageSize).map(x => {
      const check = movable ? '<input type="checkbox" data-file="' + x.id + '" aria-label="' + esc(x.name) +
        '" ' + (chosen.has(x.id) ? 'checked' : '') + '>' : filter==='ask'?'<input type="checkbox" data-pending-id="'+x.id+'" aria-label="选择 '+esc(x.name)+'" '+(marked.has(x.id)?'checked':'')+'>':'';
      const tag = movable && x.external ? '<span class="tag warn">归档目录外</span>' :
        movable && x.renamed ? '<span class="tag warn">同名改名</span>' : '';
      // Keep the actual name visible when the operation will rename a file.
      let target = '<div class="file-reason">' + esc(x.reason) + '</div>';
      if (movable) {
        const folder = rel(plan.targetRoot, x.dest.slice(0, -basename(x.dest).length - 1));
        const where = x.renamed || x.external || basename(x.dest) !== x.name
          ? rel(plan.targetRoot, x.dest) : folder === '.' ? '归档根目录' : folder;
        target = '<div class="file-target" title="' + esc(x.dest) + '">' + tag + esc(where) +
          '</div><div class="file-reason">' + esc(x.reason) + '</div>';
      }
      return '<label class="file-row ' + (movable ? 'movable' : '') + '">' + check +
        '<div class="file-source" title="' + esc(x.name) + '">' + esc(x.name) +
        (x.size != null ? '<small>' + esc(size(x.size)) + '</small>' : '') + '</div>' + target + '</label>';
    }).join('');
    const empty = query ? '没有匹配的文件' : !plan.rows.length ? '当前层没有可整理的散文件，可选择其他文件夹。' :
      filter === 'move' ? '没有匹配的文件。可在整理选项中打开按类型补充分类，或查看待确认项。' : '这里暂时没有文件';
    const paging = maxPage ? '<div class="pager"><button class="small" data-home="prev" ' + (!page ? 'disabled' : '') +
      '>上一页</button>' + (page + 1) + ' / ' + (maxPage + 1) + '<button class="small" data-home="next" ' +
      (page === maxPage ? 'disabled' : '') + '>下一页</button></div>' : '';
    const labels = movable ? '<div class="list-heading column-head"><div>' + heading +
      '</div><span>归档到</span><span class="reason-head">依据'+(filter==='move'?change:'')+'</span></div>' : '<div class="list-heading">' + heading + '</div>';
    $('fileRows').innerHTML = labels +
      (body || '<div class="preview-msg">' + empty + '</div>') + paging;
    selection();
  }

  view.addEventListener('input', e => {
    if (e.target.id === 'query') { query = e.target.value; page = 0; rows(); }
  });
  view.addEventListener('change', e => {
    const el = e.target;
    if (el.id === 'themeOcr') {
      if (chosen.size && !confirm('重新识别会清除当前主题草稿和勾选，是否继续？')) {
        el.checked=ocr;
        return;
      }
      ocr=el.checked;
      clear();
      return refresh();
    }
    if (el.id === 'byType') return configure({ byType: el.checked });
    if (el.id==='allPending') {
      for (const row of filtered()) el.checked?marked.add(row.id):marked.delete(row.id);
      return rows();
    }
    if (el.dataset.pendingId!=null) {
      const id=Number(el.dataset.pendingId);
      el.checked?marked.add(id):marked.delete(id);
      return selection();
    }
    if (el.id === 'allFiles') {
      filtered().forEach(x => el.checked ? chosen.add(x.id) : chosen.delete(x.id));
      rememberSelection();
      rows();
    } else if (el.dataset.file != null) {
      const id = Number(el.dataset.file);
      if (el.checked) chosen.add(id); else chosen.delete(id);
      rememberSelection();
      if (filter==='kept') return rows();
      selection();
    }
  });

  async function retarget() {
    const pending=filter==='ask';
    const ids=[...(pending?marked:chosen)];
    if (!plan||!ids.length||reviewing) return;
    const old=plan;
    const workspace=getState().activeWorkspace;
    reviewing=view.inert=button.disabled=true;
    try {
      const r=await api.invoke('scan:retarget',{workspace,previewId:old.id,ids});
      if (old!==plan || workspace!==getState().activeWorkspace) return;
      if (!r.ok) {
        if (!r.canceled) toast(r.error,5000);
        return;
      }
      plan={...old,...r,move:r.rows.filter(row=>row.action==='move'),ask:r.rows.filter(row=>row.action==='ask')};
      for (const id of ids) chosen.add(id);
      marked.clear();
      rememberSelection();
      filter='move';
      query='';
      page=0;
      table();
      toast('已更新 '+ids.length+' 个去向，确认移动后才会生效');
    } finally {
      reviewing=view.inert=false;
      if (plan && !byTopic()) selection();
    }
  }

  view.addEventListener('click', async e => {
    const btn = e.target.closest('button');
    if (!btn) return;
    if (btn.dataset.archiveMode) {
      if (btn.dataset.archiveMode===archiveMode) return;
      clear();
      archiveMode=btn.dataset.archiveMode;
      view.scrollTop=0;
      return refresh();
    }
    if (btn.dataset.layout) return chooseMode(btn.dataset.layout);
    if (btn.dataset.filter) {
      filter = btn.dataset.filter; page = 0; query = '';
      return table();
    }
    switch (btn.dataset.home) {
      case 'restore': return restore();
      case 'retarget': return retarget();
      case 'options':
        optionsOpen = !optionsOpen;
        $('moreOptions').setAttribute('aria-expanded', optionsOpen);
        $('archiveOptions').hidden = !optionsOpen;
        redrawOptions();
        if (btn !== $('moreOptions')) view.querySelector('[data-layout][aria-pressed=true]')?.focus({preventScroll:true});
        return;
      case 'icons': return submit(true);
      case 'compare':
        expanded = !expanded;
        redrawOptions();
        return;
      case 'only':
        chosen = new Set(filtered().map(x => x.id));
        rememberSelection();
        return rows();
      case 'pending': return go('confirm');
      case 'history': return go('history');
      case 'settings': return go('settings');
      case 'rules': return go('rules');
      case 'open': return openDir(ws().scanDir);
      case 'pick': return switchScope('pick');
      case 'output': return configure('pick');
      case 'reset': return configure({resetTarget:true});
      case 'reload': {
        const cancel = loading;
        clear();
        if (cancel) error = '预览已取消，文件没有移动。';
        return refresh();
      }
      case 'prev': case 'next':
        page += btn.dataset.home === 'next' ? 1 : -1;
        rows();
        $('previewBody').scrollIntoView();
    }
  });

  function drawPreview() {
    if (expanded && plan?.layout?.available) layouts.draw($('layoutDiagram'), {
      workspace:'real',previewId:plan.id,mode:ws().layoutMode,selectedIds:[...chosen],
      topics:editor?.selection(),
    });
  }

  function redrawOptions() {
    if (!$('layoutOptions') || !plan) return;
    $('layoutOptions').innerHTML = layouts.card(plan.layout,ws().layoutMode,expanded,optionsOpen);
    drawPreview();
  }

  function redrawConfirmation() {
    const mode = ws().layoutMode;
    $('moveLayout').innerHTML = layouts.confirm(plan.layout,mode,submission.iconsOnly);
    $('moveYes').disabled = (submission.iconsOnly && mode==='keep') || $('allowExisting')?.checked===false;
    $('moveYes').textContent = submission.iconsOnly ? '确认排列图标' :
      (submission.confirmationId?'确认归档 ':'确认移动 ') + chosen.size + ' 个';
    submission.layoutMode=mode;
    if (plan.layout?.available) layouts.draw($('confirmDiagram'),{...submission,workspace:'real',mode});
  }

  function chooseMode(mode) {
    if (!plan?.layout?.available || ws().layoutMode===mode) return;
    const previous=ws().layoutMode;
    const current=plan;
    const inDialog=dialog.open;
    ws().layoutMode=mode;
    redrawOptions();
    if (inDialog) redrawConfirmation();
    (inDialog ? dialog : view).querySelector('[data-layout="'+mode+'"]')?.focus({preventScroll:true});
    layouts.save(mode).then(saved=>{
      if (!saved && plan===current && ws().layoutMode===mode) {
        ws().layoutMode=previous;
        redrawOptions();
        if (dialog.open) redrawConfirmation();
      }
    });
  }
  dialog.addEventListener('click',e=>{
    const mode=e.target.closest('button')?.dataset.layout;
    if (mode) chooseMode(mode);
  });

  async function submit(iconsOnly = false) {
    if (loading || reviewing || dialog.open || $('topicPicker').open) return;
    if (sample()) return run({});
    if (!plan) { clear(); return refresh(); }
    if (!iconsOnly && !chosen.size && !plan.ask.length) return;
    submission = { previewId: plan.id, selectedIds: iconsOnly ? [] : [...chosen], iconsOnly,layoutMode:ws().layoutMode };
    $('moveMinimize').parentElement.hidden=iconsOnly||getState().activeWorkspace!=='real';
    $('moveMinimize').checked=false;
    dialog.querySelector('.move-body').scrollTop=0;
    if (iconsOnly) {
      $('moveTitle').textContent = '只调整桌面图标位置？';
      $('moveSummary').innerHTML = '<p class="muted">本次不移动任何文件，勾选的文件也不会归档。</p>';
      redrawConfirmation();
      dialog.showModal();
      return;
    }
    if (!chosen.size) return run(submission);
    if (byTopic()) {
      const workspace=getState().activeWorkspace;
      const request=generation;
      reviewing=view.inert=button.disabled=true;
      button.textContent='核对目录中…';
      const r=await api.invoke('scan:topics',{workspace,previewId:plan.id,topics:editor.selection()});
      if (request!==generation || workspace!==getState().activeWorkspace) return;
      reviewing=view.inert=button.disabled=false;
      button.textContent='核对主题 · '+chosen.size+' 个文件';
      if (!r.ok) return toast(r.error,5000);
      submission.confirmationId=r.confirmationId;
      $('moveTitle').textContent='确认归档到 '+r.topics.length+' 个主题文件夹？';
      $('moveSummary').innerHTML=topicUI.summary(plan,r);
      const agree=$('allowExisting');
      if (agree) agree.onchange=()=>{ $('moveYes').disabled=!agree.checked; };
      redrawConfirmation();
      dialog.showModal();
      return;
    }
    const included = plan.move.filter(x => chosen.has(x.id));
    const external = included.filter(x => x.external).map(x => x.dest);
    const groups = new Map();
    for (const row of included) {
      const folder = rel(plan.targetRoot, row.dest.slice(0,-basename(row.dest).length - 1));
      groups.set(folder, (groups.get(folder) || 0) + 1);
    }
    const summary = [...groups.entries()].map(([folder,count]) => '<span class="tag">' +
      esc(folder === '.' ? '归档根目录' : folder) + ' × ' + count + '</span>').join('');
    const outside = query ? chosen.size - filtered().filter(x => chosen.has(x.id)).length : 0;
    $('moveTitle').textContent = '从' + (getState().activeWorkspace === 'real' ? '桌面' : '此文件夹') + '移动 ' + chosen.size + ' 个文件？';
    $('moveSummary').innerHTML = '<div class="loc-label">整理位置</div><div class="loc-path">' + esc(plan.scanDir) +
      '</div><div class="loc-label">归档到</div><div class="loc-path">' + esc(plan.targetRoot) + '</div>' +
      '<div class="destination-summary">' + summary + '</div>' +
      (outside > 0 ? '<p class="outside">已选文件中有 ' + outside + ' 个不在当前筛选结果中，也会一起移动。</p>' : '') +
      (external.length ? '<p class="outside">其中 ' + external.length + ' 个文件将移到归档根目录之外<br>' +
          external.map(esc).join('<br>') + '</p>' : '') +
      '<p class="muted">只移动勾选的文件，' + (plan.ask.length ? plan.ask.length + ' 个待确认项和' : '') +
      '未勾选项的文件路径不变。可从整理记录恢复。</p>';
    redrawConfirmation();
    dialog.showModal();
  }
  $('moveCancel').onclick = () => dialog.close();
  $('moveYes').onclick = () => {
    if (submission.confirmationId) {
      const agree=$('allowExisting');
      if (agree && !agree.checked) return;
      submission.allowExisting=!!agree?.checked;
    }
    dialog.close();
    if (!plan || submission.previewId !== plan.id) return toast('请重新预览');
    if($('moveMinimize').checked)submission.minimizePanel=true;
    run(submission);
  };

  return { clear, render, submit };
};
