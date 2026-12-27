'use strict';
const path=require('node:path');
const fs=require('node:fs');
const {createCanvas}=require('@napi-rs/canvas');
const {office}=require('../../eval/fixtures/build');
const {view,at}=require('../../test/helpers/desktop');
const {iconId}=require('../../src/core/layout');

// Inputs only. The UI groups and all output folders are discovered at runtime.
const inputs=[
  ['Resume.pdf','Resume | Product designer'],
  ['个人简历.docx','个人简历\n产品设计与信息架构'],
  ['CV_English.pdf','Curriculum Vitae | Product Design'],
  ['求职信.txt','Cover letter\nDesign studio'],
  ['Interview_Notes.docx','Interview preparation\nDesign review'],
  ['面试复盘.md','技术面试\nCase study'],
  ['笔记 02.txt','面试准备\n设计问题与讲解顺序'],
  ['简历设计.md','个人简历\nProduct analysis'],
  ['Project_A102.xlsx','Project ID: A102\nMilestones and delivery'],
  ['预算表.xlsx','项目编号 A102\n制作预算与进度'],
  ['Report_Final_v3.pdf','Project ID: A102\nProgress report'],
  ['设计说明.md','项目名称：秋日花园\n项目编号 A102\n方案说明'],
  ['Meeting_Notes.docx','Meeting notes\nStudio review'],
  ['会议纪要.docx','会议记录\n周三产品例会'],
  ['Agenda.txt','Meeting agenda\nRoadmap and milestones'],
  ['周会.md','会议议程\n规划工作安排'],
  ['Screenshot_01.png','Library'],
  ['Screenshot_02.png','Planning'],
  ['截图_周三.png','Timeline'],
  ['截图_参考.png','Ideas'],
  ['Invoice.pdf','Invoice | Studio services'],
  ['发票明细.xlsx','电子发票\n金额'],
  ['截图_报价.png','Sketches'],
  ['截图_灵感.png','Colors'],
  ['截图_周五.png','Logbook'],
  ['Travel_Plan.pdf','Travel plan | Spring in Kyoto'],
  ['行程安排.docx','旅行计划\n周末路线'],
  ['A102_March.csv','项目编号 A102,三月'],
  ['A102_封面.docx','项目编号 A102\n成品规格'],
  ['Lecture_Notes.pdf','Lecture notes | Interaction design'],
  ['课堂笔记.md','课程笔记\n界面设计原理'],
  ['实验报告.docx','实验报告\n可用性测试'],
  ['Assignment.txt','Homework\nCompare two design systems'],
  ['随手记.txt','湖边的小木屋，南面是山。'],
  ['03-17.md','浅绿色，带一点黄色。'],
];
function pdf(value) {
  // One-page PDF with real selectable synthetic text and a standard base font.
  const body='BT /F1 17 Tf 64 756 Td '+value.split('\n').map(s=>'('+s.replace(/[()\\]/g,'\\$&')+') Tj 0 -32 Td').join(' ')+' ET';
  const obj=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Count 1 /Kids [3 0 R] >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>','<< /Length '+body.length+' >>\nstream\n'+body+'\nendstream'];
  const offsets=[];
  let data='%PDF-1.4\n';
  obj.forEach((o,i)=>{offsets.push(data.length);data+=(i+1)+' 0 obj\n'+o+'\nendobj\n';});
  const offset=data.length;
  data+='xref\n0 6\n0000000000 65535 f \n'+offsets.map(k=>String(k).padStart(10,'0')+' 00000 n \n').join('')+
    'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n'+offset+'\n%%EOF\n';
  return Buffer.from(data,'ascii');
}
function screenshot(title) {
  const canvas=createCanvas(800,540),ctx=canvas.getContext('2d');
  ctx.fillStyle='#f6f3ed';ctx.fillRect(0,0,800,540);
  ctx.fillStyle='#285c51';ctx.fillRect(0,0,180,540);
  ctx.fillStyle='#31433f';ctx.font='bold 46px "Segoe UI"';ctx.fillText(title,218,90);
  for (let i=0;i<5;i++) {
    ctx.fillStyle='#b9d7d0';ctx.fillRect(35,50+i*64,98,14);
    ctx.fillStyle=['#81ada2','#ecbc7c','#accdd7'][i%3];ctx.fillRect(220,155+i*64,430-i*65,28);
  }
  return canvas.toBuffer('image/png');
}

// All names and contents below are inert, with no dependency on a user's files.
async function prepareFiles(dir,{shortcut}={}) {
  const folders=['简历','阅读清单','相册'];
  const files=[];
  for(const [name,text] of inputs){
    const ext=path.extname(name);
    const data=ext==='.png'?screenshot(text):ext==='.pdf'?pdf(text):
      ['.docx','.xlsx'].includes(ext)?await office(text,ext):Buffer.from(text);
    files.push([name,data]);
  }
  for(const folder of folders)fs.mkdirSync(path.join(dir,folder));
  files.push([path.join('简历','Resume.pdf'),pdf('Previous revision | keep this copy')]);
  for(const [name,data] of files)fs.writeFileSync(path.join(dir,name),data,{flag:'wx'});
  if(shortcut)await shortcut(dir);
  else for(const file of ['记事本.lnk','画图.lnk'])fs.writeFileSync(path.join(dir,file),'inert test shortcut',{flag:'wx'});
  return folders;
}
async function populate(h) {
  const folders=await prepareFiles(h.desktop);
  const slots=[102,69,66,39,95,45,13,82,6,29,60,68,73,87,19,10,25,48,145,123,56,70,96,35,15,148,32,152,7,90,50,75,132,116,30];
  const icons=[at('shell-bin',0,0,'app')];
  function add(name,slot,kind){
    const other=icons.some(item=>item.x===17+95*Math.floor(slot/9)&&item.y===2+123*(slot%9));
    if(!Number.isInteger(slot)||other)throw Error('Invalid recording slot for '+name);
    icons.push(at(iconId(path.join(h.desktop,name)),Math.floor(slot/9),slot%9,kind));
  }
  inputs.forEach(([name],i)=>add(name,slots[i],'file'));
  folders.forEach((name,i)=>add(name,[40,79,146][i],'folder'));
  add('记事本.lnk',1,'app');add('画图.lnk',2,'app');
  h.fake.current=view(icons,{origin:{x:12,y:14}});
  return structuredClone(h.fake.current);
}
module.exports={populate,inputs,pdf,screenshot,prepareFiles};
