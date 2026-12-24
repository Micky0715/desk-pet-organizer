'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const JSZip = require('jszip');

const { scanDesktop } = require('../src/core/scanner');
const { decide } = require('../src/core/rules');
const { Journal } = require('../src/core/journal');
const { organize, confirmPending } = require('../src/core/organizer');
const { createExtractor } = require('../src/core/extractors');
const { realFs } = require('../src/core/fsops');

function tmpdir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'tidypet-'));
}
function write(p, content = 'x') {
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, content);
}

async function makeDocx(p, paragraphs) {
  const zip = new JSZip();
  const body = paragraphs.map((t) => `<w:p><w:r><w:t>${t}</w:t></w:r></w:p>`).join('');
  zip.file('word/document.xml', `<?xml version="1.0"?><w:document xmlns:w="x"><w:body>${body}</w:body></w:document>`);
  fs.writeFileSync(p, await zip.generateAsync({ type: 'nodebuffer' }));
}
async function makeXlsx(p, rows) {
  const zip = new JSZip();
  const strings = [];
  const sheetRows = rows
    .map((r, ri) => `<row r="${ri + 1}">${r.map((v, ci) => {
      strings.push(v);
      return `<c r="${String.fromCharCode(65 + ci)}${ri + 1}" t="s"><v>${strings.length - 1}</v></c>`;
    }).join('')}</row>`)
    .join('');
  zip.file('xl/sharedStrings.xml', `<sst>${strings.map((s) => `<si><t>${s}</t></si>`).join('')}</sst>`);
  zip.file('xl/worksheets/sheet1.xml', `<worksheet><sheetData>${sheetRows}</sheetData></worksheet>`);
  fs.writeFileSync(p, await zip.generateAsync({ type: 'nodebuffer' }));
}

const RULES = [
  { id: 'a102', name: '项目 A102', keywords: ['A102', '华星科技'], fields: ['name', 'content'], target: '项目/A102' },
  { id: 'b205', name: '项目 B205', keywords: ['B205', '华星科技'], fields: ['name', 'content'], target: '项目/B205' },
  { id: 'shot', name: '截图', keywords: ['截图', 'screenshot'], fields: ['name'], exts: ['.png', '.jpg'], target: '图片/截图' },
  { id: 'zip', name: '压缩包', keywords: [], exts: ['.zip', '.rar'], target: '压缩包' },
];

test('scanner keeps folders whole and skips shortcuts / system items', async () => {
  const d = tmpdir();
  write(path.join(d, 'a.pdf'));
  write(path.join(d, '链接.lnk'));
  write(path.join(d, 'desktop.ini'));
  write(path.join(d, '~$报告.docx'));
  write(path.join(d, '下载中.crdownload'));
  write(path.join(d, '旧项目', 'inner.txt'));
  const r = await scanDesktop(d);
  assert.deepStrictEqual(r.files.map((f) => f.name), ['a.pdf']);
  const reasons = Object.fromEntries(r.skipped.map((s) => [s.name, s.reason]));
  assert.strictEqual(reasons['旧项目'], '文件夹保持整体');
  assert.strictEqual(reasons['链接.lnk'], '快捷方式');
  assert.strictEqual(reasons['desktop.ini'], '系统文件');
});

test('decide: name, type, content, ambiguity, no-match, unreadable', async () => {
  const d = tmpdir();
  const root = path.join(d, 'out');
  const ex = createExtractor({
    ocr: async (buf) => (String(buf).includes('B205') ? { text: '报 名 表  项 目 编 号 B 205', confidence: 88 } : { text: '~ .', confidence: 20 }),
  });
  write(path.join(d, '周报_A102.txt'), 'hello');
  write(path.join(d, '资料.zip'), 'zip');
  write(path.join(d, '会议记录.txt'), '本次会议讨论项目编号 A102 的交付');
  await makeXlsx(path.join(d, '报价单.xlsx'), [['客户', '华星科技'], ['单价', '100']]);
  await makeDocx(path.join(d, '纪要.docx'), ['会议纪要', '项目 B205 第二期']);
  write(path.join(d, 'IMG_0082.png'), 'fake png B205');
  write(path.join(d, 'scan.png'), 'blurry');
  write(path.join(d, '随手记.txt'), '今天天气不错');
  write(path.join(d, '截图 2026.png'), 'x');

  const { files } = await scanDesktop(d);
  const by = {};
  for (const f of files) by[f.name] = await decide(f, RULES, root, ex);

  assert.strictEqual(by['周报_A102.txt'].action, 'move');
  assert.strictEqual(by['周报_A102.txt'].target, path.resolve(root, '项目/A102'));
  assert.strictEqual(by['资料.zip'].target, path.resolve(root, '压缩包'));
  assert.strictEqual(by['会议记录.txt'].target, path.resolve(root, '项目/A102'));
  assert.strictEqual(by['纪要.docx'].target, path.resolve(root, '项目/B205'));
  assert.strictEqual(by['IMG_0082.png'].target, path.resolve(root, '项目/B205'), 'OCR with split characters still matches');
  assert.strictEqual(by['截图 2026.png'].target, path.resolve(root, '图片/截图'));

  assert.strictEqual(by['报价单.xlsx'].action, 'ask');
  assert.strictEqual(by['报价单.xlsx'].code, 'multiple');
  assert.strictEqual(by['报价单.xlsx'].candidates.length, 2);

  assert.strictEqual(by['scan.png'].code, 'unreadable');
  assert.strictEqual(by['scan.png'].reason, '内容无法识别');
  assert.strictEqual(by['随手记.txt'].code, 'no-match');
  assert.ok(by['随手记.txt'].candidates[0].byType);
});

test('decide: disabled rules never move files', async () => {
  const d = tmpdir();
  write(path.join(d, '周报_A102.txt'));
  const { files } = await scanDesktop(d);
  const r = await decide(files[0], RULES.map((x) => ({ ...x, enabled: false })), d, createExtractor());
  assert.strictEqual(r.action, 'ask');
});

test('organize + confirm + undo, with name conflict', async () => {
  const d = tmpdir();
  const desk = path.join(d, 'desk');
  const root = path.join(d, 'out');
  write(path.join(desk, '周报_A102.txt'), 'w');
  write(path.join(root, '项目/A102/周报_A102.txt'), 'existing');
  await makeXlsx(path.join(desk, '报价单.xlsx'), [['客户', '华星科技']]);
  const journal = new Journal(path.join(d, 'journal.json')).load();
  const ws = { scanDir: desk, targetRoot: root, rules: RULES };
  const res = await organize({ workspace: ws, journal, extractor: createExtractor() });
  assert.strictEqual(res.moved.length, 1);
  assert.match(res.moved[0].note, /改名/);
  assert.ok(fs.existsSync(path.join(root, '项目/A102/周报_A102 (2).txt')));
  assert.strictEqual(res.pending.length, 1);

  const p = res.pending[0];
  const c = await confirmPending({ workspace: ws, journal, item: p, targetDir: p.candidates[1].target, saveRule: { keyword: '报价单', exts: ['.xlsx'] } });
  assert.ok(c.ok);
  assert.strictEqual(c.rule.target, path.join('项目', 'B205'));
  assert.ok(fs.existsSync(path.join(root, '项目/B205/报价单.xlsx')));

  // Restart: reload the journal from disk, then undo the whole batch.
  const j2 = new Journal(path.join(d, 'journal.json')).load();
  const { results } = await j2.undo(res.batch.id);
  assert.ok(results.every((r) => r.ok), JSON.stringify(results));
  assert.ok(fs.existsSync(path.join(desk, '周报_A102.txt')));
  assert.ok(fs.existsSync(path.join(desk, '报价单.xlsx')));
  assert.ok(fs.existsSync(path.join(root, '项目/A102/周报_A102.txt')), 'pre-existing file untouched');
  assert.ok(!fs.existsSync(path.join(root, '项目/B205')), 'folder created by the batch is removed when empty');
});

test('undo checks each item and skips with a reason', async () => {
  const d = tmpdir();
  const desk = path.join(d, 'desk');
  const root = path.join(d, 'out');
  for (const n of ['A102_1.txt', 'A102_2.txt', 'A102_3.txt', 'A102_4.txt']) write(path.join(desk, n), n);
  let busy = false;
  const impl = { ...realFs, rename: async (a, b) => { if (busy && a.endsWith('A102_4.txt')) { const e = new Error('busy'); e.code = 'EBUSY'; throw e; } return realFs.rename(a, b); } };
  const journal = new Journal(path.join(d, 'j.json'), impl).load();
  const res = await organize({ workspace: { scanDir: desk, targetRoot: root, rules: RULES }, journal, extractor: createExtractor() });
  assert.strictEqual(res.moved.length, 4);
  const dest = (n) => path.join(root, '项目/A102', n);
  fs.unlinkSync(dest('A102_1.txt'));                         // gone
  fs.writeFileSync(dest('A102_2.txt'), 'changed content!!');  // modified
  write(path.join(desk, 'A102_3.txt'), 'new file same name'); // conflict at origin
  busy = true;                                                // locked
  const { results } = await journal.undo(res.batch.id);
  const by = Object.fromEntries(results.map((r) => [r.name, r]));
  assert.match(by['A102_1.txt'].reason, /找不到/);
  assert.match(by['A102_2.txt'].reason, /改动/);
  assert.match(by['A102_3.txt'].reason, /同名/);
  assert.match(by['A102_4.txt'].reason, /占用/);
  assert.ok(results.every((r) => !r.ok));
});

test('busy file during organize stays in place and is reported', async () => {
  const d = tmpdir();
  const desk = path.join(d, 'desk');
  write(path.join(desk, 'A102.txt'));
  const impl = { ...realFs, rename: async () => { const e = new Error('busy'); e.code = 'EBUSY'; throw e; } };
  const journal = new Journal(path.join(d, 'j.json'), impl).load();
  const res = await organize({ workspace: { scanDir: desk, targetRoot: path.join(d, 'out'), rules: RULES }, journal, extractor: createExtractor() });
  assert.strictEqual(res.failed.length, 1);
  assert.strictEqual(res.pending[0].code, 'move-failed');
  assert.ok(fs.existsSync(path.join(desk, 'A102.txt')));
});

test('recover reconciles an interrupted move', async () => {
  const d = tmpdir();
  const jf = path.join(d, 'j.json');
  const src1 = path.join(d, 'desk', 'done.txt');
  const dst1 = path.join(d, 'out', 'done.txt');
  const src2 = path.join(d, 'desk', 'notyet.txt');
  write(dst1, 'moved before crash');
  write(src2, 'never moved');
  fs.writeFileSync(jf, JSON.stringify({ version: 1, batches: [{ id: 'b1', createdDirs: [], items: [
    { id: 'i1', name: 'done.txt', src: src1, dest: dst1, status: 'moving', size: null, mtimeMs: null },
    { id: 'i2', name: 'notyet.txt', src: src2, dest: path.join(d, 'out', 'notyet.txt'), status: 'moving' },
  ] }] }));
  const j = new Journal(jf).load();
  assert.strictEqual(await j.recover(), 2);
  assert.strictEqual(j.getBatch('b1').items[0].status, 'moved');
  assert.strictEqual(j.getBatch('b1').items[1].status, 'failed');
  const { results } = await j.undo('b1');
  assert.ok(results[0].ok);
  assert.ok(fs.existsSync(src1));
});

test('pending confirmation refuses edited files and already restored batches', async () => {
  const d = tmpdir();
  const workspace = {scanDir:path.join(d,'desk'),targetRoot:path.join(d,'out'),rules:[]};
  const journal = new Journal(path.join(d,'history.json'));
  const src = path.join(workspace.scanDir,'note.txt');
  write(src,'abc');
  const {pending,batch} = await organize({workspace,journal,extractor:createExtractor()});
  const confirm = () => confirmPending({workspace,journal,item:pending[0],targetDir:workspace.targetRoot});
  write(src,'changed');
  assert.match((await confirm()).error,/改变/);
  Object.assign(pending[0], {size:7,mtimeMs:fs.statSync(src).mtimeMs});
  await journal.undo(batch.id);
  assert.match((await confirm()).error,/撤回/);
  assert.equal(fs.readFileSync(src,'utf8'),'changed');
});

test('restart during restore, protect conflicting file, then retry only remaining item', async () => {
  const d = tmpdir(), file = path.join(d,'history.json');
  const j = new Journal(file);
  const b = await j.startBatch({scanDir:d});
  for (const name of ['a.txt','b.txt']) {
    const src = path.join(d,name);
    write(src,name);
    await j.move(b,{name,path:src},path.join(d,'out'));
  }
  const [a,second] = b.items;
  b.restoreStarted=true;
  a.status='restoring';
  await j.save();
  fs.renameSync(a.dest,a.src);
  write(second.src,'new file');
  const restarted=new Journal(file).load();
  await restarted.recover();
  assert.equal(restarted.getBatch(b.id).items[0].status,'undone');
  const first=await restarted.undo(b.id);
  assert.equal(first.results.length,1);
  assert.equal(first.results[0].ok,false);
  assert.equal(fs.readFileSync(second.src,'utf8'),'new file');
  fs.renameSync(second.src,path.join(d,'other.txt'));
  const retry=await restarted.undo(b.id);
  assert.equal(retry.results.length,1);
  assert.ok(retry.results[0].ok);
  assert.equal(fs.readFileSync(second.src,'utf8'),'b.txt');
  assert.equal((await restarted.undo(b.id)).results.length,0);
});
