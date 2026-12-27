'use strict';
// Local content reading. Nothing leaves the machine.
//
// Two levels:
//   brief - title / first page / header rows / first few KB
//   full  - a wider (still capped) read, used only when brief gave no clue
//
// Every reader returns { ok, text, method, label, truncated, error?, confidence? }

const fsp = require('fs').promises;
const path = require('path');
const JSZip = require('jszip');

const TEXT_EXT = new Set(['.txt', '.md', '.csv', '.log', '.json']);
const PDF_EXT = new Set(['.pdf']);
const DOCX_EXT = new Set(['.docx']);
const XLSX_EXT = new Set(['.xlsx', '.xlsm']);
const IMAGE_EXT = new Set(['.png', '.jpg', '.jpeg', '.bmp', '.webp']);

const LIMITS = {
  brief: { textBytes: 4 * 1024, docxChars: 3000, pdfPages: 1, xlsxSheets: 1, xlsxRows: 5, ocrPages: 1 },
  full: { textBytes: 64 * 1024, docxChars: 60000, pdfPages: 5, xlsxSheets: 10, xlsxRows: 100, ocrPages: 3 },
};
const MAX_FILE_BYTES = 80 * 1024 * 1024;

function canRead(ext) {
  return TEXT_EXT.has(ext) || PDF_EXT.has(ext) || DOCX_EXT.has(ext) || XLSX_EXT.has(ext) || IMAGE_EXT.has(ext);
}

function meaningfulLength(text) {
  const m = (text || '').match(/[\p{Script=Han}A-Za-z0-9]/gu);
  return m ? m.length : 0;
}

/** Tesseract tends to emit "项 目 编 号". Join CJK characters split by spaces. */
function tidyOcrText(text) {
  return (text || '')
    .replace(/(\p{Script=Han})[ \t]+(?=\p{Script=Han})/gu, '$1')
    .replace(/[ \t]+\n/g, '\n')
    .trim();
}

function decodeText(buf) {
  const utf8 = new TextDecoder('utf-8').decode(buf);
  if (!utf8.includes('�')) return utf8.replace(/^﻿/, '');
  try {
    return new TextDecoder('gbk').decode(buf);
  } catch {
    return utf8;
  }
}

async function readTextFile(file, level) {
  const lim = LIMITS[level].textBytes;
  const fh = await fsp.open(file.path, 'r');
  try {
    const buf = Buffer.alloc(Math.min(lim, file.size || lim));
    const { bytesRead } = await fh.read(buf, 0, buf.length, 0);
    return { ok: true, text: decodeText(buf.subarray(0, bytesRead)), method: 'text', label: '正文', truncated: (file.size || 0) > lim };
  } finally {
    await fh.close();
  }
}

function xmlUnescape(s) {
  return s
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&amp;/g, '&');
}

// Bound the expanded part, including ZIPs that claim a smaller length.
async function readXml(entry) {
  const chunks=[];
  const limit=12*1024*1024;
  let bytes=0;
  if (entry._data?.uncompressedSize>limit) throw Error('Office 内容超出本机读取上限');
  await new Promise((resolve,reject)=>{
    const stream=entry.nodeStream('nodebuffer');
    stream.on('data',part=>{
      bytes+=part.length;
      if (bytes>limit) {
        stream.pause();
        reject(Error('Office 内容超出本机读取上限'));
      } else chunks.push(part);
    }).once('error',reject).once('end',resolve);
  });
  return Buffer.concat(chunks).toString('utf8');
}

async function readDocx(file, level) {
  const zip = await JSZip.loadAsync(await fsp.readFile(file.path));
  const doc = zip.file('word/document.xml');
  if (!doc) return { ok: false, error: '不是有效的 DOCX', method: 'docx', label: '正文' };
  const xml = await readXml(doc);
  const paragraphs = xml.split(/<\/w:p>/);
  const out = [];
  let len = 0;
  const cap = LIMITS[level].docxChars;
  let truncated = false;
  for (const p of paragraphs) {
    const runs = [...p.matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>/g)].map((m) => xmlUnescape(m[1]));
    const line = runs.join('');
    if (!line) continue;
    out.push(line);
    len += line.length;
    if (len >= cap) {
      truncated = true;
      break;
    }
  }
  return { ok: true, text: out.join('\n').slice(0, cap), method: 'docx', label: level === 'brief' ? '开头段落' : '正文', truncated };
}

function colToIndex(ref) {
  const letters = (ref.match(/^[A-Z]+/) || ['A'])[0];
  let n = 0;
  for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
}

async function readXlsx(file, level) {
  const zip = await JSZip.loadAsync(await fsp.readFile(file.path));
  const shared = [];
  const ss = zip.file('xl/sharedStrings.xml');
  if (ss) {
    const xml = await readXml(ss);
    for (const si of xml.split(/<\/si>/)) {
      if (!si.includes('<si')) continue;
      const texts = [...si.matchAll(/<t(?:\s[^>]*)?>([^<]*)<\/t>/g)].map((m) => xmlUnescape(m[1]));
      shared.push(texts.join(''));
    }
  }
  const sheetFiles = Object.keys(zip.files)
    .filter((n) => /^xl\/worksheets\/sheet\d+\.xml$/.test(n))
    .sort((a, b) => Number(a.match(/(\d+)\.xml$/)[1]) - Number(b.match(/(\d+)\.xml$/)[1]));
  if (!sheetFiles.length) return { ok: false, error: '没有找到工作表', method: 'xlsx', label: '表头' };
  const lim = LIMITS[level];
  const lines = [];
  let truncated = sheetFiles.length > lim.xlsxSheets;
  for (const sf of sheetFiles.slice(0, lim.xlsxSheets)) {
    const xml = await readXml(zip.file(sf));
    const rows = xml.split(/<\/row>/).filter((r) => r.includes('<row'));
    if (rows.length > lim.xlsxRows) truncated = true;
    for (const row of rows.slice(0, lim.xlsxRows)) {
      const cells = [];
      for (const m of row.matchAll(/<c\s([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const attrs = m[1];
        const body = m[2] || '';
        const ref = (attrs.match(/\br="([A-Z]+\d+)"/) || [])[1] || '';
        const type = (attrs.match(/\bt="(\w+)"/) || [])[1] || 'n';
        let val = '';
        if (type === 's') {
          const v = (body.match(/<v>([^<]*)<\/v>/) || [])[1];
          val = v !== undefined ? shared[Number(v)] || '' : '';
        } else if (type === 'inlineStr') {
          val = [...body.matchAll(/<t(?:\s[^>]*)?>([^<]*)<\/t>/g)].map((x) => xmlUnescape(x[1])).join('');
        } else {
          val = xmlUnescape((body.match(/<v>([^<]*)<\/v>/) || [])[1] || '');
        }
        if (val !== '') cells[ref ? colToIndex(ref) : cells.length] = val;
      }
      const line = cells.filter((c) => c !== undefined).join(' | ');
      if (line) lines.push(line);
    }
  }
  return { ok: true, text: lines.join('\n'), method: 'xlsx', label: level === 'brief' ? '表头' : '表格内容', truncated };
}

// ---------- PDF (text layer via pdf.js in Node) ----------
let pdfjsLib = null;
function getPdfjs() {
  if (!pdfjsLib) {
    pdfjsLib = import('pdfjs-dist/legacy/build/pdf.mjs');
  }
  return pdfjsLib;
}
function pdfAssetDir(sub) {
  const pkg = path.dirname(require.resolve('pdfjs-dist/package.json'));
  return path.join(pkg, sub).replace(/\\/g, '/') + '/';
}

async function readPdfText(file, level) {
  const pdfjs = await getPdfjs();
  const data = new Uint8Array(await fsp.readFile(file.path));
  const task = pdfjs.getDocument({
    data,
    cMapUrl: pdfAssetDir('cmaps'),
    cMapPacked: true,
    standardFontDataUrl: pdfAssetDir('standard_fonts'),
    wasmUrl: pdfAssetDir('wasm'),
    useWorkerFetch:false,
    isEvalSupported: false,
    useSystemFonts: false,
    verbosity: 0,
  });
  try {
    const doc=await task.promise;
    const pages = Math.min(doc.numPages, LIMITS[level].pdfPages);
    const parts = [];
    for (let i = 1; i <= pages; i++) {
      const page = await doc.getPage(i);
      const tc = await page.getTextContent();
      let line = '';
      for (const it of tc.items) {
        line += it.str;
        if (it.hasEOL) line += '\n';
      }
      parts.push(line);
    }
    return { text: parts.join('\n'), numPages: doc.numPages, pagesRead: pages };
  } finally {
    await task.destroy();
  }
}

/**
 * Creates the content reader.
 * @param {object} deps
 * @param {(buf: Buffer|string) => Promise<{text: string, confidence: number}>} [deps.ocr]
 * @param {(filePath: string, pages: number[]) => Promise<Buffer[]>} [deps.renderPdf]  renders scanned PDF pages to PNG
 */
function createExtractor(deps = {}) {
  const cache = new Map();

  async function ocrBuffers(buffers) {
    if (!deps.ocr) return { ok: false, error: 'OCR 不可用', method: 'ocr', label: '图片文字' };
    const texts = [];
    let confSum = 0;
    for (const b of buffers) {
      const r = await deps.ocr(b);
      texts.push(tidyOcrText(r.text));
      confSum += r.confidence || 0;
    }
    const text = texts.join('\n');
    const confidence = buffers.length ? confSum / buffers.length : 0;
    if (meaningfulLength(text) < 6 || confidence < 50) {
      return { ok: false, unreadable: true, error: '内容无法识别', method: 'ocr', label: 'OCR', text, confidence };
    }
    return { ok: true, text, method: 'ocr', label: 'OCR', confidence };
  }

  async function readUncached(file, level) {
    const ext = file.ext;
    if (file.size > MAX_FILE_BYTES) return { ok: false, error: '文件过大，跳过正文读取', method: 'none' };
    if (TEXT_EXT.has(ext)) return readTextFile(file, level);
    if (DOCX_EXT.has(ext)) return readDocx(file, level);
    if (XLSX_EXT.has(ext)) return readXlsx(file, level);
    if (IMAGE_EXT.has(ext)) {
      // An image is read in one pass, so brief and full are the same.
      if (!deps.ocr) return {ok:false,method:'ocr',error:'未开启图片文字识别'};
      const r = await ocrBuffers([await fsp.readFile(file.path)]);
      return { ...r, label: '图片文字 (OCR)' };
    }
    if (PDF_EXT.has(ext)) {
      const r = await readPdfText(file, level);
      if (meaningfulLength(r.text) >= 10) {
        return {
          ok: true,
          text: r.text,
          method: 'pdf-text',
          label: level === 'brief' ? '首页正文' : `前 ${r.pagesRead} 页正文`,
          truncated: r.pagesRead < r.numPages,
        };
      }
      // No text layer: a scanned PDF. Render pages and OCR them.
      if (!deps.renderPdf) return { ok: false, unreadable: true, error: '扫描件，且 OCR 渲染不可用', method: 'pdf-ocr' };
      const n = Math.min(r.numPages, LIMITS[level].ocrPages);
      const pages = Array.from({ length: n }, (_, i) => i + 1);
      const images = await deps.renderPdf(file.path, pages);
      const o = await ocrBuffers(images);
      return { ...o, method: 'pdf-ocr', label: level === 'brief' ? '扫描首页 (OCR)' : `扫描前 ${n} 页 (OCR)`, truncated: n < r.numPages };
    }
    return { ok: false, unsupported: true, error: '该类型不读取正文', method: 'none' };
  }

  async function read(file, level = 'brief') {
    const key=[file.path,file.dev,file.ino,file.size,file.ctimeMs,file.mtimeMs,level].join('|');
    if (cache.has(key)) {
      const existing=cache.get(key);
      cache.delete(key);
      cache.set(key,existing);
      return existing;
    }
    const job=readUncached(file,level).then(r=>{
      if (r.text?.length>65536) return {...r,text:r.text.slice(0,65536),truncated:true};
      return r;
    }).catch(error=>{
      if (error?.code==='PDF_RENDER_TIMEOUT'||error?.code==='PDF_RENDER_EXIT') {
        // An unavailable renderer says nothing about the file itself.
        if(cache.get(key)===job)cache.delete(key);
        return {ok:false,unreadable:true,method:'pdf-ocr',
          error:error.code==='PDF_RENDER_TIMEOUT'?'扫描件渲染超时，请稍后重试':'扫描件渲染中断，请稍后重试'};
      }
      return {ok:false,unreadable:true,error:'文件损坏、已锁定或内容超出读取限制',method:'error'};
    });
    cache.set(key,job);
    if (cache.size>96) cache.delete(cache.keys().next().value);
    return job;
  }

  return { read, canRead };
}

module.exports = { createExtractor, canRead, tidyOcrText, meaningfulLength, readDocx, readXlsx, IMAGE_EXT };
