'use strict';
// Stored under a single source workspace. Suggestions and consent are separate.
// Store only a filename keyword, explicit destination, counters and provenance.
const path=require('node:path');
const {randomUUID}=require('node:crypto');
const {normalized,matches,dictionaryHits,builtin}=require('./topic-dictionary');
const {projectCodes}=require('./classifier');
const {folderName}=require('./topic-name');
function keywordFor(name,dictionary=builtin) {
  const stem=path.parse(name).name;
  const codes=projectCodes(stem,true);
  if (codes.length>1) return null;
  if (codes.length) return codes[0];
  const words=dictionaryHits([{text:stem,field:'name'}],dictionary);
  if (words.length===1) return words[0].keyword;
  const tag=/^[【\[(]([^】\])]{2,24})[】\])]/.exec(stem);
  if (!words.length && tag && !/^\d+$/.test(tag[1])) return tag[1];
  return null;
}
function initial(data) {
  return {learn:data?.learn!==false,enabled:data?.enabled!==false,
    rules:Array.isArray(data?.rules)?data.rules:[],observations:Array.isArray(data?.observations)?data.observations:[]};
}
function keywordValue(value) {
  const kw=String(value||'').normalize('NFKC').trim();
  if (kw.length<2 || kw.length>48 || /[\\/\x00-\x1f]/.test(kw) || !normalized(kw).trim()) throw Error('请填写 2～48 个字符的文件名关键词');
  return kw;
}
function targetValue(value,mode) {
  if (mode==='topics') return folderName(value);
  if (typeof value!=='string' || !path.isAbsolute(value) || /[\x00-\x1f]/.test(value)) throw Error('请选择完整的目标目录');
  return path.normalize(value);
}
function matchesFor(data,name,mode) {
  if (!data?.enabled && data?.enabled!==undefined) return [];
  const key=normalized(path.parse(name).name);
  return (data?.rules||[]).filter(r=>r.mode===mode && matches(key,r.keyword));
}
function decision(data,file) {
  const rules=matchesFor(data,file.name,'central');
  if (!rules.length) return null;
  const routes=new Map();
  for (const r of rules) {
    const target=targetValue(r.target,'central');
    routes.set(target.toLowerCase(),{target,label:path.basename(target),reason:'已确认偏好 · 文件名包含「'+r.keyword+'」'});
  }
  const candidates=[...routes.values()];
  if (candidates.length>1) return {action:'ask',code:'multiple',reason:'已确认偏好指向多个位置，请手动选择',evidence:[],candidates};
  const {target,reason}=candidates[0];
  return {action:'move',code:'preference',target,reason,evidence:[{source:'偏好',text:reason}],candidates:[]};
}
class PreferenceStore {
  constructor(data) {
    this.data=structuredClone(initial(data));
  }
  view() {
    const {rules,enabled,learn,observations}=this.data;
    return {rules,enabled,learn,offers:learn?observations.filter(o=>o.count>=2&&!o.declined):[]};
  }
  observe({name,target,mode='central',origin='pending'},dictionary) {
    const s=this.data;
    if (!s.learn) return;
    const keyword=keywordFor(name,dictionary);
    if (!keyword) return;
    target=targetValue(target,mode);
    const same=o=>o.mode===mode && normalized(o.keyword)===normalized(keyword);
    const rule=s.rules.find(same);
    if (rule && rule.target.toLowerCase()===target.toLowerCase()) {
      rule.count++;
      s.observations=s.observations.filter(o=>!same(o));
      return;
    }
    const prior=s.observations.find(same);
    if (prior?.declined) return;
    const count=prior && prior.target.toLowerCase()===target.toLowerCase()?prior.count+1:1;
    s.observations=[{id:randomUUID(),keyword,target,mode,origin,count},...s.observations.filter(o=>!same(o))].slice(0,48);
  }
  update({action,id,keyword,target,value}) {
    const s=this.data;
    if (action==='learn' || action==='enabled') {
      if (typeof value!=='boolean') throw Error('请选择是否启用');
      s[action]=value;
      if (!s.learn) s.observations=[];
    } else if (action==='clear') {
      s.observations=[];s.rules=[];
    } else if (action==='accept' || action==='decline') {
      const offer=this.view().offers.find(o=>o.id===id);
      if (!offer) throw Error('待确认的习惯已变化，请刷新');
      if (action==='decline') {offer.declined=true;return;}
      if (s.rules.length>=100) throw Error('最多保存 100 条偏好，请先清理');
      s.rules=s.rules.filter(r=>!(r.mode===offer.mode && normalized(r.keyword)===normalized(offer.keyword)));
      s.rules.unshift({...offer,id:randomUUID(),approvedAt:new Date().toISOString()});
      s.observations=s.observations.filter(o=>o.id!==id);
    } else {
      const item=s.rules.find(r=>r.id===id);
      if (!item) throw Error('找不到此偏好，请刷新');
      if (action==='remove') s.rules=s.rules.filter(r=>r.id!==id);
      else if (action==='edit') {
        const key=keywordValue(keyword),next=targetValue(target,item.mode);
        if (s.rules.some(r=>r!==item && r.mode===item.mode && normalized(r.keyword)===normalized(key))) throw Error('已存在相同关键词');
        Object.assign(item,{keyword:key,target:next,origin:'edited',count:1,approvedAt:new Date().toISOString()});
      } else throw Error('未知偏好操作');
    }
  }
}
module.exports={PreferenceStore,decision,matchesFor,keywordFor};
