'use strict';
const { app, BrowserWindow, Tray, Menu, ipcMain, screen, shell, dialog, nativeImage } = require('electron');
const fs = require('fs');
const path = require('path');
const { PetGallery } = require('./pet-gallery');

const { Store, defaultRoot } = require('./store');
const { Scopes } = require('./scopes');
const { DesktopLayout, layoutSummary } = require('./desktop-layout');
const { DesktopShell } = require('./desktop-shell');
const { SIZE, visiblePosition, startDrag, dragPosition } = require('./pet-position');
const { resetSample } = require('./sample');
const { createOcr } = require('./ocr');
const { createExtractor } = require('../core/extractors');
const { Journal } = require('../core/journal');
const { samePath } = require('../core/locations');
const { exists } = require('../core/fsops');

app.setName('TidyPet');
// Transparent pet windows can otherwise stall on Windows graphics drivers
// during GPU process startup. The UI uses only 2D canvas and CSS.
if (process.platform === 'win32') app.disableHardwareAcceleration();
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
let gallery;
const journals = {};
let ocr;
let scopes;
let tray = null;
let petWin = null;
let panelWin = null;
let pdfWin = null;
let running = false;
let changingFiles = false;
let quitting = false;
let petStatus = { state: 'idle', text: '', count: 0 };
let doneTimer = null;
let petDrag = null;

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
    if (w && !w.isDestroyed()) w.webContents.send(channel, payload);
  }
}

function pendingCount() {
  return store.ws(store.data.activeWorkspace).pending.length;
}

function setPetStatus(s) {
  clearTimeout(doneTimer);
  petStatus = { count: pendingCount(), ...s };
  broadcast('pet:status', petStatus);
  refreshTray();
  if (petStatus.state === 'done') {
    doneTimer = setTimeout(() => setPetStatus({ state: 'idle', text: '' }), 8000);
  }
}

function dataChanged() {
  broadcast('data:changed', {});
  refreshTray();
}

// ---------------------------------------------------------------- PDF rendering for scanned PDFs (hidden window)

function getPdfWindow() {
  if (pdfWin && !pdfWin.isDestroyed()) return Promise.resolve(pdfWin);
  pdfWin = new BrowserWindow({ show: false, width: 800, height: 600, webPreferences: { offscreen: false, contextIsolation: true, sandbox: true } });
  return pdfWin.loadFile(path.join(RENDERER, 'pdfrender', 'index.html')).then(() => pdfWin);
}

async function renderPdf(filePath, pages) {
  const stat = await fs.promises.stat(filePath);
  if (stat.size > 40 * 1024 * 1024) throw new Error('扫描件过大');
  const win = await getPdfWindow();
  const b64 = (await fs.promises.readFile(filePath)).toString('base64');
  const urls = await win.webContents.executeJavaScript(`window.renderPdf(${JSON.stringify(b64)}, ${JSON.stringify(pages)})`);
  return urls.map((u) => Buffer.from(u.split(',')[1], 'base64'));
}

// ---------------------------------------------------------------- windows

// Rounding both edges of a native window outwards can add up to two DIPs.
// Use a stable envelope so the clamped position never jitters at an edge.
const petEnvelope = { width: SIZE.width + 2, height: SIZE.height + 2 };

function keepPetVisible() {
  // On Windows a "floating" window can still fall behind ordinary apps.
  // Keep the pet topmost but strictly within the taskbar-free work area.
  petWin.setAlwaysOnTop(true, process.platform==='win32' ? 'pop-up-menu' : 'floating');
}

function showPet() {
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
  const cursor = screen.getCursorScreenPoint();
  const bounds = petWin.getBounds();
  positionPet(dragPosition(petDrag, cursor, screen, petEnvelope), bounds);
}

function createPetWindow(home = false) {
  if (petWin && !petWin.isDestroyed()) {
    saveVisiblePet(home);
    showPet();
    return;
  }
  const pos = visiblePosition(screen, home ? null : store.data.petPos, petEnvelope);
  petWin = new BrowserWindow({
    ...pos,
    ...SIZE,
    frame: false,
    minWidth: 1,
    minHeight: 1,
    transparent: true,
    resizable: false,
    maximizable: false,
    minimizable: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    hasShadow: false,
    show: false,
    backgroundColor: '#00000000',
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true },
  });
  petWin.loadFile(path.join(RENDERER, 'pet', 'index.html'));
  petWin.once('ready-to-show', () => {
    petWin.setBounds({ ...pos, ...SIZE });
    saveVisiblePet();
    showPet();
    refreshTray();
  });
  for (const event of ['blur', 'hide']) {
    petWin.on(event, () => { if (petDrag) saveVisiblePet(); });
  }
  petWin.on('closed', () => { petDrag = null; petWin = null; });
  petWin.on('close', (e) => {
    if (!quitting) {
      e.preventDefault();
      petWin.hide();
    }
  });
}

function openPanel(tab = 'home') {
  if (panelWin && !panelWin.isDestroyed()) {
    if (store.data.onboarded) panelWin.webContents.send('panel:goto', tab);
    if (panelWin.isMinimized()) panelWin.restore();
    panelWin.show();
    panelWin.focus();
    return;
  }
  panelWin = new BrowserWindow({
    width: 1080,
    height: 780,
    minWidth: 760,
    minHeight: 520,
    title: 'TidyPet 桌宠整理助手',
    icon: path.join(ASSETS, 'icon.png'),
    backgroundColor: '#ffffff',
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
  panelWin.on('closed', () => {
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
  });
}

// ---------------------------------------------------------------- tray

function findPet() {
  createPetWindow(true);
  refreshTray();
  return { ok: true };
}

function menuItems() {
  const n = pendingCount();
  const canSwitch = !running && !changingFiles;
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
    { type: 'separator' },
    {
      label: petWin && petWin.isVisible() ? '隐藏桌宠' : '显示桌宠',
      click: () => {
        if (petWin && petWin.isVisible()) petWin.hide();
        else createPetWindow();
        refreshTray();
      },
    },
    { label: '退出', click: () => app.quit() },
  ];
}

function refreshTray() {
  if (!tray || tray.isDestroyed()) return;
  tray.setContextMenu(Menu.buildFromTemplate(menuItems()));
  tray.setToolTip('TidyPet · ' + (running ? petStatus.text : scopeLabel()).slice(0, 90));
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
  setPetStatus({ state: n ? 'confirm' : 'idle', text: n ? scopeLabel().slice(0, 12) + ' · 待确认 ' + n + ' 个' : '' });
}

async function startOrganize(name, options = {}) {
  if (running || changingFiles) return { ok: false, error: '正在处理文件，请稍后再试' };
  scopes.requireActive(name);
  if (name === 'sample' && !store.ws('sample').initialized) initializeSample();
  running = true;
  setPetStatus({ state: 'working', text: '正在整理 ' + scopeLabel().slice(0, 18) });
  dataChanged();
  try {
    const res = await scopes.run(name, options, p => {
      if (p.phase !== 'done') setPetStatus({ state: 'working', text: p.text, progress: p.total ? p.index / p.total : 0 });
    });
    if (res.unchanged) {
      setPetStatus({state:'done',text:'图标已经排好，无需调整'});
      return {ok:true,unchanged:true};
    }
    const moved = res.moved.length, pending = pendingCount();
    const topicFail=res.batch.topics && res.failed.length;
    const layout = layoutSummary(res.batch);
    const text = res.iconsOnly ? (layout.warning ? '图标未全部排好，点我查看' : '已排列 '+layout.changed+' 个图标，点我查看或恢复') :
      (name === 'sample' ? '样例 · ' : '') + '已归档 ' + moved + ' 个' +
      (topicFail ? '，'+topicFail+' 个失败，点我查看' : pending ? '，待确认 ' + pending + ' 个' : moved ? '，点我查看或恢复' : '，没有可移动的文件');
    setPetStatus({ state: pending ? 'confirm' : 'done', text, batchId: res.batch.id, workspace: name });
    return { ok: true, moved, pending, failed: res.failed.length, skipped: res.skipped.length, layout };
  } catch (err) {
    setPetStatus({ state: 'idle', text: '整理没完成：' + err.message });
    return { ok: false, error: err.message };
  } finally {
    running = false;
    dataChanged();
  }
}

function syncAfterPendingChange() {
  const n = pendingCount();
  if (!running) {
    if (n === 0 && petStatus.state === 'confirm') setPetStatus({ state: 'done', text: '都整理好了！点我查看或恢复', batchId: scopes.batches(scopes.active).at(-1)?.id });
    else if (n > 0) setPetStatus({ state: 'confirm', text: `还有 ${n} 个需要你确认` });
  }
  dataChanged();
}

// ---------------------------------------------------------------- IPC

function snapshot() {
  const active = scopes.active;
  const recent = Object.entries(store.data.workspaces).filter(([key]) => key.startsWith('folder-'))
    .sort(([, a], [, b]) => (b.lastUsed || 0) - (a.lastUsed || 0))
    .map(([id, w]) => ({ id, path: w.scanDir, name: scopeLabel(id), count: w.pending.length }));
  const out = { version: require('../../package.json').version,
    activeWorkspace: active, recent, onboarded: store.data.onboarded, running, petStatus, workspaces: {} };
  for (const name of new Set(['real', 'sample', active])) {
    const ws = store.ws(name);
    const latest = scopes.batches(name).at(-1);
    out.workspaces[name] = {
      label: scopeLabel(name),
      latest: latest && { id: latest.id, count: latest.items.filter(i => i.status === 'moved').length,
        topics:latest.topics?.map(t=>{
          const target=path.join(latest.scanDir,t.name);
          return {...t,target,moved:latest.items.filter(i=>i.status==='moved' && samePath(i.targetDir,target)).length};
        }),
        failures:latest.topics && latest.items.filter(i=>i.status==='failed').map(i=>({name:i.name,error:i.error})),
        undo: latest.undo, summary: latest.summary, targetRoot: latest.targetRoot, layout: layoutSummary(latest) },
      layoutMode: name === 'real' ? ws.layoutMode : undefined,
      scanDir: ws.scanDir, targetRoot: ws.targetRoot, isDefaultTarget: samePath(ws.targetRoot, defaultRoot(ws.scanDir)),
      rules: ws.rules, byType: ws.byType, setupDone: ws.setupDone, pending: ws.pending, initialized: ws.initialized !== false,
    };
  }
  out.petUrl = petImageUrl();
  return out;
}

function handle(channel, fn) {
  ipcMain.handle(channel, async (_e, arg) => {
    try {
      const exclusive = ['pending:confirm', 'pending:leave', 'history:undo', 'sample:reset', 'workspace:activate',
        'workspace:pick', 'settings:update', 'settings:layout', 'rules:save'].includes(channel);
      if (!exclusive) return await fn(arg || {});
      if (running || changingFiles) return { ok:false, error:'正在处理文件，请稍后再试' };
      changingFiles = true;
      try { return await fn(arg || {}); } finally { changingFiles = false; refreshTray(); }
    } catch (err) {
      return { ok: false, error: err.message || String(err) };
    }
  });
}

function registerIpc() {
  handle('app:snapshot', () => snapshot());
  handle('organize:start', (opts) => startOrganize(opts.workspace, opts));

  function changedScope() {
    resetStatus();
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
    const plan = await scopes.previewFiles(workspace, p => {
      if (panelWin && !panelWin.isDestroyed()) panelWin.webContents.send('scan:progress', { workspace, ...p });
    }, {archiveMode,ocr});
    return { ok: true, ...plan };
  });
  handle('scan:topics', async (options) => {
    if (running || changingFiles) return {ok:false,error:'正在处理文件，请稍后再确认主题'};
    return {ok:true,...await scopes.reviewTopics(options)};
  });
  handle('scan:cancel', () => { scopes.invalidate(); return { ok: true }; });
  handle('scan:layout', (options) => ({ ok:true, ...scopes.layoutPreview(options) }));
  handle('settings:layout', ({ workspace, mode }) => {
    scopes.setLayout(workspace,mode);
    return {ok:true};
  });

  handle('settings:update', async ({ workspace, patch }) => {
    await scopes.configure(workspace, patch);
    return changedScope();
  });

  handle('rules:save', ({ workspace, rules }) => {
    const list = scopes.saveRules(workspace, rules);
    dataChanged();
    return { ok: true, rules: list };
  });

  handle('pending:confirm', async (opts) => {
    const r = await scopes.confirm(opts);
    syncAfterPendingChange();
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

  handle('history:undo', async ({ workspace, batchId }) => {
    const results = await scopes.undo(workspace, batchId);
    const ok = results.filter(r => r.ok).length;
    const skipped = results.length - ok;
    const layout = layoutSummary(scopes.journal(workspace).getBatch(batchId));
    let text = skipped ? '已恢复 ' + ok + ' 个，跳过 ' + skipped + ' 个（见记录）' : '已恢复 ' + ok + ' 个文件';
    if (layout?.warning) text = (ok ? '已恢复 '+ok+' 个文件，' : '') + '图标详情见整理记录';
    else if (layout?.phase==='restored') text = ok ? '已恢复 '+ok+' 个文件和图标位置' : '已恢复桌面图标位置';
    setPetStatus({ state: 'done', text });
    dataChanged();
    return { ok: true, results, layout };
  });

  handle('sample:reset', () => {
    scopes.requireActive('sample');
    initializeSample();
    setPetStatus({ state: 'idle', text: '样例已重置' });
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

  handle('pet:get', () => ({ url: petImageUrl(), status: petStatus, kind: store.data.pet.kind }));
  handle('pet:home', findPet);
  handle('pet:choices', () => gallery.list(store.data.pet));
  handle('pet:save', selection => {
    const before = store.data.pet;
    const next = gallery.select(selection, bytes => {
      const image = nativeImage.createFromBuffer(bytes);
      const { width, height } = image.getSize();
      return !image.isEmpty() && width === 400 && height === 400;
    });
    const first = !store.data.onboarded;
    store.data.pet = next;
    store.data.onboarded = true;
    try { store.save(); }
    catch (err) {
      store.data.onboarded = !first;
      store.data.pet = before;
      throw err;
    }
    createPetWindow();
    const url = petImageUrl();
    broadcast('pet:image', { url });
    if (first) setPetStatus({ state: 'done', text: '已准备好，去面板预览文件吧' });
    return { ok: true, url };
  });

  function clickPet() {
    if (running) return openPanel('confirm');
    const result = pendingCount() || petStatus.batchId;
    openPanel(result ? 'confirm' : 'home');
  }
  const fromPet = e => petWin && !petWin.isDestroyed() && e.sender === petWin.webContents;
  ipcMain.on('pet:dragStart', (e,grip) => {
    if (!fromPet(e)) return;
    const bounds=petWin.getBounds();
    const content=petWin.getContentBounds();
    const zoom=petWin.webContents.getZoomFactor();
    const local=grip && {x:Math.round(grip.x*zoom),y:Math.round(grip.y*zoom)};
    const anchor=local && local.x>=0 && local.x<content.width && local.y>=0 && local.y<content.height
      ? {x:content.x+local.x,y:content.y+local.y} : undefined;
    petDrag=startDrag(bounds,screen.getCursorScreenPoint(),anchor);
  });
  ipcMain.on('pet:dragMove', e => {
    if (fromPet(e) && petDrag) updatePetDrag();
  });
  ipcMain.on('pet:dragEnd', (e, opts) => {
    if (!fromPet(e) || !petDrag) return;
    if (!opts?.cancelled) updatePetDrag();
    const clicked = !petDrag.moved && !opts?.cancelled;
    saveVisiblePet();
    if (clicked) clickPet();
  });
  ipcMain.on('pet:click', clickPet);
  ipcMain.on('pet:menu', () => Menu.buildFromTemplate(menuItems()).popup({ window: petWin }));
}

// ---------------------------------------------------------------- lifecycle

app.whenReady().then(async () => {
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
  createTray();
  for (const event of ['display-metrics-changed', 'display-removed', 'display-added']) {
    screen.on(event, () => saveVisiblePet());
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
  await scopes.undo('real', run.batch.id);
  if (fs.readFileSync(path.join(source, name), 'utf8') !== 'TidyPet') throw new Error('桌面恢复失败');
  fs.writeFileSync(userData('demo-passed.json'), JSON.stringify({ sample: r, restored: results.length, desktop: 'pass' }));
  log('PASS: sample, OCR, scoped preview, move and undo');
  quitting = true;
  await ocr.terminate();
  app.quit();
}
