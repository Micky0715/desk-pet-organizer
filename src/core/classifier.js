'use strict';
// Classification provider. No paths, file handles, I/O callbacks or executor.
// Candidate scores are ordinal and have no interpretation as probabilities.
const {folderName}=require('./topic-name');
const {dictionaryHits,matches,normalized}=require('./topic-dictionary');
const generic = /^(?:新建.*|微信.*|屏幕截图.*|截图.*|未命名.*|副本|文档|作品|项目|资料|文件夹|无标题.*|IMG|IMG_E|VID|DSC|PXL|WX|mmexport|wechat|screenshot|untitled|document|word|excel|report|review|file|project|copy|full|notes?|temp|test|demo|Windows|Microsoft|download|desktop|setup|data|photo|image|screen|video|final|draft|version|backup|scan|pdf|docx?|xlsx?|pptx?|zip|rar|jpeg|png|mp4|new|readme|untitled|draft|archive|scan|slide|release|setup|interview|final|attachment)$/i;
const VERSION='rules-0.6.0';
const WEIGHTS={rule:160,preference:140,code:112,project:103,tag:91,name:76,title:64,body:47,prefix:45,related:43};
function projectCodes(value,filename=false) {
  const pattern=filename?
    /(?:^|[^a-z0-9])([a-z]{1,7}[-_]?\d{2,6}(?:-\d{1,4})?)(?=$|[^a-z0-9])/ig:
    /(?:项目(?:编号|代码|代号|编码|号)?|工程编号|课题编号|project\s*(?:number|no\.?|id|code)?)\s*[:：#=-]?\s*([a-z]{1,7}[-_]?\d{2,6}(?:-\d{1,4})?)(?=$|[^a-z0-9])/ig;
  const result=new Set();
  for (const m of value.normalize('NFKC').matchAll(pattern)) {
    const code=m[1].toUpperCase().replace('_','-');
    const prefix=code.match(/^[A-Z]+/)[0];
    if (generic.test(prefix) || /^(V|VER|REV|WX|WIN|ID|ISO|USB|HD|X|IP|UTF|ISBN|PAGE|P|GPT|CPU|GPU|RTX|SN|DATE|BUILD|VERSION|MVIMG|PIC|CH|REF|MS|OFFICE|RAW|JPG|TEMP|DOC)$/.test(prefix)) continue;
    result.add(code);
  }
  return [...result];
}
function discover(input,dictionary) {
  const {name,summary,readIssue,mtimeMs}=input;
  const stem=name.replace(/\.[^.]+$/,'').normalize('NFKC').trim();
  const first=summary.split(/\r?\n/).find(l=>l.trim())?.trim().slice(0,200)||'';
  const title=first||summary.slice(0,200);
  const label=input.label||'正文';
  const parts=[{field:'name',source:'文件名',text:stem},
    {field:'title',source:label+'标题',text:title},
    {field:'body',source:label+'摘要',text:summary.slice(summary.indexOf(title)+title.length)}];
  const hits=dictionaryHits(parts,dictionary);
  const candidates=new Map();
  function add(raw,type,source,why) {
    let name;
    try {name=folderName(raw);} catch {return;}
    const key=name.toLowerCase();
    if ((type==='prefix'||type==='tag') && (generic.test(name)||/^[-._\s\d]+$/.test(name))) return;
    if (!candidates.has(key)) candidates.set(key,{name,key,kinds:new Set(),evidence:[]});
    const c=candidates.get(key);
    c.kinds.add(type);
    const text=source+' · '+why;
    if (!c.evidence.includes(text)) c.evidence.push(text);
  }
  for (const p of parts) {
    for (const code of projectCodes(p.text,p.field==='name')) add(code,'code',p.source,'项目编号 '+code);
    if (p.field!=='name') for (const m of p.text.matchAll(/(?:项目名称|所属项目|课题名称|project name)\s*[:：]\s*([a-z0-9\u4e00-\u9fff][a-z0-9\u4e00-\u9fff _-]{1,24})(?=\s*(?:$|[|，,。;；\r\n]))/ig)) {
      add(m[1],'project',p.source,'标注项目「'+m[1].trim()+'」');
    }
  }
  const bracket=/^[【\[(]([^】\])]{2,24})[】\])]/.exec(stem);
  if (bracket) add(bracket[1],'tag','文件名','开头标签「'+bracket[1]+'」');
  for (const hit of hits) add(hit.name,hit.field,hit.source,'包含「'+hit.keyword+'」');
  const prefix=/^([a-z][a-z0-9]{3,24}|[\u4e00-\u9fff]{4,16})(?=[ _.-])/i.exec(stem)?.[1];
  if (prefix && !hits.some(h=>h.field==='name') && !projectCodes(prefix,true).length &&
      !/^(?:[A-Za-z]{1,5}\d{4,}|[a-f0-9]{10,})$/i.test(prefix)) add(prefix,'prefix','文件名','共同前缀「'+prefix+'」');
  for (const item of input.rules||[]) add(item.name,'rule','指定规则','命中「'+item.label+'」');
  for (const item of input.preferences||[]) add(item.name,'preference','已确认偏好','文件名包含「'+item.keyword+'」');
  return {candidates,add,mtimeMs,readIssue,title:normalized(title)};
}
function keysOf(group,type) {
  return [...group.candidates.values()].filter(c=>c.kinds.has(type)).map(c=>c.key);
}
function ambiguity(g,aliases) {
  const keys=type=>keysOf(g,type);
  const codes=keys('code'),projects=keys('project');
  if (codes.length>1) return '涉及多个主题，项目编号互相冲突';
  if (projects.length>1 || projects.length && keys('tag').some(k=>!projects.includes(k)) ||
      projects.length && keys('prefix').some(k=>!projects.includes(k) && !codes.includes(k))) return '文件名或正文中的项目名称有冲突';
  if (codes.some(c=>aliases.get(c)?.size>1)) return '相同项目编号对应多个项目名称';
  if (keys('rule').length>1) return '指定规则指向多个位置';
  if (!keys('rule').length && keys('preference').length>1) return '已确认偏好互相冲突';
  if (g.readIssue) return g.readIssue;
  const byWord=new Set([...keys('name'),...keys('title'),...keys('body')]);
  if (!keys('rule').length && !keys('preference').length && !codes.length && !projects.length && byWord.size>1)
    return '涉及多个主题，请手动选择';
  return '';
}
class RuleBasedClassifier {
  classifyBatch({files,dictionary}) {
    const groups=files.map(f=>discover(f,dictionary));
    const aliases=new Map(),known=new Map();
    for (const g of groups) {
      const codes=keysOf(g,'code');
      if (codes.length===1) {
        if (!aliases.has(codes[0])) aliases.set(codes[0],new Set());
        for (const key of keysOf(g,'project')) aliases.get(codes[0]).add(key);
      }
      for (const key of [...keysOf(g,'prefix'),...keysOf(g,'tag')]) {
        if (key.length>=4) known.set(key,g.candidates.get(key).name);
      }
    }
    // Count matches only for distinct files. One repeated term is one signal.
    const support=new Map();
    for (const g of groups) {
      if (g.title) for (const [key,name] of known) {
        if (matches(g.title,key)) g.add(name,'related','标题','出现共同名称「'+name+'」');
      }
      g.conflict=ambiguity(g,aliases);
      if (g.conflict) continue;
      for (const key of g.candidates.keys()) {
        if (!support.has(key)) support.set(key,{n:0,times:[]});
        const s=support.get(key);
        s.n++;
        if (Number.isFinite(g.mtimeMs)) s.times.push(g.mtimeMs);
      }
    }
    for (const s of support.values()) s.times.sort((a,b)=>a-b);
    const classified=groups.map(g=>{
      const ranked=[...g.candidates.values()].map(c=>{
        const s=support.get(c.key),n=Math.max(0,(s?.n||0)-(g.conflict?0:1));
        const weights=[...c.kinds].map(k=>WEIGHTS[k]).sort((a,b)=>b-a);
        const near=n && Number.isFinite(g.mtimeMs) && hasNeighbor(s.times,g.mtimeMs);
        const score=weights[0]+Math.min(14,7*(weights.length-1))+Math.min(n,4)*2+(near?2:0);
        const evidence=c.evidence.slice();
        if (n) evidence.push('另有 '+n+' 份文件有共同线索'+(near?'，修改时间接近':''));
        return {name:c.name,evidence,score,support:n,primary:weights[0]};
      }).sort((a,b)=>Math.max(b.primary,100)-Math.max(a.primary,100) || b.score-a.score || b.primary-a.primary);
      let conflict=g.conflict;
      const [first,second]=ranked;
      if (!conflict && second && first.primary<WEIGHTS.code && first.score-second.score<12) conflict='多个主题依据接近，请手动选择';
      const selected=!conflict && first && first.support>0 ? first.name:null;
      return {classifierVersion:VERSION,candidates:ranked,conflict,selected,needsConfirmation:!selected};
    });
    const count=new Map();
    for (const r of classified) if (r.selected) count.set(r.selected.toLowerCase(),(count.get(r.selected.toLowerCase())||0)+1);
    for (const r of classified) {
      if (r.selected && count.get(r.selected.toLowerCase())<2) {r.selected=null;r.needsConfirmation=true;}
      r.quality=r.selected?(r.candidates[0].primary>=WEIGHTS.title?'高可信建议':'建议人工核对'):r.conflict?'建议人工核对':'暂无明确主题';
    }
    return classified;
  }
}
function hasNeighbor(times,t) {
  let lo=0,hi=times.length;
  while (lo<hi) {
    const mid=(lo+hi)>>1;
    if (times[mid]<t) lo=mid+1;
    else hi=mid;
  }
  return Math.abs(times[lo-1]-t)<=86400000 || Math.abs(times[lo+1]-t)<=86400000;
}
module.exports={RuleBasedClassifier,projectCodes,VERSION};
