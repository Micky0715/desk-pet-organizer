'use strict';
// Local background removal for pet photos (no network, no model download).
//
// 1. Look at the border of the photo and find the dominant background colours.
// 2. Flood-fill inward from border pixels that look like background.
// 3. Soften the edge a little so it doesn't look jagged on the desktop.
//
// Works well for pets on plain or softly varied backgrounds; the user can fix
// the rest with "点击去除" (click-to-remove) and the eraser.

window.cutout = (() => {
  function dist2(d, i, r, g, b) {
    const dr = d[i] - r;
    const dg = d[i + 1] - g;
    const db = d[i + 2] - b;
    return dr * dr + dg * dg + db * db;
  }

  function hasTransparency(img) {
    const d = img.data;
    let n = 0;
    for (let i = 3; i < d.length; i += 4) if (d[i] < 250 && ++n > img.width) return true;
    return false;
  }

  function borderPalette(img) {
    const { width: w, height: h, data: d } = img;
    const bins = new Map();
    let total = 0;
    const add = (x, y) => {
      const i = (y * w + x) * 4;
      if (d[i + 3] < 128) return;
      const key = ((d[i] >> 4) << 8) | ((d[i + 1] >> 4) << 4) | (d[i + 2] >> 4);
      const b = bins.get(key) || { n: 0, r: 0, g: 0, b: 0 };
      b.n++;
      b.r += d[i];
      b.g += d[i + 1];
      b.b += d[i + 2];
      bins.set(key, b);
      total++;
    };
    for (let x = 0; x < w; x++) {
      add(x, 0);
      add(x, h - 1);
    }
    for (let y = 1; y < h - 1; y++) {
      add(0, y);
      add(w - 1, y);
    }
    const colors = [...bins.values()]
      .filter((b) => b.n / total >= 0.04)
      .sort((a, b) => b.n - a.n)
      .slice(0, 8)
      .map((b) => [b.r / b.n, b.g / b.n, b.b / b.n]);
    return colors;
  }

  /** Flood fill from seeds; each pixel compares against its seed's reference colour. */
  function flood(img, seeds, tol) {
    const { width: w, height: h, data: d } = img;
    const t2 = tol * tol;
    const visited = new Uint8Array(w * h);
    const ref = new Int16Array(w * h);
    const refs = [];
    const stack = [];
    for (const s of seeds) {
      const p = s.y * w + s.x;
      if (visited[p]) continue;
      let ri = refs.findIndex((c) => c[0] === s.color[0] && c[1] === s.color[1] && c[2] === s.color[2]);
      if (ri < 0) {
        refs.push(s.color);
        ri = refs.length - 1;
      }
      visited[p] = 1;
      ref[p] = ri;
      stack.push(p);
    }
    let removed = 0;
    while (stack.length) {
      const p = stack.pop();
      const i = p * 4;
      d[i + 3] = 0;
      removed++;
      const x = p % w;
      const y = (p / w) | 0;
      const c = refs[ref[p]];
      const nb = [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, y > 0 ? p - w : -1, y < h - 1 ? p + w : -1];
      for (const q of nb) {
        if (q < 0 || visited[q]) continue;
        const j = q * 4;
        if (d[j + 3] === 0 || dist2(d, j, c[0], c[1], c[2]) <= t2) {
          visited[q] = 1;
          ref[q] = ref[p];
          stack.push(q);
        }
      }
    }
    return removed;
  }

  function removeBackground(img, tol) {
    const { width: w, height: h, data: d } = img;
    const palette = borderPalette(img);
    const seeds = [];
    const t2 = tol * tol;
    const consider = (x, y) => {
      const i = (y * w + x) * 4;
      let best = null;
      let bestD = Infinity;
      for (const c of palette) {
        const dd = dist2(d, i, c[0], c[1], c[2]);
        if (dd < bestD) {
          bestD = dd;
          best = c;
        }
      }
      if (best && bestD <= t2) seeds.push({ x, y, color: best });
    };
    for (let x = 0; x < w; x++) {
      consider(x, 0);
      consider(x, h - 1);
    }
    for (let y = 0; y < h; y++) {
      consider(0, y);
      consider(w - 1, y);
    }
    const removed = flood(img, seeds, tol);
    feather(img);
    return removed / (w * h);
  }

  function removeAt(img, x, y, tol) {
    const i = (y * img.width + x) * 4;
    if (img.data[i + 3] === 0) return 0;
    const color = [img.data[i], img.data[i + 1], img.data[i + 2]];
    const n = flood(img, [{ x, y, color }], tol);
    feather(img);
    return n;
  }

  /** Halve alpha on opaque pixels that touch transparency: a 1px soft edge. */
  function feather(img) {
    const { width: w, height: h, data: d } = img;
    const edge = [];
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const p = y * w + x;
        if (d[p * 4 + 3] < 200) continue;
        let t = 0;
        if (d[(p - 1) * 4 + 3] === 0) t++;
        if (d[(p + 1) * 4 + 3] === 0) t++;
        if (d[(p - w) * 4 + 3] === 0) t++;
        if (d[(p + w) * 4 + 3] === 0) t++;
        if (t >= 2) edge.push(p);
      }
    }
    for (const p of edge) d[p * 4 + 3] = 150;
  }

  /** Bounding box of non-transparent pixels inside an optional rect. */
  function opaqueBounds(canvas, rect) {
    const r = rect || { x: 0, y: 0, w: canvas.width, h: canvas.height };
    if (r.w < 1 || r.h < 1) return null;
    const img = canvas.getContext('2d').getImageData(r.x, r.y, r.w, r.h);
    const d = img.data;
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -1;
    let maxY = -1;
    for (let y = 0; y < r.h; y++) {
      for (let x = 0; x < r.w; x++) {
        if (d[(y * r.w + x) * 4 + 3] > 16) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    if (maxX < 0) return null;
    return { x: r.x + minX, y: r.y + minY, w: maxX - minX + 1, h: maxY - minY + 1 };
  }

  /** Trim, then place bottom-centred on a 400x400 transparent canvas. */
  function exportPet(canvas, rect, sizePct) {
    const b = opaqueBounds(canvas, rect);
    if (!b) return null;
    const S = 400;
    const out = document.createElement('canvas');
    out.width = S;
    out.height = S;
    const ctx = out.getContext('2d');
    const box = Math.min(S-4,S * (sizePct / 100));
    const k = Math.min(box / b.w, box / b.h);
    const w = b.w * k;
    const h = b.h * k;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(canvas, b.x, b.y, b.w, b.h, (S - w) / 2, S - h - 4, w, h);
    return out.toDataURL('image/png');
  }

  return { hasTransparency, removeBackground, removeAt, exportPet, opaqueBounds };
})();
