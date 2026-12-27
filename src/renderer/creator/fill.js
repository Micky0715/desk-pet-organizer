'use strict';

// Keep flat paint underneath the brush. Repainting a region can then replace
// the colour behind its antialiased fringe without tinting the outline.
(function (root) {
  function floodFill(ink, paint, x, y, hex) {
    const {width, height} = ink;
    x = Math.floor(x); y = Math.floor(y);
    if (!(x >= 0 && y >= 0 && x < width && y < height) ||
        !/^#[\da-f]{6}$/i.test(hex) || paint.width !== width || paint.height !== height) return null;
    const start = x + y * width, i = start * 4;
    const lines = ink.data;
    const onLine = lines[i + 3] !== 0;
    const pixels = onLine ? lines : paint.data;
    const alpha = pixels[i + 3];
    const old = [pixels[i], pixels[i + 1], pixels[i + 2]];
    const next = [1, 3, 5].map(k => parseInt(hex.slice(k, k + 2), 16));
    if ((onLine || alpha === 255) && old.every((c, k) => c === next[k])) return null;

    // Each pixel is inspected once. Diagonal contact alone never connects two
    // regions. Pixels underneath a soft stroke are painted but never enqueued.
    const seen = new Uint8Array(width * height);
    const queue = new Uint32Array(seen.length);
    let head = 0, tail = 0;
    function visit(p) {
      if (seen[p]) return;
      seen[p] = 1;
      const j = p * 4, cover = lines[j + 3];
      if (onLine) {
        if (!cover) return;
        // Unpremultiplication can move low coverage RGB by a few levels.
        const tolerance = Math.min(8, Math.floor(128 / Math.min(alpha, cover)));
        for (let k = 0; k < 3; k++) if (Math.abs(pixels[j+k] - old[k]) > tolerance) return;
      } else {
        if (cover === 255) return;
        if (!cover && (pixels[j+3] !== alpha || (alpha &&
            (pixels[j] !== old[0] || pixels[j+1] !== old[1] || pixels[j+2] !== old[2])))) return;
        pixels[j+3] = 255;
      }
      pixels[j] = next[0]; pixels[j+1] = next[1]; pixels[j+2] = next[2];
      if (onLine || !cover) queue[tail++] = p;
    }
    visit(start);
    while (head < tail) {
      const p = queue[head++], column = p % width;
      if (column) visit(p - 1);
      if (column + 1 < width) visit(p + 1);
      if (p >= width) visit(p - width);
      if (p + width < seen.length) visit(p + width);
    }
    return onLine ? 'ink' : 'paint';
  }
  if (typeof module !== 'undefined') module.exports = {floodFill};
  else root.TidyFill = {floodFill};
})(globalThis);
