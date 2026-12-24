// Small helpers shared by everything.

export const W = 640; // the sea repeats every 640 units, so it has no edge
export const TAU = Math.PI * 2;

export const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => {
  x = clamp((x - a) / (b - a));
  return x * x * (3 - 2 * x);
};
export const damp = (a, b, k, dt) => b + (a - b) * Math.exp(-k * dt); // ease a towards b at rate k
export const wrap = d => d - W * Math.round(d / W); // shortest way round the sea
export const turn = a => Math.atan2(Math.sin(a), Math.cos(a)); // shortest way round a circle

// Repeatable random numbers, so the sea is the same for everyone.
export function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const COS = [],
  SIN = [];
for (let i = 0; i < 256; i++) {
  COS.push(Math.cos((i / 256) * TAU));
  SIN.push(Math.sin((i / 256) * TAU));
}
function corner(ix, iz, n, seed) {
  ix = ((ix % n) + n) % n;
  iz = ((iz % n) + n) % n;
  let h = Math.imul(ix, 374761393) ^ Math.imul(iz, 668265263) ^ Math.imul(seed, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) & 255;
}
// Smooth noise, about -1..1, that repeats with the sea. `cell` has to divide W.
export function noise(x, z, cell, seed = 1) {
  const n = W / cell;
  x /= cell;
  z /= cell;
  const xi = Math.floor(x),
    zi = Math.floor(z),
    a = x - xi,
    b = z - zi;
  const u = a * a * a * (a * (a * 6 - 15) + 10),
    v = b * b * b * (b * (b * 6 - 15) + 10);
  const g = (i, j, dx, dz) => {
    const h = corner(i, j, n, seed);
    return COS[h] * dx + SIN[h] * dz;
  };
  return (
    1.5 *
    lerp(lerp(g(xi, zi, a, b), g(xi + 1, zi, a - 1, b), u), lerp(g(xi, zi + 1, a, b - 1), g(xi + 1, zi + 1, a - 1, b - 1), u), v)
  );
}

// A smooth curve through [x, y] points that never overshoots them.
export function curve(pts) {
  const n = pts.length,
    d = [],
    m = [];
  for (let i = 0; i < n - 1; i++) d.push((pts[i + 1][1] - pts[i][1]) / (pts[i + 1][0] - pts[i][0]));
  m.push(d[0]);
  for (let i = 1; i < n - 1; i++) m.push(d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i]));
  m.push(d[n - 2]);
  return x => {
    if (x <= pts[0][0]) return pts[0][1];
    if (x >= pts[n - 1][0]) return pts[n - 1][1];
    let i = 0;
    while (x > pts[i + 1][0]) i++;
    const h = pts[i + 1][0] - pts[i][0],
      t = (x - pts[i][0]) / h,
      t2 = t * t,
      t3 = t2 * t;
    return (
      (2 * t3 - 3 * t2 + 1) * pts[i][1] +
      (t3 - 2 * t2 + t) * h * m[i] +
      (3 * t2 - 2 * t3) * pts[i + 1][1] +
      (t3 - t2) * h * m[i + 1]
    );
  };
}
