'use strict';
const {matches,inspect} = require('./file-proof');

// Recovery is observational. In particular, never "roll back" a copy by
// deleting either pathname. A different application may have claimed it.
function review(it, direction, kind, message, source, target) {
  it.status = 'review';
  it.error = message;
  it.review = {direction,kind,message,source,target,at:new Date().toISOString()};
  (it.checks ||= []).push(it.review);
}

async function reconcileItem(it, legacy = false, failure = '') {
  const undo = it.status === 'restoring' || it.review?.direction === 'undo';
  const direction = undo ? 'undo' : 'move';
  const tx = it.intent?.direction === direction ? it.intent : null;
  const original = tx?.from || (undo ? it.archivedProof : it.sourceProof);
  const expected = tx?.copy || original;
  let source=await inspect(it.src, !!(undo ? expected : original)?.sha256);
  let target=await inspect(it.dest, !!(undo ? original : expected)?.sha256);
  const mark=(kind,msg)=>review(it,direction,kind,msg,source,target);
  if (source.state === 'present' && target.state === 'present') {
    if (!source.proof.sha256) source = await inspect(it.src,true);
    if (!target.proof.sha256) target = await inspect(it.dest,true);
    const same = source.proof?.sha256 && source.proof.sha256 === target.proof?.sha256;
    return mark(same?'duplicate':'conflict',same
      ? '两处文件内容相同，可能存在重复副本。已保留双方，请人工核对'
      : '两处文件均存在，内容不同或无法核对。已保留双方，请人工核对');
  }
  if ([source,target].some(f=>f.state==='unknown')) return mark('unknown','读取文件状态失败，请核对两处路径');
  if (source.state==='missing' && target.state==='missing') return mark('missing','两处都找不到文件，请人工核对');
  if (failure) return mark('verify','操作后未能完成核验，需重新核对。'+failure);
  const [from,to] = undo ? [target,source] : [source,target];
  if (from.state === 'present') {
    if (!legacy && !matches(original,from.proof)) return mark('identity','原路径的文件身份或内容已变化');
    if (undo && !original && !legacy) return mark('identity','缺少可验证的文件身份');
    it.status = undo ? 'moved' : 'failed';
    it.error = undo ? '' : '执行中断，文件仍在原处';
    if (undo) it.undoNote='恢复中断，归档文件仍在，请重试';
  } else if (matches(expected,to.proof)) {
    it.status=undo?'undone':'moved';
    it.error='';
    it.undoNote='';
    it.note=[it.note,undo?'中断后核实文件已恢复':'中断后核实文件已归档'].filter(Boolean).join('；');
    if (undo) it.restoredProof=to.proof;
    else {
      it.archivedProof=to.proof;
      it.size=to.proof.size;
      it.mtimeMs=Number(to.proof.mtimeNs)/1e6;
    }
  } else if (legacy && !expected && !undo) {
    // Retain the v1 outcome for API compatibility. The user-facing execution
    // layer excludes flagged items until their identity is confirmed manually.
    it.status='moved';
    it.archivedProof=to.proof;
    it.size=to.proof.size;
    it.mtimeMs=Number(to.proof.mtimeNs)/1e6;
    it.review={direction,kind:'legacy',message:'旧记录缺少原始身份，需先人工核对',source,target};
    return;
  } else return mark('identity','文件身份或内容与预写证据不符，未自动认定结果');
  delete it.review;
}

module.exports = {reconcileItem};
