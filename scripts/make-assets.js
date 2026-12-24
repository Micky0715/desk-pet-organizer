'use strict';
// Generates the bundled sample desktop and the app icon.
// Run with:  npx electron scripts/make-assets.js
// Uses Chromium (printToPDF / capturePage) so the PDFs and screenshots are real files.

const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const path = require('path');
const JSZip = require('jszip');

const ROOT = path.join(__dirname, '..');
const SAMPLE = path.join(ROOT, 'sample');
const DESK = path.join(SAMPLE, 'desktop');

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const FONT = `font-family: "Microsoft YaHei", "SimHei", sans-serif;`;

async function load(win, html, w, h) {
  win.setContentSize(w, h);
  await win.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
  await wait(400);
}

async function png(win, html, w, h) {
  await load(win, html, w, h);
  const img = await win.webContents.capturePage({ x: 0, y: 0, width: w, height: h });
  return img.toPNG();
}

async function pdf(win, html) {
  await load(win, html, 800, 1100);
  return win.webContents.printToPDF({ pageSize: 'A4', printBackground: true, margins: { marginType: 'none' } });
}

// ---------- Office files (minimal but valid OOXML so Word/WPS/Excel open them) ----------

async function docx(paragraphs) {
  const zip = new JSZip();
  zip.file('[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`);
  zip.file('_rels/.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`);
  const body = paragraphs.map((p) => `<w:p><w:r>${p.bold ? '<w:rPr><w:b/><w:sz w:val="32"/></w:rPr>' : ''}<w:t xml:space="preserve">${p.text || p}</w:t></w:r></w:p>`).join('');
  zip.file('word/document.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body}<w:sectPr/></w:body></w:document>`);
  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
}

async function xlsx(rows) {
  const zip = new JSZip();
  const strings = [];
  const idx = (s) => {
    let i = strings.indexOf(s);
    if (i < 0) {
      strings.push(s);
      i = strings.length - 1;
    }
    return i;
  };
  const col = (i) => String.fromCharCode(65 + i);
  const sheetRows = rows.map((r, ri) => `<row r="${ri + 1}">${r.map((v, ci) => (typeof v === 'number'
    ? `<c r="${col(ci)}${ri + 1}"><v>${v}</v></c>`
    : `<c r="${col(ci)}${ri + 1}" t="s"><v>${idx(v)}</v></c>`)).join('')}</row>`).join('');
  zip.file('[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/sharedStrings.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml"/></Types>`);
  zip.file('_rels/.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`);
  zip.file('xl/workbook.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="报价" sheetId="1" r:id="rId1"/></sheets></workbook>`);
  zip.file('xl/_rels/workbook.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/sharedStrings" Target="sharedStrings.xml"/></Relationships>`);
  zip.file('xl/worksheets/sheet1.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${sheetRows}</sheetData></worksheet>`);
  zip.file('xl/sharedStrings.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="${strings.length}" uniqueCount="${strings.length}">${strings.map((s) => `<si><t>${s}</t></si>`).join('')}</sst>`);
  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
}

// ---------- pages ----------

const docPage = `<html><body style="${FONT} margin:0; padding:70px 80px; color:#222;">
  <h1 style="font-size:30px; margin:0 0 6px;">项目交付说明（最终版 v3）</h1>
  <div style="color:#666; font-size:15px; margin-bottom:28px;">2026 年 11 月 · 内部资料</div>
  <p style="font-size:18px;">项目编号：A102</p>
  <p style="font-size:16px; line-height:1.9;">本说明汇总了第三阶段的交付范围、验收节点和遗留问题。界面改版已于 11 月 18 日完成联调，
  数据迁移脚本已在测试环境验证两轮。下周一进行最终验收。</p>
  <ol style="font-size:16px; line-height:1.9;"><li>交付范围与里程碑</li><li>验收标准</li><li>遗留问题与负责人</li></ol>
</body></html>`;

const formPage = `<html><body style="${FONT} margin:0; background:#fff; color:#111;">
  <div style="padding:46px 56px;">
    <div style="font-size:46px; font-weight:700; letter-spacing:4px;">活动报名表</div>
    <div style="font-size:40px; margin-top:34px;">项目编号：B205</div>
    <div style="font-size:34px; margin-top:28px;">姓名：王小明</div>
    <div style="font-size:34px; margin-top:22px;">部门：设计组</div>
    <div style="font-size:34px; margin-top:22px;">日期：2026-11-20</div>
  </div></body></html>`;

const screenshotPage = `<html><body style="${FONT} margin:0; background:#eef1f5;">
  <div style="height:36px; background:#2b2f36; color:#fff; font-size:14px; line-height:36px; padding-left:14px;">● ● ●　设计稿评审</div>
  <div style="display:flex; gap:16px; padding:20px;">
    <div style="width:180px; height:300px; background:#fff; border-radius:8px;"></div>
    <div style="flex:1; height:300px; background:#fff; border-radius:8px; padding:20px; font-size:20px; color:#333;">首页改版 · 第二轮反馈</div>
  </div></body></html>`;

const blurryPage = `<html><body style="${FONT} margin:0; background:#f2efe6;">
  <div style="padding:60px; filter: blur(7px); color:#555; font-size:26px; line-height:2;">
  合同补充协议<br>甲方乙方双方经友好协商对原合同第三条进行如下补充<br>付款节点调整为验收后十五个工作日内<br>其余条款保持不变</div>
</body></html>`;

async function main() {
  fs.mkdirSync(DESK, { recursive: true });
  for (const f of fs.readdirSync(DESK)) fs.unlinkSync(path.join(DESK, f));

  const win = new BrowserWindow({ show: false, width: 800, height: 600, webPreferences: { offscreen: true } });
  win.webContents.setFrameRate(30);

  fs.writeFileSync(path.join(DESK, '最终版_v3.pdf'), await pdf(win, docPage));
  fs.writeFileSync(path.join(DESK, 'IMG_0082.png'), await png(win, formPage, 760, 560));
  fs.writeFileSync(path.join(DESK, '屏幕截图 2026-11-20 101522.png'), await png(win, screenshotPage, 720, 380));

  // A scanned, blurry page: render it as an image, then wrap that image in a PDF (no text layer).
  const blurry = await png(win, blurryPage, 794, 560);
  const scanHtml = `<html><body style="margin:0"><img style="width:100%" src="data:image/png;base64,${blurry.toString('base64')}"></body></html>`;
  fs.writeFileSync(path.join(DESK, 'scan001.pdf'), await pdf(win, scanHtml));

  fs.writeFileSync(path.join(DESK, '报价单.xlsx'), await xlsx([
    ['客户', '华星科技'],
    ['报价日期', '2026-11-19'],
    ['品名', '数量', '单价', '小计'],
    ['定制服务', 1, 18000, 18000],
    ['运维支持（年）', 1, 6000, 6000],
  ]));
  fs.writeFileSync(path.join(DESK, '周报_A102.docx'), await docx([{ text: '第 47 周周报', bold: true }, '本周完成：验收文档整理、缺陷修复 12 项。', '下周计划：最终验收。']));
  fs.writeFileSync(path.join(DESK, '会议纪要.docx'), await docx([{ text: '会议纪要', bold: true }, '时间：2026-11-21 14:00', '议题：项目 B205 第二期排期', '结论：12 月第一周启动开发。']));
  fs.writeFileSync(path.join(DESK, '随手记.txt'), '周末记得买猫粮和猫砂。\n给阳台的花浇水。\n', 'utf8');

  const z = new JSZip();
  z.file('readme.txt', 'sample archive');
  fs.writeFileSync(path.join(DESK, '资料包.zip'), await z.generateAsync({ type: 'nodebuffer' }));

  // A stand-in shortcut; the scanner skips .lnk by type.
  fs.writeFileSync(path.join(SAMPLE, 'shortcut.lnk'), Buffer.from([0x4c, 0, 0, 0]));

  // App icon from the built-in pet.
  const svg = fs.readFileSync(path.join(ROOT, 'assets', 'pets', 'default-cat.svg'), 'utf8');
  const iconHtml = `<html><body style="margin:0;background:transparent;"><img style="width:256px;height:256px;display:block" src="data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}"></body></html>`;
  const iconWin = new BrowserWindow({ show: false, transparent: true, frame: false, width: 256, height: 256, webPreferences: { offscreen: true } });
  await load(iconWin, iconHtml, 256, 256);
  const icon = await iconWin.webContents.capturePage({ x: 0, y: 0, width: 256, height: 256 });
  fs.writeFileSync(path.join(ROOT, 'assets', 'icon.png'), icon.resize({ width: 256, height: 256 }).toPNG());

  for (const f of fs.readdirSync(DESK)) console.log('sample:', f, fs.statSync(path.join(DESK, f)).size);
  console.log('icon:', fs.statSync(path.join(ROOT, 'assets', 'icon.png')).size);
  app.quit();
}

app.disableHardwareAcceleration();
app.whenReady().then(main).catch((e) => {
  console.error(e);
  app.exit(1);
});
