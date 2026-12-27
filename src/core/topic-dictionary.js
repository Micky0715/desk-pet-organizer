'use strict';
const {folderName}=require('./topic-name');
// Plain strings only. Matching never interprets user input as a regular expression.
const builtin=[
  ['面试准备','面试,求职笔试,笔试复习,求职准备,interview,job search,job application','采访稿,press interview'],
  ['简历','简历,求职信,履历表,resume,résumé,cv,curriculum vitae,cover letter','简历模板教程,computer vision'],
  ['发票报销','发票,报销单,费用报销,差旅报销,财务报销,invoice,expense claim,expense report,reimbursement','发票查验教程,invoice tutorial'],
  ['合同协议','合同,合作协议,采购协议,租赁协议,服务协议,contract,service agreement,purchase agreement,lease agreement,non-disclosure agreement','合同法,contract law,smart contract'],
  ['报价资料','报价单,报价表,费用报价,quotation,price quote,pricing proposal','股票报价,stock quote'],
  ['申请材料','申请书,申请表,申请材料,录取通知,application form,admission letter','签证,留学,visa application,study abroad'],
  ['会议记录','会议纪要,会议记录,会议议程,会议笔记,meeting minutes,meeting agenda,meeting notes,minutes of meeting','会议软件,meeting app'],
  ['课程作业','课程作业,课后作业,实验报告,课堂笔记,课程笔记,课程大纲,lecture notes,coursework,homework,syllabus,lecture slides','作业系统,homework app'],
  ['学术论文','学术论文,研究论文,学位论文,毕业论文,论文初稿,论文终稿,文献综述,research paper,dissertation,thesis,literature review','论文写作教程,thesis tutorial'],
  ['留学申请','留学申请,海外院校申请,个人陈述,择校清单,留学材料,study abroad,statement of purpose,university application,personal statement','留学广告,study abroad ad'],
  ['签证材料','签证材料,申请签证,签证预约,签证申请,签证表,visa application,visa appointment,visa checklist','签证攻略,visa card'],
  ['旅行计划','旅行计划,行程安排,出行计划,旅行攻略,旅行行程,旅游行程,travel plan,trip plan,itinerary,trip itinerary','行程报销,expense report'],
  ['项目开发','开发计划,需求规格,版本发布,接口文档,技术设计文档,开发文档,release notes,api specification,api reference,technical design,pull request','开发票,software ad'],
  ['图片截图','屏幕截图,屏幕快照,截图,截屏,screenshot,screen capture,snipaste','截图教程,screenshot tutorial,截图软件'],
  ['软件安装包','安装包,安装程序,安装文件,installer,setup wizard,installation package','安装说明,卸载程序,uninstaller,installer guide'],
].map(([name,words,excluded])=>({name,keywords:words.split(','),exclude:excluded.split(',')}));
function normalizeDictionary(rows=builtin) {
  if (!Array.isArray(rows)||rows.length>60) throw Error('主题词典最多支持 60 个主题');
  const names=new Set();
  function values(list) {
    if (!Array.isArray(list) || list.length>40) throw Error('每项最多填写 40 个词');
    const words=list.map(s=>String(s).normalize('NFKC').trim()).filter(Boolean);
    if (words.some(s=>s.length<2 || s.length>48 || /[\r\n,，]/.test(s))) throw Error('关键词须为 2～48 个字符，请用逗号分隔');
    return [...new Set(words)];
  }
  return rows.map(row=>{
    const name=folderName(row.name);
    if (names.has(name.toLowerCase())) throw Error('主题名称重复，请合并同义词');
    names.add(name.toLowerCase());
    const keywords=values(row.keywords);
    if (!keywords.length) throw Error('请至少为「'+name+'」填写一个关键词');
    return {name,keywords,exclude:values(row.exclude||[])};
  });
}
function normalized(s) {
  return String(s||'').normalize('NFKC').toLowerCase().replace(/[_\s.-]+/g,' ');
}
function matches(text,word) {
  const key=normalized(word).trim();
  if (!key) return false;
  for (let i=text.indexOf(key);i>=0;i=text.indexOf(key,i+1)) {
    if (/^[a-z0-9]/.test(key) && /[a-z0-9]/.test(text[i-1]||'')) continue;
    if (/[a-z0-9]$/.test(key) && /[a-z0-9]/.test(text[i+key.length]||'')) continue;
    return true;
  }
  return false;
}
function dictionaryHits(parts,dictionary) {
  const clean=parts.map(p=>({...p,text:normalized(p.text)}));
  const result=[];
  for (const row of dictionary) {
    if (row.exclude.some(k=>clean.some(p=>matches(p.text,k)))) continue;
    for (const p of clean) {
      if (!p.text) continue;
      const keyword=row.keywords.find(k=>matches(p.text,k));
      if (keyword) result.push({name:row.name,keyword,field:p.field,source:p.source});
    }
  }
  return result;
}
module.exports={builtin,normalizeDictionary,normalized,matches,dictionaryHits};
