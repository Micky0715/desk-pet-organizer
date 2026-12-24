'use strict';
// The bundled sample: a fake desktop, real target folders and example rules.
// No account, no API key. Reset copies everything fresh.

const fs = require('fs');
const path = require('path');
const { normalizeRule } = require('../core/rules');

function seedDir(appRoot) {
  return path.join(appRoot, 'sample').replace(/app\.asar([\\/])/, 'app.asar.unpacked$1');
}

function resetSample({ appRoot, sampleRoot, workspace, journal }) {
  const seed = seedDir(appRoot);
  fs.rmSync(sampleRoot, { recursive: true, force: true });
  const desk = path.join(sampleRoot, '桌面');
  const out = path.join(sampleRoot, '归档');
  fs.mkdirSync(desk, { recursive: true });
  for (const name of fs.readdirSync(path.join(seed, 'desktop'))) {
    fs.copyFileSync(path.join(seed, 'desktop', name), path.join(desk, name));
  }
  // Things the organizer must leave alone.
  fs.mkdirSync(path.join(desk, '旧项目资料'), { recursive: true });
  fs.writeFileSync(path.join(desk, '旧项目资料', '说明.txt'), '已有的文件夹会保持整体，不会被拆开。\n');
  fs.copyFileSync(path.join(seed, 'shortcut.lnk'), path.join(desk, '记事本.lnk'));
  // Existing project folders, plus one file that will cause a name conflict.
  for (const d of ['项目/A102', '项目/B205']) fs.mkdirSync(path.join(out, d), { recursive: true });
  fs.writeFileSync(path.join(out, '项目/A102', '说明.txt'), 'A102 项目目录（样例）\n');

  const rules = JSON.parse(fs.readFileSync(path.join(seed, 'rules.json'), 'utf8')).map(normalizeRule);
  workspace.scanDir = desk;
  workspace.targetRoot = out;
  workspace.rules = rules;
  workspace.pending = [];
  workspace.initialized = true;
  journal.data = { version: 1, batches: [] };
  journal.saveSync();
}

module.exports = { resetSample, seedDir };
