'use strict';
const { app, BrowserWindow, Tray, Menu, ipcMain, screen, shell, dialog, nativeImage, nativeTheme } = require('electron');
const fs = require('fs');
const path = require('path');
const {PetBehaviorController,defaults:petDefaults,priorities}=require('../core/pet-behavior');
const {isQuiet,presentationPause}=require('./quiet');
const fullScreenPause=presentationPause();
const {CarrySurface}=require('./carry-surface');
const {createPetSurface,configureWindowTransparency}=require('./pet-surface');
const taskEvents=require('./task-events');
const {DesktopObserver}=require('./desktop-observer');
const {normalize:awarenessOptions}=require('../core/awareness');
const {normalizeDictionary}=require('../core/topic-dictionary');
const companion=require('./companion');
const {VisionService}=require('./vision-service');
const vision=new VisionService();
const { PetGallery } = require('./pet-gallery');

const { Store, defaultRoot } = require('./store');
const { Scopes } = require('./scopes');
const { DesktopLayout, layoutSummary } = require('./desktop-layout');
const { DesktopShell } = require('./desktop-shell');
const { SIZE, visiblePosition, startDrag, dragPosition, readCursor } = require('./pet-position');
const { resetSample } = require('./sample');
const { createOcr } = require('./ocr');
const { createExtractor } = require('../core/extractors');
const { Journal } = require('../core/journal');
const { samePath } = require('../core/locations');
const { exists } = require('../core/fsops');

app.setName('TidyPet');
// Transparent pet windows can otherwise stall on Windows graphics drivers
// during GPU process startup. The UI uses only 2D canvas and CSS.
if (process.platform === 'win32') {
  app.disableHardwareAcceleration();
  configureWindowTransparency(app.commandLine);
  // The first window waits for ready-to-show. The PDF viewer never becomes
  // visible. At idle process priority either could starve on a busy PC.
  app.commandLine.appendSwitch('disable-renderer-backgrounding');
}
// Command-line demos use a new profile and synthetic desktop. Even the
// packaged smoke test must never reset the user's existing sample or history.
const demo = process.argv.includes('--demo');
const sandbox = demo && fs.mkdtempSync(path.join(app.getPath('temp'), 'TidyPet-demo-'));
if (demo) {
  for (const [key, dir] of [['userData', 'profile'], ['desktop', 'desktop']]) {
    const location = path.join(sandbox, dir);
    fs.mkdirSync(location);
    app.setPath(key, location);
  }
}
if (!app.requestSingleInstanceLock()) {
  app.quit();
  process.exit(0);
}

const APP_ROOT = path.join(__dirname, '..', '..');
const RENDERER = path.join(APP_ROOT, 'src', 'renderer');
const ASSETS = path.join(APP_ROOT, 'assets');

let store;
const {PhotoProjects}=require('./photo-project');
const {DrawingProjects}=require('./drawing-project');
const {Birth}=require('./birth');
let gallery,photoProjects,drawingProjects,birth,quietLandingUntil=0;
const busyPet=()=>!!(birth||petDrag||running||changingFiles||priorities[behavior.state]===4);
const busyReply=()=>({ok:false,error:'桌宠正忙，等它停下来再换形象吧'});
const reduced=()=>behavior.options.reduced||behavior.options.quiet||nativeTheme.prefersReducedMotion;
const journals = {};
let ocr;
let scopes;
let tray = null;
let petWin = null;
let panelWin = null;
const pdfRenderer=require('./pdf-renderer').createPdfRenderer({
  createWindow:options=>new BrowserWindow(options),
  html:path.join(RENDERER,'pdfrender','index.html'),
});
const renderPdf=pdfRenderer.render;
let running = false;
let changingFiles = false;
let quitting = false;
let petStatus = { state: 'idle', text: '', count: 0 };
let behavior,unsubscribe,observer,quietCheck,previewRequest=0;
let petDrag = null;
let carry;
function showCarry(method,...args){
  try{return carry?.[method](...args);}catch{try{carry?.cancel();}catch{}}
}
function movementProgress(p,meta) {
  taskEvents.publish(p);
  showCarry('progress',p,meta);
}

// A one-off choice in the desktop confirmation. Leave the window alone
// until a move actually succeeds. Never minimize it again if reopened.
function panelProgress(workspace,minimize) {
  if(workspace!=='real'||minimize!==true)return movementProgress;
  const panel=panelWin;
  let handled=false;
  return (p,meta)=>{
    movementProgress(p,meta);
    if(!handled&&(p.phase==='moved'||p.phase==='restored')){
      handled=true;
      try{
        if(panel&&panel===panelWin&&!panel.isDestroyed()&&panel.isFocused()){
          panel.minimize();
          showCarry('folded');
        }
      }catch{/* Window state must never interrupt a file transaction. */}
    }
  };
}

// ---------------------------------------------------------------- helpers

function userData(...p) {
  return path.join(app.getPath('userData'), ...p);
}

function scopeLabel(id = scopes.active) {
  if (id === 'real') return '我的桌面';
  if (id === 'sample') return '样例体验';
  return path.basename(store.ws(id).scanDir);
}

function petImageUrl() {
  return gallery.url(store.data.pet);
}

function broadcast(channel, payload) {
  for (const w of [petWin, panelWin]) {
    if (w && !w.isDestroyed()&&!w.webContents.isCrashed()) w.webContents.send(channel, payload);
  }
}

function pendingCount() {
  return store.ws(store.data.activeWorkspace).pending.length;
}

function startBehavior() {
  behavior=new PetBehaviorController({
    options:store.data.petOptions,
    quiet:isQuiet,
    direction:()=>petWin && screen.getCursorScreenPoint().x<petWin.getBounds().x+SIZE.width/2?-1:1,
    change:state=>{
      const changed=state.state!==petStatus.state;
      petStatus={count:pendingCount(),...state};
      broadcast('pet:status',petStatus);
      if (changed) refreshTray();
    },
  });
  if(!demo)carry=new CarrySurface({
    metrics:process.argv.includes('--draw-metrics')?userData('carry-metrics.jsonl'):null,
    pet:()=>petWin,panel:()=>panelWin,visible:()=>behavior.visible&&!petDrag&&!quitting,
    options:()=>behavior.options,read:dir=>scopes.desktopLayout.shell.read(dir),
    costume:()=>({url:petImageUrl(),...companion.detail(store.data.pet,store.data.companions)}),
    changed:value=>{
      behavior.travel(value);
      try{broadcast('pet:traveling',value);refreshTray();}catch{}
    },
  });
  behavior.visibleChanged(false);
  quietCheck=setInterval(()=>{
    if(!quitting&&!demo&&!birth)fullScreenPause.sync(petWin,showPet);
    if(behavior.visible&&behavior.quiet()!==petStatus.quiet) behavior.emit();
  },1000);
  quietCheck.unref();
  unsubscribe=taskEvents.subscribe(event=>behavior.progress(event));
}
function startObserver() {
  const real=store.ws('real');
  observer=new DesktopObserver({
    dir:real.scanDir,config:()=>({...store.data.awareness,rare:behavior.options.rare}),record:real.reminders,
    save:record=>{real.reminders=record;store.save();},
    lastBatch:()=>{
      const batch=scopes.batches('real').reverse().find(b=>b.items.some(i=>i.status==='moved'||i.status==='undone'));
      return Date.parse(batch?.undo?.at||batch?.createdAt)||0;
    },
    notify:hint=> !running && !changingFiles && !pendingCount() && !panelWin?.isVisible() &&
      scopes.active==='real' && behavior.suggest(hint),
  });
  syncObserver();
}
function syncObserver() {
  if (!observer) return;
  const enabled=!quitting && scopes.active==='real' && behavior.visible && behavior.options.bubbles && !behavior.options.quiet &&
    store.data.onboarded && awarenessOptions(store.data.awareness).enabled;
  if (!enabled && behavior.base.behavior==='CURIOUS') resetStatus();
  observer.enable(enabled);
}
function finishPreview(index) {
  if (index===previewRequest && !running && ['SCANNING','THINKING'].includes(behavior.base.behavior)) resetStatus();
}

function dataChanged() {
  broadcast('data:changed', {});
  refreshTray();
}

// ---------------------------------------------------------------- windows

// Rounding both edges of a native window outwards can add up to two DIPs.
// Use a stable envelope so the clamped position never jitters at an edge.
const petEnvelope = { width: SIZE.width + 2, height: SIZE.height + 2 };

// Keep an old, topmost pet from intercepting a stroke or a gallery button.
// Only clear its pixels where the active editor intersects its window. Leave
// the HWND and its input styles alone, including during the birth handoff.
let editorOpen=false, coveredPet=null;
function syncEditorCover() {
  if(quitting||birth)return;
  const pet=petWin, panel=panelWin;
  let next=null;
  if(editorOpen&&pet&&!pet.isDestroyed()&&pet.isVisible()&&panel&&!panel.isDestroyed()&&panel.isFocused()&&!panel.isMinimized()){
    const a=panel.getContentBounds(),b=pet.getBounds();
    if(a.x<b.x+b.width&&a.y<b.y+b.height&&b.x<a.x+a.width&&b.y<a.y+a.height)next=pet;
  }
  if(next===coveredPet)return;
  const last=coveredPet;
  coveredPet=next;
  if(last&&!last.isDestroyed())last.webContents.send('pet:covered',false);
  if(next)next.webContents.send('pet:covered',true);
}
function closeEditorCover() {
  editorOpen=false;
  syncEditorCover();
}

function keepPetVisible() {
  // On Windows a "floating" window can still fall behind ordinary apps.
  // Keep the pet topmost but strictly within the taskbar-free work area.
  petWin.setAlwaysOnTop(true, process.platform==='win32' ? 'pop-up-menu' : 'floating');
}

function showPet() {
  if(!demo&&fullScreenPause.defer(petWin))return;
  petWin.showInactive();
  keepPetVisible();
}

function positionPet(pos, bounds) {
  // setPosition() reuses the OS-rounded window size. On fractional Windows
  // scale factors this grew the transparent window a pixel on every move.
  // The pet is bottom-anchored, so even horizontal drags pushed it down.
  if (pos && (pos.x !== bounds.x || pos.y !== bounds.y ||
      Math.abs(bounds.width - SIZE.width) > 2 || Math.abs(bounds.height - SIZE.height) > 2)) {
    petWin.setBounds({ ...pos, ...SIZE });
    if (petWin.isVisible() && !petWin.isAlwaysOnTop()) keepPetVisible();
  }
}

function saveVisiblePet(home = false) {
  if(birth)return;
  if (petDrag) behavior.drag(false);
  petDrag = null;
  if (!petWin || petWin.isDestroyed()) return;
  const bounds = petWin.getBounds();
  const pos = visiblePosition(screen, home ? null : bounds, petEnvelope);
  positionPet(pos, bounds);
  if (store.data.petPos?.x !== pos.x || store.data.petPos?.y !== pos.y) {
    store.data.petPos = pos;
    store.save();
  }
}

function updatePetDrag() {
  const cursor = readCursor(screen,petWin);
  const bounds = petWin.getBounds();
  positionPet(dragPosition(petDrag, cursor, screen, petEnvelope), bounds);
}

function createPetWindow(home = false, landing = null) {
  if(birth&&!landing)return;
  if (petWin && !petWin.isDestroyed()) {
    if(landing)return {win:petWin,loaded:Promise.resolve()};
    saveVisiblePet(home);
    showPet();
    return;
  }
  const pos = landing||visiblePosition(screen, home ? null : store.data.petPos, petEnvelope);
  petWin = createPetSurface({ ...pos, ...SIZE });
  const instance=petWin;
  let previousCrash=0;
  instance.webContents.on('render-process-gone',()=>{
    if(quitting||instance!==petWin||instance.isDestroyed())return;
    showCarry('cancel');
    saveVisiblePet();
    if(Date.now()-previousCrash<15000)return;
    previousCrash=Date.now();
    instance.loadFile(path.join(RENDERER,'pet','index.html')).catch(()=>{});
  });
  const loaded=petWin.loadFile(path.join(RENDERER, 'pet', 'index.html'));
  if(!landing)petWin.once('ready-to-show', () => {
    if(birth||petWin!==instance)return;
    petWin.setBounds({ ...pos, ...SIZE });
    saveVisiblePet();
    showPet();
    refreshTray();
  });
  for (const event of ['blur', 'hide']) {
    petWin.on(event, () => { if (petDrag) saveVisiblePet(); });
  }
  petWin.on('show',()=>{behavior.visibleChanged(true);syncObserver();syncEditorCover();});
  petWin.on('move',syncEditorCover);
  petWin.on('hide',()=>{showCarry('cancel');behavior.visibleChanged(false);syncObserver();});
  petWin.on('closed', () => { fullScreenPause.cancel(instance);showCarry('cancel');behavior.visibleChanged(false);syncObserver();petDrag = null; petWin = null; });
  petWin.on('close', (e) => {
    if (!quitting) {
      e.preventDefault();
      fullScreenPause.cancel(instance);
      petWin.hide();
    }
  });
  return {win:instance,loaded};
}

function openPanel(tab = 'home') {
  if(birth)return;
  if (panelWin && !panelWin.isDestroyed()) {
    if (tab && store.data.onboarded) panelWin.webContents.send('panel:goto', tab);
    if (panelWin.isMinimized()) panelWin.restore();
    panelWin.show();
    panelWin.focus();
    return;
  }
  const work=screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea;
  const width=Math.min(1080,work.width),height=Math.min(780,work.height);
  panelWin = new BrowserWindow({
    width,height,
    x:work.x+Math.floor((work.width-width)/2),
    y:work.y+Math.floor((work.height-height)/2),
    minWidth: Math.min(760,width),
    minHeight: Math.min(520,height),
    title: 'TidyPet 桌宠整理助手',
    icon: path.join(ASSETS, 'icon.png'),
    backgroundColor: '#fffefb',
    autoHideMenuBar: true,
    show: false,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true },
  });
  // First use starts in this same window. The editor navigates to the
  // dashboard after saving, so no pet click or second window is necessary.
  if (store.data.onboarded) {
    panelWin.loadFile(path.join(RENDERER, 'panel', 'index.html'), { query: { tab } });
  } else {
    panelWin.loadFile(path.join(RENDERER, 'creator', 'index.html'));
  }
  panelWin.once('ready-to-show', () => panelWin.show());
  for(const e of ['focus','blur','move','resize','minimize','restore'])panelWin.on(e,syncEditorCover);
  panelWin.webContents.on('render-process-gone',closeEditorCover);
  panelWin.webContents.on('did-start-loading',closeEditorCover);
  panelWin.on('closed', () => {
    closeEditorCover();
    vision.release();
    panelWin = null;
    if (!quitting && !store.data.onboarded) {
      // Closing the welcome screen keeps the built-in pet available.
      store.data.onboarded = true;
      store.save();
      createPetWindow();
    }
    scopes.invalidate();
    if (!running && !changingFiles && scopes.active === 'sample') {
      scopes.activate(store.data.lastReal);
      resetStatus();
    }
    syncObserver();
    observer?.changed();
  });
}

// ---------------------------------------------------------------- tray

function findPet() {
  if(birth)return busyReply();
  createPetWindow(true);
  refreshTray();
  return { ok: true };
}

function requestQuit() {
  // Shell menu commands may have been built before a move or undo started.
  // Check here as well as in the visible controls.
  if (running || changingFiles) return {ok:false,error:'正在处理文件，完成后再退出'};
  app.quit();
  return {ok:true};
}

function menuItems() {
  const n = pendingCount();
  const canSwitch = !running && !changingFiles && !birth;
  return [
    { label: '预览我的桌面', enabled: canSwitch, click: () => openPanel('desktop') },
    { label: '选择文件夹整理…', enabled: canSwitch, click: () => openPanel('pick') },
    { label: '样例体验（不动真实文件）', enabled: canSwitch, click: () => openPanel('sample') },
    { type: 'separator' },
    { label: '当前位置：' + scopeLabel().replace(/&/g, '&&'), enabled: false },
    { label: '待确认' + (n ? '（' + n + '）' : ''), click: () => openPanel('confirm') },
    { label: '整理记录与恢复', click: () => openPanel('history') },
    { label: '分类规则', click: () => openPanel('rules') },
    { label: '更换形象', click: () => openPanel('appearance') },
    { label: '找回桌宠', click: findPet },
    ...(carry?.busy?[{label:'跳过搬运动画',click:()=>showCarry('cancel')}]:[]),
    { type: 'separator' },
    {
      enabled:!birth,
      label: petWin && (petWin.isVisible()||fullScreenPause.pending(petWin)) ? '隐藏桌宠' : '显示桌宠',
      click: () => {
        if(birth)return;
        if (petWin && (petWin.isVisible()||fullScreenPause.pending(petWin))) {
          fullScreenPause.cancel(petWin);
          petWin.hide();
        } else createPetWindow();
        refreshTray();
      },
    },
    { label: '退出', enabled: !running && !changingFiles, click: requestQuit },
  ];
}

function refreshTray() {
  if (!tray || tray.isDestroyed()) return;
  tray.setContextMenu(Menu.buildFromTemplate(menuItems()));
  tray.setToolTip('TidyPet · ' + (running ? petStatus.text || '正在整理' : scopeLabel()).slice(0, 90));
}

function createTray() {
  const img = nativeImage.createFromPath(path.join(ASSETS, 'icon.png')).resize({ width: 16, height: 16 });
  tray = new Tray(img);
  tray.on('click', () => openPanel('home'));
  refreshTray();
}

// ---------------------------------------------------------------- organize

function initializeSample() {
  scopes.invalidate();
  resetSample({ appRoot: APP_ROOT, sampleRoot: userData('样例'), workspace: store.ws('sample'), journal: journals.sample });
  store.save();
}

function resetStatus() {
  const n = pendingCount();
  behavior.reset(n);
}

async function startOrganize(name, options = {}) {
  if (running || changingFiles) return { ok: false, error: '正在处理文件，请稍后再试' };
  scopes.requireActive(name);
  if (name === 'sample' && !store.ws('sample').initialized) initializeSample();
  running = true;
  showCarry('begin');
  behavior.begin('WORKING','正在整理 '+scopeLabel().slice(0,18));
  dataChanged();
  try {
    const res = await scopes.run(name, options,panelProgress(name,options.minimizePanel));
    if (res.unchanged) {
      showCarry('cancel');
      behavior.reset(0,'图标已经排好，无需调整');
      return {ok:true,unchanged:true};
    }
    const moved = res.moved.length, pending = pendingCount();
    const failed=res.failed.length,skipped=res.skipped.length;
    const layout = layoutSummary(res.batch);
    showCarry('finish',{batch:res.batch,items:res.moved,failed,warning:layout?.warning});
    const text = res.iconsOnly ? (layout.warning ? '图标未全部排好，点我查看' : '已排列 '+layout.changed+' 个图标，点我查看或恢复') :
      failed ? '归档 '+moved+'，跳过 '+skipped+'，失败 '+failed+'。点我查看' :
      layout?.warning ? '归档 '+moved+' 个，图标需核对' :
      (name === 'sample' ? '样例 · ' : '') + '已归档 ' + moved + ' 个' +
      (pending ? '，待确认 ' + pending + ' 个' : moved ? '，点我查看或恢复' : '，没有可移动的文件');
    behavior.finish({pending,moved,failed,success:!!res.iconsOnly,warning:layout?.warning,
      text,batchId:res.batch.id,workspace:name});
    return { ok: true, moved, pending, failed, skipped, layout };
  } catch (err) {
    showCarry('cancel');
    behavior.finish({failed:1,text:'整理未完成，请查看记录'});
    return { ok: false, error: err.message };
  } finally {
    running = false;
    dataChanged();
  }
}

function syncAfterPendingChange(result) {
  const n=pendingCount();
  if (result && !result.ok) behavior.finish({failed:1,pending:n,text:'这项未归档，请核对文件'});
  else if (n) behavior.reset(n);
  else if (result?.ok) {
    const batch=scopes.journal(scopes.active).getBatch(result.batchId);
    const warning=batch?.items.some(i=>i.review) || layoutSummary(batch)?.warning;
    behavior.finish({moved:1,warning,text:warning?'已归档，仍有项目需核对':'已确认归档，可在记录中撤回',batchId:result.batchId});
  }
  else behavior.reset(0,'已保留原位');
  dataChanged();
}

// ---------------------------------------------------------------- IPC

function snapshot() {
  const active = scopes.active;
  const recent = Object.entries(store.data.workspaces).filter(([key]) => key.startsWith('folder-'))
    .sort(([, a], [, b]) => (b.lastUsed || 0) - (a.lastUsed || 0))
    .map(([id, w]) => ({ id, path: w.scanDir, name: scopeLabel(id), count: w.pending.length }));
  const out = { version: require('../../package.json').version,
    traveling:!!carry?.busy,petOptions:{...petDefaults,...store.data.petOptions},
    awareness:awarenessOptions(store.data.awareness),
    preferences:scopes.preferenceView(active),
    activeWorkspace: active, recent, onboarded: store.data.onboarded, running, petStatus, workspaces: {} };
  for (const name of new Set(['real', 'sample', active])) {
    const ws = store.ws(name);
    const latest = scopes.batches(name).at(-1);
    out.workspaces[name] = {
      label: scopeLabel(name),
      latest: latest && { id: latest.id, createdAt:latest.createdAt, label:latest.label,
        count: latest.items.filter(i => i.status === 'moved' && !i.review).length,
        createdCount:new Set(latest.createdDirs||[]).size,
        topics:latest.topics?.map(t=>{
          const target=path.join(latest.scanDir,t.name);
          return {...t,target,moved:latest.items.filter(i=>i.status==='moved' && samePath(i.targetDir,target)).length};
        }),
        failures:latest.items.filter(i=>i.status==='failed' || i.review).map(i=>({name:i.name,error:i.review?.message || i.error})),
        undo: latest.undo, summary: latest.summary, targetRoot: latest.targetRoot, layout: layoutSummary(latest) },
      layoutMode: name === 'real' ? ws.layoutMode : undefined,
      scanDir: ws.scanDir, targetRoot: ws.targetRoot, isDefaultTarget: samePath(ws.targetRoot, defaultRoot(ws.scanDir)),
      strictVerification:!!ws.strictVerification, historyError:scopes.journal(name).loadError,
      rules: ws.rules, byType: ws.byType, setupDone: ws.setupDone, pending: ws.pending, initialized: ws.initialized !== false,
    };
  }
  out.petUrl = petImageUrl();
  return out;
}

function handle(channel, fn) {
  ipcMain.handle(channel, async (_e, arg) => {
    try {
      const exclusive = ['pending:confirm', 'pending:leave', 'history:undo', 'history:recheck', 'sample:reset', 'workspace:activate','scan:retarget',
        'workspace:pick', 'settings:update', 'settings:layout','settings:awareness','settings:learning','rules:save'].includes(channel);
      if(birth&&(exclusive||['organize:start','scan:preview','scan:topics','pet:home','settings:pet'].includes(channel)))return busyReply();
      if (!exclusive) return await fn(arg || {});
      if (running || changingFiles) return { ok:false, error:'正在处理文件，请稍后再试' };
      changingFiles = true;
      try { return await fn(arg || {}); } finally { changingFiles = false; refreshTray(); }
    } catch (err) {
      if (['history:undo','pending:confirm'].includes(channel)) showCarry('cancel');
      if (['history:undo','pending:confirm'].includes(channel)) behavior.finish({failed:1,text:'操作未完成，请查看整理记录'});
      return { ok: false, error: err.message || String(err) };
    }
  });
}

function registerIpc() {
  const editor=(key,fn)=>ipcMain.handle(key,async(event,req)=>{
    if(!panelWin||event.sender!==panelWin.webContents||event.senderFrame!==event.sender.mainFrame)
      return {ok:false,error:'请在形象编辑器中操作'};
    try{return await fn(req||{});}catch(error){
      return {ok:false,error:error.code==='ENOSPC'?'本机空间不足，释放空间后可重试':'操作失败，请重新打开编辑器'};
    }
  });
  editor('creator:segment',r=>vision.run(r,msg=>panelWin?.webContents.send('creator:decoded',msg)));
  editor('creator:cancel',({id})=>{vision.cancel(id);return {ok:true};});
  editor('creator:release',()=>{vision.release();return {ok:true};});
  editor('creator:cover',({open})=>{
    editorOpen=open===true;
    syncEditorCover();
    return {ok:true};
  });
  editor('creator:example',()=>({ok:true,bytes:fs.readFileSync(path.join(ASSETS,'examples','kitten.jpg'))}));
  editor('creator:openProject',({id})=>{
    const project=gallery.files().some(entry=>entry.id===id)&&store.data.companions?.[id]?.project;
    if(!project)return {ok:false,error:'这个形象没有可编辑的照片，请重新导入'};
    try{return {ok:true,draft:photoProjects.read(project)};}
    catch{return {ok:false,error:'原照片草稿不可用，已保留上桌的形象'};}
  });
  editor('creator:openDrawing',({id})=>{
    const entry=gallery.files().find(e=>e.id===id&&e.id.startsWith('pet-draw-'));
    if(!entry)return {ok:false,error:'没有找到这张画'};
    const project=store.data.companions?.[id]?.project;
    if(project){
      try{return {ok:true,drawing:drawingProjects.read(project)};}
      catch{return {ok:false,error:'原始图层不可用，已保留桌宠图像'};}
    }
    // Older versions saved just the trimmed sprite. Edit a copy of it.
    return {ok:true,legacy:gallery.url(entry.pet)};
  });
  editor('creator:cancelJump',()=>{
    birth?.cancel();
    return {ok:true};
  });
  editor('creator:saveDrawing',async request=>{
    if(busyPet())return busyReply();
    const {drawing,place,dataUrl,draft,motion}=request;
    const profile=companion.attributes(request.profile);
    const selection={kind:'custom',source:'draw',profile,dataUrl,place};
    const project=drawingProjects.write(drawing);
    // Save before taking the ink off the board. A cancelled flight and even
    // a shutdown leave a re-openable drawing without switching the active pet.
    const prior=store.data.companions;
    const enabled=store.data.drawMotion;
    let id;
    try{
      const next=selectPet(selection,project);
      id=companion.identity(next);
      const old=prior?.[id];
      const meta={...profile,project:project.key,createdAt:old?.createdAt||Date.now()};
      if(!old||id!==companion.identity(store.data.pet))store.data.companions={...prior,[id]:meta};
      if(typeof motion==='boolean')store.data.drawMotion=motion;
      store.save();
    }catch(e){
      Object.assign(store.data,{companions:prior,drawMotion:enabled});
      if(project.created)drawingProjects.release(project.key,prior);
      throw e;
    }
    if(draft)return {ok:true,id};
    const saved={kind:'saved',id,profile,place};
    if(reduced()||store.data.drawMotion===false)return applyPet(saved);
    // A completed transaction may still be playing its optional replay.
    // It is safe to replace that animation, never an active file operation.
    showCarry('cancel');
    const session=birth=new Birth({
      panel:panelWin,pet:petWin,prepare:pos=>createPetWindow(false,pos),
      occupied:()=>scopes.desktopLayout?.shell?.occupied?.(screen),
      show:()=>{if(!quitting){if(petWin?.isVisible())keepPetVisible();else showPet();}},
      commit:pos=>applyPet(saved,null,pos),
      metrics:process.argv.includes('--draw-metrics')?userData('draw-metrics.jsonl'):null
    });
    try{return await session.run({place,profile,drawing,dataUrl});}
    finally{
      birth=null;
      if(session.done)closeEditorCover();
      else syncEditorCover();
      // Closing the first-run window can finish before a cancelled
      // handoff unwinds. Honour the usual fallback once the lock is free.
      if(!quitting&&!panelWin&&store.data.onboarded&&!petWin)createPetWindow();
      if(session.displayChanged&&!quitting)saveVisiblePet();
      refreshTray();
    }
  });
  editor('creator:remove',({id,confirmed})=>{
    if(birth)return busyReply();
    const entry=gallery.files().find(e=>e.id===id);
    if(!confirmed||!entry||companion.identity(store.data.pet)===id||id==='pet.png')
      return {ok:false,error:'请先换一个形象，旧版原图会保留'};
    const bytes=fs.readFileSync(entry.pet.file);
    if(!id.endsWith(require('node:crypto').createHash('sha256').update(bytes).digest('hex')+'.png'))
      return {ok:false,error:'图片已被更改，已保留'};
    const all=store.data.companions||{},entryMeta=all[id];
    delete all[id];
    try{store.save();fs.unlinkSync(entry.pet.file);}
    catch(e){if(entryMeta)all[id]=entryMeta;store.save();throw e;}
    const key=entryMeta?.project;
    const shared=key&&Object.values(all).some(data=>data?.project===key);
    const projects=id.startsWith('pet-draw-')?drawingProjects:photoProjects;
    const kept=key&&!shared&&!projects.release(key,all);
    return {ok:true,kept:!!kept};
  });
  handle('app:snapshot', () => snapshot());
  handle('organize:start', (opts) => startOrganize(opts.workspace, opts));

  function changedScope() {
    showCarry('cancel');
    resetStatus();
    syncObserver();
    dataChanged();
    return { ok: true, workspace: scopes.active };
  }
  handle('workspace:activate', ({ workspace }) => {
    if (workspace === 'sample' && !store.ws('sample').initialized) initializeSample();
    scopes.activate(workspace);
    return changedScope();
  });

  handle('workspace:pick', async () => {
    const r = await dialog.showOpenDialog(panelWin, {
      title: '选择要整理的文件夹（只整理当前层）',
      defaultPath: store.ws(store.data.lastReal).scanDir,
      properties: ['openDirectory'],
    });
    if (r.canceled || !r.filePaths.length) return { ok: false, canceled: true };
    await scopes.pick(r.filePaths[0]);
    return changedScope();
  });

  handle('scan:preview', async ({ workspace,archiveMode,ocr }) => {
    if (running || changingFiles) return { ok: false, error: '正在处理文件，请稍后再预览' };
    const request=++previewRequest;
    // The dashboard refreshes the preview on return from the studio.
    // Keep its progress in the panel during the drawing's first few breaths.
    const announce=Date.now()>=quietLandingUntil&&
      (priorities[behavior.base.behavior]<=2 || ['SCANNING','THINKING'].includes(behavior.base.behavior));
    if (announce) behavior.begin('SCANNING','正在检查桌面文件…');
    let last=0;
    try {
      const plan = await scopes.previewFiles(workspace, p => {
        if (request!==previewRequest) return;
        const now=Date.now();
        if (p.phase!=='scan' && p.index!==1 && p.index!==p.total && now-last<100) return;
        last=now;
        if (announce) taskEvents.publish(p);
        if (panelWin && !panelWin.isDestroyed()) panelWin.webContents.send('scan:progress', {workspace,...p});
      }, {archiveMode,ocr});
      return {ok:true,...plan};
    } catch(e) {
      if (announce && request===previewRequest && !/取消|过期/.test(e.message)) behavior.finish({failed:1,text:'预览未完成，请检查整理位置'});
      throw e;
    } finally { finishPreview(request); }
  });
  handle('scan:retarget', async opts=>{
    const ws=scopes.requireActive(opts.workspace);
    if (opts.workspace==='sample') throw Error('样例目录固定');
    const pick=await dialog.showOpenDialog(panelWin,{title:'选择本次归档目录',defaultPath:ws.scanDir,properties:['openDirectory']});
    if (pick.canceled || !pick.filePaths.length) return {ok:false,canceled:true};
    return {ok:true,...await scopes.retarget(opts,pick.filePaths[0])};
  });
  handle('scan:topics', async (options) => {
    if (running || changingFiles) return {ok:false,error:'正在处理文件，请稍后再确认主题'};
    return {ok:true,...await scopes.reviewTopics(options)};
  });
  handle('scan:cancel', () => { finishPreview(previewRequest);previewRequest++; scopes.invalidate(); return { ok: true }; });
  handle('scan:layout', (options) => ({ ok:true, ...scopes.layoutPreview(options) }));
  handle('settings:layout', ({ workspace, mode }) => {
    scopes.setLayout(workspace,mode);
    return {ok:true};
  });

  handle('settings:update', async ({ workspace, patch }) => {
    await scopes.configure(workspace, patch);
    return changedScope();
  });

  handle('pet:skip',()=>{showCarry('cancel');return {ok:true};});
  handle('settings:pet',patch=>{
    if(['fast','simple','carry','reduced','quiet'].some(k=>Object.hasOwn(patch,k)))showCarry('cancel');
    behavior.setOptions(patch);
    store.data.petOptions={...behavior.options};
    store.save();
    syncObserver();
    return {ok:true,options:store.data.petOptions};
  });

  handle('settings:dictionary',({workspace,defaults})=>{
    const ws=scopes.requireActive(workspace);
    return {ok:true,rows:normalizeDictionary(defaults?undefined:ws.dictionary)};
  });
  handle('settings:learning',({workspace,...patch})=>({
    ok:true,preferences:scopes.updateLearning(workspace,patch),
  }));

  handle('settings:awareness',patch=>{
    const options=awarenessOptions({...store.data.awareness,...patch});
    if (Object.hasOwn(patch,'threshold') && patch.threshold!==options.threshold) throw Error('提醒阈值请填 5～500 之间的整数');
    store.data.awareness=options;
    store.save();
    syncObserver();
    observer.changed();
    return {ok:true,options};
  });

  handle('rules:save', ({ workspace, rules }) => {
    const list = scopes.saveRules(workspace, rules);
    dataChanged();
    return { ok: true, rules: list };
  });

  handle('pending:confirm', async (opts) => {
    const pending=store.ws(scopes.active).pending.find(i=>i.id===opts.id);
    showCarry('begin',{before:pending&&scopes.journal(scopes.active).getBatch(pending.batchId)});
    behavior.begin('WORKING','正在归档你选的文件…');
    const r = await scopes.confirm(opts);
    if (r.ok) {
      const batch=scopes.journal(scopes.active).getBatch(r.batchId);
      movementProgress({phase:'moved',completed:1,index:1,total:1,name:r.item.name},{batch,item:r.item});
      showCarry('finish',{batch,items:[r.item],warning:layoutSummary(batch)?.warning||batch.items.some(i=>i.review)});
    }else showCarry('cancel');
    syncAfterPendingChange(r);
    return { ok: r.ok, error: r.error, rule: r.rule, dest: r.item && r.item.dest };
  });

  handle('pending:leave', ({ workspace, id }) => {
    const ws = scopes.requireActive(workspace);
    ws.pending = ws.pending.filter(p => p.id !== id);
    store.save();
    syncAfterPendingChange();
    return { ok: true };
  });

  handle('history:list', ({ workspace }) => {
    return { ok: true, batches: scopes.batches(workspace).reverse().map(b=>({...b,layout:layoutSummary(b)})) };
  });

  handle('history:recheck', async opts=>{
    const result=await scopes.recheck(opts);
    dataChanged();
    return {ok:true,...result};
  });

  handle('history:layoutCheck', async ({workspace,batchId})=>{
    const audit=await scopes.inspectRestore(workspace,batchId);
    return {ok:true,audit};
  });

  handle('history:undo', async ({ workspace,batchId,layoutScope,iconsOnly,minimizePanel }) => {
    showCarry('begin',{undo:true,before:workspace==='real'&&scopes.active==='real'&&scopes.batches('real').find(b=>b.id===batchId)});
    behavior.begin('RESTORING','咦？好吧，我再帮你搬回来。');
    const results = await scopes.undo(workspace,batchId,panelProgress(workspace,minimizePanel),
      {snapshot:layoutScope==='snapshot',iconsOnly:iconsOnly===true});
    const ok = results.filter(r => r.ok).length;
    const batch=scopes.journal(workspace).getBatch(batchId);
    const skipped = batch.undo?.skipped ?? results.length - ok;
    const layout = layoutSummary(batch);
    let text = skipped ? '已恢复 ' + ok + ' 个，跳过 ' + skipped + ' 个（见记录）' : '已恢复 ' + ok + ' 个文件';
    if (!skipped && layout?.warning) text = (ok ? '放回 '+ok+' 个文件，' : '') +
      (Number.isInteger(layout.verified) ? '图标 '+layout.verified+' / '+layout.total+' 已对齐' : '图标需核对');
    else if (!skipped && layout?.phase==='restored') text = ok ? '已恢复 '+ok+' 个文件和图标位置' : '已恢复桌面图标位置';
    const byId=new Map(batch.items.map(it=>[it.id,it]));
    const restored=results.filter(r=>r.ok).map(r=>byId.get(r.id)).filter(Boolean);
    showCarry('finish',{batch,items:restored,failed:skipped,warning:layout?.warning});
    behavior.finish({moved:ok,failed:skipped,warning:layout?.warning,restored:true,success:layout?.phase==='restored',pending:pendingCount(),text});
    dataChanged();
    return { ok: true, results, skipped, layout };
  });

  handle('sample:reset', () => {
    scopes.requireActive('sample');
    showCarry('cancel');
    initializeSample();
    behavior.reset(0,'样例已重置');
    dataChanged();
    return { ok: true };
  });

  handle('shell:open', async ({ target }) => {
    if (!target) return { ok: false };
    if (!(await exists(target))) return { ok: false, error: '路径不存在' };
    if (!(await fs.promises.stat(target)).isDirectory()) return { ok: false, error: '请选择文件夹' };
    const err = await shell.openPath(target);
    return { ok: !err, error: err };
  });
  handle('shell:reveal', ({ target }) => {
    shell.showItemInFolder(target);
    return { ok: true };
  });
  handle('dialog:folder', async ({ defaultPath, title }) => {
    const win = BrowserWindow.getFocusedWindow();
    const r = await dialog.showOpenDialog(win, { title: title || '选择文件夹', defaultPath, properties: ['openDirectory', 'createDirectory'] });
    return { ok: !r.canceled, path: r.filePaths[0] };
  });

  handle('panel:open', ({ tab }) => {
    openPanel(tab);
    return { ok: true };
  });
  handle('creator:open', () => {
    openPanel('appearance');
    return { ok: true };
  });

  handle('pet:get', () => ({ url: petImageUrl(), status: petStatus, kind: store.data.pet.kind, ...companion.detail(store.data.pet,store.data.companions) }));
  handle('pet:home', findPet);
  editor('app:quit', requestQuit);
  handle('pet:choices', () => ({...companion.catalogue(gallery,store.data,journals.real.batches()),
    example:require('../../assets/examples/kitten-style.json'),still:behavior.options.reduced||behavior.quiet(),
    motion:store.data.drawMotion!==false,reduced:!!reduced()}));
  handle('pet:save', selection => {
    if(busyPet())return busyReply();
    if(selection.project)return {ok:false,error:'请从形象编辑器保存照片'};
    return applyPet(selection);
  });
  editor('creator:apply',selection=>{
    if(busyPet())return busyReply();
    if(selection.kind!=='custom'||!['photo','buddy'].includes(selection.source)||!selection.project)
      return {ok:false,error:'请选择要保存的照片'};
    const project=photoProjects.write(selection.project);
    try{return applyPet(selection,project);}
    catch(e){
      if(project.created)photoProjects.release(project.key,store.data.companions);
      throw e;
    }
  });
  function selectPet(selection,project) {
    return gallery.select(selection,bytes=>{
      const image=nativeImage.createFromBuffer(bytes);
      const {width,height}=image.getSize();
      if(image.isEmpty()||width!==400||height!==400)return false;
      if(selection.source!=='draw')return true;
      const rgba=image.toBitmap();
      for(let i=3;i<rgba.length;i+=4)if(rgba[i])return true;
      return false;
    },project?.prefix);
  }
  function applyPet(selection,project,landing) {
    showCarry('cancel');
    const before=store.data.pet;
    const next=selectPet(selection,project);
    const first = !store.data.onboarded;
    const oldMeta=store.data.companions,oldSince=store.data.companionSince,oldPos=store.data.petPos;
    const id=companion.identity(next),prior=oldMeta?.[id]||{};
    const meta={...companion.attributes({...prior,...selection.profile}),createdAt:prior.createdAt||Date.now()};
    if(project||prior.project)meta.project=project?.key||prior.project;
    store.data.companions={...oldMeta,[id]:meta};
    store.data.companionSince ||= Date.now();
    const place=landing||companion.home(selection.place,screen.getPrimaryDisplay().workArea);
    if(place)store.data.petPos=visiblePosition(screen,place,petEnvelope);
    store.data.pet = next;
    store.data.onboarded = true;
    try { store.save(); }
    catch (err) {
      store.data.onboarded = !first;
      store.data.pet = before;
      Object.assign(store.data,{companions:oldMeta,companionSince:oldSince,petPos:oldPos});
      throw err;
    }
    if(prior.project&&prior.project!==meta.project)photoProjects.release(prior.project,store.data.companions);
    if(!landing){
      if(place&&petWin&&!petWin.isDestroyed())positionPet(store.data.petPos,petWin.getBounds());
      createPetWindow();
    }
    const url = petImageUrl();
    broadcast('pet:image', { url,kind:next.kind,...companion.detail(next,store.data.companions) });
    if(landing){
      quietLandingUntil=Date.now()+4000;
      // The jump already includes its own greeting. Keep pending and error states.
      if(priorities[behavior.state]<=3)behavior.enter('IDLE');
    }else if (first) behavior.enter('HAPPY',{text:'你好呀，以后这里就是我的家啦！',welcome:true});
    else if (priorities[behavior.state]<3) behavior.enter('HAPPY',{text:'换好啦！'});
    return { ok: true, url };
  }

  function clickPet() {
    if (petStatus.behavior==='CURIOUS') {
      resetStatus();
      return openPanel('desktop');
    }
    if (running) return openPanel('confirm');
    if (petStatus.state==='error' && !pendingCount()) return openPanel('history');
    // Reopen the actual result even after the short-lived bubble expires.
    if (panelWin&&!panelWin.isDestroyed()&&panelWin.isMinimized())return openPanel(null);
    const result = pendingCount() || petStatus.batchId;
    openPanel(result ? 'confirm' : 'home');
  }
  const fromPet = e => petWin && !petWin.isDestroyed() && e.sender === petWin.webContents;
  ipcMain.on('pet:dragStart', (e,grip) => {
    if (!fromPet(e)||birth) return;
    showCarry('cancel');
    const bounds=petWin.getBounds();
    const content=petWin.getContentBounds();
    const zoom=petWin.webContents.getZoomFactor();
    const local=grip && {x:Math.round(grip.x*zoom),y:Math.round(grip.y*zoom)};
    const anchor=local && local.x>=0 && local.x<content.width && local.y>=0 && local.y<content.height
      ? {x:content.x+local.x,y:content.y+local.y} : undefined;
    petDrag=startDrag(bounds,readCursor(screen,petWin),anchor);
    behavior.drag(true);
  });
  ipcMain.on('pet:dragMove', e => {
    if (fromPet(e) && petDrag) updatePetDrag();
  });
  ipcMain.on('pet:dragEnd', (e, opts) => {
    if (!fromPet(e) || !petDrag) return;
    if (!opts?.cancelled) updatePetDrag();
    const clicked = !petDrag.moved && !opts?.cancelled;
    saveVisiblePet();
    if (['IDLE','HAPPY'].includes(behavior.state)) petWin.webContents.send('pet:gesture',{clicked});
    if (clicked) clickPet();
  });
  ipcMain.on('pet:click',e=>{if (!birth&&fromPet(e)) clickPet();});
  handle('pet:dismiss',()=>{
    if (behavior.state==='CURIOUS') {observer.dismiss();resetStatus();}
    return {ok:true};
  });
  ipcMain.on('pet:menu', () => Menu.buildFromTemplate(menuItems()).popup({ window: petWin }));
}

// ---------------------------------------------------------------- lifecycle

app.whenReady().then(async () => {
  drawingProjects = new DrawingProjects(userData('drawings'));
  photoProjects = new PhotoProjects(userData('photo-projects'));
  gallery = new PetGallery(userData('pets'), path.join(ASSETS, 'pets', 'default-cat.svg'));
  store = new Store(app.getPath('userData'), {
    desktop: app.getPath('desktop'),
    realTargetRoot: path.join(app.getPath('documents'), '桌宠整理'),
    sampleRoot: userData('样例'),
  }).load();
  store.save();

  for (const name of ['real', 'sample']) {
    journals[name] = new Journal(userData('history-' + name + '.json')).load();
    await journals[name].recover();
  }
  ocr = createOcr(app.getPath('userData'));
  scopes = new Scopes({
    store, journals,
    desktopLayout: !demo && process.platform==='win32' ? new DesktopLayout(new DesktopShell()) : null,
    protectedRoots: [userData(), APP_ROOT, process.env.SystemRoot, process.env.ProgramFiles,
      process.env['ProgramFiles(x86)']].filter(Boolean),
    extractorFactory: (opts) => createExtractor(opts?.textOnly ? {} : { ocr: img => ocr.recognize(img), renderPdf }),
  });
  scopes.reconcile();
  startBehavior();

  if (demo) {
    try {
      await runDemo();
    } catch (err) {
      console.error('Demo failed', err);
      app.exit(1);
    }
    return;
  }
  registerIpc();
  startObserver();
  createTray();
  for (const event of ['display-metrics-changed', 'display-removed', 'display-added']) {
    screen.on(event, () => {birth?.cancel();showCarry('cancel');saveVisiblePet();});
  }

  if (store.data.onboarded) createPetWindow();
  resetStatus();
  if (!store.data.onboarded || process.argv.includes('--show-panel')) openPanel('home');

});

app.on('second-instance', () => {
  if (petWin) createPetWindow();
  openPanel('home');
});

app.on('window-all-closed', (e) => {
  // Keep running in the tray.
});

app.on('before-quit', () => {
  quitting = true;
  birth?.cancel();
  showCarry('dispose');
  vision.close();
  clearInterval(quietCheck);
  unsubscribe?.();
  observer?.stop();
  pdfRenderer.close();
  behavior?.dispose();
  scopes?.invalidate();
  if (ocr) ocr.terminate();
});

async function runDemo() {
  const log = (...a) => console.log('[demo]', ...a);
  initializeSample();
  scopes.activate('sample');
  const r = await startOrganize('sample');
  log('organize', JSON.stringify(r));
  for (const b of journals.sample.batches()) for (const it of b.items) log('moved', it.status, it.name, '->', path.relative(store.ws('sample').targetRoot, it.dest || ''), '|', it.reason, '|', (it.evidence || []).map((e) => e.text).join(' / '), it.note || '');
  for (const p of store.ws('sample').pending) log('pending', p.name, '|', p.code, '|', p.reason, '|', p.candidates.map((c) => c.label).join(', '), '|', p.evidence.map((e) => e.text).join(' / '));
  if (!r.ok || r.moved !== 6 || r.pending !== 3) throw new Error('样例归档数量与预期不一致');
  const batch = scopes.batches('sample').at(-1);
  const results = await scopes.undo('sample', batch.id);
  if (results.length !== 6 || results.some(x => !x.ok)) throw new Error('样例恢复失败');
  // Exercise the real-folder route with a synthetic source in the same binary.
  const source = store.ws('real').scanDir;
  if (!samePath(source, path.join(sandbox, 'desktop'))) throw new Error('测试目录不匹配，已停止');
  const name = 'test-document.txt';
  fs.writeFileSync(path.join(source, name), 'TidyPet', {flag:'wx'});
  scopes.activate('real');
  const plan = await scopes.previewFiles('real');
  if (plan.rows.length !== 1 || !plan.rows[0].dest) throw new Error('桌面预览失败');
  const run = await scopes.run('real', { previewId: plan.id, selectedIds: [plan.rows[0].id] });
  if (run.moved.length !== 1) throw new Error('桌面归档失败');
  const {createPhoto,renderTrip}=require('./demo-smoke');
  const {image,...photo}=await createPhoto(vision,gallery,path.join(ASSETS,'examples','kitten.jpg'));
  vision.release();
  const current=()=>scopes.batches('real').find(b=>b.id===run.batch.id);
  const move=renderTrip(current(),false,image,sandbox);
  const undoResults=await scopes.undo('real',run.batch.id);
  if(undoResults.length!==1||!undoResults[0].ok)throw new Error('测试文件撤回失败');
  const undo=renderTrip(current(),true,image,sandbox);
  if (fs.readFileSync(path.join(source, name), 'utf8') !== 'TidyPet') throw new Error('桌面恢复失败');
  fs.writeFileSync(userData('demo-passed.json'), JSON.stringify({ sample:r, restored:results.length, desktop:'pass', photo, move, undo, version:app.getVersion() }));
  log('PASS: sample, OCR, scoped preview, photo model, gallery, delivery and undo');
  quitting = true;
  await ocr.terminate();
  app.quit();
}
