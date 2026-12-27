'use strict';

// Proofs travel with the journal. Use decimal strings for file IDs: JavaScript
// Numbers cannot represent every NTFS file reference exactly.
const fs = require('node:fs');
const fsp = fs.promises;
const { createHash } = require('node:crypto');

function identity(st) {
  if (!st.isFile() || st.isSymbolicLink()) throw new Error('路径已被替换，需人工核对');
  return {
    // NTFS may reuse the old creation time when a name reappears on undo.
    id: st.ino ? [st.dev,st.ino].join(':') : '', birthNs:String(st.birthtimeNs),
    size: Number(st.size), mtimeNs: String(st.mtimeNs), ctimeNs: String(st.ctimeNs),
  };
}
function matches(expected, current, unchanged = false) {
  if (!expected || !current || expected.size !== current.size ||
      expected.mtimeNs !== current.mtimeNs || (unchanged && (expected.ctimeNs !== current.ctimeNs || expected.birthNs !== current.birthNs))) return false;
  if (expected.id && expected.id !== current.id) return false;
  if (expected.sha256 && expected.sha256 !== current.sha256) return false;
  return !!(expected.id || expected.sha256);
}
async function proof(file, hash = false) {
  const before = identity(await fsp.lstat(file, {bigint:true}));
  if (!hash && before.id) return before;
  const digest = createHash('sha256');
  const stream = fs.createReadStream(file, {highWaterMark: 512 * 1024});
  let length = 0;
  for await (const chunk of stream) {
    digest.update(chunk);
    length += chunk.length;
    if (length > before.size) throw new Error('校验时文件已改变');
  }
  const after = identity(await fsp.lstat(file, {bigint:true}));
  if (length !== after.size || JSON.stringify(before) !== JSON.stringify(after)) throw new Error('校验时文件已改变');
  return {...after,sha256:digest.digest('hex')};
}
async function inspect(file, hash = false) {
  if (!file) return {state:'unknown',error:'没有记录路径'};
  try { return {state:'present',proof:await proof(file,hash)}; }
  catch (e) {
    return e.code === 'ENOENT' ? {state:'missing'} : {state:'unknown',error:e.code || e.message};
  }
}
async function verify(file, expected, unchanged = false) {
  const actual = await proof(file, !!expected?.sha256);
  if (!matches(expected,actual,unchanged)) throw new Error('文件身份或内容已改动，保留现状');
  return actual;
}
function needsDigest(file, size, strict) {
  return strict || size <= 16*1024*1024 || /\.(?:docx?|xlsx?|xlsm|pptx?|pdf|csv|txt|md|rtf|wps|ofd)$/i.test(file);
}
module.exports = {matches, proof, inspect, verify, needsDigest};
