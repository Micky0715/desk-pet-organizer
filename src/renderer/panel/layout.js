'use strict';
// Shared vocabulary for the selection, confirmation, result and history.
// Only a mode and checked preview IDs go to the main process, never coordinates.
window.desktopUI = (() => {
  const {esc,toast} = window.ui;
  const modes = {
    hold: ['保留左侧 4 列','前 4 列已有图标不动，用后面的图标补齐空位。'],
    pack: ['全部靠左','按原来的列顺序，从左上角开始逐列排满。'],
    type: ['按类型排列','应用和快捷方式在前，其次是文件夹、文档等。'],
    keep: ['保持原位','不调整其余图标。撤回时放回文件及其图标。'],
  };
  const title = mode => modes[mode]?.[0] || '';
  function result(layout) {
    if (!layout) return '';
    return '<div class="layout-result'+(layout.warning?' warn':'')+'"><span class="layout-dot"></span><span>'+
      (layout.saved ? '<b>'+title(layout.mode)+'</b>　' : '')+esc(layout.text)+'</span></div>';
  }
  function controls(mode) {
    return '<div class="layout-modes" role="group" aria-label="桌面图标排列方式">'+
      Object.keys(modes).map(key=>'<button type="button" title="'+modes[key][1]+'" data-layout="'+key+'" aria-pressed="'+(key===mode)+'">'+
      title(key)+'</button>').join('')+'</div>';
  }
  function overlapNote(layout,mode) {
    const notes=[];
    if (layout.hidden) notes.push('Windows 已隐藏桌面图标。仍会记录坐标，桌宠会留在原处。');
    if (layout.overlap) notes.push('有 '+layout.overlap+' 个图标重叠，撤回时可能无法精确恢复重叠位置。');
    return notes.length?'<div class="stack-note">'+notes.join(' ')+'</div>':'';
  }

  function card(layout,mode,expanded,optionsOpen) {
    if (!layout) return '';
    if (!layout.available) {
      const tip=layout.reason==='Windows 已开启自动排列图标'?
        ' 如需恢复坐标，请先在桌面右键 → 查看，取消「自动排列图标」，再重新预览。':'';
      return '<div class="layout-warning">'+esc(layout.reason)+'。本批只归档文件，不能恢复图标位置。'+tip+'</div>';
    }
    return '<div class="layout-card">' +
      (optionsOpen ? '<div class="layout-line"><b>图标排列</b>'+controls(mode)+'</div>' : '') +
      '<div class="layout-line">'+(optionsOpen ? '<span class="layout-detail">'+modes[mode][1]+'</span>' :
      '<button class="layout-current ghost small" data-home="options" title="修改图标排列方式">桌面图标<span>'+title(mode)+'</span>'+
      '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg></button>')+
      '<div class="spacer"></div>' +
      '<button class="small ghost" data-home="compare" aria-expanded="'+expanded+'" aria-controls="layoutDiagram">'+
      (expanded?'收起对比':'对比预览')+'</button>'+
      '<button class="small ghost" id="iconsOnly" data-home="icons" '+(mode==='keep'?'disabled':'')+'>只整理图标</button></div>' +
      overlapNote(layout,mode)+'<div id="layoutDiagram" '+(expanded?'':'hidden')+'></div></div>';
  }

  function confirm(layout,mode,only) {
    if (!layout) return '';
    if (!layout.available) return card(layout,mode,false);
    return '<div class="confirm-layout"><div class="layout-line"><b>'+(only?'桌面图标':'归档后')+'</b>'+controls(mode)+'</div>' +
      '<div class="layout-detail">'+modes[mode][1]+'</div>'+overlapNote(layout,mode)+'<div id="confirmDiagram" aria-live="polite"></div>'+
      '<div class="layout-caption">执行前会记录图标位置，可在「整理记录」中恢复。</div></div>';
  }

  function plot(screen,items,heading,hold) {
    const {cols,rows}=screen;
    const marks = items.map(([c,r,k])=>{
      const cx=(c+.5)*100/cols, cy=(r+.5)*100/rows;
      if (cx<0 || cx>=100 || cy<0 || cy>=100) return '';
      return '<i class="dot-'+k+'" style="left:'+cx+'%;top:'+cy+'%"></i>';
    }).join('');
    return '<div class="layout-plot"><div class="plot-title">'+heading+'<span>'+items.length+' 个</span></div>'+
      '<div class="plot-screen" role="img" aria-label="'+heading+'，'+items.length+' 个图标" style="--cols:'+cols+';--rows:'+rows+
      ';aspect-ratio:'+Math.min(2.65,Math.max(1.35,cols/(rows*1.3)))+'">'+
      (hold?'<span class="plot-fixed" style="width:'+Math.min(100,400/cols)+'%"></span>':'')+marks+'</div></div>';
  }

  async function draw(host,query) {
    if (!host || host.hidden) return;
    const nonce = Symbol();
    host.request = nonce;
    const r = await window.api.invoke('scan:layout',query);
    if (!host.isConnected || host.request!==nonce) return;
    if (!r.ok) { host.textContent = '暂时无法预览。'+r.error; return; }
    const hold=query.mode==='hold';
    const heading=query.iconsOnly?'排列后（预计）':'归档后（预计）';
    const free = r.screens.length===1 && r.screens[0].free ? ' · 右侧留空 '+r.screens[0].free+' 列' : '';
    host.innerHTML = r.screens.map((s,n)=>(r.screens.length>1?'<div class="plot-title">显示器 '+(n+1)+'</div>':'')+
      '<div class="plot-pair">'+plot(s,s.start,'当前桌面',hold)+plot(s,s.end,heading,hold)+'</div>').join('')+
      '<div class="plot-key"><span><i class="dot-app"></i>应用与快捷方式</span><span><i class="dot-folder"></i>文件夹</span>'+
      '<span><i class="dot-file"></i>文档等</span><span class="plot-count">'+
      (r.changed ? '预计调整 '+r.changed+' 个图标' : '无需调整图标')+free+'</span></div>';
  }

  async function save(mode) {
    const r = await window.api.invoke('settings:layout',{workspace:'real',mode});
    if (!r.ok) toast(r.error);
    return r.ok;
  }

  return {title,result,card,confirm,draw,save};
})();
