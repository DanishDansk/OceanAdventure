// Boats, a submarine, divers and other things people put in the sea, plus turtles, rays and jellyfish.
// Everything is built here from plain measurements: metres, +z is forward, and y = 0 is the waterline of a ship.
import * as THREE from '../vendor/three.module.min.js';
import { TAU, clamp, lerp, rng, smooth } from './util.js';
import { U, material } from './water.js';

const WHITE = [0.78, 0.79, 0.77],
  GLASS = [0.02, 0.035, 0.045],
  STEEL = [0.36, 0.38, 0.39],
  DARK = [0.03, 0.032, 0.036],
  WOOD = [0.2, 0.125, 0.07],
  ROPE = [0.3, 0.25, 0.17],
  SKIN = [0.5, 0.33, 0.24];

// Collects triangles. Each corner carries a colour, a shine, a glow and the number of the part it belongs to.
class Shape {
  constructor() {
    this.p = [];
    this.n = [];
    this.c = [];
    this.m = [];
    this.i = [];
    this.M = new THREE.Matrix4();
    this.part = 0;
    this.gloss = 0.4;
    this.glow = 0;
  }
  at(x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    this.M.makeRotationFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')).setPosition(x, y, z);
    return this;
  }
  v(x, y, z, nx, ny, nz, c) {
    const e = this.M.elements;
    this.p.push(e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]);
    const a = e[0] * nx + e[4] * ny + e[8] * nz,
      b = e[1] * nx + e[5] * ny + e[9] * nz,
      d = e[2] * nx + e[6] * ny + e[10] * nz,
      l = Math.hypot(a, b, d) || 1;
    this.n.push(a / l, b / l, d / l);
    this.c.push(c[0], c[1], c[2]);
    this.m.push(this.gloss, this.glow, this.part);
    return this.p.length / 3 - 1;
  }
  // a grid of points turned into a smooth skin; f(u, v) gives [x, y, z], col(u, v, p) its colour, gap(u, v) leaves holes
  skin(nu, nv, f, col, { gap, flip } = {}) {
    const P = [];
    for (let a = 0; a <= nu; a++) for (let b = 0; b <= nv; b++) P.push(f(a / nu, b / nv));
    const W = nv + 1,
      s = this.p.length / 3,
      g = (a, b) => P[clamp(a, 0, nu) * W + clamp(b, 0, nv)];
    for (let a = 0; a <= nu; a++)
      for (let b = 0; b <= nv; b++) {
        const q = g(a + 1, b),
          r = g(a - 1, b),
          t = g(a, b + 1),
          o = g(a, b - 1),
          ux = q[0] - r[0],
          uy = q[1] - r[1],
          uz = q[2] - r[2],
          vx = t[0] - o[0],
          vy = t[1] - o[1],
          vz = t[2] - o[2],
          k = flip ? -1 : 1,
          p = g(a, b);
        this.v(p[0], p[1], p[2], (uy * vz - uz * vy) * k, (uz * vx - ux * vz) * k, (ux * vy - uy * vx) * k, typeof col === 'function' ? col(a / nu, b / nv, p) : col);
      }
    for (let a = 0; a < nu; a++)
      for (let b = 0; b < nv; b++) {
        if (gap?.((a + 0.5) / nu, (b + 0.5) / nv)) continue;
        const q = s + a * W + b;
        this.i.push(q, q + W, q + 1, q + 1, q + W, q + W + 1);
      }
    return this;
  }
  box(w, h, d, c, x = 0, y = 0, z = 0) {
    for (const [nx, ny, nz] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) {
      const u = [ny + nz, nx, 0].map(Math.abs),
        t = [0, nz, nx + ny].map(Math.abs),
        s = this.p.length / 3;
      for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) this.v(x + ((nx + u[0] * a + t[0] * b) * w) / 2, y + ((ny + u[1] * a + t[1] * b) * h) / 2, z + ((nz + u[2] * a + t[2] * b) * d) / 2, nx, ny, nz, c);
      this.i.push(s, s + 1, s + 2, s, s + 2, s + 3);
    }
    return this;
  }
  // a pipe through points [x, y, z, radius], rounded at the ends
  pipe(pts, c, seg = 8, sy = 1) {
    const n = pts.length,
      A = new THREE.Vector3(),
      X = new THREE.Vector3(),
      Y = new THREE.Vector3(),
      rows = [];
    for (let k = 0; k < n; k++) {
      const a = pts[Math.max(k - 1, 0)],
        b = pts[Math.min(k + 1, n - 1)];
      A.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
      X.set(Math.abs(A.y) > 0.9 ? 1 : 0, Math.abs(A.y) > 0.9 ? 0 : 1, 0).cross(A).normalize();
      Y.crossVectors(A, X);
      const p = pts[k];
      rows.push(q => {
        const u = Math.cos(q) * p[3],
          w = Math.sin(q) * p[3] * sy;
        return [p[0] + X.x * u + Y.x * w, p[1] + X.y * u + Y.y * w, p[2] + X.z * u + Y.z * w];
      });
    }
    const e = [pts[0], pts[n - 1]];
    return this.skin(n + 1, seg, (u, v) => {
      const k = Math.round(u * (n + 1));
      if (k === 0) return [e[0][0], e[0][1], e[0][2]];
      if (k === n + 1) return [e[1][0], e[1][1], e[1][2]];
      return rows[k - 1](v * TAU);
    }, typeof c === 'function' ? c : () => c);
  }
  ball(rx, ry, rz, c, x = 0, y = 0, z = 0, seg = 12) {
    return this.skin(Math.ceil(seg * 0.7), seg, (u, v) => {
      const a = u * Math.PI,
        b = v * TAU,
        s = Math.sin(a);
      return [x + rx * s * Math.cos(b), y + ry * s * Math.sin(b), z - rz * Math.cos(a)];
    }, c, { flip: true });
  }
  // a body of revolution along z: rows of [z, radius]
  spindle(rows, c, seg = 24, sy = 1) {
    return this.skin(rows.length - 1, seg, (u, v) => {
      const r = rows[Math.round(u * (rows.length - 1))];
      return [Math.cos(v * TAU) * r[1], Math.sin(v * TAU) * r[1] * sy, r[0]];
    }, c, { flip: true });
  }
  // cloth or sheet metal between four corners, bellied out by `belly` along `push`
  cloth(a, b, c, d, belly, push, col, n = 7) {
    return this.skin(n, n, (u, v) => {
      const k = belly * Math.sin(u * Math.PI) ** 0.8 * Math.sin((0.12 + v * 0.8) * Math.PI) ** 0.8;
      return [0, 1, 2].map(i => lerp(lerp(a[i], b[i], u), lerp(d[i], c[i], u), v) + push[i] * k);
    }, col);
  }
  person(x, y, z, coat, trousers = DARK, hat = null, turn = 0, reach = 0) {
    const M = this.M.clone();
    this.M.multiply(new THREE.Matrix4().makeRotationY(turn).setPosition(x, y, z));
    this.gloss = 0.1;
    for (const s of [-1, 1]) {
      this.pipe([[s * 0.1, 0.02, 0.05, 0.06], [s * 0.1, 0.45, 0, 0.065], [s * 0.09, 0.88, 0, 0.09]], trousers, 7);
      this.pipe([[s * 0.2, 1.4, 0, 0.055], [s * 0.27, 1.15, 0.04 + reach * 0.1, 0.05], [s * 0.22, 0.95 + reach * 0.3, 0.12 + reach * 0.35, 0.04]], coat, 7);
    }
    this.pipe([[0, 0.86, 0, 0.13], [0, 1.1, 0, 0.145], [0, 1.36, 0, 0.17], [0, 1.47, 0, 0.09]], coat, 9);
    this.ball(0.095, 0.12, 0.105, SKIN, 0, 1.63, 0.01, 9);
    if (hat) this.ball(0.11, 0.07, 0.12, hat, 0, 1.72, 0, 9);
    this.M.copy(M);
    this.gloss = 0.4;
    return this;
  }
  rail(pts, h = 1, c = WHITE, r = 0.022) {
    for (const y of [h, h * 0.55]) this.pipe(pts.map(p => [p[0], p[1] + y, p[2], r]), c, 4);
    for (let k = 0; k < pts.length - 1; k++) {
      const a = pts[k],
        b = pts[k + 1],
        n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[2] - a[2]) / 1.6));
      for (let j = 0; j < n; j++) {
        const t = j / n,
          x = lerp(a[0], b[0], t),
          y = lerp(a[1], b[1], t),
          z = lerp(a[2], b[2], t);
        this.pipe([[x, y, z, r], [x, y + h, z, r]], c, 4);
      }
    }
    return this;
  }
  screw(x, y, z, R, n, c = [0.42, 0.3, 0.12]) {
    this.part = 3;
    this.gloss = 1.2;
    this.ball(R * 0.2, R * 0.2, R * 0.34, c, x, y, z, 10);
    for (let k = 0; k < n; k++) {
      const a = (k / n) * TAU;
      this.skin(5, 3, (u, v) => {
        const r = R * (0.12 + 0.88 * u),
          w = R * 0.32 * Math.sin((0.16 + u * 0.8) * Math.PI) ** 0.7,
          t = a + ((v - 0.5) * w) / r + u * 0.35;
        return [x + Math.cos(t) * r, y + Math.sin(t) * r, z + (v - 0.5) * w * 1.1];
      }, c);
    }
    this.part = 0;
    this.gloss = 0.4;
    return this;
  }
  done(extra = {}) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setAttribute('aM', new THREE.Float32BufferAttribute(this.m, 3));
    g.setIndex(this.p.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(this.i, 1) : new THREE.Uint16BufferAttribute(this.i, 1));
    g.computeBoundingSphere();
    return { geo: g, ...extra };
  }
}

// more rings of skin than an outline was drawn with, so a body comes out round
const fine = (pts, n) => Array.from({ length: n }, (_, i) => {
  const t = (i / (n - 1)) * (pts.length - 1), k = Math.min(Math.floor(t), pts.length - 2), f = t - k,
    P = j => pts[clamp(k + j, 0, pts.length - 1)];
  return [0, 1, 2, 3].map(q => { const a = P(-1)[q], b = P(0)[q], c2 = P(1)[q], d = P(2)[q]; return b + 0.5 * f * (c2 - a + f * (2 * a - 5 * b + 4 * c2 - d + f * (3 * (b - c2) + d - a))); });
});

// ---- hulls ----
// L long, B wide, D deep below the water, F deck height; box makes the middle square, bow and run shape the ends
function hull(S, o) {
  const { L, B, D, F, box = 2.4, bow = 0.35, run = 0.45, rake = 0.1, stern = 0.75, sheer = 0.12, below = [0.3, 0.06, 0.05], boot = DARK, top = WHITE, stripe = 0.25, gap, planks, nz = 44, ny = 16, flare = 0.35 } = o;
  const deck = t => F * (1 + sheer * (t > 0 ? t * t * 1.6 : t * t * 0.6)),
    keel = t => D * (1 - 0.85 * smooth(-0.66, -1, t) ** 1.2 - 0.25 * smooth(0.82, 1, t)),
    half = (t, h) => {
      const te = lerp(1 - bow * 1.55, 1 - bow, h),
        e = t > te ? 1 - ((t - te) / (1.0001 - te)) ** lerp(1.7, 2.3, h) : 1,
        r = t < -1 + run ? lerp(stern * smooth(0.1, 0.72, h), 1, smooth(-1, -1 + run, t)) : 1,
        f = Math.min(h / 0.55, 1),
        s = (1 - (1 - f) ** box) ** (1 / box),
        fl = 1 - flare * smooth(1, 0.35, h) * smooth(0.35, 1, t);
      return (B / 2) * e * r * s * fl;
    },
    pt = (t, h, side) => {
      const y = lerp(-keel(t), deck(t), h);
      return [half(t, h) * side, y, (t * L) / 2 + rake * L * smooth(0.55, 1, t) * (h - 0.35) - rake * 0.35 * L * smooth(-0.8, -1, t) * h];
    },
    col = (u, v, p) => (p[1] < 0.02 ? below : p[1] < stripe ? boot : planks ? planks(p) : top);
  for (const side of [-1, 1]) S.skin(nz, ny, (u, v) => pt(u * 2 - 1, v, side), col, { flip: side < 0, gap });
  // stern board and deck
  S.skin(6, ny, (u, v) => {
    const p = pt(-1, v, 1);
    return [p[0] * (u * 2 - 1), p[1], p[2]];
  }, col, { gap });
  if (!o.open) S.skin(nz, o.deckGap ? 14 : 4, (u, v) => {
    const t = u * 2 - 1,
      p = pt(t, 0.985, 1),
      d = o.well ?? 0.25;
    return [p[0] * (v * 2 - 1) * 0.985, p[1] - d, p[2]];
  }, o.deck || [0.3, 0.31, 0.3], { flip: true, gap: o.deckGap });
  return { pt, deck, half };
}
const windows = (S, w, z0, z1, y, x, h = 0.55, n = 5, c = GLASS) => {
  S.gloss = 1.6;
  for (let k = 0; k < n; k++) for (const s of [-1, 1]) S.box(0.05, h, ((z1 - z0) / n) * 0.72, c, s * x, y, lerp(z0, z1, (k + 0.5) / n));
  S.gloss = 0.4;
};
const front = (S, w, y, z, h = 0.6, n = 5, c = GLASS) => {
  S.gloss = 1.6;
  for (let k = 0; k < n; k++) S.box((w / n) * 0.8, h, 0.05, c, lerp(-w / 2, w / 2, (k + 0.5) / n), y, z);
  S.gloss = 0.4;
};
const mast = (S, x, y, z, h, r = 0.09, c = WHITE) => S.pipe([[x, y, z, r], [x, y + h * 0.6, z, r * 0.8], [x, y + h, z, r * 0.45]], c, 7);
const lamp = (S, x, y, z, r, c = [1, 0.95, 0.85], g = 2.2) => {
  S.glow = g;
  S.ball(r, r, r, c, x, y, z, 8);
  S.glow = 0;
};

const MAKE = {
  // a 22 m stern trawler, working, with its net out behind
  trawler() {
    const S = new Shape(),
      top = [0.05, 0.13, 0.26];
    hull(S, { L: 22, B: 6.6, D: 2.7, F: 1.9, sheer: 0.55, bow: 0.42, rake: 0.09, top, below: [0.28, 0.07, 0.05], boot: [0.55, 0.55, 0.52], stripe: 0.2, well: 0.7, deck: [0.24, 0.2, 0.15] });
    S.box(4.1, 2.3, 5.2, WHITE, 0, 2.55, 2.3).box(3.7, 2.1, 3.3, WHITE, 0, 4.7, 2.6).box(4.1, 0.14, 3.9, [0.5, 0.5, 0.48], 0, 5.85, 2.7);
    front(S, 3.5, 5.1, 4.28, 0.8, 4);
    windows(S, 0, 1.1, 4.1, 5.1, 1.87, 0.75, 3);
    windows(S, 0, 0.2, 4.4, 2.9, 2.07, 0.45, 3);
    mast(S, 0, 5.9, 2, 4.6);
    S.box(1.9, 0.12, 0.26, WHITE, 0, 7.6, 2);
    S.pipe([[1.2, 3.6, -0.1, 0.24], [1.2, 6.2, -0.3, 0.24]], [0.12, 0.12, 0.13], 9);
    // stern gantry, winch, trawl doors, warps
    for (const s of [-1, 1]) {
      S.pipe([[s * 2.3, 1.1, -9.3, 0.16], [s * 2.2, 5.1, -9.6, 0.15]], [0.62, 0.42, 0.06], 8);
      S.box(0.16, 1.3, 1.9, [0.3, 0.14, 0.07], s * 2.75, 2.1, -9.2);
      S.pipe([[s * 1.8, 4.9, -9.7, 0.03], [s * 3, -3, -24, 0.03], [s * 5, -11, -42, 0.03]], STEEL, 4);
      S.pipe([[s * 2.6, 2.4, 8, 0.05], [s * 5.2, 7.5, 5, 0.05]], STEEL, 5);
    }
    S.pipe([[-2.3, 5.1, -9.6, 0.16], [2.3, 5.1, -9.6, 0.16]], [0.62, 0.42, 0.06], 8);
    S.pipe([[-1.3, 1.9, -3.4, 0.62], [1.3, 1.9, -3.4, 0.62]], [0.28, 0.3, 0.3], 12);
    for (const [x, z, c] of [[-1.5, -5.4, [0.06, 0.24, 0.4]], [-0.6, -5.5, [0.5, 0.2, 0.05]], [1.4, -6.4, [0.06, 0.24, 0.4]]]) S.box(0.75, 0.42, 1, c, x, 1.5, z);
    S.rail([[-2.9, 2.4, 6], [-1.4, 2.9, 9.6], [0, 3.1, 11], [1.4, 2.9, 9.6], [2.9, 2.4, 6]], 0.9);
    S.person(-1.1, 1.25, -4.4, [0.65, 0.3, 0.03], [0.6, 0.28, 0.03], [0.1, 0.12, 0.2], 1.6, 0.8).person(1.7, 1.25, -7.4, [0.12, 0.2, 0.12], [0.55, 0.26, 0.03], [0.5, 0.1, 0.06], -2.6, 0.5);
    // the net: a long funnel with a full end
    S.gloss = 0.05;
    S.skin(26, 14, (u, v) => {
      const a = v * TAU,
        r = u < 0.75 ? lerp(5, 1.15, u / 0.75) : 1.15 + 0.5 * Math.sin(((u - 0.75) / 0.25) * Math.PI);
      return [Math.cos(a) * r * 1.25, -12 - u * 2 + Math.sin(a) * r * 0.7, -42 - u * 26];
    }, [0.06, 0.2, 0.14], { gap: (u, v) => u < 0.95 && (Math.floor(u * 26) + Math.floor(v * 14)) % 2 === 0 });
    S.screw(0, -1.7, -9.4, 0.85, 4);
    S.box(0.14, 1.7, 1, top, 0, -1.2, -10.5);
    return S.done({ L: 22, B: 6.6, D: 2.7, prop: [0, -1.7], rust: 0.62 });
  },
  // a 48 m research ship
  research() {
    const S = new Shape(),
      top = [0.02, 0.11, 0.25];
    hull(S, { L: 48, B: 11, D: 4, F: 3.6, sheer: 0.3, bow: 0.36, rake: 0.06, box: 3, top, below: [0.33, 0.06, 0.05], boot: WHITE, stripe: 0.35, well: 0.9, deck: [0.13, 0.27, 0.2], nz: 52 });
    S.box(9, 2.7, 17, WHITE, 0, 4.2, 5).box(8, 2.6, 12, WHITE, 0, 6.8, 6.6).box(8.8, 2.5, 5, WHITE, 0, 9.3, 9.4).box(9.4, 0.16, 6, [0.55, 0.56, 0.55], 0, 10.6, 9.2);
    front(S, 8.4, 9.7, 11.92, 1, 9);
    windows(S, 0, 7.4, 11.6, 9.7, 4.42, 0.95, 4);
    windows(S, 0, 1.4, 12, 7, 4.02, 0.55, 8);
    windows(S, 0, -2.6, 12.8, 4.5, 4.52, 0.5, 10);
    mast(S, 0, 10.6, 8, 8.5, 0.2);
    S.box(3.2, 0.2, 0.4, WHITE, 0, 14.5, 8).box(2.2, 0.18, 0.3, WHITE, 0, 16.5, 8.3);
    S.ball(0.95, 1, 0.95, [0.82, 0.83, 0.82], 2.4, 11.8, 7.4, 14).ball(0.65, 0.7, 0.65, [0.82, 0.83, 0.82], -2.6, 11.4, 7.6, 12);
    S.pipe([[2.6, 8, -0.4, 0.7], [2.6, 11.4, -0.8, 0.65]], [0.03, 0.12, 0.27], 12);
    for (const s of [-1, 1]) S.pipe([[s * 3.4, 2.8, -21.4, 0.28], [s * 3.2, 9, -23.4, 0.26]], [0.7, 0.45, 0.05], 9);
    S.pipe([[-3.3, 9, -23.4, 0.3], [3.3, 9, -23.4, 0.3]], [0.7, 0.45, 0.05], 9);
    S.pipe([[3.6, 2.8, -8, 0.35], [3.6, 6.4, -8, 0.32]], [0.7, 0.45, 0.05], 10).pipe([[3.6, 6.4, -8, 0.24], [0.6, 8.6, -15, 0.16]], [0.7, 0.45, 0.05], 8);
    S.pipe([[-1.6, 3.9, -10.5, 1], [1.6, 3.9, -10.5, 1]], STEEL, 14);
    S.box(2.4, 1.9, 5.4, [0.6, 0.62, 0.6], -3.1, 3.7, -14.8).box(2.2, 1.3, 2, [0.7, 0.42, 0.04], 1.6, 3.4, -16.6);
    S.pipe([[4.7, 5.4, -2, 0.5], [4.7, 5.4, 2.8, 0.5]], [0.72, 0.24, 0.04], 10).pipe([[-4.7, 5.4, -2, 0.5], [-4.7, 5.4, 2.8, 0.5]], [0.72, 0.24, 0.04], 10);
    S.rail([[-5.2, 2.9, -5], [-5.2, 2.9, -20], [-4.4, 2.9, -23]], 1.1).rail([[5.2, 2.9, -5], [5.2, 2.9, -20], [4.4, 2.9, -23]], 1.1).rail([[-3.9, 3.9, 16], [-1.6, 4.4, 22.5], [0, 4.6, 24.6], [1.6, 4.4, 22.5], [3.9, 3.9, 16]], 1.1);
    S.person(-1.4, 2.75, -18.6, [0.68, 0.26, 0.03], DARK, [0.8, 0.75, 0.1], 2.8, 0.7).person(0.6, 2.75, -19.6, [0.05, 0.16, 0.34], DARK, [0.8, 0.8, 0.8], 3.4, 0.4).person(4.5, 2.75, -11, [0.68, 0.26, 0.03], DARK, [0.8, 0.75, 0.1], 1.4, 0.2);
    for (const s of [-1, 1]) S.screw(s * 2.6, -2.7, -20.4, 1.25, 4);
    S.box(0.2, 2.4, 1.6, top, 0, -1.7, -22);
    return S.done({ L: 48, B: 11, D: 4, prop: [2.6, -2.7], twin: 1, rust: 0.2 });
  },
  // a 12 m cruising yacht under full sail
  yacht() {
    const S = new Shape();
    hull(S, { L: 12.5, B: 3.8, D: 0.62, F: 1.15, sheer: 0.16, bow: 0.62, run: 0.5, rake: 0.05, box: 1.9, stern: 0.72, top: [0.82, 0.83, 0.81], below: [0.03, 0.09, 0.2], boot: [0.03, 0.09, 0.2], stripe: 0.1, well: 0.03, deck: [0.62, 0.52, 0.38], flare: 0.15 });
    S.gloss = 0.9;
    S.skin(10, 10, (u, v) => { const z = lerp(3.2, -1.8, u), w = 1.15 * Math.sin((0.12 + u * 0.75) * Math.PI) ** 0.5; return [(v * 2 - 1) * w, 1.15 + 0.62 * Math.sin((0.06 + u * 0.8) * Math.PI) ** 0.6 * (1 - (v * 2 - 1) ** 4), z]; }, (u, v, p) => (p[1] > 1.4 && p[1] < 1.62 && Math.abs(p[0]) > 0.6 ? GLASS : [0.82, 0.83, 0.81]), { flip: true });
    // fin keel with a lead bulb, and the rudder
    S.skin(10, 8, (u, v) => { const c = lerp(2, 1.4, v), x = u < 0.5 ? u * 2 : 2 - u * 2, t = 0.13 * Math.sin(x * Math.PI) ** 0.8; return [(u < 0.5 ? 1 : -1) * t, -0.45 - v * 1.55, 0.9 - x * c]; }, [0.03, 0.09, 0.2]);
    S.spindle([[-1.1, 0.01], [-0.9, 0.12], [-0.3, 0.24], [0.5, 0.25], [1, 0.14], [1.2, 0.01]].map(r => r), [0.05, 0.08, 0.13], 12);
    for (let k = S.p.length - 3 * 6 * 13; k < S.p.length; k += 3) { S.p[k + 1] -= 2.1; S.p[k + 2] += 0.1; }
    S.skin(8, 5, (u, v) => { const x = u < 0.5 ? u * 2 : 2 - u * 2; return [(u < 0.5 ? 1 : -1) * 0.05 * Math.sin(x * Math.PI), -0.2 - v * 1.45, -4.7 - x * 0.55]; }, [0.03, 0.09, 0.2]);
    S.pipe([[0, 1.2, 1.5, 0.1], [0, 9, 1.45, 0.085], [0, 16.6, 1.3, 0.05]], [0.7, 0.71, 0.72], 8).pipe([[0, 2.2, 1.4, 0.075], [0.75, 2.35, -4.1, 0.06]], [0.7, 0.71, 0.72], 8);
    for (const s of [-1, 1]) S.pipe([[0, 16.2, 1.3, 0.012], [s * 0.95, 9, 1.4, 0.012], [s * 1.75, 1.3, 0.9, 0.012]], STEEL, 4).pipe([[0, 9, 1.45, 0.03], [s * 0.95, 9, 1.4, 0.02]], STEEL, 5);
    S.pipe([[0, 16.4, 1.3, 0.012], [0, 1.4, -6, 0.012]], STEEL, 4);
    S.gloss = 0.12;
    const sail = [0.8, 0.79, 0.74];
    S.cloth([0, 2.4, 1.3], [0.72, 2.5, -3.9], [0.05, 16, 1.05], [0, 16.1, 1.28], 0.75, [1, 0, 0], sail, 9).cloth([0, 1.6, 6.2], [1.35, 1.9, 0.6], [0.04, 15, 1.45], [0, 15.1, 1.52], 0.85, [1, 0, 0], sail, 9);
    S.gloss = 0.4;
    S.pipe([[-0.55, 1.3, -3.9, 0.03], [-0.55, 1.9, -3.9, 0.03]], STEEL, 5);
    S.rail([[-1.5, 1.15, -5.6], [-1.75, 1.15, -1], [-1.2, 1.2, 3.4], [0, 1.3, 6.2], [1.2, 1.2, 3.4], [1.75, 1.15, -1], [1.5, 1.15, -5.6]], 0.6, STEEL, 0.012);
    S.person(-0.6, 0.62, -4.5, [0.55, 0.06, 0.05], [0.12, 0.14, 0.2], WHITE, 0.1, 0.9).person(0.8, 0.62, -2.9, [0.08, 0.25, 0.4], [0.5, 0.48, 0.42], null, 1.2, 0.1);
    return S.done({ L: 12.5, B: 3.8, D: 2.3, rust: 0 });
  },
  // the divers' inflatable
  dinghy() {
    const S = new Shape(),
      g = [0.2, 0.21, 0.22];
    hull(S, { L: 6.4, B: 1.9, D: 0.32, F: 0.34, box: 1.3, bow: 0.5, rake: 0.08, stern: 0.95, run: 0.2, top: WHITE, below: WHITE, boot: WHITE, stripe: 0, well: 0.12, deck: [0.3, 0.31, 0.32], nz: 22, ny: 8 });
    for (const s of [-1, 1]) S.pipe([[s * 1.02, 0.36, -3.5, 0.12], [s * 1.02, 0.36, -3.2, 0.26], [s * 1.04, 0.36, 0, 0.27], [s * 0.95, 0.4, 1.9, 0.27], [s * 0.55, 0.5, 3, 0.26], [0, 0.58, 3.45, 0.25]], g, 12);
    S.box(0.6, 0.95, 0.5, WHITE, 0, 0.75, -0.6);
    S.gloss = 1.6;
    S.box(0.6, 0.35, 0.04, GLASS, 0, 1.36, -0.34);
    S.gloss = 0.5;
    S.box(0.5, 0.65, 0.62, [0.05, 0.05, 0.06], 0, 0.95, -3.45).pipe([[0, 0.7, -3.5, 0.13], [0, -0.55, -3.55, 0.08]], [0.05, 0.05, 0.06], 8).screw(0, -0.55, -3.75, 0.18, 3, STEEL);
    for (let k = 0; k < 5; k++) S.pipe([[(k % 2 ? 0.45 : -0.45), 0.3, 0.3 + k * 0.32, 0.09], [(k % 2 ? 0.45 : -0.45), 0.9, 0.3 + k * 0.32, 0.09], [(k % 2 ? 0.45 : -0.45), 0.98, 0.3 + k * 0.32, 0.03]], k % 3 ? [0.7, 0.6, 0.05] : [0.6, 0.62, 0.62], 9);
    // the dive flag: white with a blue swallow tail, meaning divers down
    S.pipe([[0.55, 0.4, -2.8, 0.02], [0.55, 2.9, -2.8, 0.015]], STEEL, 5);
    S.part = 4;
    S.gloss = 0.1;
    S.skin(8, 4, (u, v) => [0.55, 2.35 + v * 0.5, -2.8 - u * 0.75], u => (u < 0.45 ? WHITE : [0.02, 0.1, 0.42]));
    S.part = 0;
    S.person(0, 0.24, -1.4, [0.72, 0.28, 0.03], [0.1, 0.12, 0.16], [0.75, 0.74, 0.7], 0, 0.8);
    // anchor line
    S.pipe([[0, 0.5, 3.5, 0.012], [0.4, -4, 5, 0.012], [1.2, -14, 8, 0.012]], ROPE, 4);
    return S.done({ L: 6.6, B: 2.6, D: 0.4, prop: [0, -0.55], rust: 0 });
  },
  // a 172 m container ship
  cargo() {
    const S = new Shape(),
      top = [0.13, 0.035, 0.035],
      R = rng(4);
    hull(S, { L: 172, B: 27, D: 9.5, F: 9, sheer: 0.14, bow: 0.24, run: 0.34, rake: 0.035, box: 5, stern: 0.94, top, below: [0.27, 0.055, 0.045], boot: [0.27, 0.055, 0.045], stripe: 1.1, well: 0.5, deck: [0.22, 0.1, 0.07], nz: 60, ny: 18 });
    S.ball(2.6, 3, 8, [0.27, 0.055, 0.045], 0, -6.2, 82, 16); // bulbous bow
    const C = [[0.36, 0.07, 0.05], [0.05, 0.15, 0.32], [0.12, 0.28, 0.17], [0.52, 0.5, 0.45], [0.5, 0.22, 0.04], [0.09, 0.1, 0.12], [0.32, 0.3, 0.09], [0.24, 0.3, 0.34]];
    for (let b = 0; b < 17; b++) {
      const z = 70 - b * 6.9 - (b > 12 ? 17 : 0),
        w = b < 2 ? 6 : 10,
        hi = Math.floor(3 + R() * 3.4);
      if (z < -80) continue;
      for (let x = 0; x < w; x++) for (let y = 0; y < Math.max(2, hi - (R() < 0.3 ? 1 : 0)); y++) S.box(2.4, 2.55, 6.1, C[Math.floor(R() * 8)].map((v, i, a) => lerp(v, (a[0] + a[1] + a[2]) / 3, 0.35) * (0.6 + R() * 0.4)), (x - (w - 1) / 2) * 2.52, 9.9 + y * 2.6, z);
    }
    S.box(22, 24, 11, WHITE, 0, 20.6, -26.5).box(28, 3.2, 8, WHITE, 0, 33.6, -25.8);
    front(S, 27, 34, -21.76, 1.3, 16);
    for (let k = 0; k < 6; k++) front(S, 20, 13 + k * 3.2, -20.97, 0.9, 9);
    S.box(5, 9, 6, top, 3, 36, -36).box(3, 5, 3, [0.05, 0.05, 0.05], 3, 42, -36);
    mast(S, 0, 35, -26, 12, 0.5);
    mast(S, 0, 10.5, 79, 11, 0.4);
    S.screw(0, -5.8, -79.5, 3.6, 5);
    S.box(0.7, 8, 4.6, [0.27, 0.055, 0.045], 0, -4.8, -84.5);
    return S.done({ L: 172, B: 27, D: 9.5, prop: [0, -5.8], rust: 0.5 });
  },
  // a two-masted brig flying the black flag; `sunk` is the same ship after three hundred years on the bottom
  brig(sunk) {
    const S = new Shape(),
      R = rng(9),
      plank = p => { const k = Math.floor((p[1] + 9) / 0.3); return [0.15, 0.09, 0.05].map(v => v * (0.72 + 0.55 * ((Math.sin(k * 12.99) * 43758.5) % 1 + 1) % 1)); },
      hole = (u, v) => sunk && (Math.hypot((u - 0.42) * 3.4, v - 0.62) < 0.34 + 0.06 * Math.sin(v * 40) || (v > 0.74 && Math.sin(u * 60) + Math.sin(u * 23) > 0.5 - u) || (v > 0.4 && Math.abs(u - 0.79) < 0.05 + 0.05 * Math.abs(Math.sin(Math.floor(v * 24) * 5.3))));
    S.gloss = 0.12;
    const h = hull(S, { L: 28, B: 7.8, D: 3.1, F: 2.5, sheer: 0.55, bow: 0.44, run: 0.42, rake: 0.07, box: 2.1, stern: 0.7, planks: plank, below: sunk ? [0.13, 0.12, 0.08] : [0.27, 0.23, 0.15], boot: DARK, stripe: 0.15, well: 0.75, deck: [0.27, 0.19, 0.115], gap: sunk ? hole : null, nz: sunk ? 90 : 44, ny: sunk ? 24 : 16, deckGap: sunk ? (u, v) => { const a = Math.sin(Math.floor(v * 14) * 78.2 + Math.floor(u * 6 + Math.floor(v * 14) * 0.37) * 37.7) * 43758.5; return a - Math.floor(a) < 0.62; } : null });
    // ribs show through where the planks have gone
    if (sunk) for (let k = 0; k < 15; k++) { const t = -0.8 + k * 0.115; for (const s of [-1, 1]) S.pipe(Array.from({ length: 7 }, (_, j) => { const p = h.pt(t, 0.05 + j * 0.155, s); return [p[0] * 0.95, p[1], p[2], 0.12]; }), [0.1, 0.075, 0.05], 5); }
    // wales, stern cabin and its windows
    if (!sunk) {
      for (const v of [0.66, 0.8]) for (const s of [-1, 1]) S.pipe(Array.from({ length: 22 }, (_, j) => { const p = h.pt(-0.98 + j * 0.0925, v, s); return [p[0] * 1.01, p[1], p[2], 0.09]; }), v > 0.7 ? [0.42, 0.29, 0.07] : [0.06, 0.04, 0.03], 5);
      front(S, 3.4, 2, -15.4, 0.7, 5, [0.16, 0.13, 0.05]);
    }
    S.box(4.6, 1.5, 3.6, WOOD, 0, 3, -11.8).box(5, 0.12, 4, [0.29, 0.2, 0.12], 0, 3.8, -11.8);
    for (let k = 0; k < 5; k++) for (const s of [-1, 1]) {
      if (sunk && R() < 0.45) continue;
      const p = h.pt(-0.5 + k * 0.22, 0.86, s);
      S.gloss = 0.7;
      S.pipe([[p[0] * 0.72, p[1] - 0.12, p[2], 0.17], [p[0] * 0.95, p[1] - 0.06, p[2], 0.13], [p[0] * 1.1, p[1] - 0.02, p[2], 0.11], [p[0] * 1.12, p[1] - 0.02, p[2], 0.14]], [0.035, 0.035, 0.038], 9);
      S.gloss = 0.12;
      S.box(0.5, 0.3, 0.9, WOOD, p[0] * 0.75, p[1] - 0.42, p[2]);
    }
    const masts = [[4.8, 19], [-3.6, 20.5]];
    if (sunk) {
      S.pipe([[0, 1.2, 4.8, 0.3], [0.6, 5, 4.4, 0.24], [0.9, 6.2, 4.2, 0.12]], [0.13, 0.09, 0.06], 8).pipe([[0.4, 1.5, -3.6, 0.28], [6.5, -0.4, -2, 0.24], [12.5, -2.5, 0.5, 0.14]], [0.13, 0.09, 0.06], 8);
      for (const [x, z, a] of [[6.4, 5.4, 0.4], [7.6, -6, 2.2], [-6.4, 2, 1.1]]) { S.gloss = 0.4; S.pipe([[x, -2.2, z, 0.2], [x + Math.cos(a) * 1.9, -2.3, z + Math.sin(a) * 1.9, 0.13]], [0.13, 0.16, 0.12], 9); }
      // the chest, half open, with its gold still bright
      S.at(4.9, -2.3, 1.2, 0.1, 0.6, 0.12);
      S.gloss = 0.3;
      S.box(1.1, 0.5, 0.7, [0.16, 0.1, 0.055], 0, 0.1, 0).box(1.14, 0.09, 0.74, [0.3, 0.24, 0.1], 0, 0.3, 0);
      S.gloss = 3;
      for (let k = 0; k < 90; k++) S.ball(0.045, 0.014, 0.045, [0.85, 0.56, 0.1], (R() - 0.5) * 0.95 + (k > 60 ? R() * 1.4 : 0), k > 60 ? -0.12 : 0.36 + R() * 0.09, (R() - 0.5) * 0.55 + (k > 60 ? R() * 0.9 : 0), 6);
      S.gloss = 0.3;
      S.skin(4, 8, (u, v) => [(u - 0.5) * 1.1, 0.36 + Math.sin(v * Math.PI) * 0.26 * 1 + v * 0.42, -0.35 - Math.cos(v * Math.PI) * 0.1 - v * 0.2], [0.16, 0.1, 0.055]);
      S.at();
    } else {
      S.pipe([[0, 3, 13, 0.22], [0, 5.6, 20.5, 0.12]], WOOD, 8);
      const old = [0.6, 0.55, 0.43];
      for (const [z, H] of masts) {
        S.pipe([[0, 0, z, 0.27], [0, H * 0.55, z - 0.3, 0.22], [0, H, z - 0.7, 0.1]], WOOD, 9);
        [[0.26, 0.5, 5.6, 5.1], [0.53, 0.75, 4.7, 4], [0.77, 0.93, 3.4, 2.7]].forEach(([a, b, w0, w1], k) => {
          const y0 = H * a + 1.4, y1 = H * b + 1.4, zz = z - 0.3;
          S.pipe([[-w1 - 0.4, y1, zz + 0.3, 0.06], [0, y1 + 0.05, zz + 0.32, 0.12], [w1 + 0.4, y1, zz + 0.3, 0.06]], WOOD, 6);
          S.cloth([-w0, y0, zz + 0.5], [w0, y0, zz + 0.5], [w1, y1, zz + 0.32], [-w1, y1, zz + 0.32], 1.5 - k * 0.3, [0, 0, 1], (u, v) => old.map(c => c * (0.82 + 0.2 * Math.sin(u * 9 + k) * Math.sin(v * 7) + (Math.abs(u - 0.7) < 0.07 && Math.abs(v - 0.3) < 0.09 ? -0.3 : 0))), 12);
        });
        for (const s of [-1, 1]) for (const o of [-1.3, 0, 1.3]) S.pipe([[s * 3.6, 2.3, z - 1 + o, 0.03], [0, H * 0.62, z - 0.4, 0.03]], ROPE.map(v => v * 0.5), 4);
        S.pipe([[0, 4.6, 19, 0.03], [0, H * 0.95, z - 0.6, 0.03]], ROPE.map(v => v * 0.5), 4);
      }
      S.cloth([0, 5.2, 19.4], [0, 3.6, 7.4], [0, 13, 5.2], [0, 14, 5.4], 0.9, [1, 0, 0], old, 8);
      S.pipe([[0, 4.6, -4, 0.13], [0, 5, -13.5, 0.08]], WOOD, 7);
      // the flag: a skull over crossed bones, drawn on both sides
      S.part = 4;
      const fz = -4.6, fy = 20.4;
      S.skin(14, 8, (u, v) => [0, fy + v * 1.7, fz - u * 2.8], (u, v) => {
        const x = (u - 0.48) * 2.8, y = (v - 0.58) * 1.7,
          skull = Math.hypot(x / 0.4, y / 0.38) < 1 && Math.hypot(Math.abs(x) - 0.15, y + 0.02) > 0.1,
          b = Math.min(Math.abs(y + 0.5 - x * 0.42), Math.abs(y + 0.5 + x * 0.42)) < 0.09 && Math.abs(x) < 0.68;
        return skull || b ? [0.75, 0.73, 0.66] : [0.012, 0.012, 0.014];
      });
      S.part = 0;
      S.person(0.4, 3.85, -12.4, [0.3, 0.03, 0.03], DARK, [0.03, 0.03, 0.03], 0.2, 0.9).person(-2.1, 2, 0.6, [0.55, 0.5, 0.4], [0.12, 0.1, 0.16], [0.45, 0.05, 0.04], -1.4, 0.4).person(2, 2, 7.6, [0.1, 0.16, 0.26], [0.3, 0.24, 0.16], [0.4, 0.3, 0.05], 1.3, 0.6).person(1.4, 2, -6.6, [0.22, 0.24, 0.14], [0.2, 0.15, 0.1], [0.4, 0.04, 0.04], 2.4, 0.2).person(0, 9.9, 4.6, [0.5, 0.46, 0.38], [0.14, 0.1, 0.1], [0.5, 0.05, 0.04], 0, 0.7);
    }
    return S.done({ L: 28, B: 7.8, D: 3.1, rust: 0, weed: sunk ? 1 : 0.15 });
  },
  // a 73 m patrol submarine
  submarine() {
    const S = new Shape(),
      k = [0.032, 0.035, 0.038];
    S.gloss = 0.5;
    const R = 4.6,
      rows = [];
    for (let j = 0; j <= 44; j++) {
      const t = j / 44,
        z = lerp(-36.5, 36.5, t),
        r = z > 27 ? R * Math.sqrt(Math.max(1 - ((z - 27) / 9.6) ** 2, 0)) : z < -12 ? R * (1 - ((-12 - z) / 25) ** 1.75) : R;
      rows.push([z, Math.max(r, 0.02)]);
    }
    S.spindle(rows, (u, v, p) => (p[1] < -1.4 ? [0.05, 0.028, 0.026] : k), 32);
    // sail, with its planes and masts
    S.skin(24, 6, (u, v) => { const a = u * TAU, x = Math.cos(a), w = 0.95 * (1 - v * 0.12); return [Math.sin(a) * w * (x > 0 ? 1 - x * 0.12 : 1 - x * x * 0.55), 4 + v * 5.2, 12 + x * (x > 0 ? 3.6 : 5.4)]; }, k);
    S.skin(24, 2, (u, v) => { const a = u * TAU, x = Math.cos(a), w = 0.84 * (1 - v); return [Math.sin(a) * w, 9.2 + v * 0.12, 12 + x * (1 - v) * (x > 0 ? 3.6 : 5.4)]; }, k);
    const plane = (x0, x1, y, z, c0, c1, th, up = false) => { for (const s of [-1, 1]) S.skin(12, 4, (u, v) => { const q = u < 0.5 ? u * 2 : 2 - u * 2, t = th * Math.sin(q * Math.PI) ** 0.7 * (1 - v * 0.4) * (u < 0.5 ? 1 : -1), c = lerp(c0, c1, v), a = s * lerp(x0, x1, v), b = z - q * c - v * (c0 - c1) * 0.7; return up ? [t, a, b] : [a, y + t, b]; }, k); };
    plane(0.8, 4.2, 6.6, 13.6, 2.4, 1.7, 0.2);
    plane(0.5, 5, 0, -28.2, 4, 2.6, 0.24);
    plane(0.5, 4.9, 0, -28.2, 4, 2.6, 0.24, true);
    S.pipe([[0, 9, 13.4, 0.14], [0, 11.4, 13.4, 0.12]], STEEL, 8).pipe([[0, 9, 12.2, 0.2], [0, 10.7, 12.2, 0.2]], k, 8);
    for (const z of [22, 4, -8]) S.pipe([[0, 4.5, z, 0.45], [0, 4.68, z, 0.44]], [0.045, 0.048, 0.05], 14);
    for (let j = 0; j < 8; j++) for (const s of [-1, 1]) S.box(0.03, 0.22, 0.5, [0.5, 0.5, 0.48], s * 4.52, -1 + j * 0.0, 30 - j * 0.0);
    S.screw(0, 0, -36.9, 2.3, 7, [0.3, 0.24, 0.12]);
    return S.done({ L: 73, B: 9.2, D: 4.6, under: 1, prop: [0, 0], rust: 0.1 });
  },
  // a three-person research submersible with an acrylic cabin
  submersible() {
    const S = new Shape(),
      y = [0.62, 0.47, 0.14];
    S.gloss = 1;
    for (const s of [-1, 1]) S.pipe([[s * 1.35, 0.95, -2.7, 0.1], [s * 1.35, 0.95, -2.4, 0.42], [s * 1.35, 0.95, 0.9, 0.46], [s * 1.3, 0.95, 1.5, 0.3], [s * 1.25, 0.95, 1.75, 0.06]], y, 14).pipe([[s * 1.15, -1.3, -2.2, 0.13], [s * 1.15, -1.35, 1.6, 0.13], [s * 1.1, -1.1, 2, 0.1]], STEEL, 8);
    S.box(2.2, 0.75, 2.6, y, 0, 0.35, -1.7).box(1.9, 0.9, 2.2, [0.55, 0.56, 0.55], 0, -0.55, -1.5);
    for (const s of [-1, 1]) for (const z of [-2, 1]) S.pipe([[s * 1.15, -1.3, z, 0.06], [s * 1.2, 0.7, z, 0.06]], STEEL, 6);
    // the crew, seen through the cabin, lit by their instruments
    S.glow = 0.5;
    S.pipe([[-0.32, -0.6, 0.75, 0.2], [-0.32, -0.05, 0.75, 0.2]], [0.1, 0.2, 0.36], 9).ball(0.11, 0.14, 0.12, SKIN, -0.32, 0.2, 0.8, 9).pipe([[0.36, -0.6, 0.75, 0.2], [0.36, -0.05, 0.75, 0.2]], [0.5, 0.2, 0.05], 9).ball(0.11, 0.14, 0.12, SKIN, 0.36, 0.2, 0.8, 9);
    S.box(1.1, 0.3, 0.2, [0.1, 0.35, 0.3], 0, -0.45, 1.35);
    S.glow = 0;
    S.pipe([[0, 0.98, 0.7, 0.42], [0, 1.2, 0.7, 0.4]], WHITE, 14);
    for (const s of [-1, 1]) {
      S.pipe([[s * 1.9, 0.5, -1.4, 0.34], [s * 1.9, 0.5, -0.8, 0.34]], [0.05, 0.05, 0.055], 12);
      S.pipe([[s * 0.8, -1, 1.7, 0.07], [s * 0.95, -0.7, 2.5, 0.06], [s * 0.6, -1.1, 3.1, 0.05]], [0.6, 0.6, 0.6], 7);
      for (const x of [0.75, 1.35]) lamp(S, s * x, 1.42, 1.6, 0.07, [1, 0.97, 0.9], 2);
    }
    S.screw(0, 0, -3.2, 0.42, 4, STEEL);
    return S.done({ L: 6, B: 4, D: 1.4, under: 1, prop: [0, 0], rust: 0, bubble: [0, 0.05, 0.75, 1.02] });
  },
  // a scientific diver, kicking; the suit and tank colours tell them apart
  diver(k = 0) {
    const S = new Shape(),
      suit = [[0.025, 0.027, 0.03], [0.03, 0.03, 0.036], [0.022, 0.03, 0.042]][k],
      tone = [[0.62, 0.36, 0.02], [0.05, 0.26, 0.5], [0.55, 0.06, 0.05]][k];
    S.gloss = 0.35;
    S.pipe([[0, 0.02, 0.34, 0.09], [0, 0.03, 0.24, 0.16], [0, 0.02, 0.05, 0.165], [0, 0, -0.16, 0.14], [0, -0.01, -0.34, 0.145], [0, -0.02, -0.44, 0.1]], suit, 12, 0.8);
    S.ball(0.1, 0.12, 0.13, suit, 0, 0.09, 0.47, 12);
    S.gloss = 1.8;
    S.ball(0.082, 0.05, 0.05, GLASS, 0, 0.075, 0.575, 10);
    S.gloss = 0.5;
    S.ball(0.045, 0.035, 0.05, [0.04, 0.04, 0.045], 0, 0, 0.57, 8).pipe([[0.03, 0, 0.58, 0.014], [0.2, 0.05, 0.45, 0.014], [0.12, 0.2, 0.3, 0.014]], [0.03, 0.03, 0.03], 5);
    S.pipe([[0, 0.26, 0.3, 0.03], [0, 0.26, 0.27, 0.085], [0, 0.26, -0.28, 0.088], [0, 0.26, -0.34, 0.04]], k === 1 ? [0.62, 0.63, 0.62] : [0.68, 0.52, 0.04], 12);
    S.pipe([[0, 0.13, 0.26, 0.17], [0, 0.12, 0, 0.175], [0, 0.1, -0.26, 0.15]], tone.map(v => v * 0.6), 12, 0.62);
    for (const s of [-1, 1]) {
      S.part = 8;
      S.pipe(k === 0 ? [[s * 0.17, 0.02, 0.24, 0.06], [s * 0.24, -0.1, 0.42, 0.05], [s * 0.1, -0.08, 0.68, 0.036], [s * 0.08, -0.07, 0.74, 0.03]] : [[s * 0.17, 0.02, 0.24, 0.06], [s * 0.27, -0.1, 0.12, 0.05], [s * 0.2, -0.2, 0.36, 0.036], [s * 0.18, -0.2, 0.43, 0.03]], suit, 8);
      S.part = s < 0 ? 1 : 2;
      S.pipe([[s * 0.09, -0.02, -0.36, 0.09], [s * 0.1, -0.03, -0.6, 0.075], [s * 0.1, -0.03, -0.8, 0.058], [s * 0.1, -0.02, -1.0, 0.055], [s * 0.1, -0.02, -1.18, 0.04]], suit, 9);
      S.skin(6, 3, (u, v) => [s * 0.1 + (v - 0.5) * lerp(0.13, 0.21, u), -0.03 - Math.abs(v - 0.5) * 0.02, -1.12 - u * 0.52], tone);
      S.part = 0;
    }
    if (k === 0) { S.gloss = 1; S.box(0.24, 0.17, 0.16, [0.05, 0.05, 0.055], 0, -0.06, 0.82).pipe([[0, -0.06, 0.88, 0.075], [0, -0.06, 0.96, 0.08]], GLASS, 12); for (const s of [-1, 1]) { S.pipe([[s * 0.12, -0.06, 0.8, 0.015], [s * 0.32, 0.06, 0.86, 0.015]], STEEL, 5); lamp(S, s * 0.33, 0.06, 0.9, 0.032, [1, 0.97, 0.9], 2); } }
    if (k === 1) S.at(0, -0.21, 0.46, 0.6).box(0.24, 0.012, 0.3, [0.78, 0.79, 0.77]).at();
    if (k === 2) { S.pipe([[0.18, -0.2, 0.42, 0.028], [0.18, -0.2, 0.58, 0.036]], [0.05, 0.05, 0.05], 8); lamp(S, 0.18, -0.2, 0.6, 0.032, [1, 0.97, 0.9], 3); }
    return S.done({ L: 2.1, B: 0.5, D: 0.3, under: 1, rust: 0, hip: -0.36 });
  },
  // ---- animals that are not in the menu ----
  turtle() {
    const S = new Shape(),
      shell = (u, v) => { const a = Math.sin(u * 19) * Math.sin(v * 25); return [0.17, 0.115, 0.05].map(c => c * (0.7 + 0.45 * Math.abs(a) + 0.2 * Math.sin(u * 60 + v * 40))); };
    S.gloss = 0.6;
    S.skin(18, 24, (u, v) => { const a = u * Math.PI, b = v * TAU, s = Math.sin(a) ** 0.85, y = Math.sin(b); return [0.4 * s * Math.cos(b) * (1 - 0.16 * Math.cos(a) * -1), (y > 0 ? 0.23 : 0.11) * s * y, 0.52 * -Math.cos(a) * -1 + 0.02]; }, (u, v, p) => (p[1] < -0.02 ? [0.55, 0.5, 0.33] : shell(u, v)));
    S.pipe([[0, 0.02, 0.44, 0.09], [0, 0.03, 0.6, 0.085], [0, 0.04, 0.7, 0.09], [0, 0.03, 0.78, 0.075], [0, 0.0, 0.85, 0.03]], (u, v) => (Math.sin(u * 40) * Math.sin(v * 25) > -0.2 ? [0.2, 0.15, 0.08] : [0.5, 0.45, 0.28]), 12);
    S.gloss = 1.6;
    for (const s of [-1, 1]) S.ball(0.02, 0.02, 0.02, [0.01, 0.01, 0.01], s * 0.078, 0.06, 0.72, 7);
    S.gloss = 0.4;
    for (const s of [-1, 1]) {
      const scale = (u, v) => (Math.sin(u * 34) * Math.sin(v * 16) > 0 ? [0.13, 0.1, 0.055] : [0.4, 0.35, 0.2]);
      S.part = 5;
      S.skin(12, 8, (u, v) => { const x = v < 0.5 ? v * 2 : 2 - v * 2, c = 0.17 * (1 - u * 0.72) * (1 + 0.5 * Math.sin(u * 3)), t = 0.022 * (1 - u * 0.7) * Math.sin(x * Math.PI) * (v < 0.5 ? 1 : -1); return [s * (0.27 + u * 0.68), -0.01 + t, 0.4 - x * c - u * u * 0.42 + 0.08 * Math.sin(u * 2.4)]; }, scale);
      S.part = 0;
      S.skin(8, 8, (u, v) => { const x = v < 0.5 ? v * 2 : 2 - v * 2, c = 0.15 * (1 - u * 0.5), t = 0.02 * Math.sin(x * Math.PI) * (v < 0.5 ? 1 : -1); return [s * (0.2 + u * 0.24), -0.02 + t, -0.36 - x * c - u * 0.16]; }, scale);
    }
    return S.done({ L: 1.15, B: 1.4, D: 0.2, under: 1, rust: 0, hip: 0.25 });
  },
  manta() {
    const S = new Shape();
    S.gloss = 0.7;
    S.part = 6;
    const half = 2.1;
    for (const low of [0, 1]) S.skin(44, 16, (u, v) => {
      const x = (u * 2 - 1), a = Math.abs(x), lead = lerp(0.95, -0.35, a ** 1.5) - 0.1 * Math.exp(-((a / 0.09) ** 2)), trail = lerp(-0.92, -0.62, a ** 0.8) + 0.24 * Math.sin(a * Math.PI) ** 1.2 * 1, z = lerp(lead, a > 0.985 ? lead - 0.02 : trail, v),
        t = 0.27 * (1 - a) ** 1.7 * Math.sin((0.02 + v * 0.96) * Math.PI) ** 0.75;
      return [x * half, low ? -t * 0.75 : t, z];
    }, (u, v) => { const x = Math.abs(u * 2 - 1); if (low) return x > 0.8 || v > 0.9 ? [0.12, 0.12, 0.13] : Math.sin(u * 90) * Math.sin(v * 37) > 0.82 && v > 0.35 ? [0.05, 0.05, 0.055] : [0.7, 0.7, 0.68]; return x > 0.16 && x < 0.44 && v < 0.24 + (0.44 - x) * 0.4 ? [0.55, 0.56, 0.56] : [0.028, 0.03, 0.036]; }, { flip: !low });
    S.part = 0;
    for (const s of [-1, 1]) S.skin(8, 6, (u, v) => { const a = v * TAU; return [s * (0.36 - u * 0.05) + Math.cos(a) * 0.03, -0.02 - u * 0.05 + Math.sin(a) * 0.11 * (1 - u * 0.5), 0.72 + u * 0.46]; }, [0.03, 0.032, 0.038]);
    S.pipe([[0, 0.03, -0.85, 0.05], [0, 0.02, -1.5, 0.02], [0, 0, -2.5, 0.008]], [0.03, 0.03, 0.035], 6);
    return S.done({ L: 2.3, B: 4.2, D: 0.3, under: 1, rust: 0 });
  },
  jelly() {
    const S = new Shape();
    S.part = 7;
    S.gloss = 0.8;
    S.skin(14, 24, (u, v) => { const a = u * 1.75, b = v * TAU, r = 0.17 * Math.sin(a) * (1 + 0.05 * u * Math.cos(b * 8)); return [Math.cos(b) * r, 0.14 * Math.cos(a), Math.sin(b) * r]; }, (u, v) => (Math.cos(v * TAU * 16) > 0.6 && u > 0.3 ? [0.62, 0.36, 0.28] : [0.72, 0.62, 0.58]));
    for (let k = 0; k < 4; k++) S.skin(18, 2, (u, v) => { const a = (k / 4) * TAU + u * 2, r = 0.05 * (1 - u * 0.4) + 0.03 * Math.sin(u * 14 + k); return [Math.cos(a) * r + (v - 0.5) * 0.06 * Math.cos(a + 1.5), 0.03 - u * 0.75, Math.sin(a) * r + (v - 0.5) * 0.06 * Math.sin(a + 1.5)]; }, [0.75, 0.62, 0.55]);
    for (let k = 0; k < 16; k++) { const a = (k / 16) * TAU; S.pipe(Array.from({ length: 9 }, (_, j) => [Math.cos(a) * 0.165 * (1 - j * 0.02), -0.02 - j * 0.14, Math.sin(a) * 0.165 * (1 - j * 0.02), 0.0026]), [0.6, 0.4, 0.36], 3); }
    return S.done({ L: 0.35, B: 0.35, D: 0.6, under: 1, rust: 0, clear: 1 });
  },
  // black smokers: chimneys of metal ore built up by the hot water, with tube worms around their feet
  vent() {
    const S = new Shape(),
      h = i => { const x = Math.sin(i * 127.1) * 43758.5; return x - Math.floor(x); },
      ore = (u, v) => { const k = 0.6 + 0.5 * Math.sin(u * 23 + v * 9) * Math.sin(v * 31); return u > 0.8 ? [0.2 * k, 0.15 * k, 0.05 * k] : Math.sin(u * 9 + v * 14) > 0.75 ? [0.3 * k, 0.16 * k, 0.07 * k] : [0.085 * k, 0.078 * k, 0.07 * k]; },
      tops = [];
    S.gloss = 0.3;
    [[0, 0, 5.2, 0.55], [1.3, 0.6, 3.4, 0.42], [-1.1, 1.0, 2.4, 0.36], [0.4, -1.4, 1.7, 0.3], [-1.6, -0.9, 1.1, 0.26]].forEach(([x, z, H, R], i) => {
      const pts = [];
      for (let j = 0; j <= 9; j++) { const t = j / 9; pts.push([x + Math.sin(t * 5 + i) * 0.12 * H * 0.2, t * H - 0.3, z + Math.cos(t * 4 + i * 2) * 0.1 * H * 0.2, R * (1 - 0.72 * t) * (0.85 + 0.35 * h(i * 10 + j))]); }
      S.pipe(pts, ore, 9);
      tops.push(pts[9].slice(0, 3));
    });
    S.ball(2.6, 0.45, 2.4, [0.07, 0.065, 0.06], 0, 0, 0, 10);
    // giant tube worms: white tubes with a red plume at the top
    for (let i = 0; i < 70; i++) {
      const a = h(i) * TAU, r = 1.5 + h(i + 100) * 1.7, x = Math.cos(a) * r, z = Math.sin(a) * r, H = 0.5 + h(i + 200) * 0.9, lean = (h(i + 300) - 0.5) * 0.3;
      S.gloss = 0.5;
      S.pipe([[x, 0.1, z, 0.022], [x + lean * 0.5, H * 0.6, z, 0.02], [x + lean, H, z + lean * 0.4, 0.018]], [0.75, 0.73, 0.66], 4);
      S.ball(0.024, 0.06, 0.024, [0.55, 0.05, 0.04], x + lean, H + 0.05, z + lean * 0.4, 4);
    }
    return S.done({ L: 6, B: 6, D: 0, under: 1, rust: 0, tops });
  },
  // the giant squid, swimming mantle first with its arms trailing
  squid() {
    const S = new Shape(),
      red = (u, v) => { const k = 0.8 + 0.25 * Math.sin(u * 40) * Math.sin(v * 23); return [0.42 * k, 0.09 * k, 0.075 * k]; };
    S.gloss = 0.7;
    S.pipe([[0, 0, 1.55, 0.02], [0, 0, 1.3, 0.13], [0, 0, 0.8, 0.22], [0, 0, 0.2, 0.25], [0, 0, -0.3, 0.24], [0, 0, -0.55, 0.2], [0, 0, -0.75, 0.15], [0, 0, -1.0, 0.16], [0, 0, -1.15, 0.13]], red, 14);
    // the two fins at the tip of the mantle
    for (const s of [-1, 1]) S.skin(8, 6, (u, v) => { const w = Math.sin(u * Math.PI) ** 0.7 * 0.3, t = 0.02 * Math.sin(v * TAU); return [s * (0.08 + w * (v < 0.5 ? v * 2 : 2 - v * 2)), t, 1.45 - u * 0.75]; }, red);
    S.gloss = 1.8;
    for (const s of [-1, 1]) { S.ball(0.075, 0.075, 0.05, [0.02, 0.02, 0.025], s * 0.135, 0.02, -0.9, 9); S.ball(0.085, 0.085, 0.04, [0.55, 0.5, 0.42], s * 0.125, 0.02, -0.9, 9); }
    S.gloss = 0.7;
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * TAU + 0.39, cx = Math.cos(a), cy = Math.sin(a), L = 1.9 + 0.5 * Math.sin(k * 2.3);
      S.pipe(Array.from({ length: 7 }, (_, j) => { const t = j / 6; return [cx * (0.07 + 0.22 * Math.sin(t * 2.2)), cy * (0.07 + 0.22 * Math.sin(t * 2.2)) - t * t * 0.25, -1.15 - t * L, 0.055 * (1 - t * 0.9)]; }), red, 6);
    }
    S.part = 4;
    for (const s of [-1, 1]) {
      S.pipe(Array.from({ length: 12 }, (_, j) => { const t = j / 11; return [s * (0.05 + 0.25 * t), -0.05 - t * 0.5, -1.15 - t * 6.3, 0.018]; }), red, 5);
      S.pipe([[s * 0.3, -0.55, -7.45, 0.02], [s * 0.31, -0.57, -7.8, 0.06], [s * 0.32, -0.6, -8.3, 0.05], [s * 0.33, -0.62, -8.6, 0.012]], red, 6, 0.5);
    }
    S.part = 0;
    return S.done({ L: 9, B: 1, D: 0.5, under: 1, rust: 0 });
  },
  // the hadal snailfish: a soft pale tadpole of a fish with no scales, the deepest fish there is
  snailfish() {
    const S = new Shape(),
      skin = (u, v, p) => { const k = 0.9 + 0.12 * Math.sin(p[2] * 60); return [0.7 * k, 0.56 * k, 0.56 * k]; };
    S.gloss = 1.1;
    S.part = 9;
    S.pipe(fine([[0, 0, 0.125, 0.012], [0, 0, 0.11, 0.03], [0, 0.002, 0.08, 0.04], [0, 0.002, 0.04, 0.042], [0, 0, 0, 0.034], [0, 0, -0.05, 0.022], [0, 0, -0.1, 0.012], [0, 0, -0.14, 0.004]], 30), skin, 16, 0.85);
    // one long soft fin along the back and one along the belly, meeting at the tail
    for (const s of [-1, 1]) S.skin(16, 2, (u, v) => [0, s * (0.02 + 0.02 * Math.sin(u * Math.PI) ** 0.6) * (v + 0.25) * (1 - u * 0.4), 0.03 - u * 0.18], [0.78, 0.66, 0.66]);
    for (const s of [-1, 1]) {
      S.skin(6, 4, (u, v) => { const a = (v - 0.5) * 1.6; return [s * (0.036 + u * 0.035), -0.012 + Math.sin(a) * u * 0.03, 0.06 - u * 0.03 - Math.cos(a) * u * 0.012]; }, [0.76, 0.64, 0.64]);
      S.ball(0.006, 0.006, 0.004, [0.02, 0.02, 0.03], s * 0.03, 0.016, 0.095, 6);
    }
    S.part = 0;
    return S.done({ L: 0.27, B: 0.1, D: 0.05, under: 1, rust: 0, hip: 0.06 });
  },
  // a big coral head with smaller corals grown over it: the cleaning station
  bommie() {
    const S = new Shape(),
      h = i => { const x = Math.sin(i * 91.7) * 43758.5; return x - Math.floor(x); },
      brain = t => (u, v, p) => { const k = 0.72 + 0.28 * Math.sin(p[0] * 13 + Math.sin(p[2] * 8 + p[1] * 5) * 2.2) * Math.sin(p[1] * 10 + p[2] * 6); return [t[0] * k, t[1] * k, t[2] * k]; },
      lump = (x, y, z, R, H, t) => S.pipe(fine([[x, y - 0.4, z, R * 0.92], [x, y + H * 0.3, z, R], [x, y + H * 0.62, z, R * 0.86], [x, y + H * 0.85, z, R * 0.55], [x, y + H * 0.97, z, R * 0.22], [x, y + H, z, 0.02]], 14), brain(t), 18);
    S.gloss = 0.25;
    lump(0, 0, 0, 2.3, 3.1, [0.4, 0.34, 0.2]);
    lump(1.9, 0, 0.8, 1.2, 1.7, [0.36, 0.3, 0.24]);
    lump(-1.6, 0, -1.3, 1.4, 2.0, [0.3, 0.34, 0.2]);
    lump(-0.6, 0, 2.0, 1.0, 1.2, [0.42, 0.3, 0.26]);
    // table corals on short stalks, and a few branching ones
    for (let i = 0; i < 7; i++) {
      const a = h(i) * TAU, r = 1.5 + h(i + 9) * 1.3, x = Math.cos(a) * r, z = Math.sin(a) * r, y = 0.9 + h(i + 20) * 1.3, w = 0.45 + h(i + 30) * 0.45;
      S.pipe([[x * 0.8, y - 0.5, z * 0.8, 0.09], [x, y, z, 0.07]], [0.3, 0.26, 0.2], 5);
      S.ball(w, 0.05, w, [0.46, 0.38, 0.27], x, y + 0.03, z, 9);
    }
    for (let i = 0; i < 26; i++) {
      const a = h(i + 50) * TAU, r = h(i + 60) * 2.2, x = Math.cos(a) * r, z = Math.sin(a) * r, y = 3.0 - r * r * 0.42, H = 0.18 + h(i + 70) * 0.25, c = i % 3 ? [0.5, 0.32, 0.36] : [0.34, 0.4, 0.5];
      S.pipe([[x, y - 0.1, z, 0.03], [x + (h(i + 80) - 0.5) * 0.2, y + H, z + (h(i + 90) - 0.5) * 0.2, 0.014]], c, 4);
    }
    return S.done({ L: 6, B: 6, D: 0, under: 1, rust: 0 });
  },
  // the walrus: a huge wrinkled seal with tusks and a broad whiskered muzzle
  walrus() {
    const S = new Shape(),
      hide = (u, v, p) => { const k = 0.9 + 0.1 * Math.sin(p[2] * 21 + Math.sin(p[0] * 9) * 2) + 0.05 * Math.sin(p[1] * 37 + p[2] * 5), belly = smooth(0.1, -0.4, p[1]) * 0.12; return [(0.33 + belly) * k, (0.25 + belly) * k, (0.21 + belly) * k]; },
      DARKER = [0.2, 0.15, 0.125];
    S.gloss = 0.6;
    S.part = 9;
    S.pipe(fine([[0, 0.06, 1.5, 0.1], [0, 0.07, 1.42, 0.2], [0, 0.09, 1.28, 0.25], [0, 0.1, 1.1, 0.27], [0, 0.08, 0.9, 0.36], [0, 0.03, 0.6, 0.52], [0, 0, 0.2, 0.6], [0, 0, -0.25, 0.58], [0, 0.02, -0.7, 0.46], [0, 0.04, -1.05, 0.3], [0, 0.06, -1.3, 0.17], [0, 0.06, -1.45, 0.08]], 60), hide, 30, 0.9);
    // the whisker pad, and the whiskers on it
    S.gloss = 0.4;
    for (const s of [-1, 1]) {
      S.ball(0.115, 0.1, 0.1, [0.37, 0.29, 0.25], s * 0.085, 0.01, 1.45, 8);
      for (let i = 0; i < 9; i++) { const a = (i / 9) * 1.5 - 0.2; S.pipe([[s * (0.09 + 0.07 * Math.cos(a)), -0.02 - 0.06 * Math.sin(a), 1.52, 0.006], [s * (0.1 + 0.11 * Math.cos(a)), -0.07 - 0.11 * Math.sin(a), 1.6, 0.003]], [0.75, 0.7, 0.58], 3); }
      // tusks
      S.gloss = 1.6;
      S.pipe(fine([[s * 0.075, -0.05, 1.42, 0.034], [s * 0.085, -0.22, 1.43, 0.031], [s * 0.09, -0.4, 1.4, 0.024], [s * 0.085, -0.54, 1.35, 0.008]], 8), [0.86, 0.82, 0.68], 7);
      S.gloss = 2;
      S.ball(0.02, 0.02, 0.016, [0.02, 0.015, 0.01], s * 0.19, 0.17, 1.25, 6);
      S.gloss = 0.6;
      // short square fore flippers and the hind flippers
      S.pipe(fine([[s * 0.42, -0.25, 0.62, 0.13], [s * 0.6, -0.4, 0.5, 0.12], [s * 0.74, -0.5, 0.36, 0.08], [s * 0.8, -0.54, 0.22, 0.03]], 10), DARKER, 10, 0.3);
      S.pipe(fine([[s * 0.06, 0.05, -1.38, 0.08], [s * 0.13, 0.05, -1.62, 0.14], [s * 0.2, 0.05, -1.86, 0.16], [s * 0.24, 0.05, -2.02, 0.04]], 10), DARKER, 10, 0.26);
    }
    S.part = 0;
    return S.done({ L: 3.1, B: 1.2, D: 0.5, under: 1, rust: 0, hip: 0.1 });
  },
  // the polar bear, swimming: head up, paddling with the big front paws, hind legs trailing
  bear() {
    const S = new Shape(),
      fur = (u, v, p) => { const k = 0.92 + 0.06 * Math.sin(p[2] * 40 + p[0] * 23) + 0.04 * Math.sin(p[1] * 50); return [0.66 * k, 0.64 * k, 0.53 * k]; },
      BLACK = [0.02, 0.02, 0.02];
    S.gloss = 0.25;
    S.pipe(fine([[0, 0.5, 1.5, 0.05], [0, 0.5, 1.42, 0.085], [0, 0.52, 1.3, 0.11], [0, 0.54, 1.16, 0.17], [0, 0.5, 1.0, 0.2], [0, 0.36, 0.78, 0.24], [0, 0.16, 0.5, 0.36], [0, 0.04, 0.15, 0.44], [0, 0, -0.3, 0.47], [0, 0, -0.7, 0.45], [0, -0.03, -0.98, 0.3], [0, -0.06, -1.08, 0.1]], 48), fur, 26, 0.95);
    S.gloss = 1.4;
    S.ball(0.04, 0.032, 0.03, BLACK, 0, 0.5, 1.53, 6);
    for (const s of [-1, 1]) {
      S.ball(0.016, 0.016, 0.012, BLACK, s * 0.1, 0.6, 1.24, 5);
      S.gloss = 0.25;
      S.ball(0.045, 0.05, 0.025, [0.7, 0.68, 0.58], s * 0.14, 0.68, 1.06, 6);
      // front legs do the paddling, one after the other
      S.part = s < 0 ? 10 : 11;
      S.pipe(fine([[s * 0.3, 0.0, 0.45, 0.19], [s * 0.36, -0.3, 0.5, 0.15], [s * 0.38, -0.62, 0.52, 0.11], [s * 0.38, -0.84, 0.58, 0.14], [s * 0.38, -0.92, 0.68, 0.05]], 10), fur, 10);
      S.part = 0;
      // hind legs trail behind and steer
      S.pipe(fine([[s * 0.26, -0.05, -0.75, 0.2], [s * 0.36, -0.2, -1.05, 0.15], [s * 0.45, -0.3, -1.36, 0.1], [s * 0.5, -0.34, -1.58, 0.12], [s * 0.52, -0.35, -1.72, 0.04]], 10), fur, 10);
    }
    return S.done({ L: 2.5, B: 0.95, D: 0.6, under: 1, rust: 0, hip: 0.1 });
  },
  // the California sea lion: slim, long in the neck, ear flaps, and long front flippers it flies with
  sealion() {
    const S = new Shape(),
      coat = (u, v, p) => { const k = 0.9 + 0.1 * Math.sin(p[2] * 30 + p[0] * 17), pale = smooth(0, -0.2, p[1]) * 0.05; return [(0.14 + pale) * k, (0.1 + pale) * k, (0.075 + pale) * k]; },
      FLIP = [0.06, 0.05, 0.045];
    S.gloss = 1.2;
    S.pipe(fine([[0, 0.08, 1.05, 0.02], [0, 0.085, 0.99, 0.05], [0, 0.1, 0.9, 0.08], [0, 0.11, 0.8, 0.095], [0, 0.09, 0.66, 0.105], [0, 0.05, 0.48, 0.14], [0, 0.01, 0.25, 0.2], [0, 0, 0.0, 0.215], [0, 0, -0.3, 0.19], [0, 0.01, -0.58, 0.14], [0, 0.02, -0.8, 0.085], [0, 0.02, -0.95, 0.04]], 56), coat, 28, 0.95);
    S.ball(0.016, 0.012, 0.012, [0.03, 0.025, 0.02], 0, 0.085, 1.065, 5);
    for (const s of [-1, 1]) {
      S.gloss = 2;
      S.ball(0.015, 0.015, 0.012, [0.01, 0.01, 0.01], s * 0.07, 0.14, 0.9, 6);
      S.gloss = 1.2;
      S.pipe([[s * 0.085, 0.13, 0.8, 0.01], [s * 0.1, 0.125, 0.765, 0.004]], FLIP, 4);
      S.part = 5;
      S.pipe(fine([[s * 0.17, -0.06, 0.3, 0.07], [s * 0.3, -0.1, 0.25, 0.095], [s * 0.44, -0.14, 0.15, 0.1], [s * 0.56, -0.17, 0.02, 0.075], [s * 0.63, -0.19, -0.1, 0.02]], 12), FLIP, 10, 0.2);
      S.part = 0;
      S.pipe(fine([[s * 0.03, 0.02, -0.92, 0.04], [s * 0.07, 0.02, -1.06, 0.065], [s * 0.1, 0.02, -1.2, 0.07], [s * 0.12, 0.02, -1.3, 0.02]], 10), FLIP, 10, 0.25);
    }
    return S.done({ L: 2.1, B: 0.5, D: 0.25, under: 1, rust: 0, hip: 0.2 });
  },
  // the ringed seal: pale rings on a dark back, small head, hind flippers that sweep from side to side
  seal() {
    const S = new Shape(),
      coat = (u, v, p) => {
        // a dark back with soft pale blotches, fading into a silver belly
        const soft = Math.max(0, Math.sin(p[2] * 23 + Math.sin(p[0] * 31) * 1.3) * Math.sin(p[0] * 27 + p[2] * 9 + 1)) ** 1.5,
          belly = smooth(-0.01, -0.12, p[1] + 0.015 * Math.sin(p[2] * 17)),
          k = 1 + 1.3 * soft;
        return [lerp(0.085 * k, 0.33, belly), lerp(0.09 * k, 0.33, belly), lerp(0.095 * k, 0.31, belly)];
      };
    S.gloss = 0.9;
    S.part = 9;
    S.pipe(fine([[0, 0.035, 0.66, 0.025], [0, 0.04, 0.61, 0.06], [0, 0.045, 0.53, 0.095], [0, 0.04, 0.44, 0.105], [0, 0.03, 0.34, 0.125], [0, 0.01, 0.2, 0.175], [0, 0, 0.02, 0.205], [0, 0, -0.15, 0.2], [0, 0.01, -0.32, 0.165], [0, 0.02, -0.46, 0.115], [0, 0.03, -0.56, 0.07], [0, 0.03, -0.63, 0.035]], 56), coat, 30, 0.92);
    for (const s of [-1, 1]) {
      S.pipe(fine([[s * 0.15, -0.09, 0.24, 0.05], [s * 0.24, -0.15, 0.17, 0.048], [s * 0.3, -0.19, 0.07, 0.03], [s * 0.32, -0.2, 0.0, 0.01]], 10), [0.08, 0.08, 0.085], 10, 0.3);
      S.pipe(fine([[s * 0.03, 0.03, -0.6, 0.035], [s * 0.06, 0.03, -0.72, 0.06], [s * 0.085, 0.03, -0.84, 0.07], [s * 0.1, 0.03, -0.93, 0.02]], 10), [0.08, 0.08, 0.085], 10, 0.28);
      S.gloss = 2;
      S.ball(0.016, 0.016, 0.014, [0.01, 0.01, 0.01], s * 0.062, 0.085, 0.555, 6);
      S.gloss = 0.9;
    }
    S.ball(0.014, 0.01, 0.01, [0.03, 0.03, 0.03], 0, 0.04, 0.675, 5);
    S.part = 0;
    return S.done({ L: 1.3, B: 0.5, D: 0.2, under: 1, rust: 0, hip: 0.05 });
  },
  // a deep red jellyfish of the dark, with a ring of lights it sets off when something touches it
  atolla() {
    const S = new Shape(),
      red = [0.34, 0.03, 0.035];
    S.part = 7;
    S.gloss = 0.7;
    S.skin(12, 24, (u, v) => { const a = u * 1.5, b = v * TAU, groove = u > 0.62 && u < 0.7 ? 0.9 : 1, r = 0.085 * Math.sin(a) * groove * (1 + (u > 0.7 ? 0.07 * Math.cos(b * 11) : 0)); return [Math.cos(b) * r, 0.06 * Math.cos(a), Math.sin(b) * r]; }, red);
    for (let k = 0; k < 20; k++) { const a = (k / 20) * TAU; S.pipe(Array.from({ length: 6 }, (_, j) => [Math.cos(a) * 0.085 * (1 - j * 0.03), -0.0 - j * 0.035, Math.sin(a) * 0.085 * (1 - j * 0.03), 0.0022]), red, 3); }
    S.pipe(Array.from({ length: 9 }, (_, j) => [0.05 + 0.01 * Math.sin(j), -j * 0.09, 0.02 * Math.sin(j * 0.8), 0.003]), red, 3);
    S.glow = 1.6;
    for (let k = 0; k < 22; k++) { const a = (k / 22) * TAU; S.ball(0.006, 0.006, 0.006, [0.1, 0.45, 1], Math.cos(a) * 0.072, 0.018, Math.sin(a) * 0.072, 5); }
    S.glow = 0;
    return S.done({ L: 0.17, B: 0.17, D: 0.8, under: 1, rust: 0 });
  },
  // what is left of a whale on the deep sea floor: skull, jaws, a line of backbone and the ribs, some of them fallen
  whalefall() {
    const S = new Shape(),
      bone = (u, v) => { const k = 0.78 + 0.22 * Math.sin(u * 31) * Math.sin(v * 17); return [0.72 * k, 0.68 * k, 0.56 * k]; },
      h = i => { const x = Math.sin(i * 127.1) * 43758.5; return x - Math.floor(x); };
    S.gloss = 0.25;
    S.pipe([[0, 0.34, 1.9, 0.3], [0, 0.4, 2.3, 0.62], [0, 0.36, 3.0, 0.58], [0, 0.26, 3.9, 0.38], [0, 0.17, 4.9, 0.2], [0, 0.1, 5.7, 0.07]], bone, 10, 0.55);
    for (const s of [-1, 1]) S.pipe([[s * 0.62, 0.1, 2.2, 0.12], [s * 1.0, 0.09, 3.3, 0.11], [s * 0.86, 0.08, 4.6, 0.085], [s * 0.3, 0.06, 5.6, 0.05]], bone, 7);
    for (let i = 0; i < 46; i++) {
      const t = i / 45, r = lerp(0.2, 0.045, t ** 1.2), z = 1.85 - t * 7.6, x = (h(i) - 0.5) * 0.16 + 0.35 * Math.sin(t * 4.2) * t;
      S.ball(r, r * 0.9, 0.07 + r * 0.25, bone, x, r * 0.9, z, 6);
      if (i % 2 === 0 && t < 0.7) S.pipe([[x, r * 1.5, z, r * 0.3], [x, r * 3.1, z - 0.06, r * 0.12]], bone, 4);
    }
    for (let i = 0; i < 12; i++) for (const s of [-1, 1]) {
      const z = 1.6 - i * 0.27, k = 1 - Math.abs(i - 4) * 0.045, f = h(i * 2 + s + 60);
      if (f < 0.3) S.pipe([[s * 0.35, 0.05, z, 0.05], [s * (1.0 + f), 0.05, z - 0.5 * f - 0.2, 0.045], [s * (1.7 + f), 0.04, z - 0.1 + f, 0.03]], bone, 5);
      else S.pipe([[s * 0.14, 0.3, z, 0.05], [s * 0.85 * k, 0.78 * k, z - 0.1, 0.048], [s * 1.15 * k, 0.34 * k, z - 0.26, 0.042], [s * 0.98 * k, 0.03, z - 0.4, 0.028]], bone, 5);
    }
    for (const s of [-1, 1]) S.pipe([[s * 0.7, 0.07, 1.5, 0.1], [s * 1.3, 0.06, 1.1, 0.12], [s * 1.9, 0.05, 0.5, 0.07]], bone, 6, 0.5);
    return S.done({ L: 12, B: 2.6, D: 0, under: 1, rust: 0 });
  },
  gull() {
    const S = new Shape();
    S.gloss = 0.1;
    S.pipe([[0, 0, -0.3, 0.02], [0, 0, -0.18, 0.055], [0, 0, 0.04, 0.07], [0, 0.02, 0.16, 0.05], [0, 0.035, 0.24, 0.045], [0, 0.03, 0.3, 0.02]], [0.8, 0.8, 0.78], 9);
    S.pipe([[0, 0.028, 0.3, 0.013], [0, 0.015, 0.36, 0.006]], [0.7, 0.4, 0.04], 5);
    S.part = 6;
    S.skin(16, 4, (u, v) => { const x = (u * 2 - 1) * 0.68, a = Math.abs(x); return [x, 0.05 + 0.1 * Math.sin(a * 3.4), 0.1 - v * 0.17 * (1 - a * 0.95) + (a > 0.28 ? -(a - 0.28) * 0.42 : a * 0.15)]; }, (u) => { const a = Math.abs(u * 2 - 1); return a > 0.86 ? [0.03, 0.03, 0.03] : [0.42, 0.44, 0.46]; });
    S.part = 0;
    return S.done({ L: 0.6, B: 1.4, D: 0.1, rust: 0 });
  },
};

const VERT = /* glsl */ `
attribute vec3 color, aM; uniform float uAnim, uSpin, uHip, uTwin; uniform vec2 uProp; varying vec3 vP, vN, vC, vO; varying vec2 vM;
void main(){ vec3 p = position, n = normal; vO = p; vC = color; vM = aM.xy; int g = int(aM.z + .5);
  if (g == 1 || g == 2) { float w = max(uHip - p.z, 0.), a = uAnim*3.4 + (g == 1 ? 0. : 3.14159) - w*1.7; p.y += sin(a)*w*w*.26 + sin(a - .4)*w*.10; n = normalize(n + vec3(0., 0., cos(a)*w*.4)); }
  else if (g == 3) { float c = cos(uSpin), s = sin(uSpin); vec2 o = vec2(uTwin > 0. ? uProp.x*sign(p.x) : uProp.x, uProp.y), q = p.xy - o; p.xy = o + vec2(q.x*c - q.y*s, q.x*s + q.y*c); n.xy = vec2(n.x*c - n.y*s, n.x*s + n.y*c); }
  else if (g == 4) { float w = fract(p.z*.137)*0. + 1., a = p.z*2.6 + uAnim*5.; p.x += sin(a)*.10*w; p.y += sin(a*.6 + 1.)*.04; n = normalize(n + vec3(0., 0., -cos(a)*.35)); }
  else if (g == 5) { float w = max(abs(p.x) - uHip, 0.), a = uAnim*1.5; p.y += w*w*.9*sin(a) + w*.35*sin(a); p.z += w*.45*cos(a); }
  else if (g == 6) { float w = abs(p.x)*uHip, a = uAnim*1.4; p.y += (w*w*.5 + w*.25)*sin(a - w*.9 + p.z*.3)/uHip; }
  else if (g == 7) { float a = uAnim*2.1, w = max(-p.y, 0.), k = 1. - .16*max(sin(a + p.y*5.), 0.)*step(p.y, .12); p.xz *= k; p.x += sin(uAnim*.7 + w*4.)*w*.16; p.z += cos(uAnim*.6 + w*3.3)*w*.16; }
  else if (g == 8) p.y += sin(uAnim*1.1)*.012;
  else if (g == 9) { float w = max(uHip - p.z, 0.), a = uAnim*3.2 - w*2.2; p.x += sin(a)*w*w*.5; }
  else if (g == 10 || g == 11) { float w = max(-p.y - uHip, 0.), a = uAnim*2.6 + (g == 10 ? 0. : 3.14159)*sign(p.x); p.z += sin(a)*w*.55; p.y += max(cos(a), 0.)*w*.2; }
  vec4 q = modelMatrix*vec4(p, 1.); vP = q.xyz; vN = mat3(modelMatrix)*n; gl_Position = projectionMatrix*viewMatrix*q; }`;
const FRAG = /* glsl */ `
varying vec3 vP, vN, vC, vO; varying vec2 vM; uniform float uRust, uWeed, uPix, uClear, uShip, uGlow;
void main(){ vec3 n = normalize(vN), v = vP - uCam; float L = length(v); vec3 d = v/L; if (dot(n, d) > 0.) n = -n; vec3 a = vC; float px = L/uPix, gloss = vM.x;
  vec2 q = abs(vN.y) > .7 ? vO.xz : vO.zy; vec4 t = texture2D(uGrain, q*.11), u = texture2D(uGrain, q*.83);
  a *= .84 + .32*mix(t.r, u.r, .5); if (px < .012) a *= 1. + (texture2D(uGrain, q*5.1).g - .5)*.22*smoothstep(.012, .002, px);
  if (uRust > 0.) { vec4 s = texture2D(uGrain, vec2(vO.z*.23, vO.y*.045)); float r = smoothstep(.62 - uRust*.2, .80 - uRust*.12, s.r*.65 + u.r*.35)*(vO.y > 0. ? 1. : .6)*(vM.x > 1.5 ? 0. : 1.); a = mix(a, vec3(.23, .085, .03)*(.7 + .6*u.r), r*.8); gloss *= 1. - r*.7;
    if (uShip > 0. && abs(vN.y) < .6 && vO.y < uShip) { vec2 g = abs(fract(vec2(vO.z/6., vO.y/2.3)) - .5); float w = fwidth(vO.z/6.) + .004; a *= 1. - .16*smoothstep(.5 - w*1.5, .5, max(g.x, g.y)); } }
  float w = uShip > 0. ? smoothstep(.25, -.35, vO.y + (t.r - .5)*.7) : 0.; if (w > 0. || uWeed > .5) { float g = max(w*(.25 + .5*uWeed)*smoothstep(.42, .7, t.a*.5 + u.r*.5), uWeed > .5 ? smoothstep(.30, .62, u.r*.5 + t.r*.5)*.85*smoothstep(-.4, .5, n.y + .2) : 0.); a = mix(a, vec3(.10, .115, .035)*(.6 + .9*u.g), g); if (vM.x < 2.) gloss *= 1. - g; }
  vec3 l = light(n, vP, .25), c = a*l; float dep = max(-vP.y, 0.); vec3 s = dep > .02 ? uSunW : uSun, h = normalize(s - d); vec3 E = day(vP.y)*uDirect; bool dry = vP.y > .05;
  c += E*(vM.x > 2. ? a*3. : vec3(1.))*pow(max(dot(n, h), 0.), 40.)*max(dot(n, s), 0.)*gloss*.22*(dry ? 1.6 : 1.)*exp(-dep*.04); float fr = pow(1. - max(dot(n, -d), 0.), 4.); vec3 r = reflect(d, n);
  c += (dry ? air(vec3(r.x, abs(r.y), r.z))*.8 : uB*day(vP.y)*1.6)*fr*gloss*.5; if (gloss > 1.5 && dry) c += air(vec3(r.x, abs(r.y), r.z))*.25;
  if (uLamp.w > 0.) { vec3 ld = normalize(uLamp.xyz - vP); c += uLamp.w*pow(max(dot(n, normalize(ld - d)), 0.), 30.)*gloss*.2; }
  if (uClear > 0.) c += a*day(vP.y)*uDirect*max(dot(-n, s), 0.)*.7;
  float al = uClear > 0. ? clamp(.28 + fr*1.6, 0., .9) : 1.; c += vC*vM.y*uGlow; gl_FragColor = vec4(film(haze(c, vP)) + dither(gl_FragCoord.xy), al); }`;
// a clear dome: only its shine is drawn
const DOME = /* glsl */ `varying vec3 vP, vN; void main(){ vec3 n = normalize(vN), d = normalize(vP - uCam), r = reflect(d, n); float fr = pow(1. - abs(dot(n, d)), 3.); vec3 s = vP.y < 0. ? uSunW : uSun, h = normalize(s - d); vec3 c = uB*day(vP.y)*5.*fr + day(vP.y)*uDirect*pow(max(dot(n, h), 0.), 120.)*2.; float a = .10 + .55*fr; if (uLamp.w > 0.) c += uLamp.w*pow(max(dot(n, normalize(normalize(uLamp.xyz - vP) - d)), 0.), 90.)*1.4; gl_FragColor = vec4(film(haze(c + vec3(.01, .02, .022), vP)), a); }`;

const kept = new Map();
export function craft(kind, k) {
  const key = kind + (k ?? '');
  if (!kept.has(key)) kept.set(key, MAKE[kind](k));
  const s = kept.get(key),
    m = material({
      side: THREE.DoubleSide,
      transparent: !!s.clear,
      depthWrite: !s.clear,
      vertex: VERT,
      fragment: FRAG,
      uniforms: { uGlow: { value: 1 }, uAnim: { value: 0 }, uSpin: { value: 0 }, uHip: { value: s.hip ?? (kind === 'gull' ? 2.6 : 0.9) }, uTwin: { value: s.twin || 0 }, uProp: { value: new THREE.Vector2(...(s.prop || [0, 0])) }, uRust: { value: s.rust || 0 }, uWeed: { value: s.weed || 0 }, uShip: { value: s.under ? 0 : { cargo: 8.5, research: 3, trawler: 1.6 }[kind] || (kind === 'brig' ? 0.01 : 0) }, uClear: { value: s.clear || 0 }, uPix: U.uPix },
    }),
    mesh = new THREE.Mesh(s.geo, m);
  if (s.bubble) {
    const b = new THREE.Mesh(new THREE.SphereGeometry(s.bubble[3], 28, 20), material({ transparent: true, depthWrite: false, vertex: `varying vec3 vP, vN; void main(){ vec4 q = modelMatrix*vec4(position, 1.); vP = q.xyz; vN = mat3(modelMatrix)*normal; gl_Position = projectionMatrix*viewMatrix*q; }`, fragment: DOME }));
    b.position.set(s.bubble[0], s.bubble[1], s.bubble[2]);
    b.renderOrder = 6;
    mesh.add(b);
  }
  if (s.clear) mesh.renderOrder = 6;
  mesh.userData = s;
  return mesh;
}
