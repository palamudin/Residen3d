'use strict';

// Independent screen-space reference. Every face is two-sided, and shared
// edges may be sampled twice because only the nearest depth is retained.
module.exports = function oracle({ cam, field }, width, height) {
  const n = 192, end = n - 1;
  const depth = new Float64Array(width * height).fill(Infinity);

  function project(i, height) {
    const x = i % n - 95.5, y = height - 16, z = Math.floor(i / n) - 95.5;
    const dot = k => x * cam[k] + y * cam[k + 1] + z * cam[k + 2];
    return { x: cam[14] + dot(0) * cam[3], y: cam[15] - dot(4) * cam[3],
             d: 0.5 - dot(8) * 0.0023 };
  }

  function triangle(a, b, c) {
    const bx = b.x - a.x, by = b.y - a.y, cx = c.x - a.x, cy = c.y - a.y;
    const area = bx * cy - by * cx;
    if (area === 0) return;
    const x0 = Math.max(0, Math.ceil(Math.min(a.x, b.x, c.x) - 0.5));
    const x1 = Math.min(width - 1, Math.floor(Math.max(a.x, b.x, c.x) - 0.5));
    const y0 = Math.max(0, Math.ceil(Math.min(a.y, b.y, c.y) - 0.5));
    const y1 = Math.min(height - 1, Math.floor(Math.max(a.y, b.y, c.y) - 0.5));
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const dx = x + 0.5 - a.x, dy = y + 0.5 - a.y;
        const u = (dx * cy - dy * cx) / area;
        const v = (bx * dy - by * dx) / area;
        if (u < -1e-12 || v < -1e-12 || u + v > 1 + 1e-12) continue;
        const d = a.d + (b.d - a.d) * u + (c.d - a.d) * v;
        const p = y * width + x;
        if (d < depth[p]) depth[p] = d;
      }
    }
  }

  function quad(a, b, c, d) {
    triangle(a, b, c);
    triangle(d, c, b);
  }
  const top = Array.from({ length: n * n }, (_, i) => project(i, field[i * 8]));
  for (let z = 0; z < end; z++) {
    for (let x = 0; x < end; x++) {
      const i = z * n + x;
      quad(top[i], top[i + 1], top[i + n], top[i + n + 1]);
    }
  }
  function wall(i, j) {
    quad(top[i], top[j], project(i, 0), project(j, 0));
  }
  for (let i = 0; i < end; i++) {
    wall(i, i + 1);
    wall(n * end + i, n * end + i + 1);
    wall(n * i, n * (i + 1));
    wall(n * i + end, n * (i + 1) + end);
  }
  for (let i = 0; i < depth.length; i++) if (depth[i] === Infinity) depth[i] = 1;
  return depth;
};
