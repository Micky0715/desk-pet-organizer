'use strict';
// Rules and the filing decision.
//
// A rule: { id, name, enabled, keywords: string[], fields: ('name'|'content')[], exts: string[], target }
//   - exts empty  -> any type
//   - keywords empty -> type-only rule (matches on extension alone, needs exts)
//   - target relative paths resolve against the workspace target root
//
// The only thing that ever moves a file automatically is: exactly one
// destination among enabled rules that actually matched.

const path = require('path');
const {projectCodes}=require('./classifier');

const CATEGORY = [
  { name: '文档', exts: ['.pdf', '.doc', '.docx', '.txt', '.md', '.rtf', '.wps', '.ppt', '.pptx'] },
  { name: '表格', exts: ['.xls', '.xlsx', '.xlsm', '.csv', '.et'] },
  { name: '图片', exts: ['.png', '.jpg', '.jpeg', '.gif', '.bmp', '.webp', '.heic', '.svg'] },
  { name: '视频', exts: ['.mp4', '.mov', '.mkv', '.avi', '.wmv'] },
  { name: '音频', exts: ['.mp3', '.wav', '.flac', '.m4a'] },
  { name: '压缩包', exts: ['.zip', '.rar', '.7z', '.tar', '.gz'] },
  { name: '安装包', exts: ['.exe', '.msi', '.iso'] },
];

function categoryOf(ext) {
  const c = CATEGORY.find((x) => x.exts.includes(ext));
  return c ? c.name : '其他';
}

/** Lower-case and drop whitespace so OCR output like "A 102" still matches "A102". */
function norm(s) {
  return (s || '').toLowerCase().replace(/\s+/g, '');
}

function keywordIn(text,word) {
  // A project ID must be a complete token, even when OCR split its letters.
  if (!/^[a-z]{1,7}[-_]?\d{2,6}(?:-\d{1,4})?$/i.test(word)) return norm(text).includes(norm(word));
  const token=word.split('').join('\\s*');
  return new RegExp('(?:^|[^a-z0-9])'+token+'(?=$|[^a-z0-9])','i').test(String(text||''));
}

function normalizeRule(r) {
  return {
    id: r.id || `r_${Math.random().toString(36).slice(2, 9)}`,
    name: r.name || '未命名规则',
    enabled: r.enabled !== false,
    keywords: (r.keywords || []).map((k) => String(k).trim()).filter(Boolean),
    fields: r.fields && r.fields.length ? r.fields : ['name', 'content'],
    exts: (r.exts || []).map((e) => {
      const x = String(e).trim().toLowerCase();
      return x.startsWith('.') ? x : `.${x}`;
    }).filter((e) => e.length > 1),
    target: r.target || '',
  };
}

function resolveTarget(rule, targetRoot) {
  return path.resolve(targetRoot, rule.target);
}

function validateRule(rule) {
  const r = normalizeRule(rule);
  const problems = [];
  if (!r.target.trim()) problems.push('缺少目标路径');
  if (r.target.split(/[\\/]/).includes('..') || /^[a-z]:[^\\/]/i.test(r.target)) {
    problems.push('请使用归档目录下的子目录或完整绝对路径');
  }
  if (!r.keywords.length && !r.exts.length) problems.push('至少需要关键词或文件类型之一');
  return problems;
}

/** Name / type stage. */
function matchByName(rule, file) {
  if (rule.exts.length && !rule.exts.includes(file.ext)) return null;
  if (!rule.keywords.length) {
    if (!rule.exts.length) return null;
    return { source: '类型', keyword: file.ext, text: `文件类型 ${file.ext}` };
  }
  if (!rule.fields.includes('name')) return null;
  const kw = rule.keywords.find((k) => keywordIn(file.name,k));
  return kw ? { source: '文件名', keyword: kw, text: `文件名包含「${kw}」` } : null;
}

/** Content stage. */
function matchByContent(rule, file, read) {
  if (rule.exts.length && !rule.exts.includes(file.ext)) return null;
  if (!rule.keywords.length || !rule.fields.includes('content')) return null;
  const kw = rule.keywords.find((k) => keywordIn(read.text,k));
  return kw ? { source: read.label || '正文', keyword: kw, text: `${read.label || '正文'}包含「${kw}」` } : null;
}

function groupByTarget(matches, targetRoot) {
  const map = new Map();
  for (const m of matches) {
    const target = resolveTarget(m.rule, targetRoot);
    const key = target.toLowerCase();
    if (!map.has(key)) map.set(key, { target, rules: [], evidence: [] });
    const g = map.get(key);
    g.rules.push(m.rule);
    g.evidence.push(m.ev);
  }
  return [...map.values()];
}

function toCandidates(groups, targetRoot) {
  return groups.map((g) => ({
    target: g.target,
    label: path.relative(targetRoot, g.target) || g.target,
    ruleIds: g.rules.map((r) => r.id),
    reason: `${g.rules.map((r) => r.name).join('、')}：${g.evidence.map((e) => e.text).join('；')}`,
  }));
}

function typeSuggestion(file, targetRoot) {
  const cat = categoryOf(file.ext);
  const target = path.resolve(targetRoot, cat);
  return { target, label: cat, ruleIds: [], reason: `按文件类型建议（${file.ext || '无扩展名'}）`, byType: true };
}

/**
 * Decide what to do with one file.
 * @returns {Promise<{action:'move'|'ask', target?, ruleIds?, code, reason, evidence: Array, candidates: Array}>}
 */
async function decide(file, rulesIn, targetRoot, extractor) {
  const rules = rulesIn.map(normalizeRule).filter((r) => r.enabled && !validateRule(r).length);
  const evidenceLog = [];

  const auto = (group, how) => ({
    action: 'move',
    target: group.target,
    ruleIds: group.rules.map((r) => r.id),
    code: 'rule',
    reason: `命中规则「${group.rules.map((r) => r.name).join('、')}」（${how}）`,
    evidence: group.evidence.map((e) => ({ source: e.source, text: e.text })),
    candidates: [],
  });
  const ask = (code, reason, candidates) => ({
    action: 'ask',
    code,
    reason,
    evidence: evidenceLog,
    candidates,
  });

  // Stage 1: file name and type.
  const nameMatches = rules.map((rule) => ({ rule, ev: matchByName(rule, file) })).filter((m) => m.ev);
  const nameGroups = groupByTarget(nameMatches, targetRoot);

  nameMatches.forEach((m) => evidenceLog.push({ source: m.ev.source, text: m.ev.text }));

  const contentRules = rules.filter((r) => r.keywords.length && r.fields.includes('content')
    && (!r.exts.length || r.exts.includes(file.ext)));
  const readable = extractor && extractor.canRead(file.ext);
  const ids=projectCodes(file.name,true);
  if (ids.length>1) return ask('multiple','文件名含有多个项目编号，请核对',toCandidates(nameGroups,targetRoot));
  // Explicit filename-only rules are authoritative even for formats with
  // no usable text. A rule that authorizes content checks must validate it.
  const verifyName=nameGroups.length===1 && readable && nameMatches.some(m=>m.rule.fields.includes('content')) &&
    (ids.length || contentRules.length) &&
    (!/^\.(png|jpg|jpeg|gif|webp|bmp)$/i.test(file.ext) || ids.length);
  if (nameGroups.length===1 && !verifyName) return auto(nameGroups[0],'文件名/类型');

  // Stage 2/3: read limited content, then widen only if still no clue.
  let lastRead = null;
  for (const level of ['brief', 'full']) {
    if (!readable || !contentRules.length && !verifyName) break;
    if (level === 'full' && !(lastRead && lastRead.ok && lastRead.truncated)) break;
    let read;
    try {read=await extractor.read(file,level);} catch {read={ok:false,error:'读取失败'};}
    lastRead = read;
    if (!read.ok) {
      evidenceLog.push({ source: read.label || '读取', text: read.error });
      break;
    }

    const contentMatches = contentRules.map((rule) => ({ rule, ev: matchByContent(rule, file, read) })).filter((m) => m.ev);

    const all=groupByTarget([...nameMatches,...contentMatches],targetRoot);
    const bodyIds=projectCodes(read.text||'');
    if (new Set([...ids,...bodyIds]).size>1) {
      return ask('multiple','项目编号有冲突，请核对文件名和正文',toCandidates(all,targetRoot));
    }
    if (nameGroups.length) {
      if (all.length>1) return ask('multiple','文件名或正文指向多个去向',toCandidates(all,targetRoot));
      if (level==='brief' && read.truncated && ids.length && !bodyIds.length) continue;
      return auto(all[0],'文件名与摘要核对');
    }
    const groups = groupByTarget(contentMatches, targetRoot);
    if (groups.length === 1) return auto(groups[0], read.label);
    if (groups.length > 1) {
      contentMatches.forEach((m) => evidenceLog.push({ source: m.ev.source, text: m.ev.text }));
      return ask('multiple', `${read.label}同时符合 ${groups.length} 个去向，需要你来选`, toCandidates(groups, targetRoot));
    }
    evidenceLog.push({ source: read.label, text: `读取了${read.label}，没有找到规则中的关键词` });
  }

  if (nameGroups.length===1 && lastRead?.ok) return auto(nameGroups[0],'文件名与摘要核对');
  if (nameGroups.length > 1) {
    return ask('multiple', `文件名同时符合 ${nameGroups.length} 个去向，需要你来选`, toCandidates(nameGroups, targetRoot));
  }
  if (lastRead && !lastRead.ok && !lastRead.unsupported) {
    return ask('unreadable', lastRead.error === '内容无法识别' ? '内容无法识别' : `内容无法读取：${lastRead.error}`, [typeSuggestion(file, targetRoot)]);
  }
  const why = !readable
    ? '没有匹配的规则（该类型不读取正文）'
    : !contentRules.length
      ? '没有匹配的规则'
      : '文件名和内容都没有命中已启用的规则';
  return ask('no-match', why, [typeSuggestion(file, targetRoot)]);
}

module.exports = { decide, normalizeRule, validateRule, resolveTarget, categoryOf, norm, CATEGORY };
