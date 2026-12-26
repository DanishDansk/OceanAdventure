// The smaller neighbours: fiddler crabs, pufferfish, seahorses, giant clams, turtles and rays.
// None of them comes along with Puddle. They are just at home here, and each does something when he comes by.
import * as THREE from '../../vendor/three.module.min.js';
import { TAU, clamp, damp, wrap, rng } from './util.js';
import { PLACES, ground } from './world.js';
import { Shape, creature, hex } from './shapes.js';

const P = PLACES,
  DARK = hex('1b1722'),
  WHITE = hex('ffffff');
// make the corners added since `from` wave up and down: how much is up to give(x, y, z)
const wave = (s, from, give, phase = 0) => {
  for (let i = from; i < s.p.length / 3; i++) {
    s.f[i * 4 + 2] = give(s.p[i * 3], s.p[i * 3 + 1], s.p[i * 3 + 2]);
    s.f[i * 4 + 3] = phase;
  }
};
const eyes = (s, x, y, z, r) => {
  for (const k of [-1, 1]) {
    s.ball(k * x, y, z, r, { color: WHITE, seg: 8, rows: 6 });
    s.ball(k * x * 1.04, y, z + r * 0.55, r * 0.55, { color: DARK, seg: 6, rows: 4 });
  }
};

function crab() {
  const s = new Shape(),
    shell = hex('e8603c'),
    pale = hex('ffd9a0');
  s.ball(0, 0.16, 0, 0.2, { color: (x, y) => (y > 0.14 ? shell : pale), sx: 1.35, sy: 0.6, sz: 1 });
  for (const k of [-1, 1]) {
    s.tube([[k * 0.1, 0.24, 0.12, 0.02], [k * 0.11, 0.42, 0.14, 0.018]], { seg: 5, rows: 2, color: shell });
    s.ball(k * 0.11, 0.45, 0.14, 0.045, { color: WHITE, seg: 8, rows: 6 });
    s.ball(k * 0.11, 0.455, 0.175, 0.024, { color: DARK, seg: 6, rows: 4 });
    for (let j = 0; j < 3; j++) s.tube([[k * 0.2, 0.14, 0.08 - j * 0.1, 0.028], [k * 0.36, 0.2, 0.1 - j * 0.12, 0.022], [k * 0.44, 0, 0.11 - j * 0.13, 0.012]], { seg: 5, rows: 4, color: shell });
  }
  // one small claw, and one big one to wave
  s.ball(-0.26, 0.14, 0.2, 0.06, { color: pale, sx: 1.3 });
  const i0 = s.p.length / 3;
  s.tube([[0.2, 0.16, 0.14, 0.04], [0.32, 0.3, 0.2, 0.035]], { seg: 5, rows: 2, color: shell });
  s.ball(0.36, 0.42, 0.22, 0.13, { color: pale, sx: 0.8, sy: 1.25, sz: 0.6 });
  wave(s, i0, (x, y) => clamp((y - 0.16) * 0.7, 0, 0.3));
  return s;
}
function puffer() {
  const s = new Shape(),
    top = hex('f0c95e'),
    under = hex('fff6dc'),
    dot = hex('8a5a2b');
  s.ball(0, 0, 0, 0.36, { seg: 16, rows: 12, sz: 1.15, color: (x, y, z) => (y < -0.08 ? under : Math.sin(x * 30) * Math.sin(z * 26 + y * 9) > 0.55 ? dot : top) });
  // short spikes all over: they only show when he is blown up
  const r = rng(7);
  for (let i = 0; i < 46; i++) {
    const a = r() * TAU,
      b = Math.acos(r() * 1.7 - 0.85),
      n = [Math.sin(b) * Math.cos(a), Math.cos(b), Math.sin(b) * Math.sin(a) * 1.15];
    s.tube([[n[0] * 0.33, n[1] * 0.33, n[2] * 0.33, 0.018], [n[0] * 0.43, n[1] * 0.43, n[2] * 0.43, 0.002]], { seg: 4, rows: 1, color: under });
  }
  eyes(s, 0.2, 0.12, 0.3, 0.085);
  s.ball(0, -0.04, 0.41, 0.06, { color: hex('ff9d7a'), sx: 1.3, sy: 0.7, seg: 8, rows: 5 });
  const i0 = s.p.length / 3;
  s.fan({ a: [0, 0.05, -0.38], b: [0, -0.05, -0.38], da: [0, 0.7, -1], db: [0, -0.7, -1], len: 0.26, cols: 5, rows: 2, color: top });
  for (const k of [-1, 1]) s.fan({ a: [k * 0.34, 0.03, 0.02], b: [k * 0.34, -0.05, 0.0], da: [k, 0.5, -0.6], db: [k, -0.5, -0.6], len: 0.17, cols: 4, rows: 2, color: top });
  wave(s, i0, (x, y, z) => 0.05 + Math.abs(z + 0.38) * 0.2);
  return s;
}
function seahorse() {
  const s = new Shape(),
    body = hex('ffb24d'),
    ridge = hex('e07f2a');
  s.tube(
    [[0, 1.0, 0.3, 0.03], [0, 1.0, 0.16, 0.05], [0, 1.02, 0.02, 0.11], [0, 0.9, -0.06, 0.1], [0, 0.7, 0.0, 0.1], [0, 0.5, 0.05, 0.14], [0, 0.3, 0.02, 0.11], [0, 0.14, -0.05, 0.06], [0, 0.04, 0.02, 0.04], [0, 0.07, 0.1, 0.03], [0, 0.14, 0.08, 0.018]],
    { seg: 8, rows: 26, color: u => (Math.sin(u * 60) > 0.6 ? ridge : body) },
  );
  eyes(s, 0.085, 1.04, 0.04, 0.04);
  // the little crown, and the fin on the back that does all the work
  for (let i = 0; i < 3; i++) s.tube([[0, 1.1, -0.04 + i * 0.04, 0.02], [0, 1.2 - Math.abs(i - 1) * 0.03, -0.06 + i * 0.05, 0.004]], { seg: 4, rows: 1, color: ridge });
  const i0 = s.p.length / 3;
  s.fan({ a: [0, 0.68, -0.09], b: [0, 0.46, -0.08], da: [0, 0.3, -1], db: [0, -0.3, -1], len: 0.15, cols: 5, rows: 2, color: hex('ffe19a') });
  wave(s, i0, () => 0.03);
  return s;
}
function clam(lid) {
  const s = new Shape(),
    out = hex('b9a3e6'),
    lip = hex('3fd8c8'), // turquoise, so the lips glow at night
    k = lid ? 1 : -1;
  // half a ball with a wavy edge; the hinge is along z = -0.4
  s.ball(0, 0, 0.42, 0.5, {
    seg: 18, rows: 10, sx: 1.25, sy: 0.55 * k, sz: 0.95,
    color: (x, y) => (Math.abs(y) < 0.05 ? lip : Math.sin(x * 16) > 0.2 ? out : hex('d6c8f3')),
    lump: (x, y, z) => (y < 0 ? 0.02 : 1 + 0.07 * Math.sin(Math.atan2(z, x) * 9) * (1 - y)),
  });
  if (!lid) s.ball(0, 0.1, 0.42, 0.13, { color: hex('fff7ea'), seg: 10, rows: 8 });
  return s;
}
function turtle() {
  const s = new Shape(),
    shell = hex('6f9c57'),
    plate = hex('4c7a46'),
    skin = hex('a9c77a');
  s.ball(0, 0, 0, 0.5, { seg: 16, rows: 10, sx: 0.9, sy: 0.42, sz: 1.2, color: (x, y, z) => (y < -0.02 ? hex('f3e6b3') : Math.sin(x * 9) * Math.sin(z * 7) > 0.1 ? shell : plate) });
  s.tube([[0, 0.0, 0.5, 0.13], [0, 0.04, 0.72, 0.14], [0, 0.05, 0.9, 0.13], [0, 0.03, 0.98, 0.05]], { seg: 8, rows: 6, color: skin });
  eyes(s, 0.115, 0.1, 0.86, 0.045);
  s.tube([[0, 0, -0.55, 0.05], [0, 0, -0.72, 0.01]], { seg: 5, rows: 2, color: skin });
  for (const k of [-1, 1]) {
    const i0 = s.p.length / 3;
    s.ball(k * 0.72, 0, 0.22, 0.2, { color: skin, sx: 2.2, sy: 0.16, sz: 0.75, seg: 10, rows: 6 });
    wave(s, i0, x => (Math.abs(x) - 0.4) * 0.7);
    const i1 = s.p.length / 3;
    s.ball(k * 0.42, 0, -0.5, 0.13, { color: skin, sx: 1.5, sy: 0.16, sz: 1, seg: 8, rows: 5 });
    wave(s, i1, x => (Math.abs(x) - 0.3) * 0.25, 1);
  }
  return s;
}
function ray() {
  const s = new Shape(),
    top = hex('8b7fb8'),
    under = hex('f6f0ff'),
    dot = hex('5ad1e6');
  s.ball(0, 0, 0, 0.5, {
    seg: 20, rows: 10, sx: 2.3, sy: 0.2, sz: 1.5,
    lump: (x, y, z) => 1 - 0.45 * Math.abs(Math.sin(Math.atan2(z, x) * 2)),
    color: (x, y, z) => (y < -0.01 ? under : Math.sin(x * 9 + 1) * Math.sin(z * 9) > 0.8 ? dot : top),
  });
  wave(s, 0, x => Math.abs(x) * 0.32);
  s.tube([[0, 0, -0.6, 0.05], [0, 0, -1.3, 0.025], [0, 0.02, -2.0, 0.006]], { seg: 5, rows: 6, color: top });
  for (const k of [-1, 1]) {
    s.ball(k * 0.16, 0.1, 0.4, 0.06, { color: WHITE, seg: 8, rows: 6 });
    s.ball(k * 0.17, 0.115, 0.44, 0.035, { color: DARK, seg: 6, rows: 4 });
  }
  return s;
}

// what gets said the first time Puddle comes close to each kind
export const SAID = {
  crab: 'Fiddler crabs wave the big claw to say hello. Or to say go away. Hard to tell.',
  puffer: 'A pufferfish gulps water to blow up like a ball. It takes a while to let it out again.',
  seahorse: 'Seahorses hold on to the grass with their tails, so the current can’t carry them off.',
  clam: 'A giant clam has hundreds of tiny eyes along its lips. It saw you coming.',
  turtle: 'Green turtles come to the long grass to graze, like cows in a field.',
  ray: 'Rays flap along just over the sand, and feel for snacks hiding under it.',
};

export class Neighbours {
  constructor(scene, { small }) {
    const r = rng(404),
      M = (shape, n, o = {}) => {
        const m = new THREE.InstancedMesh(shape.geo(), creature({ keep: 0.5 }), n);
        m.material.uniforms.uMove.value.set(0, 0, 0, 1);
        m.material.uniforms.uWaveK.value.w = o.beat || 3;
        m.frustumCulled = false;
        scene.add(m);
        return m;
      },
      // n spots around a place, kept where test(x, z, floor) says it suits them
      spots = (place, R, n, test) => {
        const list = [];
        for (let i = 0; list.length < n && i < n * 40; i++) {
          const a = r() * TAU,
            d = R * Math.sqrt(r()),
            x = place.x + Math.cos(a) * d,
            z = place.z + Math.sin(a) * d,
            g = ground(x, z);
          if (test(g)) list.push({ x, z, g, f: r() * 40, k: 0.85 + r() * 0.4, yaw: r() * TAU, s: 0, on: 0 });
        }
        return list;
      };
    const shore = g => g > -1.6 && g < 0.5;
    this.kinds = {
      crab: { list: [...spots(P.flats, 44, small ? 12 : 20, shore), ...spots(P.home, 26, small ? 5 : 8, shore), ...spots(P.cay, 30, small ? 4 : 7, shore)] },
      puffer: { list: spots(P.coral, 62, small ? 6 : 9, g => g < -4) },
      seahorse: { list: spots(P.meadow, 60, small ? 10 : 18, g => g < -2.5) },
      clam: { list: [...spots(P.shell, 28, 6, g => g < -2), ...spots(P.arches, 30, 4, g => g < -2), ...spots(P.coral, 70, 4, g => g < -3)] },
      turtle: { list: [0, 2.1, 4.2].map((a, i) => ({ a, f: i * 9, k: 1 + i * 0.12, c: i === 2 ? [140, 30, 70, 60] : [-95, 60, 105, 70], on: 0 })) },
      ray: { list: [0, 3].map((a, i) => ({ a, f: i * 5, k: 1 + i * 0.2, c: i ? [P.eels.x, P.eels.z, 30, 30] : [P.flats.x + 30, P.flats.z - 10, 46, 40], on: 0 })) },
    };
    const K = this.kinds;
    K.crab.m = M(crab(), K.crab.list.length, { beat: 5 });
    K.puffer.m = M(puffer(), K.puffer.list.length, { beat: 7 });
    K.seahorse.m = M(seahorse(), K.seahorse.list.length, { beat: 22 });
    K.clam.m = M(clam(false), K.clam.list.length);
    K.clam.lid = M(clam(true), K.clam.list.length);
    K.turtle.m = M(turtle(), 3, { beat: 2.2 });
    K.ray.m = M(ray(), 2, { beat: 2.6 });
    this.news = []; // things that just happened, for whoever makes the bubbles and the noise
    this.M = new THREE.Matrix4();
    this.Q = new THREE.Quaternion();
    this.E = new THREE.Euler(0, 0, 0, 'YXZ');
    this.A = new THREE.Vector3();
    this.S = new THREE.Vector3();
  }
  put(m, i, x, y, z, yaw, pitch, roll, sx, sy = sx, sz = sx) {
    this.E.set(pitch, yaw, roll);
    m.setMatrixAt(i, this.M.compose(this.A.set(x, y, z), this.Q.setFromEuler(this.E), this.S.set(sx, sy, sz)));
  }
  update(dt, t, hero, c) {
    const K = this.kinds,
      h = hero.pos,
      near = (x, z) => [c.x + wrap(x - c.x), c.z + wrap(z - c.z)],
      // how far Puddle is, and the first time he is close, a word about it
      meet = (kind, o, x, y, z, R) => {
        const d = Math.hypot(x - h.x, (y - h.y) * 1.4, z - h.z);
        if (d < R && !o.met) {
          o.met = true;
          this.news.push({ kind, say: true, x, y, z });
        }
        return d;
      };
    let seen;
    // fiddler crabs: they wave, and when he comes close they scuttle off sideways and sit down flat
    seen = false;
    K.crab.list.forEach((o, i) => {
      const [x0, z0] = near(o.x, o.z),
        d = meet('crab', o, x0 + o.s * Math.cos(o.yaw), o.g, z0 - o.s * Math.sin(o.yaw), 5);
      if (d < 4.5 && o.on < 0.2) {
        o.on = 1;
        o.dir = Math.random() < 0.5 ? -1 : 1;
        this.news.push({ kind: 'crab', x: x0, y: o.g + 0.1, z: z0 });
      }
      o.on = Math.max(0, o.on - dt * 0.35);
      const run = clamp((o.on - 0.55) * 4);
      o.s = clamp(o.s + (run * (o.dir || 1) * 3.2 + Math.sin(t * 0.5 + o.f) * 0.25 * (1 - o.on)) * dt, -5, 5);
      const x = x0 + o.s * Math.cos(o.yaw),
        z = z0 - o.s * Math.sin(o.yaw),
        flat = clamp(o.on * 2.2) * (1 - run);
      if (Math.hypot(x - c.x, z - c.z) < 90) seen = true;
      this.put(K.crab.m, i, x, ground(x, z) - 0.02 + Math.abs(Math.sin(t * 9 + o.f)) * 0.03 * run, z, o.yaw, 0, 0, 1.5 * o.k, 1.5 * o.k * (1 - 0.55 * flat));
    });
    K.crab.m.visible = seen;
    K.crab.m.material.uniforms.uMove.value.w = 1;
    // pufferfish: he blows up when Puddle is close, wobbles, and lets it out slowly
    seen = false;
    K.puffer.list.forEach((o, i) => {
      const [x0, z0] = near(o.x, o.z),
        x = x0 + Math.sin(t * 0.21 + o.f) * 3,
        z = z0 + Math.cos(t * 0.17 + o.f) * 3,
        y = Math.min(o.g + 2.2 + Math.sin(t * 0.4 + o.f) * 0.6, -1.2),
        d = meet('puffer', o, x, y, z, 5);
      if (d < 3.2 && o.on < 0.05) {
        o.on = 1;
        o.at = t;
        this.news.push({ kind: 'puffer', x, y, z });
      }
      if (d > 5) o.on = Math.max(0, o.on - dt * 0.22);
      o.s = damp(o.s, o.on > 0.25 ? 1 : 0, o.on > 0.25 ? 14 : 1.6, dt);
      const big = 1 + o.s * (0.85 + 0.12 * Math.sin((t - (o.at || 0)) * 16) * Math.exp(-(t - (o.at || 0)) * 2.5));
      if (Math.hypot(x - c.x, z - c.z) < 90) seen = true;
      this.put(K.puffer.m, i, x, y, z, Math.atan2(Math.cos(t * 0.21 + o.f), -Math.sin(t * 0.17 + o.f)) + o.s * Math.sin(t * 2) * 0.3, 0, o.s * Math.sin(t * 1.3 + o.f) * 0.25, o.k * big);
    });
    K.puffer.m.visible = seen;
    // seahorses: upright in the grass, bobbing, and they turn to look at him
    seen = false;
    K.seahorse.list.forEach((o, i) => {
      const [x, z] = near(o.x, o.z),
        y = o.g + 0.5 + Math.sin(t * 0.8 + o.f) * 0.18,
        d = meet('seahorse', o, x, y + 0.6, z, 4.5);
      o.yaw = d < 9 ? o.yaw + clamp(Math.atan2(Math.sin(Math.atan2(h.x - x, h.z - z) - o.yaw), Math.cos(Math.atan2(h.x - x, h.z - z) - o.yaw)), -1, 1) * dt * 2.5 : o.yaw + Math.sin(t * 0.3 + o.f) * dt * 0.2;
      if (Math.hypot(x - c.x, z - c.z) < 80) seen = true;
      this.put(K.seahorse.m, i, x, y, z, o.yaw, Math.sin(t * 0.8 + o.f + 1) * 0.12, 0, o.k);
    });
    K.seahorse.m.visible = seen;
    // giant clams: open a crack at a time while it is quiet, and shut with a clap when he comes close
    seen = false;
    K.clam.list.forEach((o, i) => {
      const [x, z] = near(o.x, o.z),
        d = meet('clam', o, x, o.g + 0.3, z, 5);
      if (d < 3.4) {
        if (o.s > 0.5) this.news.push({ kind: 'clam', x, y: o.g + 0.5, z });
        o.s = damp(o.s, 0, 22, dt);
      } else if (d > 5.5) o.s = damp(o.s, 1, 0.5, dt);
      if (Math.hypot(x - c.x, z - c.z) < 90) seen = true;
      const k = 1.5 * o.k;
      this.put(K.clam.m, i, x, o.g + 0.22 * k, z, o.yaw, 0, 0, k);
      this.put(K.clam.lid, i, x, o.g + 0.22 * k, z, o.yaw, -(0.08 + o.s * 0.62), 0, k);
    });
    K.clam.m.visible = K.clam.lid.visible = seen;
    // turtles and rays go round and round their own patch
    for (const [kind, lift, sway] of [['turtle', 2.6, 0.08], ['ray', 1.1, 0.05]]) {
      seen = false;
      K[kind].list.forEach((o, i) => {
        const w = (kind === 'turtle' ? 1.5 : 1.9) / Math.hypot(o.c[2], o.c[3]),
          a = o.a + t * w,
          [x, z] = near(o.c[0] + Math.cos(a) * o.c[2], o.c[1] + Math.sin(a) * o.c[3]),
          y = Math.min(ground(x, z) + lift + Math.sin(t * 0.3 + o.f) * 0.5, -1.3);
        meet(kind, o, x, y, z, 6);
        if (Math.hypot(x - c.x, z - c.z) < 100) seen = true;
        this.put(K[kind].m, i, x, y, z, Math.atan2(-Math.sin(a) * o.c[2], Math.cos(a) * o.c[3]), Math.sin(t * 0.3 + o.f + 1.5) * sway, -0.18, 1.4 * o.k);
      });
      K[kind].m.visible = seen;
    }
    for (const k of Object.values(K)) {
      if (k.m.visible) k.m.instanceMatrix.needsUpdate = true;
      if (k.lid?.visible) k.lid.instanceMatrix.needsUpdate = true;
    }
  }
}
