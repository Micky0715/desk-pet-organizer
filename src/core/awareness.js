'use strict';
// Only counts and a per-category local day leave the in-memory observation.
// No file contents, paths, clipboard, keyboard or screen access here.
const DAY=86400000;
const defaults=Object.freeze({enabled:true,threshold:28});
function normalize(input) {
  const threshold=Number(input?.threshold);
  return {enabled:input?.enabled!==false,threshold:Number.isInteger(threshold)&&threshold>=5&&threshold<=500?threshold:defaults.threshold};
}
function localDay(ms) {
  const d=new Date(ms);
  return [d.getFullYear(),d.getMonth()+1,d.getDate()].join('-');
}
function propose({files,added,lastBatch,now=Date.now(),options={},record={}}) {
  const {enabled,threshold}=normalize(options);
  if (!enabled || record.until>now || now-record.last<(options.rare?DAY:60*60*1000) ||
      (lastBatch && now-lastBatch<30*60*1000)) return;
  const fresh=files.filter(f=>added.has(f.name.toLowerCase()));
  const screenshots=fresh.filter(f=>/截图|screenshot|snipaste|屏幕快照/i.test(f.name)&&/\.(?:png|jpe?g|webp)$/i.test(f.name));
  const projects=new Map();
  for (const file of files) {
    const codes=[...new Set((file.name.toUpperCase().match(/(?<![A-Z0-9])[A-Z]{1,4}[-_]?\d{3,6}(?![A-Z0-9])/g)||[])
      .filter(code=>!/^(?:IMG|DSC|PXL|VID|MVIMG|SCAN|PIC)/.test(code)))];
    if (codes.length===1) projects.set(codes[0],1+(projects.get(codes[0])||0));
  }
  const group=Array.from(projects.values()).reduce((m,v)=>Math.max(m,v),0);
  const candidates=[
    [screenshots.length>=5,'screenshots','刚刚多了 '+screenshots.length+' 张截图，要一起收好吗？'],
    [fresh.length>=7,'new','刚刚多了 '+fresh.length+' 个文件，要一起整理吗？'],
    [files.length>=threshold,'count','桌面有 '+files.length+' 个散文件，要我帮你整理吗？'],
    [group>=4,'project','有 '+group+' 份文件可能属于同一个项目，要看看吗？'],
    [files.length>=8 && lastBatch && now-lastBatch>=14*DAY,'overdue','两周没整理桌面了，要看看这些文件吗？'],
  ];
  const candidate=candidates.find(([ok,kind])=>ok && record.days?.[kind]!==localDay(now));
  if (candidate) return {kind:candidate[1],text:candidate[2],count:files.length};
}
function mark(record,kind,now) {
  return {...record,last:now,days:{...record.days,[kind]:localDay(now)}};
}
function cooldown(record,now) {return {...record,until:now+DAY};}
module.exports={normalize,propose,mark,cooldown,localDay,defaults};
