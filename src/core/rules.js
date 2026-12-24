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

function snippetAround(text, keyword) {
  const flat = (text || '').replace(/\s+/g, ' ');
  const idx = flat.toLowerCase().indexOf(keyword.toLowerCase());
  if (idx < 0) return keyword;
  const start = Math.max(0, idx - 14);
  const end = Math.min(flat.length, idx + keyword.length + 14);
  return (start > 0 ? '…' : '') + flat.slice(start, end).trim() + (end < flat.length ? '…' : '');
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
  const n = norm(file.name);
  const kw = rule.keywords.find((k) => n.includes(norm(k)));
  return kw ? { source: '文件名', keyword: kw, text: `文件名包含「${kw}」` } : null;
}

/** Content stage. */
function matchByContent(rule, file, read) {
  if (rule.exts.length && !rule.exts.includes(file.ext)) return null;
  if (!rule.keywords.length || !rule.fields.includes('content')) return null;
  const t = norm(read.text);
  const kw = rule.keywords.find((k) => t.includes(norm(k)));
  return kw ? { source: read.label || '正文', keyword: kw, text: `${read.label || '正文'}：${snippetAround(read.text, kw)}` } : null;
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
  if (nameGroups.length === 1) return auto(nameGroups[0], '文件名/类型');
  nameMatches.forEach((m) => evidenceLog.push({ source: m.ev.source, text: m.ev.text }));

  const contentRules = rules.filter((r) => r.keywords.length && r.fields.includes('content')
    && (!r.exts.length || r.exts.includes(file.ext)));
  const readable = extractor && extractor.canRead(file.ext);

  // Stage 2/3: read limited content, then widen only if still no clue.
  let lastRead = null;
  for (const level of ['brief', 'full']) {
    if (!readable || !contentRules.length) break;
    if (level === 'full' && !(lastRead && lastRead.ok && lastRead.truncated)) break;
    const read = await extractor.read(file, level);
    lastRead = read;
    if (!read.ok) {
      evidenceLog.push({ source: read.label || '读取', text: read.error });
      break;
    }

    const contentMatches = contentRules.map((rule) => ({ rule, ev: matchByContent(rule, file, read) })).filter((m) => m.ev);

    if (nameGroups.length > 1) {
      // Several destinations from the name: let content narrow it down.
      const narrowed = groupByTarget(
        nameMatches.filter((nm) => contentMatches.some((cm) => cm.rule.id === nm.rule.id)).map((nm) => ({
          rule: nm.rule,
          ev: contentMatches.find((cm) => cm.rule.id === nm.rule.id).ev,
        })),
        targetRoot,
      );
      if (narrowed.length === 1) return auto(narrowed[0], `${read.label}确认`);
      continue;
    }

    const groups = groupByTarget(contentMatches, targetRoot);
    if (groups.length === 1) return auto(groups[0], read.label);
    if (groups.length > 1) {
      contentMatches.forEach((m) => evidenceLog.push({ source: m.ev.source, text: m.ev.text }));
      return ask('multiple', `${read.label}同时符合 ${groups.length} 个去向，需要你来选`, toCandidates(groups, targetRoot));
    }
    evidenceLog.push({ source: read.label, text: `读取了${read.label}，没有找到规则中的关键词` });
  }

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
