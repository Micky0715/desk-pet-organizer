'use strict';
// Local, explainable suggestions. A match never authorizes a file move.
const path = require('node:path');

const families = [
  ['面试准备', /面试|求职笔试|interview\b/i],
  ['简历', /简历|求职信|(?:^|[^a-z])(?:resume|cv|curriculum vitae)(?=$|[^a-z])/i],
  ['发票报销', /发票|报销单|费用报销|\binvoice\b/i],
  ['合同协议', /合同|合作协议|采购协议|服务协议|\bcontract\b/i],
  ['报价资料', /报价单|报价表|费用报价|\bquotation\b/i],
  ['申请材料', /申请书|申请表|申请材料|录取通知/i],
  ['会议记录', /会议纪要|会议记录|会议议程|meeting minutes/i],
  ['课程作业', /课程作业|课后作业|实验报告|课堂笔记/i],
];
const generic = /^(?:新建.*|微信.*|屏幕截图.*|截图.*|未命名.*|副本|文档|作品|项目|资料|文件夹|无标题.*|IMG|IMG_E|VID|DSC|PXL|WX|mmexport|wechat|screenshot|untitled|document|word|excel|report|review|file|project|copy|full|notes?|temp|test|demo|Windows|Microsoft|download|desktop|setup|data|photo|image|screen|video|final|draft|version|backup|scan|pdf|docx?|xlsx?|pptx?|zip|rar|jpeg|png|mp4|new|readme)$/i;

// Only one filename component ever crosses the topic IPC boundary.
function folderName(value) {
  if (typeof value!=='string') throw new Error('请填写主题文件夹名称');
  const name=value.trim().normalize('NFC');
  if (!name || name.length>100 || /[<>:"/\\|?*\x00-\x1f\u202a-\u202e\u2066-\u2069]/.test(name) ||
      name.startsWith('.') || name.endsWith('.') ||
      /^(?:aux|nul|prn|con|conin\$|conout\$|(?:com|lpt)[0-9¹²³])\s*(?:\.|$)/i.test(name)) {
    throw new Error('请使用有效的单层文件夹名称，不能包含路径、保留名或特殊符号');
  }
  return name;
}

function signalsFor(file) {
  const stem=path.basename(file.name,path.extname(file.name)).normalize('NFKC').trim();
  const cues=new Map();
  const add=(raw,weight,source,why) => {
    let name;
    try { name=folderName(raw); } catch { return; }
    if (generic.test(name) || /^[-._\s\d]+$/.test(name)) return;
    const key=name.toLowerCase();
    if ((cues.get(key)?.weight||0) < weight) cues.set(key,{key,name,weight,source,why});
  };
  function collect(text,source,isName) {
    // Only explicitly labelled codes qualify in prose. Ignore timestamps,
    // image numbers, personal contact numbers, and ordinary version suffixes.
    const codes = isName
      ? /(?:^|[^a-z0-9])([a-z]{1,7}[-_]?\d{2,6}(?:-\d{1,4})?)(?=$|[^a-z0-9])/ig
      : /(?:项目(?:编号|代码|代号|编码|号)?|工程编号|课题编号|project\s*(?:number|no\.?|id|code)?)\s*[:：#=-]?\s*([a-z]{1,7}[-_]?\d{2,6}(?:-\d{1,4})?)(?=$|[^a-z0-9])/ig;
    for (const m of text.matchAll(codes)) {
      const code=m[1].toUpperCase().replace('_','-');
      const prefix=code.match(/^[A-Z]+/)[0];
      if (generic.test(prefix) || /^(V|VER|REV|WX|WIN|ID|ISO|USB|HD|X|IP|UTF|ISBN|PAGE|P|GPT|CPU|GPU|RTX)$/.test(prefix)) continue;
      add(code,110,source,'项目编号 '+code);
    }
    for (const m of text.matchAll(/(?:项目名称|所属项目|课题名称|project name)\s*[:：]\s*([a-z0-9\u4e00-\u9fff][a-z0-9\u4e00-\u9fff _-]{1,24})(?=\s*(?:$|[|，,。;；\r\n]))/ig)) {
      add(m[1],100,source,'标注了相同的项目名称');
    }
    for (const [name,pattern] of families) {
      const hit=pattern.exec(isName?text:text.slice(0,300));
      if (hit) add(name,isName?85:63,source,'包含「'+hit[0].trim().replace(/^[-_]/,'')+'」');
    }
  }
  collect(stem,'文件名',true);
  const bracket=/^[【\[(]([^】\])]{2,24})[】\])]/.exec(stem);
  if (bracket) add(bracket[1],92,'文件名','相同的开头标签');
  const prefix=/^([a-z][a-z0-9]{3,24}|[\u4e00-\u9fff]{4,16})(?=[ _.-])/i.exec(stem);
  if (prefix && !/^(?:[A-Za-z]{1,5}\d{4,}|[a-f0-9]{10,})$/i.test(prefix[1])) {
    add(prefix[1],52,'文件名','共同前缀「'+prefix[1]+'」');
  }
  return {cues,collect};
}

async function suggestTopics(files,{extractor,shouldStop=()=>false,onProgress=()=>{}}={}) {
  const evidence=files.map(signalsFor);
  const errors=new Map();
  const known=new Map();
  for (const {cues} of evidence) for(const c of cues.values()) {
    if (c.weight===52 || c.weight===92) known.set(c.key,c.name);
  }
  for (const [index,file] of files.entries()) {
    if (shouldStop()) throw new Error('预览已取消');
    onProgress({phase:'topics',index:index+1,total:files.length,text:'正在查找共同主题 '+(index+1)+' / '+files.length});
    const {cues,collect}=evidence[index];
    // A document category such as 报价单 is not a project identifier. Its
    // header can still tie it to a project in a differently named file.
    if ([...cues.values()].some(c=>c.weight>=92) || !extractor?.canRead(file.ext)) continue;
    const r=await extractor.read(file,'brief').catch(()=>null);
    if (shouldStop()) throw new Error('预览已取消');
    if (!r?.ok) {
      errors.set(index,r?.method==='ocr' || r?.method==='pdf-ocr' ? '未能提取文字，可手动分组' : '没有读到明确内容，可手动分组');
      continue;
    }
    const text=String(r.text||'').normalize('NFKC').slice(0,3000);
    const source=r.label||'正文';
    collect(text,source,false);
    // A named project in a heading can link a generically named document
    // to a named file. Only match whole English tokens or full Chinese terms.
    const words=new Set(text.slice(0,220).toLowerCase().split(/[^a-z0-9]+/));
    for (const [key,name] of known) {
      if (cues.has(key) || key.length<4) continue;
      const found=/^[a-z0-9]+$/.test(key) ? words.has(key) : text.slice(0,220).toLowerCase().includes(key);
      if (found) cues.set(key,{key,name,weight:60,source,why:'标题出现「'+name+'」'});
    }
  }
  const support=new Map();
  for (const {cues} of evidence) for (const key of cues.keys()) support.set(key,(support.get(key)||0)+1);
  const groups=new Map();
  const reasons=files.map((_,i)=>errors.get(i)||'没有足够的共同线索');
  for (const [i,{cues}] of evidence.entries()) {
    const ranked=[...cues.values()].sort((a,b)=>b.weight-a.weight);
    const best=ranked[0];
    if (!best) continue;
    if (ranked[1]?.weight===best.weight) { reasons[i]='涉及多个主题，请手动选择'; continue; }
    if (support.get(best.key)<2) continue;
    if (!groups.has(best.key)) groups.set(best.key,{name:best.name,ids:[]});
    groups.get(best.key).ids.push(i);
    reasons[i]=best.source+' · '+best.why;
  }
  for (const g of groups.values()) {
    if (g.ids.length<2) reasons[g.ids[0]]='没有足够的共同线索';
  }
  const suggestions=[...groups.values()].filter(g=>g.ids.length>=2).sort((a,b)=>b.ids.length-a.ids.length);
  return {suggestions,reasons};
}

module.exports={folderName,suggestTopics};
