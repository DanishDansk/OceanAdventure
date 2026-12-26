// The places. Each sea is a height map worked out from a formula, so it goes on for ever and is the same every time.
// Distances and depths are in metres and follow real sea floors: a coral island whose sides fall straight to the
// abyss, a cool coast cut by a submarine canyon that starts close to the beach, and a cold Arctic basin.
import { TAU, clamp, curve, fbm, lerp, noise, smooth } from './util.js';

const isle = curve([[0, 3.4], [24, 2.6], [42, 0.4], [50, -0.35], [64, -0.9], [90, -1.2], [160, -1.6], [186, -0.8], [200, -2.4], [232, -8], [282, -17], [322, -24], [360, -38], [394, -78], [440, -165], [540, -320], [800, -560], [1300, -980], [2100, -1550], [3200, -2200], [4600, -2900], [6500, -3500], [9000, -3900], [30000, -4200]]);
const shelf = curve([[-600, 60], [-200, 16], [-40, 3.6], [0, 0], [16, -2.4], [50, -7], [110, -13], [200, -20], [330, -28], [560, -42], [950, -62], [1500, -92], [2100, -122], [2450, -165], [2900, -360], [3800, -760], [5200, -1350], [8000, -2400], [12000, -3200], [40000, -3900]]);
const thal = curve([[110, -12], [165, -32], [260, -78], [420, -175], [700, -335], [1200, -565], [1900, -835], [2900, -1130], [4200, -1560], [6500, -2260], [9500, -2960], [14000, -3500], [40000, -4000]]);
const basin = curve([[0, -165], [260, -180], [900, -420], [1700, -760], [3000, -1180], [5200, -1750], [9000, -2400], [30000, -3000]]);

const ridge = (x, y, s) => 1 - Math.abs(noise(x, y, s) * 2 - 1);
// The trench: a trough more than 8 km deep that runs past the reef island on the side away from the open sea.
// No animal here can reach the bottom of it. You go down with the research submersible.
const TA = 3.0,
  TRENCH = { ax: Math.cos(TA), az: Math.sin(TA), far: 5200, wide: 4600, drop: 4990 };
const trench = (x, z) => {
  const u = (x * TRENCH.ax + z * TRENCH.az - TRENCH.far) / TRENCH.wide;
  return Math.abs(u) < 1 ? TRENCH.drop * (1 - u * u) ** 2 : 0;
};
function coral(x, z) {
  return reef(x, z) - trench(x, z);
}
function reef(x, z) {
  const r = Math.hypot(x, z),
    a = Math.atan2(z, x),
    ca = Math.cos(a),
    sa = Math.sin(a),
    q = r + (fbm(ca * 1.8 + 9, sa * 1.8 + 4, 3, 5) - 0.5) * (r < 120 ? r * 0.12 : 14 + (r - 120) * 0.42);
  let h = isle(q);
  if (q > 58 && q < 200) {
    const f = smooth(58, 84, q) * (1 - smooth(184, 198, q)); // the reef flat: pools and coral heads
    h += f * ((fbm(x * 0.05, z * 0.05, 3, 11) - 0.55) * 2.1 + smooth(0.62, 0.8, noise(x * 0.16, z * 0.16, 12)) * 0.9);
    h = Math.min(h, -0.12);
  }
  if (q > 192 && q < 420) {
    // spurs of coral with sand grooves between them, running down the reef front
    const f = smooth(196, 214, q) * (1 - smooth(338, 372, q)),
      s = a * 236 + (noise(x * 0.03, z * 0.03, 13) - 0.5) * 16,
      w = 0.5 + 0.5 * Math.sin((s * TAU) / 17);
    h += f * (smooth(0.25, 0.75, w) * 3.4 - 1.5 + (fbm(x * 0.09, z * 0.09, 3, 14) - 0.5) * 2.4 + smooth(0.66, 0.84, noise(x * 0.07, z * 0.07, 15)) * 3.2);
  }
  if (q > 340) {
    const f = smooth(340, 460, q),
      g = 1 - smooth(5000, 8000, q) * 0.75;
    h += f * g * ((fbm(x * 0.011, z * 0.011, 4, 16) - 0.5) * 74 + (ridge(x * 0.045, z * 0.045, 17) - 0.5) * 9 + (fbm(x * 0.13, z * 0.13, 2, 18) - 0.5) * 2.6);
    h += smooth(3000, 7000, q) * (fbm(x * 0.0016, z * 0.0016, 3, 19) - 0.5) * 260;
  }
  return h;
}
function coast(x, z, seed, rocky) {
  const wob = (fbm(x * 0.006, 3.3, 3, seed) - 0.5) * 90,
    d = z + wob * smooth(420, 0, Math.abs(z)) * 0.6 + (fbm(x * 0.0011, z * 0.0011, 3, seed + 1) - 0.5) * 260 * smooth(200, 1400, z);
  let h = shelf(d);
  if (z > 90) {
    const c = 120 * Math.sin(z / 560 + 0.5) + 46 * Math.sin(z / 190 + seed) + 70,
      w = 24 + 0.085 * z,
      t = Math.abs(x - c) / w,
      floor = thal(z);
    if (floor < h) h = lerp(floor, h, smooth(0.12, 2.5, t + (fbm(x * 0.012, z * 0.012, 3, seed + 2) - 0.5) * 0.5));
  }
  const dep = -h;
  if (rocky && dep > 1.5) {
    // rocky reef where the kelp grows
    const f = smooth(2, 6, dep) * (1 - smooth(30, 46, dep)),
      m = smooth(0.46, 0.6, fbm(x * 0.013, z * 0.013, 3, seed + 3));
    h += f * m * (ridge(x * 0.05, z * 0.05, seed + 4) * 5.4 + (fbm(x * 0.16, z * 0.16, 3, seed + 5) - 0.4) * 2.8);
  }
  h += smooth(60, 260, dep) * ((fbm(x * 0.012, z * 0.012, 4, seed + 6) - 0.5) * 52 + (ridge(x * 0.05, z * 0.05, seed + 7) - 0.5) * 7) + (fbm(x * 0.09, z * 0.09, 2, seed + 8) - 0.5) * 0.7 * smooth(0, 4, dep);
  return h;
}
const arctic = (x, z) => basin(Math.hypot(x, z) * (0.8 + 0.5 * fbm(x * 0.0009 + 3, z * 0.0009, 2, 31))) + (fbm(x * 0.0045, z * 0.0045, 4, 32) - 0.5) * 78 + (ridge(x * 0.028, z * 0.028, 33) - 0.5) * 8 + (fbm(x * 0.12, z * 0.12, 2, 34) - 0.5) * 1.6;
const flat = (base, seed) => (x, z) => base + (fbm(x * 0.003, z * 0.003, 3, seed) - 0.5) * 46 - smooth(1800, 6000, Math.hypot(x, z)) * 380 + (fbm(x * 0.022, z * 0.022, 3, seed + 1) - 0.5) * 7 + (fbm(x * 0.11, z * 0.11, 2, seed + 2) - 0.5) * 0.9;

export const SEAS = {
  coral: { name: 'Coral island', height: coral, sand: [0.6, 0.53, 0.41], rock: [0.2, 0.175, 0.15], grow: [0.3, 0.2, 0.19], mud: [0.36, 0.31, 0.24], rocky: [0.1, 0.34, 0.34], out: [0.82, 0.57] },
  kelp: { name: 'Kelp coast', height: (x, z) => coast(x, z, 41, true), sand: [0.33, 0.29, 0.22], rock: [0.13, 0.115, 0.1], grow: [0.24, 0.1, 0.1], mud: [0.2, 0.18, 0.145], rocky: [0.09, 0.3, 0.4], out: [0, 1] },
  ice: { name: 'Arctic sea', height: arctic, sand: [0.27, 0.25, 0.22], rock: [0.14, 0.135, 0.13], grow: [0.17, 0.14, 0.12], mud: [0.21, 0.19, 0.165], rocky: [0.16, 0.42, 0.1], ice: true, out: [1, 0] },
  miocene: { name: 'Coast of Peru, 10 million years ago', height: (x, z) => coast(x, z, 71, false), sand: [0.46, 0.38, 0.28], rock: [0.2, 0.16, 0.125], grow: [0.2, 0.17, 0.1], mud: [0.27, 0.23, 0.17], rocky: [0.14, 0.38, 0.12], out: [0, 1], old: true },
  eocene: { name: 'Tethys Sea, 38 million years ago', height: flat(-60, 81), sand: [0.6, 0.51, 0.36], rock: [0.26, 0.21, 0.16], grow: [0.24, 0.19, 0.12], mud: [0.36, 0.3, 0.21], rocky: [0.18, 0.42, 0.06], out: [1, 0], old: true },
  permian: { name: 'Phosphoria Sea, 280 million years ago', height: flat(-72, 91), sand: [0.38, 0.32, 0.25], rock: [0.19, 0.155, 0.13], grow: [0.2, 0.13, 0.11], mud: [0.25, 0.21, 0.165], rocky: [0.15, 0.4, 0.14], out: [1, 0], old: true },
};
let sea = SEAS.coral,
  name = 'coral';
export const setSea = n => {
  name = n;
  sea = SEAS[n];
};
export const seaName = () => name;
export const theSea = () => sea;
export const ground = (x, z) => sea.height(x, z);
export function slopeAt(x, z, e = 1.5) {
  const h = ground(x, z);
  return [(ground(x + e, z) - h) / e, (ground(x, z + e) - h) / e];
}

// ---- finding a spot with a given depth of water, walking outwards from the shore or the middle ----
export function spot(n, floor, side = 0) {
  const s = SEAS[n],
    [ox, oz] = s.out,
    a = Math.atan2(oz, ox) + side,
    dx = Math.cos(a),
    dz = Math.sin(a),
    off = n === 'kelp' || n === 'miocene' ? 240 : 0;
  let best = [0, 0, 1e9];
  const deep = floor > 200 && off ? 0 : off; // the deep water off the coast is down the canyon
  for (let r = 20; r < 9000; r += r < 600 ? 3 : 12) {
    const x = dx * r + (n === 'kelp' || n === 'miocene' ? deep + (deep ? 0 : 120 * Math.sin(r / 560 + 0.5) + 70) : 0),
      z = dz * r,
      e = Math.abs(-s.height(x, z) - floor);
    if (e < best[2]) best = [x, z, e];
    if (e < Math.max(0.12, floor * 0.015)) break;
  }
  return [best[0], best[1]];
}

// ---- what lies on the sea floor for the deep divers to find ----
export const FOSSILS = [
  { id: 'megalodon', sea: 'coral', floor: 1820, side: 0.12, name: 'a megalodon tooth', long: 'Megalodon teeth as wide as your hand really do lie on the deep sea floor.' },
  { id: 'basilosaurus', sea: 'coral', floor: 470, side: -0.1, name: 'a giant backbone', long: 'One bone from the spine of Basilosaurus, a whale with legs.' },
  { id: 'livyatan', sea: 'kelp', floor: 940, side: 0, name: 'a tooth as long as your arm', long: 'Thirty-six centimetres of whale tooth. It belonged to Livyatan.' },
  { id: 'helicoprion', sea: 'ice', floor: 760, side: 0.35, name: 'a spiral of teeth', long: 'A coil of teeth in stone. Real ones have been dug up in the Canadian Arctic.' },
];
for (const f of FOSSILS) {
  const [x, z] = spot(f.sea, f.floor, f.side);
  Object.assign(f, { x, z, y: SEAS[f.sea].height(x, z) });
}
export const DEEPEST = 4200;
// where the current runs in each sea: over which depth of sea floor, which side of the land, and which way round
export const STREAMS = { coral: { floor: 60, side: 1.1, way: 1 }, kelp: { floor: 60, side: -0.7, way: -1 } };
// where the submersible waits on the slope above the trench, and where it lands at the bottom
export const RIDE = (() => {
  let r = 600;
  while (r < 3000 && -coral(TRENCH.ax * r, TRENCH.az * r) < 900) r += 5;
  const at = d => [TRENCH.ax * d, coral(TRENCH.ax * d, TRENCH.az * d), TRENCH.az * d];
  return { from: at(r), to: at(TRENCH.far), yaw: Math.atan2(TRENCH.ax, TRENCH.az), r, far: TRENCH.far, sea: 'coral' };
})();
export { clamp };
