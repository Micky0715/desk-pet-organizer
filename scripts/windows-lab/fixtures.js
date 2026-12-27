'use strict';
// Create a NEW staging tree only. Transfer its contents to an empty lab VM.
// No output classifications or selected targets are authored here.
const path=require('node:path');
const fs=require('node:fs');
const {createHash}=require('node:crypto');
const JSZip=require('jszip');
const {office}=require('../../eval/fixtures/build');
const {screenshot,pdf}=require('../demo/fixtures');

const documents=[
  ['Resume.pdf','Resume | Interaction designer\nAccessibility and product design'],
  ['个人简历.docx','个人简历\n交互设计与界面原型\n学习经历与设计实践'],
  ['CV_English.pdf','Curriculum Vitae | Design internship\nSkills and experience'],
  ['求职信.txt','求职信\n希望应聘产品设计实习岗位。'],
  ['求职作品集_v2.pdf','Portfolio | Design internship\nCase studies and prototypes'],
  ['Interview_Notes.docx','Interview preparation\nPrepare a case study'],
  ['面试复盘.md','技术面试复盘\n完善原型讲解与问答。'],
  ['笔记 02.txt','面试准备\n设计问题与讲解顺序'],
  ['面试记录（终面）.docx','面试记录\n终面问题与回答\n期望入职时间'],
  ...['Library','Research','Timeline','Sketches','Storyboard','Colors','Logbook','Plans']
    .map((name,i)=>['截图 '+String(i+1).padStart(2,'0')+' '+name+'.png',name]),
  ['课堂笔记.md','课程笔记\n界面设计原理'],
  ['实验报告.docx','实验报告\n课程作业\n可用性测试与误差计算'],
  ['Assignment.txt','Homework\nCompare two design systems'],
  ['Invoice.pdf','Invoice | Studio services\nNumber 0018 | Total 250.00'],
  ['发票明细.xlsx','电子发票\n发票号码 0026\n开票金额 360.00'],
  ['电子发票 #27.pdf','Invoice | Office supplies\nNumber 0027 | Total 88.50'],
  ['预算表.xlsx','项目编号 A102\n制作预算\n三月场景布置 650'],
  ['项目说明 A102.docx','项目名称：秋日花园\n项目编号 A102\n方案说明'],
  ['Report_Final_v2.pdf','Project ID A102\nProgress report | draft 2'],
  ['Report_Final_v3.pdf','Project ID A102\nProgress report | final revision 3'],
  ['Travel_Plan.pdf','Travel plan | Spring in Kyoto\nDay one | Guesthouse'],
  ['行程安排 & 车票.docx','旅行计划\n周末路线与车次\n第一天 海滨公园'],
  ['随手记.txt','湖边的小木屋，南面是山。'],
  ['03-17.md','浅绿色，带一点黄色。'],
  ['散页 + 旧版.txt','石阶上有几片落叶。'],
  ['空白.txt',''],
  ['正在使用.txt','会议纪要\n在测试期间可以由另一个进程独占打开。'],
];
const large='素材备份.zip';
const directories=['简历','发票','阅读清单'];
const links=['记事本','文件资源管理器','浏览器'];

async function materialize(dest){
  if(!path.isAbsolute(dest)||path.basename(dest)!=='TidyPet-fixtures')throw Error('Use an absolute path ending in TidyPet-fixtures');
  fs.mkdirSync(dest); // Refuse any pre-existing tree.
  const dir=path.join(dest,'source');
  fs.mkdirSync(dir);
  const records=[];
  function put(name,bytes){
    fs.writeFileSync(path.join(dir,name),bytes,{flag:'wx'});
    records.push({name,bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')});
  }
  for(const [name,text] of documents){
    const ext=path.extname(name);
    const data=ext==='.png'?screenshot(text):ext==='.pdf'?pdf(text):
      ['.docx','.xlsx'].includes(ext)?await office(text,ext):Buffer.from(text);
    put(name,data);
  }
  const zip=new JSZip();
  zip.file('reference.txt','Synthetic backup\n'.repeat(524288));
  put(large,await zip.generateAsync({type:'nodebuffer',compression:'STORE'}));
  for(const d of directories)fs.mkdirSync(path.join(dir,d));
  put(path.join('简历','Resume.pdf'),pdf('Archived resume | do not replace'));
  put(path.join('发票','Invoice.pdf'),pdf('Archived invoice | do not replace'));
  fs.mkdirSync(path.join(dir,'阅读清单','三月'));
  put(path.join('阅读清单','三月','既有记录.txt'),Buffer.from('书目与小组讨论'));
  const manifest={records,directories,links};
  fs.writeFileSync(path.join(dest,'inputs.json'),JSON.stringify(manifest,null,2)+'\n',{flag:'wx'});
  return manifest;
}
if(require.main===module)materialize(process.argv[2]).then(r=>console.log(
  r.records.filter(x=>path.dirname(x.name)==='.').length+' loose files, '+r.directories.length+
  ' folders. Create '+r.links.length+' real Shell links inside the guest.'));
module.exports={materialize,documents,large,directories,links};
