'use strict';
// DocumentExtractor -> path-free ClassificationProvider -> read-only suggestions.
// Nothing returned here is an authorized destination. Planning and sealing of
// file IDs happen separately in topic-moves.js.
const path=require('node:path');
const {folderName}=require('./topic-name');
const {RuleBasedClassifier,projectCodes}=require('./classifier');
const {normalizeDictionary}=require('./topic-dictionary');
const {matchesFor}=require('./preferences');
const {norm}=require('./rules');

function explicitThemes(file,summary,rules) {
  const hits=[];
  for (const r of rules) {
    // A type fallback alone never gives a project its name.
    if (!r.enabled || !r.keywords?.length || (r.exts.length && !r.exts.includes(file.ext))) continue;
    const matched=r.keywords.some(word=>r.fields.includes('name') && norm(file.name).includes(norm(word)) ||
      r.fields.includes('content') && norm(summary).includes(norm(word)));
    if (matched) hits.push({name:path.basename(r.target),label:r.name});
  }
  return hits;
}
async function suggestTopics(files,{extractor,shouldStop=()=>false,onProgress=()=>{},dictionary,
  classifier=new RuleBasedClassifier(),preferences,rules=[]}={}) {
  const topics=normalizeDictionary(dictionary);
  const inputs=[];
  const check=()=>{if (shouldStop()) throw new Error('预览已取消');};
  for (const [index,file] of files.entries()) {
    check();
    onProgress({phase:'topics',index:index+1,total:files.length,text:'核对文件名与摘要 '+(index+1)+' / '+files.length});
    let summary='',label='',readIssue='';
    if (extractor?.canRead(file.ext)) {
      // Verify a promising name, too. Never launch OCR when opted out.
      let r;
      try {
        r=await extractor.read(file,'brief');
        check();
        if (r?.ok && r.truncated && !/ocr/.test(r.method||'') &&
            (projectCodes(file.name,true).length || /^(【|\[)/.test(file.name) || !String(r.text).trim())) {
          r=await extractor.read(file,'full');
        }
      } catch {r=null;}
      check();
      if (r?.ok) {
        summary=String(r.text||'').normalize('NFKC').slice(0,8192);
        label=r.label||'正文';
      } else if (!r?.unsupported && r?.error!=='未开启图片文字识别') {
        readIssue=/ocr/.test(r?.method||'')?'未能提取文字，可手动分组':'内容无法读取，请手动核对';
      }
    }
    inputs.push({name:file.name,ext:file.ext,size:file.size,mtimeMs:file.mtimeMs,summary,label,readIssue,
      rules:explicitThemes(file,summary,rules),
      preferences:matchesFor(preferences,file.name,'topics').map(p=>({keyword:p.keyword,name:p.target}))});
  }
  check();
  onProgress({phase:'topics',index:files.length,total:files.length,text:'正在比较主题和文件去向…'});
  const decisions=await classifier.classifyBatch({files:inputs,dictionary:topics});
  check();
  if (!Array.isArray(decisions)||decisions.length!==files.length) throw Error('主题建议与预览不匹配');
  const groups=new Map();
  const reasons=decisions.map((r,i)=>{
    if (r.conflict || r.needsConfirmation || !r.selected) {
      const candidates=r.candidates.slice(0,3).map(c=>c.name);
      return (r.conflict||'没有足够的共同线索')+(candidates.length?' · '+candidates.join(' / '):'');
    }
    const name=folderName(r.selected),key=name.toLowerCase();
    if (!groups.has(key)) groups.set(key,{name,ids:[]});
    groups.get(key).ids.push(i);
    return r.candidates[0].evidence.join(' · ');
  });
  const suggestions=[...groups.values()].sort((a,b)=>b.ids.length-a.ids.length);
  return {suggestions,reasons,decisions};
}

module.exports={folderName,suggestTopics};
