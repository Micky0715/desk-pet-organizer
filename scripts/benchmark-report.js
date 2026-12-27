'use strict';
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const fmt=n=>Number(n.toFixed(2));
const mean=(rows,key)=>rows.reduce((sum,r)=>sum+r[key],0)/rows.length;
function describe(result) {
  assert.ok(!result.quick && result.series.at(-1).s>=1800);
  const {env,details:d,phases,series}=result;
  const names={still:'静止，闲置动作关闭',animated:'闲置动画开启',frames:'单独测动画回调',drag:'连续拖动',
    panelOpen:'打开预览面板',panelCycles:'反复开关面板',panelClosed:'关闭面板后仅保留桌宠',
    scan100:'预览 100 个文件',scan1000:'预览 1,000 个文件',ocr:'连续本机 OCR',residence:'OCR 后持续驻留'};
  const groups=[['0–2',0,120],['2–3',120,180],['3–8',180,480],['8–10',480,600],['10–15',600,900],['15–20',900,1200],['20–25',1200,1500],['25–30',1500,Infinity]];
  const intervals=series.slice(1).map((r,i)=>({end:r.s,elapsed:r.s-series[i].s,cpu:r.cpu}));
  const trend=groups.map(([label,from,to])=>{
    const rows=series.filter(r=>r.s>=from&&r.s<to);
    assert.ok(rows.length);
    const spans=intervals.filter(r=>r.end>=from&&r.end<to);
    const cpu=spans.reduce((s,r)=>s+r.elapsed*r.cpu,0)/spans.reduce((s,r)=>s+r.elapsed,0);
    return {label,n:rows.length,cpu,main:mean(rows,'main'),renderers:mean(rows,'renderers'),total:mean(rows,'total')};
  });
  const lines=[
    '# Windows x64 常驻与资源测试 · v'+result.version,'',
    '实测时间 '+new Date(result.launch).toISOString()+' 至 '+new Date(result.finished).toISOString()+'（UTC）。[原始采样](benchmark.json) · [测试脚本](../../scripts/benchmark.js)。',
    '',
    result.version==='0.6.0'
      ? '这是通过完整性检查的复测。首轮计时结束时模拟目录不可用，详见[失效目录回归和首轮采样](watch-root.md)。'
      : '本轮在隔离的模拟桌面上完成，计时结束后核对了目录完整性。另见 [v0.6.0 失效目录回归](../v0.6.0/watch-root.md)。','',
    '## 测试范围','',
    '- Windows 内核版本 '+env.release+' '+env.arch+'，'+env.cores+' 个逻辑处理器，物理内存 '+fmt(env.ramGiB)+' GiB。Electron '+env.electron+' 内置 Node.js '+env.node+'。主屏工作区 '+env.dip.width+' × '+env.dip.height+' DIP，缩放 '+env.scale*100+'%。',
    result.source==='buddy' ? '- 角色使用仓库自带的橘猫头像、70∶30 身体、围巾和背包。测试前写入全新隔离形象库并核对真实窗口中的角色类型。启动计时包含样例初始化。' : '- 角色使用内置团子猫。',
    '- 在 Windows 运行 `npm run benchmark'+(result.source==='buddy'?' -- --buddy':'')+'`。独立用户配置、无可整理文件的模拟桌面、合成扫描文件，按实际时间等待。临时桌面保留一个按规则跳过的标记文件，结束时检查目录、文件内容以及监听通知计数。启动从创建 Electron 子进程前到桌宠资源就绪且首次读回非空窗口画面，含测试环境初始化，不含便携包解压。一次观测，受 OS 缓存影响。',
    '- 主进程和应用逻辑保持一致。用 60 Hz 离屏桌宠和隐藏的真实面板避免干扰用户，禁用测试窗口后台节流。普通隐藏窗口的预检回调会降至约 1 Hz，未用来衡量动效。离屏绘制与实际显示器合成有差异，不能推断实屏帧率。窗口、拖动和样例 OCR 在 Windows 上执行，输入坐标由脚本提供，没有读取用户屏幕。','',
    '## 各阶段观测','',
    '启动到桌宠就绪 '+d.startup+' ms。内存列单位为 MiB。CPU 是该应用进程组的分段时间加权均值。峰值是本次采样最大值。','',
    '|场景|时长（秒）|采样数|CPU %|主进程均值|渲染进程合计均值|全部进程均值|全部进程峰值|',
    '|---|---:|---:|---:|---:|---:|---:|---:|',
    ...phases.map(r=>'|'+[names[r.name],fmt(r.ms/1000),r.samples,r.cpu,fmt(r.main),fmt(r.renderers),fmt(r.total),fmt(r.totalMax)].join('|')+'|'),
    '',
    '通过 [app.getAppMetrics()](https://www.electronjs.org/docs/latest/api/app#appgetappmetrics) 获取每个进程的 [CPUUsage](https://www.electronjs.org/docs/latest/api/structures/cpu-usage) 与 [MemoryInfo](https://www.electronjs.org/docs/latest/api/structures/memory-info)。每段开始先采一次重置 CPU 区间，按进程累加 percentCPUUsage，再按时间加权。内存将 workingSetSize 除以 1024 并取样本算术均值，渲染进程按 Tab 汇总。进程工作集合计可能重复统计共享页，也会受系统回收影响。短期阶段每 150–1,000 ms 采样，驻留尝试每 10 秒采样，另含两端。实际共 '+series.length+' 个点，最长间隔 '+fmt(Math.max(...intervals.map(r=>r.elapsed)))+' 秒。短于间隔的峰值和已退出进程最后的 CPU 可能未计入。','',
    '## 分项说明','',
    '- 静止与闲置动画分别观察约 20 秒。桌宠离屏绘制次数分别为 '+d.still.paints+' 和 '+d.animated.paints+'，后者每秒 '+d.animated.rate+' 次。闲置呼吸与尾巴由节流的 Canvas 绘制，任务动效使用独立时钟。',
    '- 另取 '+d.frames.frames+' 个 requestAnimationFrame 间隔，回调频率 '+d.frames.hz+' Hz，间隔 P50 为 '+d.frames.p50+' ms、P95 '+d.frames.p95+' ms，超过 34 ms 共 '+d.frames.over34+' 次。回调计时和真正改变像素的次数分开记录。',
    '- '+d.drag.steps+' 步水平拖动，窗口跨度 '+d.drag.span+' DIP，垂直最大偏移 '+d.drag.drift+' DIP。面板打开到预览列表可用再关闭共 '+d.panelCycles.times.length+' 次，列表可用耗时 P50 为 '+d.panelCycles.median+' ms，最慢 '+Math.max(...d.panelCycles.times)+' ms。分位数按升序取第 ⌈样本数 × 分位⌉ 项。',
    '- 自选目录内合成 TXT、CSV、Markdown 文件，按默认集中归档调用实际预览 IPC，测到完整结果返回，不含生成数据、批量绘制行、OCR 或文件移动。100 文件各次 '+d.scan100.times.join(' / ')+' ms，均值 '+d.scan100.mean+' ms。1,000 文件各次 '+d.scan1000.times.join(' / ')+' ms，均值 '+d.scan1000.mean+' ms。',
    '- 直接向本机中英文 OCR 引擎连续提交同一张合成样例 PNG 共 '+d.ocr.times.length+' 次，跳过文档缓存，检查每次均有结果。首次含语言数据和 Worker 初始化 '+d.ocr.cold+' ms，其余均值 '+d.ocr.warmMean+' ms。各次 '+d.ocr.times.join(' / ')+' ms。Worker 创建 '+d.worker.starts+' 次，最后一次识别后约 '+fmt(d.worker.releaseMs/1000)+' 秒观察到 terminate() 返回。'+(Number.isFinite(d.worker.exitMs)?'实际线程的 exit 事件在 '+fmt(d.worker.exitMs/1000)+' 秒收到。':'这次没有单独记录线程的退出事件。'),
    '',
    '## 30 分钟驻留趋势','',
    '从 OCR 完成后开始单独计时。仅保留一只启用闲置动作的桌宠，监听无可整理文件的合成桌面。每段给出采样均值。CPU 按区间结束时间归组并按时间加权，首个跨阶段读数已排除。','',
    '|分钟|内存样本数|CPU %|主进程|渲染进程合计|全部进程|',
    '|---|---:|---:|---:|---:|---:|',
    ...trend.map(t=>'|'+[t.label,t.n,fmt(t.cpu),fmt(t.main),fmt(t.renderers),fmt(t.total)].join('|')+'|'),
    '',
    '驻留开始时 '+series[0].total+' MiB，最终 '+series.at(-1).total+' MiB。排除首轮 OCR 清理后，以 3–8 分钟为参照，25–30 分钟的合计均值差为 '+fmt(trend.at(-1).total-trend[2].total)+' MiB。最后 IPC 监听器 '+d.finalListeners.ipc+' 个、显示事件监听器 '+d.finalListeners.display+' 个、窗口 '+d.finalListeners.windows+' 个，均与初始值一致。',
    '',
    '驻留期间目录通知增量 '+(series.at(-1).notifications-series[0].notifications)+' 次，离屏绘制 '+(series.at(-1).paints-series[0].paints)+' 次。主进程和渲染进程组的 CPU 分段加权均值分别为 '+fmt(weighted(series,'cpuMain'))+'% 和 '+fmt(weighted(series,'cpuRenderers'))+'%。机器剩余物理内存采样范围 '+Math.min(...series.map(x=>x.freeMiB))+' 到 '+Math.max(...series.map(x=>x.freeMiB))+' MiB。','',
    '数据来自一台共享开发电脑的一次独立进程测量。系统上其他进程会影响调度和内存回收，统计不包括它们的资源。30 分钟、有限监听器集合和采样工作集不能排除更长期泄漏。各类工作负载应在不同配置、可见桌面和更长会话上复测。',''
  ];
  return lines.join('\n');
}
function weighted(series,key) {
  const length=series.at(-1).s-series[0].s;
  return series.slice(1).reduce((sum,r,i)=>sum+r[key]*(r.s-series[i].s),0)/length;
}
function save(result) {
  const dir=path.join(__dirname,'..','docs','v'+result.version);
  const text=describe(result);
  fs.mkdirSync(dir,{recursive:true});
  fs.writeFileSync(path.join(dir,'benchmark.json'),JSON.stringify(result,null,2)+'\n');
  fs.writeFileSync(path.join(dir,'benchmark-report.md'),text);
  console.log('[benchmark] Full report written to docs/v'+result.version);
}
module.exports={describe,save};
if(require.main===module)save(require('../dist/benchmark-v'+require('../package.json').version+'/benchmark.json'));
