'use strict';
window.makeLearning=function({api,getState,view,refresh,clear}) {
  const {esc,toast}=window.ui;
  const dialog=document.getElementById('learningDialog');
  const origins={pending:'待确认',preview:'预览改选',topic:'自定主题',edited:'手动修改'};
  const label=rule=>rule.mode==='topics'?'按主题归档':'集中归档';
  function offers() {
    const {preferences:p,activeWorkspace}=getState();
    if (activeWorkspace==='sample') return '';
    return p.offers.map(rule=>`<div class="card habit proposal" data-habit-id="${esc(rule.id)}">
      <b>要记住这个习惯吗？</b>
      <div>你已 ${rule.count} 次把文件名含「${esc(rule.keyword)}」的文件放进 <strong>${esc(rule.target)}</strong>。</div>
      <div class="line"><span class="muted">仅限当前位置 · ${label(rule)} · 下次先预览</span><div class="spacer"></div>
        <button class="small ghost" data-habit="decline">不用了</button>
        <button class="small primary" data-habit="accept">记住这个偏好</button>
      </div></div>`).join('');
  }
  function settings() {
    const {preferences:p,activeWorkspace}=getState();
    if (activeWorkspace==='sample') return '';
    return `<div class="card section">
      <div class="row"><h2>当前位置的偏好</h2><div class="spacer"></div><button data-habit="dictionary" class="small">编辑主题词典</button></div>
      <div class="line">
      <label><input type="checkbox" data-switch="learn" ${p.learn?'checked':''}>询问是否记住习惯</label>
      <label><input type="checkbox" data-switch="enabled" ${p.enabled?'checked':''}>使用已记住的偏好</label>
      </div>
      <p class="muted">重复改选同一去向后再询问。只记录文件名关键词、去向、来源和次数。关闭询问会清除未确认的习惯，关闭使用会暂停已确认的偏好。</p>
      ${offers()}
      ${p.rules.map(rule=>`<div class="habit" data-habit-id="${esc(rule.id)}">
        <div class="line"><b>${esc(rule.keyword)}</b><span class="muted">${label(rule)} · ${origins[rule.origin]||'人工确认'} · 确认 ${rule.count} 次</span>
        <div class="spacer"></div><button class="small" data-habit="edit">修改</button><button class="small ghost danger" data-habit="remove">删除</button></div>
        <div class="muted">${esc(rule.target)}</div>
      </div>`).join('')||'<div class="muted">还没有记住偏好。</div>'}
      <div class="line"><button class="small ghost danger" data-habit="clear">清空此位置的偏好与学习记录</button></div>
    </div>`;
  }
  function show(title,body,confirm,action,buttons='') {
    dialog.innerHTML=`<h2 id="learningTitle">${title}</h2>
      <section class="edit-area">${body}</section>
      <div class="edit-error" role="alert"></div>
      <div class="row">${buttons}<div class="spacer"></div><button id="learnCancel" autofocus>取消</button>
        <button id="learnSave" class="primary">${confirm}</button></div>`;
    const save=dialog.querySelector('#learnSave');
    dialog.querySelector('#learnCancel').onclick=()=>dialog.close();
    save.onclick=async()=>{
      save.disabled=true;
      try {await action();}
      finally {save.disabled=false;}
    };
    dialog.showModal();
  }
  async function update(patch) {
    const workspace=getState().activeWorkspace;
    const r=await api.invoke('settings:learning',{workspace,...patch});
    if (!r.ok) {
      if (dialog.open) dialog.querySelector('.edit-error').textContent=r.error;
      else toast(r.error);
      return false;
    }
    if (dialog.open) dialog.close();
    clear();
    await refresh();
    return true;
  }
  function rowMarkup(row) {
    return `<div class="dict-item">
      <input aria-label="主题" placeholder="主题名称" maxlength="100" value="${esc(row.name)}">
      <input aria-label="关键词和同义词" placeholder="中文, English" value="${esc(row.keywords.join(', '))}">
      <input aria-label="排除词" placeholder="可留空" value="${esc(row.exclude.join(', '))}">
      <button class="small ghost" data-delete aria-label="删除主题">删除</button></div>`;
  }
  async function dictionary() {
    const workspace=getState().activeWorkspace;
    const fetchRows=defaults=>api.invoke('settings:dictionary',{workspace,defaults});
    const saved=await fetchRows(false);
    if (!saved.ok) return toast(saved.error);
    if (getState().activeWorkspace!==workspace || dialog.open) return;
    function commit() {
      const words=s=>s.split(/[,，]/).map(w=>w.trim()).filter(Boolean);
      const rows=Array.from(dialog.querySelectorAll('#dictionaryRows .dict-item'),el=>{
        const [name,keywords,exclude]=Array.from(el.querySelectorAll('input'),i=>i.value);
        return {name,keywords:words(keywords),exclude:words(exclude)};
      });
      return update({action:'dictionary',rows});
    }
    const header=`<p>仅影响当前位置的主题建议。关键词用逗号分隔，排除词命中时忽略该主题。出现多个竞争主题时会请你核对。</p>
      <div class="dict-item dict-header"><b>主题</b><b>关键词与同义词</b><b>排除词</b></div>`;
    show('主题词典',header+'<div id="dictionaryRows">'+saved.rows.map(rowMarkup).join('')+'</div>',
      '保存词典',commit,'<button id="addTopic">添加主题</button><button id="resetTopics" class="ghost">载入默认词典</button>');
    const rows=dialog.querySelector('#dictionaryRows');
    rows.onclick=e=>{if (e.target.hasAttribute('data-delete')) e.target.closest('.dict-item').remove();};
    dialog.querySelector('#addTopic').onclick=()=>{
      rows.insertAdjacentHTML('beforeend',rowMarkup({name:'',keywords:[],exclude:[]}));
      rows.lastElementChild.querySelector('input').focus();
    };
    dialog.querySelector('#resetTopics').onclick=async()=>{
      const r=await fetchRows(true);
      if (r.ok) rows.innerHTML=r.rows.map(rowMarkup).join('');
    };
  }
  function edit(rule) {
    const topic=rule.mode==='topics';
    show('修改已记住的偏好',`<label>文件名关键词<input id="habitKey" value="${esc(rule.keyword)}"></label>
      <label>${topic?'主题文件夹名称':'目标目录'}<input id="habitTarget" value="${esc(rule.target)}" ${topic?'':'readonly'}></label>
      ${topic?'':'<button id="habitChoose">选择目录…</button>'}`,'保存修改',()=>{
        return update({action:'edit',id:rule.id,keyword:dialog.querySelector('#habitKey').value,target:dialog.querySelector('#habitTarget').value});
      });
    if (!topic) dialog.querySelector('#habitChoose').onclick=async()=>{
      const target=dialog.querySelector('#habitTarget');
      const pick=await api.invoke('dialog:folder',{title:'选择偏好目录',defaultPath:target.value});
      if (pick.ok) target.value=pick.path;
    };
  }
  view.addEventListener('change',async e=>{
    const action=e.target.dataset.switch;
    if (action && !await update({action,value:e.target.checked})) e.target.checked=!e.target.checked;
  });
  view.addEventListener('click',async e=>{
    const btn=e.target.closest('button[data-habit]');
    if (!btn || getState().running) return;
    const action=btn.dataset.habit,id=btn.closest('[data-habit-id]')?.dataset.habitId;
    if (action==='dictionary') return dictionary();
    if (action==='edit') return edit(getState().preferences.rules.find(r=>r.id===id));
    if (action==='clear') return show('清空此位置的偏好？','已记住的偏好和待确认习惯都会删除。文件、分类规则和整理记录不受影响。','确认清空',()=>update({action}));
    btn.disabled=true;
    if (!await update({action,id})) btn.disabled=false;
    else if (action==='accept') toast('已记住，下次预览时使用');
  });
  return {offers,settings};
};
