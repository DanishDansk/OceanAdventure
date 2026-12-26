// Small helpers: maths, repeatable random numbers and smooth noise.
export const TAU = Math.PI * 2,
  RAD = Math.PI / 180;
export const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => {
  x = clamp((x - a) / (b - a));
  return x * x * (3 - 2 * x);
};
// move a towards b, the same way at any frame rate; k is how many times a second it closes the gap by 63%
export const ease = (a, b, k, dt) => b + (a - b) * Math.exp(-k * dt);
export const turn = a => {
  a = (a + Math.PI) % TAU;
  return (a < 0 ? a + TAU : a) - Math.PI;
};
export const rng = seed => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
export const hash = (x, y, s = 0) => {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
export function noise(x, y, s = 0) {
  const i = Math.floor(x),
    j = Math.floor(y);
  let a = x - i,
    b = y - j;
  a = a * a * a * (a * (a * 6 - 15) + 10);
  b = b * b * b * (b * (b * 6 - 15) + 10);
  return lerp(lerp(hash(i, j, s), hash(i + 1, j, s), a), lerp(hash(i, j + 1, s), hash(i + 1, j + 1, s), a), b);
}
export function fbm(x, y, o = 4, s = 0) {
  let a = 0.5,
    t = 0,
    m = 0;
  for (let i = 0; i < o; i++) {
    t += a * noise(x, y, s + i);
    m += a;
    a *= 0.5;
    const u = x * 1.6 + y * 1.2 + 5.3;
    y = y * 1.6 - x * 1.2 + 1.7;
    x = u;
  }
  return t / m;
}
// a smooth line through points [x, y], x rising
export function curve(points) {
  const n = points.length,
    X = points.map(p => p[0]),
    Y = points.map(p => p[1]),
    d = [],
    m = [];
  for (let i = 0; i < n - 1; i++) d.push((Y[i + 1] - Y[i]) / (X[i + 1] - X[i]));
  m.push(d[0]);
  for (let i = 1; i < n - 1; i++) m.push(d[i - 1] * d[i] <= 0 ? 0 : (3 * (X[i + 1] - X[i - 1])) / ((2 * X[i + 1] - X[i] - X[i - 1]) / d[i - 1] + (X[i + 1] + X[i] - 2 * X[i - 1]) / d[i]));
  m.push(d[n - 2]);
  return x => {
    if (x <= X[0]) return Y[0];
    if (x >= X[n - 1]) return Y[n - 1];
    let i = 0;
    while (x > X[i + 1]) i++;
    const h = X[i + 1] - X[i],
      t = (x - X[i]) / h,
      u = 1 - t;
    return Y[i] * (1 + 2 * t) * u * u + m[i] * h * t * u * u + Y[i + 1] * t * t * (3 - 2 * t) + m[i + 1] * h * t * t * (t - 1);
  };
}
// metres a second, shown as km/h
export const kmh = v => (v * 3.6 < 10 ? (v * 3.6).toFixed(1) : Math.round(v * 3.6)) + ' km/h';
