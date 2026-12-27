'use strict';
// A workspace owns its rules, output folder and pending queue. Sample mode is never
// the default at launch. A folder chosen yesterday never replaces the OS desktop.
const fs = require('fs');
const path = require('path');
const { randomUUID } = require('crypto');
const { normalizeRule } = require('../core/rules');
const { samePath } = require('../core/locations');
const { MODES, DEFAULT_MODE } = require('../core/layout');

const DEFAULT_REAL_RULES = [
  { id: 'shot', name: '截图', enabled: true, keywords: ['截图', 'screenshot', 'snipaste', '屏幕截图'], fields: ['name'], exts: ['.png', '.jpg', '.jpeg'], target: '图片/截图' },
  { id: 'installer', name: '安装包', enabled: true, keywords: [], fields: ['name'], exts: ['.exe', '.msi'], target: '安装包' },
  { id: 'archive', name: '压缩包', enabled: true, keywords: [], fields: ['name'], exts: ['.zip', '.rar', '.7z'], target: '压缩包' },
  { id: 'invoice', name: '发票', enabled: false, keywords: ['发票', 'invoice'], fields: ['name', 'content'], exts: ['.pdf', '.png', '.jpg', '.ofd'], target: '票据/发票' },
  { id: 'resume', name: '简历', enabled: false, keywords: ['简历', 'resume', 'cv'], fields: ['name'], exts: ['.pdf', '.doc', '.docx'], target: '求职/简历' },
];

function defaultRoot(source) {
  return path.join(source, '桌宠整理');
}

function workspace(scanDir, previous = {}) {
  return {
    targetRoot: defaultRoot(scanDir),
    rules: DEFAULT_REAL_RULES.map(normalizeRule),
    setupDone: false,
    // Existing, confirmed rules shouldn't silently gain a broad catch-all.
    byType: !previous.setupDone,
    pending: [],
    ...previous,
    scanDir,
  };
}

class Store {
  constructor(dir, defaults) {
    this.dir = dir;
    this.file = path.join(dir, 'settings.json');
    this.defaults = defaults;
  }

  load() {
    let data = {};
    try {
      data = JSON.parse(fs.readFileSync(this.file, 'utf8'));
    } catch (err) {
      if (err.code !== 'ENOENT') throw new Error('无法读取配置文件，已保留原文件：' + this.file);
    }
    const d = this.defaults;
    const saved = data.workspaces || {};
    const prior = saved.real || {};
    const folders = Object.fromEntries(Object.entries(saved).filter(([id]) => id.startsWith('folder-')));
    let lastReal = data.lastReal || 'real';
    let desktop = workspace(d.desktop, prior);
    if (prior.scanDir && !samePath(prior.scanDir, d.desktop)) {
      // Retain old custom sources (and a redirected desktop's outstanding tasks).
      if (prior.customScanDir || prior.pending?.length || prior.preferences || prior.dictionary) {
        const id = 'folder-' + randomUUID();
        folders[id] = workspace(prior.scanDir, prior);
        if (prior.customScanDir) lastReal = id;
      }
      desktop = workspace(d.desktop, prior.customScanDir ? {} : { ...prior, pending: [], setupDone: false });
      // A redirected desktop is a new preference/observation boundary.
      delete desktop.preferences;
      delete desktop.dictionary;
      delete desktop.reminders;
      if (!prior.customScanDir && samePath(prior.targetRoot, defaultRoot(prior.scanDir))) {
        desktop.targetRoot = defaultRoot(d.desktop);
      }
    }
    // Migrate the unused v1 Documents default, never replace an explicit destination.
    if (data.version === 1 && !desktop.setupDone && samePath(desktop.targetRoot, d.realTargetRoot)) {
      desktop.targetRoot = defaultRoot(d.desktop);
    }
    delete desktop.customScanDir;
    if (!MODES.includes(desktop.layoutMode)) desktop.layoutMode = DEFAULT_MODE;
    const workspaces = {
      ...folders,
      real: desktop,
      sample: {
        rules: [], setupDone: true, initialized: false, pending: [],
        ...saved.sample,
        scanDir: path.join(d.sampleRoot, '桌面'),
        targetRoot: path.join(d.sampleRoot, '归档'),
        byType: false,
      },
    };
    if (lastReal !== 'real' && !Object.hasOwn(folders, lastReal)) lastReal = 'real';
    this.data = {
      onboarded: false, pet: { kind: 'builtin', file: null }, petPos: null,
      ...data, version: 2, workspaces, lastReal, activeWorkspace: lastReal,
    };
    return this;
  }

  ws(name) {
    if (!Object.hasOwn(this.data.workspaces, name)) throw new Error('找不到该整理位置，请重新选择');
    return this.data.workspaces[name];
  }

  activate(id) {
    const w = this.ws(id);
    this.data.activeWorkspace = id;
    if (id !== 'sample') {
      this.data.lastReal = id;
      w.lastUsed = Date.now();
    }
    this.save();
    return id;
  }

  selectFolder(dir) {
    const scanDir = path.resolve(dir);
    if (samePath(scanDir, this.ws('real').scanDir)) return this.activate('real');
    const list = this.data.workspaces;
    const existing = Object.keys(list).find(id => id.startsWith('folder-') && samePath(list[id].scanDir, scanDir));
    const id = existing || 'folder-' + randomUUID();
    if (!existing) list[id] = workspace(scanDir);
    return this.activate(id);
  }

  save() {
    fs.mkdirSync(this.dir, { recursive: true });
    const tmp = this.file + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(this.data, null, 2), 'utf8');
    fs.renameSync(tmp, this.file);
  }
}

module.exports = { Store, DEFAULT_REAL_RULES, defaultRoot };
