'use strict';
// Rebuild the 0.7.0 release chart from the archived measurements, offline.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const folder = path.join(__dirname, '..', 'docs', 'v0.7.0');

function minutes(run) {
  assert.equal(run.version, '0.7.0');
  assert.equal(run.quick, false);
  const points = run.series;
  const stats = run.phases.find(p => p.name === 'residence');
  assert.ok(points.length === stats.samples && points.length > 1);
  assert.ok(points[0].s === 0 && points.at(-1).s >= 1800);
  const buckets = Array.from({length: 30}, () => ({seconds: 0, load: 0}));
  let total = 0, cpu = 0;
  for (let i = 0; i < points.length; i++) {
    const {s, total: rss, cpu: percent} = points[i];
    assert.ok([s, rss, percent].every(Number.isFinite) && rss > 0 && percent >= 0);
    total += rss;
    if (!i) continue; // This first CPU reading includes the preceding OCR phase.
    const start = points[i - 1].s;
    assert.ok(s > start);
    cpu += percent * (s - start);
    // Split an interval crossing a minute boundary in proportion to its duration.
    // Include the last fraction of a second in the last bucket.
    const first = Math.min(29, Math.floor(start / 60));
    for (let j = first; j < 30 && j * 60 < s; j++) {
      const dt = Math.min(s, j === 29 ? Infinity : (j + 1) * 60) - Math.max(start, j * 60);
      buckets[j].seconds += dt;
      buckets[j].load += percent * dt;
    }
  }
  assert.ok(Math.abs(total / points.length - stats.total) < .001);
  assert.ok(Math.abs(cpu / points.at(-1).s - stats.cpu) < .001);
  assert.ok(buckets.every(b => b.seconds >= 59.999));
  assert.ok(Math.abs(buckets.reduce((n, b) => n + b.load, 0) - cpu) < .001);
  return {
    rss: points.map(p => [Math.min(30, p.s / 60), p.total]),
    cpu: buckets.map((b, i) => [i + .5, b.load / b.seconds]),
    stats
  };
}

function render(before, after) {
  assert.deepEqual(before.env, after.env);
  assert.ok(before.finished < after.launch, 'Two separate full runs are required');
  const data = [minutes(before), minutes(after)];
  const {createCanvas} = require('@napi-rs/canvas');
  const canvas = createCanvas(2120, 1300);
  const g = canvas.getContext('2d');
  g.scale(2, 2);
  g.fillStyle = '#fafcfb';
  g.fillRect(0, 0, 1060, 650);
  const ink = '#163933', subtle = '#536764', colours = ['#98542d', '#007366'];
  function label(str, x, y, size, colour = ink, bold = false, align = 'left') {
    g.fillStyle = colour;
    g.textAlign = align;
    g.font = (bold ? 'bold ' : '') + size + 'px "Microsoft YaHei", "Noto Sans CJK SC", sans-serif';
    g.fillText(str, x, y);
  }
  function line(points, colour, weight = 1, dash = []) {
    g.beginPath();
    g.strokeStyle = colour;
    g.setLineDash(dash);
    g.lineJoin = 'round';
    g.lineWidth = weight;
    for (const [i, p] of points.entries()) i ? g.lineTo(...p) : g.moveTo(...p);
    g.stroke();
    g.setLineDash([]);
  }
  label('TidyPet 0.7.0   /   Windows x64', 36, 36, 15, subtle, true);
  label('OCR 后的 30 分钟', 36, 74, 27, ink, true);
  for (const [i, s] of ['调度调整前', '调整后复测'].entries()) {
    const x = 684 + i * 180;
    line([[x, 61], [x + 39, 61]], colours[i], 3, i ? [] : [7, 4]);
    label(s, x + 49, 67, 16, colours[i], true);
  }
  const px = minute => 88 + 736 * minute / 30;
  function plot(y, key, title, step, decimals, unit) {
    const low = key === 'cpu' ? 0 : Math.floor(Math.min(...data.flatMap(d => d.rss.map(p => p[1]))) / step) * step;
    const max = Math.max(...data.flatMap(d => d[key].map(p => p[1])));
    const delta = Math.max(step, Math.ceil((max - low) / 4 / step) * step);
    const py = v => y + 145 - 145 * (v - low) / (4 * delta);
    label(title, 36, y - 26, 18, ink, true);
    label('30 分钟均值', 865, y - 26, 15, subtle);
    for (let i = 0; i <= 4; i++) {
      const val = low + delta * i;
      label(val.toFixed(decimals), 74, py(val) + 5, 14, subtle, false, 'right');
      line([[px(0), py(val)], [px(30), py(val)]], '#cfddd9');
    }
    for (let i = 0; i <= 30; i += 5) {
      label(String(i), px(i), y + 169, 14, subtle, false, 'center');
    }
    for (const [i, series] of data.entries()) {
      const pts = series[key].map(([t, v]) => [px(t), py(v)]);
      line(pts, colours[i], 2.35, i ? [] : [7, 4]);
      const mean = key === 'cpu' ? series.stats.cpu.toFixed(3) : series.stats.total.toFixed(2);
      label(mean + unit, 865, y + 50 + 55 * i, 21, colours[i], true);
    }
  }
  plot(132, 'rss', '进程工作集合计 · MiB', 10, 0, ' MiB');
  plot(388, 'cpu', '进程组 CPU 占比 · %', .05, 2, '%');
  label('横轴为 OCR 结束后的分钟数。内存显示每次采样，CPU 按分钟加权，排除首个跨阶段读数。', 36, 605, 15, subtle);
  label('两轮均使用离屏桌宠。共享电脑上的其他负载、系统调度和缓存会影响对比。', 36, 631, 15, subtle);
  return canvas.toBuffer('image/png');
}

if (require.main === module) {
  const read = name => JSON.parse(fs.readFileSync(path.join(folder, name + '.json'), 'utf8'));
  const png = render(read('benchmark-before-priority'), read('benchmark'));
  fs.writeFileSync(path.join(folder, 'residence.png'), png);
  console.log('Compared two complete 30-minute runs. Output size in bytes', png.length);
}
module.exports = {minutes, render};
