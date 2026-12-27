'use strict';
// A topic is a draft, never a rule. Keep every suggested file unchecked until
// the user picks that group or an individual file. IDs belong to one preview.
window.topicUI = (() => {
  const {esc, size, basename, rel} = window.ui;
  const $ = id => document.getElementById(id);
  const key = name => name.trim().normalize('NFC').toLowerCase();

  function modeBar(active, desktop) {
    const button = (mode,label,hint,icon) =>
      '<button data-archive-mode="'+mode+'" aria-pressed="'+(mode===active)+'" title="'+hint+'">'+
      '<svg viewBox="0 0 24 24" aria-hidden="true">'+icon+'</svg>'+label+'</button>';
    return '<div class="archive-modes" role="group" aria-label="归档方式">'+
      button('central','集中归档','默认按规则和类型放入归档目录',
        '<path d="M3 7V5h7l2 3h9v11H3ZM3 10h18M9 14h6"/>')+
      button('topics','按主题归档','确认后在'+(desktop?'桌面':'当前目录')+'创建主题文件夹',
        '<path d="M3 4h7l2 3h9v5M3 4v15h5M3 10h18M12 15h9v6h-9zM12 15v-2h3l2 2"/>')+'</div>';
  }

  function editor(plan, changed) {
    let body;
    const rows = new Map(plan.rows.map(r=>[r.id,r]));
    const existing = new Set(plan.skipped.filter(x=>x.reason==='文件夹保持整体').map(x=>key(x.name)));
    const groups = plan.suggestions.map(g=>({ name:g.name, ids:[...g.ids], selected:new Set(), open:false }));
    const assigned = () => new Map(groups.flatMap(g=>g.ids.map(id=>[id,g])));
    const selection = () => groups.filter(g=>g.selected.size).map(g=>({
      name:g.name.trim(),ids:g.ids.filter(id=>g.selected.has(id)),
    }));
    function update() {
      const selected=selection();
      const count=selected.reduce((sum,g)=>sum+g.ids.length,0);
      const names=selected.map(g=>key(g.name));
      const warning = names.includes('') ? '请填写选中主题的文件夹名' :
        new Set(names).size!==names.length ? '选中的主题重名，请合并或改名' : '';
      $('topicCounts').textContent='已选 '+selected.length+' 个主题 · '+ count+' 个文件';
      $('topicError').textContent=warning;
      groups.forEach((g,i)=>{
        const check=body.querySelector('[data-whole="'+i+'"]');
        check.checked=g.selected.size===g.ids.length;
        check.indeterminate=g.selected.size>0 && !check.checked;
        check.setAttribute('aria-label','选择主题 '+g.name);
        const card=check.closest('.topic-card');
        card.classList.toggle('picked',!!g.selected.size);
        card.querySelector('.topic-tally').textContent=g.selected.size+' / '+g.ids.length;
        const flag=card.querySelector('.topic-state');
        const reuse=existing.has(key(g.name));
        flag.className='topic-state tag '+(reuse?'warn':'ok');
        flag.textContent=reuse?'已有目录':'拟新建';
      });
      changed(selected, warning);
    }

    function fileLabel(row, attr, checked, note) {
      return '<label class="file-row topic-file"><input type="checkbox" '+attr+'="'+row.id+'" '+
        (checked?'checked':'')+'><span class="file-source">'+esc(row.name)+'<small>'+esc(size(row.size))+
        '</small></span><span class="file-reason">'+(row.quality && !note?'<b class="quality">'+esc(row.quality)+'</b>':'')+
        esc(note||row.reason)+'</span></label>';
    }

    function render() {
      body=$('previewBody');
      const owned=assigned();
      const free=plan.rows.filter(row=>!owned.has(row.id));
      body.innerHTML='<div class="topic-head"><div><b id="topicCounts"></b><div class="muted">'+
        (groups.length?'勾选整个主题，或展开挑选文件。可直接修改文件夹名。':'没有找到共同主题。你可以自己挑选文件分组。')+
        '</div></div><div class="spacer"></div><button class="small" id="newTopic" '+(!rows.size?'disabled':'')+'>＋ 自定义主题</button></div>'+
        '<div id="topicError" role="alert"></div>'+
        groups.map((g,i)=>{
          const preview=g.ids.slice(0,2).map(id=>rows.get(id).name).join('、')+(g.ids.length>2?' 等':'');
          return '<article class="card topic-card" data-group="'+i+'"><div class="topic-line">'+
            '<input type="checkbox" data-whole="'+i+'"><input type="text" maxlength="100" data-name="'+i+
            '" value="'+esc(g.name)+'" aria-label="主题文件夹名" placeholder="主题文件夹名">'+
            '<span class="topic-state"></span><span class="topic-tally"></span>'+
            '<button class="small ghost" data-add="'+i+'">添加文件</button></div>'+
            '<details '+(g.open?'open':'')+'><summary><span>'+esc(preview)+'</span></summary>'+
            g.ids.map(id=>fileLabel(rows.get(id),'data-member',g.selected.has(id))).join('')+'</details></article>';
        }).join('')+
        (free.length?'<details class="topic-other card"><summary>未分组 · '+free.length+' 个文件，保留在原处</summary>'+
          free.map(r=>'<div class="file-row"><span class="file-source">'+esc(r.name)+'</span><span class="file-reason">'+esc(r.reason)+'</span></div>').join('')+'</details>':'')+
        (plan.skipped.length?'<details class="topic-other card"><summary>跳过 · '+plan.skipped.length+' 项</summary>'+
          plan.skipped.map(r=>'<div class="file-row"><span class="file-source">'+esc(r.name)+'</span><span class="file-reason">'+esc(r.reason)+'</span></div>').join('')+'</details>':'');
      $('newTopic').onclick=()=>pick(null);
      body.querySelectorAll('.topic-card').forEach((card,i)=>{
        const g=groups[i];
        card.querySelector('details').ontoggle=e=>{ g.open=e.target.open; };
        card.querySelector('[data-add]').onclick=()=>pick(g);
        card.querySelector('[data-name]').oninput=e=>{g.name=e.target.value; update();};
        card.querySelector('[data-whole]').onchange=e=>{
          g.selected=new Set(e.target.checked?g.ids:[]);
          card.querySelectorAll('[data-member]').forEach(box=>{box.checked=e.target.checked;});
          update();
        };
        card.onchange=e=>{
          if (!e.target.hasAttribute('data-member')) return;
          const id=Number(e.target.dataset.member);
          if(e.target.checked) g.selected.add(id); else g.selected.delete(id);
          update();
        };
      });
      update();
    }

    function pick(group) {
      const dialog=$('topicPicker');
      const owned=assigned();
      const selected=new Set();
      const candidates=plan.rows.filter(r=>owned.get(r.id)!==group)
        .sort((a,b)=>Number(owned.has(a.id))-Number(owned.has(b.id)));
      $('pickerTitle').textContent=group?'添加到「'+group.name+'」':'自定义主题';
      const name=$('pickerName'), search=$('pickerQuery'), list=$('pickerFiles'), yes=$('pickerYes');
      name.hidden=!!group;
      name.value=group?.name||'';
      search.value='';
      const refresh=()=>{
        yes.textContent=selected.size?'加入主题 · '+selected.size+' 个':'加入主题';
        yes.disabled=!selected.size || !name.value.trim();
      };
      function showMatches() {
        const q=search.value.trim().toLowerCase();
        list.innerHTML=candidates.filter(r=>r.name.toLowerCase().includes(q)).map(r=>
          fileLabel(r,'data-candidate',selected.has(r.id),owned.has(r.id)?'移自「'+owned.get(r.id).name+'」':'未分组')
        ).join('')||'<div class="preview-msg">没有可添加的文件</div>';
        list.scrollTop=0;
      }
      list.onchange=e=>{
        const id=Number(e.target.dataset.candidate);
        if(e.target.checked) selected.add(id); else selected.delete(id);
        refresh();
      };
      name.oninput=refresh;
      search.oninput=showMatches;
      $('pickerCancel').onclick=()=>dialog.close();
      yes.onclick=()=>{
        if(yes.disabled) return;
        for(const g of groups) {
          g.ids=g.ids.filter(id=>!selected.has(id));
          for(const id of selected) g.selected.delete(id);
        }
        for(let i=groups.length-1;i>=0;i--) if(!groups[i].ids.length) groups.splice(i,1);
        const target=group||{name:name.value.trim(),ids:[],selected:new Set()};
        if (!group) groups.unshift(target);
        target.ids.push(...selected);
        for(const id of selected) target.selected.add(id);
        target.open=true;
        dialog.close();
        render();
        body.querySelector('[data-group="'+groups.indexOf(target)+'"]').scrollIntoView({block:'nearest'});
      };
      refresh();
      showMatches();
      dialog.showModal();
      (group?search:name).focus();
    }

    return {selection,render};
  }

  function summary(plan, review) {
    const {topics,rows}=review;
    const existing=topics.filter(g=>g.existing);
    const fresh=topics.length-existing.length;
    return '<div class="loc-label">主题文件夹所在位置</div><div class="loc-path">'+esc(plan.scanDir)+'</div>'+
      '<p>新建 '+fresh+' 个文件夹'+(existing.length?'，使用 '+existing.length+' 个已有文件夹':'')+
      '。未选的 '+(plan.rows.length-rows.length)+' 个文件留在原处。</p>'+
      topics.map(g=>{
        const files=rows.filter(r=>key(rel(plan.scanDir,r.dest).split(/[\\/]/)[0])===key(g.name));
        const renamed=files.filter(r=>r.renamed).length;
        return '<details class="topic-review" '+(renamed?'open':'')+'><summary><span class="tag '+(g.existing?'warn':'ok')+'">'+
          (g.existing?'已有':'新建')+'</span> <b>'+esc(g.name)+'</b> · '+g.count+' 个文件'+
          (renamed?' · '+renamed+' 个同名改名':'')+'</summary>'+
          files.map(r=>'<div>'+esc(r.name)+(r.renamed?' → <strong>'+esc(basename(r.dest))+'</strong>':'')+'</div>').join('')+'</details>';
      }).join('')+
      (existing.length?'<label class="outside topic-merge"><input type="checkbox" id="allowExisting">我同意将文件放进以上已有目录，保留其中原有的文件。</label>':'')+
      '<p class="muted">确认后才会建目录和移动文件。恢复时仅移除本批新建且已清空的主题文件夹。</p>';
  }
  return {modeBar,editor,summary};
})();
