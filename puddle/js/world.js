// The map: where everything is, and how deep the water is there.
// y = 0 is the water's surface. Land is above it, the seabed is below.
import { W, clamp, lerp, smooth, wrap, noise, curve } from './util.js';

export const N = 320,
  CELL = W / N; // one height every 2 units
export const height = new Float32Array(N * N);
export const grass = new Float32Array(N * N); // 0..1, how thick the seagrass is
export const mud = new Float32Array(N * N); // 0..1
export const reef = new Float32Array(N * N); // 0..1, how much coral belongs here

// Names appear on screen when you swim in. `r` is how far each place reaches.
export const PLACES = {
  home: { x: 0, z: 0, r: 30, name: 'The home puddle' },
  meadow: { x: -150, z: 70, r: 78, name: 'The long grass' },
  coral: { x: 150, z: -10, r: 84, name: 'Coral town' },
  flats: { x: 80, z: -165, r: 48, name: 'The low tide flats' },
  boat: { x: -135, z: -135, r: 40, name: 'The old boat' },
  eels: { x: 10, z: 165, r: 42, name: 'The eel garden' },
  arches: { x: 150, z: 120, r: 40, name: 'The three arches' },
  shell: { x: -245, z: -20, r: 36, name: 'The big shell' },
  cay: { x: -60, z: -260, r: 34, name: 'One tree island' },
  spire: { x: 225, z: -245, r: 44, name: 'The needle' },
  jelly: { x: -290, z: 235, r: 46, name: 'The jelly drift' },
  lift: { x: 285, z: 285, r: 26, name: 'The bubble lift' },
  deep: { x: 300, z: 300, r: 168, name: 'The deep end' },
};
const P = PLACES;

const homeShape = curve([
  [0, -1.3],
  [4.5, -1.25],
  [9, 0.85],
  [13, 1.45],
  [18, 1.05],
  [23.5, -0.35],
  [31, -1.9],
  [52, -4.6],
  [90, -8.5],
  [130, -13],
]);
const cayShape = curve([
  [0, 1.9],
  [5, 1.6],
  [11, 0.35],
  [16, -1],
  [28, -4],
  [55, -10],
  [90, -15],
]);
const spireShape = curve([
  [0, 3.4],
  [3, 2.7],
  [6, -1.2],
  [10, -9],
  [13.5, -24],
  [18, -45],
  [24, -70],
  [34, -91],
  [52, -98],
]);

const far = (x, z, p) => Math.hypot(wrap(x - p.x), wrap(z - p.z));

function shape(x, z, out) {
  const n160 = noise(x, z, 160, 3),
    n80 = noise(x, z, 80, 5),
    n40 = noise(x, z, 40, 7),
    n20 = noise(x, z, 20, 11),
    n10 = noise(x, z, 10, 13);
  let h = -18.5 + 7 * n160 + 3.5 * n80 + 1.1 * n40 + 0.3 * n20,
    g = 0,
    m = 0,
    c = 0.16 + 0.3 * n40;
  const put = (p, inner, outer, to) => {
    const w = 1 - smooth(inner, outer, far(x, z, p) + n40 * 5);
    if (w > 0) h = lerp(h, to(w), w);
    return w;
  };
  let w;
  w = put(P.meadow, 60, 104, () => -7.6 + 1.7 * n40 + 0.4 * n20);
  g = w * smooth(-0.35, 0.25, n20 + 0.55 * n40 + 0.5 * w - 0.25);
  c *= 1 - w;
  w = put(P.coral, 58, 108, () => -12.5 + 5 * n80 + 2.6 * n40 + Math.max(0, noise(x, z, 20, 29) - 0.18) * 9);
  c = lerp(c, 1, smooth(0.1, 0.75, w));
  w = put(P.boat, 28, 72, () => -25 + 0.9 * n40);
  c *= 1 - w * 0.55;
  w = put(P.eels, 34, 66, () => -16 + 0.5 * n40);
  c *= 1 - w;
  w = put(P.shell, 24, 58, () => -19.5 + 0.5 * n40);
  c *= 1 - w * 0.9;
  w = put(P.arches, 24, 60, () => -18 + 1.4 * n40);
  c = lerp(c, 0.8, w);
  w = put(P.flats, 32, 60, () => -1.35 + 0.85 * n20 + 0.45 * n10 + 0.6 * n40);
  c = lerp(c, 0.55, w);
  w = put(P.cay, 44, 88, () => cayShape(far(x, z, P.cay) * (1 + 0.13 * n20)));
  c *= 1 - w * 0.55;

  // Home: a ring of land with a muddy pool in the middle and one way out to sea.
  const d = Math.hypot(wrap(x), wrap(z)) * (1 + 0.1 * n20);
  w = 1 - smooth(62, 128, d);
  if (w > 0) {
    let isle = homeShape(d) + 0.1 * n10;
    const wx = wrap(x),
      wz = wrap(z);
    if (wz > 0 && wz < 44) {
      const way = smooth(4.6, 1.7, Math.abs(wx - 1.6 * Math.sin(wz * 0.2))) * smooth(0, 5, wz) * (1 - smooth(30, 44, wz));
      isle = lerp(isle, Math.min(isle, -1.3 - wz * 0.035), way);
    }
    h = lerp(h, isle, w);
    g *= 1 - w;
    c *= 1 - w * 0.85;
    m = 1 - smooth(9, 17, d);
  }

  {
    const q = Math.hypot(wrap(x - 9), wrap(z - 82)) + n20 * 4,
      k = 1 - smooth(9, 20, q);
    c = Math.max(c, k);
    h += 1.3 * k;
  } // a first bit of reef, right outside the lagoon

  // The deep end. The wall is steeper than the slope above it, so it feels like a ledge.
  const dd = far(x, z, P.deep) + 13 * n80 + 4 * n40;
  w = 1 - smooth(132, 212, dd);
  if (w > 0) {
    const e = w * w * (3 - 2 * w);
    h = lerp(h, -97 + 5 * n80 + 2 * n40, e);
    g *= 1 - e;
    c = lerp(c, 0.5 * smooth(1, 0.35, e), e);
  }
  const s = far(x, z, P.spire) * (1 + 0.17 * n20 + 0.1 * n10);
  if (s < 52) {
    w = 1 - smooth(36, 52, s);
    h = lerp(h, spireShape(s), w);
    c = lerp(c, smooth(-62, -20, h), w);
  }

  out.h = h;
  out.g = clamp(g) * smooth(-14, -9, h) * smooth(-2, -3.4, h);
  out.m = clamp(m);
  out.c = clamp(c) * smooth(-0.6, -1.6, h);
}

const o = {};
for (let j = 0, k = 0; j < N; j++)
  for (let i = 0; i < N; i++, k++) {
    shape(i * CELL, j * CELL, o);
    height[k] = o.h;
    grass[k] = o.g;
    mud[k] = o.m;
    reef[k] = o.c;
  }

// Read any of the maps between its points.
export function read(map, x, z) {
  x = x / CELL;
  z = z / CELL;
  const xi = Math.floor(x),
    zi = Math.floor(z),
    a = x - xi,
    b = z - zi;
  const i0 = ((xi % N) + N) % N,
    i1 = (i0 + 1) % N,
    j0 = (((zi % N) + N) % N) * N,
    j1 = ((((zi + 1) % N) + N) % N) * N;
  return lerp(lerp(map[j0 + i0], map[j0 + i1], a), lerp(map[j1 + i0], map[j1 + i1], a), b);
}
export const ground = (x, z) => read(height, x, z);
export function slope(x, z, out) {
  // which way is up out of the seabed here
  const e = 1.2,
    gx = (ground(x + e, z) - ground(x - e, z)) / (2 * e),
    gz = (ground(x, z + e) - ground(x, z - e)) / (2 * e);
  const l = 1 / Math.hypot(gx, 1, gz);
  out.x = -gx * l;
  out.y = l;
  out.z = -gz * l;
  return out;
}

// Which place is this? Smaller places win over the big ones they sit in.
const ORDER = ['home', 'lift', 'jelly', 'spire', 'cay', 'shell', 'boat', 'arches', 'eels', 'flats', 'meadow', 'coral', 'deep'];
export function placeAt(x, z) {
  for (const id of ORDER) if (far(x, z, P[id]) < P[id].r) return id;
  return null;
}
export const distTo = (x, z, id) => far(x, z, P[id]);

// Round things you can bump into. Kept in a grid so only the near ones get checked.
const G = 16,
  GN = W / G,
  cells = Array.from({ length: GN * GN }, () => []);
export function solid(x, y, z, r) {
  const s = { x, y, z, r };
  const reach = Math.ceil((r + 1) / G);
  const ci = Math.floor(x / G),
    cj = Math.floor(z / G);
  for (let j = -reach; j <= reach; j++)
    for (let i = -reach; i <= reach; i++) cells[((((cj + j) % GN) + GN) % GN) * GN + ((((ci + i) % GN) + GN) % GN)].push(s);
  return s;
}
export function solidsNear(x, z) {
  const ci = Math.floor(x / G),
    cj = Math.floor(z / G);
  return cells[(((cj % GN) + GN) % GN) * GN + (((ci % GN) + GN) % GN)];
}
