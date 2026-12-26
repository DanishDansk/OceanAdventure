// Things that stay put: seagrass, coral, rocks, mangroves, and the landmarks.
import * as THREE from '../../vendor/three.module.min.js';
import { W, TAU, clamp, lerp, smooth, wrap, noise, rng } from './util.js';
import { PLACES, ground, slope, read, grass, reef, solid } from './world.js';
import { U, material } from './water.js';
import { Shape, hex, mix, along } from './shapes.js';

// ---- material for plants, coral and rock: sways with the water and leans away from Puddle ----
export function prop({
  sway = 0.25,
  keep = 0.2,
  map = null,
  cutout = false,
  defines = {},
  uniforms = {},
  paint = '',
  side = THREE.DoubleSide,
  ...rest
} = {}) {
  if (map) defines.MAP = 1;
  if (cutout) defines.CUTOUT = 1;
  return material({
    defines,
    side,
    uniforms: { uSway: { value: sway }, uKeep: { value: keep }, map: { value: map }, ...uniforms },
    ...rest,
    vertex: `attribute vec3 color; attribute vec4 aFlex; uniform float uSway; varying vec3 vP, vN, vC; varying vec2 vT; varying float vLamp;
      void main(){
        #ifdef USE_INSTANCING
          mat4 M = modelMatrix*instanceMatrix;
        #else
          mat4 M = modelMatrix;
        #endif
        vec4 w = M*vec4(position, 1.); vC = color; vLamp = aFlex.z;
        #ifdef USE_INSTANCING_COLOR
          vC = mix(vC, vC*instanceColor, 1. - aFlex.y);
        #endif
        float k = aFlex.x; w.xz += vec2(sin(uTime*1.15 + w.x*.3 + w.z*.17), cos(uTime*.95 + w.z*.27 + w.x*.1))*k*uSway;
        vec3 q = w.xyz - uHero.xyz; float near = smoothstep(2.6, .3, length(q)); w.xz += normalize(q.xz + .001)*near*k*.9;
        vP = w.xyz; vN = mat3(M)*normal; vT = uv; gl_Position = projectionMatrix*viewMatrix*w;
      }`,
    fragment: `uniform float uKeep; uniform sampler2D map; varying vec3 vP, vN, vC; varying vec2 vT; varying float vLamp;
      void main(){
        vec3 n = normalize(vN), c = vC; float back = gl_FrontFacing ? 0. : 1.; if (back > .5) n = -n;
        #ifdef MAP
          vec4 tx = texture2D(map, vT);
          #ifdef CUTOUT
            if (tx.a < .4) discard;
          #endif
          c *= tx.rgb;
        #endif
        { ${paint} }
        vec3 l = shade(c, n, vP, uKeep);
        vec3 d = normalize(vP - uCam); float rim = pow(1. - max(dot(n, -d), 0.), 3.); l += rim*waterCol(vP.y)*.16*step(vP.y, 0.);
        float on = clamp(vLamp*(.3 + max(uNight, smoothstep(24., 70., -vP.y))), 0., 1.); l = mix(l, c*1.12, on);
        gl_FragColor = vec4(haze(l, vP, uKeep*.5), 1.);
      }`,
  });
}

// ---- many copies of one shape; only the ones near the camera are drawn ----
const Q = new THREE.Quaternion(),
  Q2 = new THREE.Quaternion(),
  E = new THREE.Euler(),
  M4 = new THREE.Matrix4(),
  V0 = new THREE.Vector3(),
  V1 = new THREE.Vector3(),
  UP = new THREE.Vector3(0, 1, 0);
export class Many {
  constructor(scene, geo, mat, max, reach = 1) {
    geo.computeBoundingBox();
    this.tall = Math.max(geo.boundingBox.max.y, 0.2);
    this.mesh = new THREE.InstancedMesh(geo, mat, max);
    this.mesh.frustumCulled = false;
    this.max = max;
    this.reach = reach;
    this.items = [];
    this.mesh.setColorAt(0, new THREE.Color(1, 1, 1));
    this.mesh.count = 0;
    scene.add(this.mesh);
  }
  add(x, y, z, s, { sy = s, sz = s, turn = 0, tilt = 0, lean = null, color = [1, 1, 1], dry = false } = {}) {
    if (!dry) {
      const k = Math.min(1, (-y - 0.45) / (this.tall * sy));
      if (k * s < 0.22) return this;
      s *= k;
      sy *= k;
      sz *= k;
    } // nothing pokes out of the water
    E.set(tilt, turn, 0, 'YXZ');
    Q.setFromEuler(E);
    if (lean) Q.premultiply(Q2.setFromUnitVectors(UP, V1.set(lean.x, lean.y, lean.z).normalize()));
    M4.compose(V0.set(0, 0, 0), Q, V1.set(s, sy, sz));
    this.items.push({ x, y, z, big: Math.max(s, sy), m: M4.elements.slice(), c: color });
    return this;
  }
  refresh(cx, cz, fx, fz, wide, dist) {
    // f: which way the camera looks, wide: how far to the sides it sees
    const a = this.mesh.instanceMatrix.array,
      b = this.mesh.instanceColor.array;
    let n = 0;
    for (const o of this.items) {
      const dx = wrap(o.x - cx),
        dz = wrap(o.z - cz),
        r = dist * this.reach * clamp(0.28 + o.big * 0.22, 0.38, 1),
        dd = dx * dx + dz * dz;
      if (dd > r * r) continue;
      if (dd > 400) {
        const ahead = dx * fx + dz * fz;
        if (Math.abs(dx * fz - dz * fx) > Math.max(ahead, 0) * wide + 16 || ahead < -8) continue;
      }
      if (n >= this.max) break;
      a.set(o.m, n * 16);
      a[n * 16 + 12] = cx + dx;
      a[n * 16 + 13] = o.y;
      a[n * 16 + 14] = cz + dz;
      b[n * 3] = o.c[0];
      b[n * 3 + 1] = o.c[1];
      b[n * 3 + 2] = o.c[2];
      n++;
    }
    this.mesh.count = n;
    this.mesh.visible = n > 0;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.instanceColor.needsUpdate = true;
  }
}

// ---- shapes ----
const g3 = v => [v, v, v];
const lump = (seed, k = 1) => {
  const r = rng(seed),
    w = [];
  for (let i = 0; i < 7; i++) w.push([(r() - 0.5) * 5 * k, (r() - 0.5) * 5 * k, (r() - 0.5) * 5 * k, r() * 6, 0.3 + r() * 0.7]);
  return (x, y, z) => {
    let s = 0;
    for (const [a, b, c, d, e] of w) s += Math.sin(x * a + y * b + z * c + d) * e;
    return s / 7;
  };
};

function rock(seed) {
  const f = lump(seed, 0.9),
    f2 = lump(seed + 9, 2.4);
  return new Shape()
    .ball(0, 0, 0, 1, {
      seg: 16,
      rows: 9,
      sy: 0.78,
      lump: (x, y, z) => 1 + f(x, y, z) * 0.55 + f2(x, y, z) * 0.16,
      color: (x, y, z) => g3(0.78 + 0.28 * clamp(y + 0.3) + f2(x, y, z) * 0.22),
    })
    .geo();
}
function table() {
  const s = new Shape(),
    top = (r, a) => 0.62 + 0.1 * r * r + 0.035 * Math.sin(a * 5) * r;
  const R = a => 1 + 0.1 * Math.sin(a * 3 + 1) + 0.07 * Math.sin(a * 7);
  s.grid(
    4,
    26,
    (u, v) => {
      const a = v * TAU,
        r = u * R(a);
      return [Math.cos(a) * r, top(u, a), -Math.sin(a) * r];
    },
    { closed: true, color: (u, v) => g3(0.72 + 0.3 * u + 0.1 * Math.sin(v * TAU * 13)) },
  );
  s.grid(
    3,
    26,
    (u, v) => {
      const a = v * TAU,
        r = lerp(1, 0.14, u) * R(a);
      return [Math.cos(a) * r, lerp(top(1, a) - 0.02, 0.3, u), -Math.sin(a) * r];
    },
    { closed: true, color: u => g3(0.6 - 0.15 * u) },
  );
  s.tube(
    [
      [0, 0.42, 0, 0.16],
      [0.02, 0.2, 0, 0.12],
      [0, -0.15, 0, 0.2],
    ],
    { seg: 8, rows: 4, color: g3(0.5) },
  );
  return s.geo();
}
function staghorn(seed) {
  const r = rng(seed),
    s = new Shape();
  const branch = (x, y, z, a, e, len, rad, d) => {
    const dx = Math.cos(a) * Math.cos(e),
      dy = Math.sin(e),
      dz = Math.sin(a) * Math.cos(e),
      X = x + dx * len,
      Y = y + dy * len,
      Z = z + dz * len;
    s.tube(
      [
        [x, y, z, rad],
        [(x + X) / 2, (y + Y) / 2 + 0.02, (z + Z) / 2, rad * 0.85],
        [X, Y, Z, rad * 0.55],
      ],
      { seg: 4, rows: 2, color: u => g3(0.66 + 0.13 * d + u * 0.24) },
    );
    if (d < 2)
      for (let i = 0, n = 2; i < n; i++)
        branch(
          lerp(x, X, 0.45 + i * 0.27),
          lerp(y, Y, 0.45 + i * 0.27),
          lerp(z, Z, 0.45 + i * 0.27),
          a + (r() - 0.5) * 2.2,
          Math.min(1.35, e + (r() - 0.3) * 0.8),
          len * (0.55 + r() * 0.2),
          rad * 0.72,
          d + 1,
        );
  };
  for (let i = 0; i < 6; i++) branch(0, -0.05, 0, (i / 6) * TAU + r() * 0.6, 0.55 + r() * 0.75, 0.5 + r() * 0.2, 0.1, 0);
  return s.geo();
}
function brain() {
  const f = lump(5, 1.5);
  const groove = (x, y, z) => Math.sin((f(x, y, z) * 9 + x * 3.1 + z * 2.2) * 2.4);
  return new Shape()
    .ball(0, 0.1, 0, 1, {
      seg: 26,
      rows: 13,
      sy: 0.72,
      lump: (x, y, z) => 1 + groove(x, y, z) * 0.028,
      color: (x, y, z) => g3(0.8 + 0.24 * groove(x, (y - 0.1) / 0.72, z)),
    })
    .geo();
}
function pipes(seed) {
  const r = rng(seed),
    s = new Shape();
  for (let i = 0; i < 5; i++) {
    const a = r() * TAU,
      d = i ? 0.22 + r() * 0.16 : 0,
      h = 0.7 + r() * 0.75,
      w = 0.13 + r() * 0.06,
      x = Math.cos(a) * d,
      z = Math.sin(a) * d;
    s.tube(
      [
        [x * 0.6, -0.1, z * 0.6, w * 0.7],
        [x, h * 0.5, z, w],
        [x * 1.3, h, z * 1.3, w * 1.12],
      ],
      { seg: 7, rows: 4, color: u => g3(0.66 + 0.42 * u) },
    );
    s.tube(
      [
        [x * 1.3, h, z * 1.3, w * 1.12],
        [x * 1.28, h - 0.02, z * 1.28, w * 0.82],
        [x * 1.1, h * 0.6, z * 1.1, w * 0.5],
      ],
      { seg: 7, rows: 2, color: u => g3(0.95 - 0.75 * u) },
    );
  }
  return s.geo();
}
function puffTree(seed) {
  // soft coral
  const r = rng(seed),
    s = new Shape();
  s.tube(
    [
      [0, -0.1, 0, 0.17],
      [0.03, 0.3, 0, 0.12],
      [0, 0.62, 0.02, 0.07],
    ],
    { seg: 7, rows: 5, color: [1, 0.9, 0.88], flex: u => [u * u * 0.6, 0.5, 0, 0] },
  );
  for (let i = 0; i < 12; i++) {
    const h = 0.24 + (i / 12) * 0.72,
      a = i * 2.4,
      d = 0.4 * Math.sin((h - 0.1) * 2.7) + 0.07,
      x = Math.cos(a) * d,
      z = Math.sin(a) * d,
      b = 0.13 + r() * 0.06;
    s.tube(
      [
        [0, h - 0.1, 0, 0.04],
        [x, h, z, 0.03],
      ],
      { seg: 3, rows: 1, color: [1, 0.9, 0.88], flex: [h * h * 0.6, 0.5, 0, 0] },
    );
    s.ball(x, h + 0.02, z, b, { seg: 7, rows: 5, color: (px, py) => g3(0.78 + (py - h) * 2), flex: [h * h * 0.7, 0, 0, 0] });
  }
  return s.geo();
}
function anemone() {
  const s = new Shape();
  s.tube(
    [
      [0, -0.1, 0, 0.3],
      [0, 0.16, 0, 0.34],
      [0, 0.22, 0, 0.2],
    ],
    { seg: 12, rows: 3, color: g3(0.62) },
  );
  for (let i = 0; i < 30; i++) {
    const a = i * 2.4,
      d = 0.33 * Math.sqrt(i / 30),
      x = Math.cos(a) * d,
      z = Math.sin(a) * d,
      L = 0.4;
    s.tube(
      [
        [x, 0.16, z, 0.035],
        [x * 1.5, 0.16 + L * 0.55, z * 1.5, 0.03],
        [x * 2.1, 0.16 + L, z * 2.1, 0.032],
        [x * 2.2, 0.16 + L * 1.1, z * 2.2, 0.056],
        [x * 2.22, 0.16 + L * 1.22, z * 2.22, 0.01],
      ],
      {
        seg: 4,
        rows: 5,
        color: u => mix(g3(0.85), [1, 0.72, 0.8], smooth(0.6, 0.85, u)),
        flex: u => [u * u * 0.5, u > 0.7 ? 0.8 : 0, 0, 0],
      },
    );
  }
  return s.geo();
}
function clam() {
  const s = new Shape(),
    wav = v => 0.13 * Math.sin(v * Math.PI * 7);
  for (const k of [-1, 1]) {
    s.grid(
      4,
      28,
      (u, v) => {
        const a = v * Math.PI,
          w = 1 + 0.07 * Math.abs(Math.sin(v * Math.PI * 7)) * u;
        return [
          Math.cos(a) * u * 0.95 * w,
          0.1 + u * 0.5 * Math.sin(a) + 0.06 * u,
          k * (u * 0.36 + wav(v) * u * u * Math.sin(a)),
        ];
      },
      {
        flip: k < 0,
        color: (u, v) => mix(hex('b7a892'), hex('f3ead8'), u * 0.8 + 0.2 * Math.sin(v * Math.PI * 14)),
        flex: [0, 1, 0, 0],
      },
    );
    s.grid(
      2,
      28,
      (u, v) => {
        const a = v * Math.PI,
          d = lerp(0.93, 0.42, u);
        return [
          Math.cos(a) * d,
          0.13 + d * 0.5 * Math.sin(a) + 0.03 * Math.sin(v * 40),
          k * (lerp(0.35, 0.05, u) + wav(v) * d * d * Math.sin(a) * (1 - u)),
        ];
      },
      { flip: k > 0, color: (u, v) => g3(0.85 + 0.28 * Math.sin(v * 60 + u * 9)), flex: [0, 0, 0.3, 0] },
    );
  }
  return s.geo();
}
function star() {
  return new Shape()
    .grid(
      3,
      30,
      (u, v) => {
        const a = v * TAU,
          arm = Math.pow(0.5 + 0.5 * Math.cos(a * 5), 1.5),
          r = u * (0.3 + 0.7 * arm);
        return [Math.cos(a) * r, 0.13 * Math.pow(1 - u, 0.7) * (0.6 + 0.4 * arm) + 0.01, -Math.sin(a) * r];
      },
      { closed: true, color: (u, v) => g3(0.85 + 0.2 * Math.cos(u * 26)) },
    )
    .geo();
}
function tuft() {
  // beach grass
  const s = new Shape(),
    r = rng(19);
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4,
      d = 0.1 + r() * 0.14,
      h = 0.5 + r() * 0.5,
      l = 0.18 + r() * 0.3,
      c = Math.cos(a),
      k = Math.sin(a);
    s.ribbon(
      [
        [c * d * 0.3, -0.05, k * d * 0.3, 0.035],
        [c * (d + l * 0.3), h * 0.7, k * (d + l * 0.3), 0.03],
        [c * (d + l), h, k * (d + l), 0.004],
      ],
      { side: [-k, 0, c], rows: 3, cols: 1, color: u => mix(hex('5c9a45'), hex('cfe27a'), u), flex: u => [u * u * 0.5, 0, 0, 0] },
    );
  }
  return s.geo();
}
function flowers() {
  // beach morning glory, the pink one that creeps over tropical sand
  const s = new Shape(),
    r = rng(23);
  for (let i = 0; i < 15; i++) {
    const a = r() * TAU,
      d = Math.sqrt(r()) * 0.95,
      x = Math.cos(a) * d,
      z = Math.sin(a) * d,
      w = 0.12 + r() * 0.08,
      t = r() * TAU;
    s.grid(
      2,
      6,
      (u, v) => {
        const b = v * TAU,
          k = u * w * (1 + 0.25 * Math.cos(b * 2));
        return [x + Math.cos(b + t) * k, 0.07 + 0.05 * u + 0.03 * Math.cos(b * 2) * u, z - Math.sin(b + t) * k];
      },
      { closed: true, color: u => mix(hex('3f8a4f'), hex('8fcc62'), u), flex: [0, 1, 0, 0] },
    );
  }
  for (let i = 0; i < 6; i++) {
    const a = i * 1.1 + 0.4,
      d = 0.25 + r() * 0.5,
      x = Math.cos(a) * d,
      z = Math.sin(a) * d;
    s.grid(
      3,
      10,
      (u, v) => {
        const b = v * TAU,
          k = 0.02 + 0.12 * u * u * (1 + 0.06 * Math.cos(b * 5));
        return [x + Math.cos(b) * k, 0.1 + u * 0.13, z - Math.sin(b) * k];
      },
      { closed: true, color: u => mix(hex('b23b86'), hex('ff9fd6'), u), flex: [0, 1, 0, 0] },
    );
  }
  return s.geo();
}
function seashell() {
  return new Shape()
    .grid(
      3,
      12,
      (u, v) => {
        const a = (v - 0.5) * 2.5,
          k = u * (1 + 0.05 * Math.cos(v * Math.PI * 22));
        return [Math.sin(a) * k * 0.5, 0.16 * Math.sin(u * 2.2) * Math.cos(a * 0.6) + 0.01, Math.cos(a) * k * 0.55 - 0.2];
      },
      { color: (u, v) => g3(0.82 + 0.2 * Math.cos(v * Math.PI * 22)) },
    )
    .geo();
}
function fanCoral() {
  const S = 512,
    c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d'),
    r = rng(12);
  g.lineCap = 'round';
  const room = (x, y) =>
      Math.hypot((x - S / 2) / 1.02, y - S * 0.46) < S * (0.43 + 0.035 * Math.sin(Math.atan2(y - S * 0.46, x - S / 2) * 9)),
    taken = new Uint8Array(64 * 64);
  const tips = [];
  for (let i = 0; i < 7; i++) tips.push([S / 2, S * 0.9, -Math.PI / 2 + (i - 3) * 0.42, 15]);
  g.strokeStyle = '#b8b8b8';
  g.lineWidth = 28;
  g.beginPath();
  g.moveTo(S / 2, S);
  g.lineTo(S / 2, S * 0.87);
  g.stroke();
  for (let n = 0; n < 5200 && tips.length; n++) {
    // every tip grows a little, and stops where another branch already is
    const i = Math.floor(r() * tips.length),
      q = tips[i];
    q[2] += (r() - 0.5) * 0.34 + (-Math.PI / 2 - q[2]) * 0.012;
    const X = q[0] + Math.cos(q[2]) * 9,
      Y = q[1] + Math.sin(q[2]) * 9,
      k = (Y >> 3) * 64 + (X >> 3);
    if (!room(X, Y) || (taken[k] && Y < S * 0.84)) {
      g.fillStyle = '#fff';
      g.beginPath();
      g.arc(q[0], q[1], q[3] * 0.7 + 1, 0, TAU);
      g.fill();
      tips.splice(i, 1);
      continue;
    }
    taken[k] = 1;
    const v = (205 + 50 * clamp(1 - q[3] / 13)) | 0;
    g.strokeStyle = `rgb(${v},${v},${v})`;
    g.lineWidth = q[3];
    g.beginPath();
    g.moveTo(q[0], q[1]);
    g.lineTo(X, Y);
    g.stroke();
    q[0] = X;
    q[1] = Y;
    q[3] = Math.max(q[3] * 0.965, 6.4);
    if (r() < 0.3) tips.push([X, Y, q[2] + (r() < 0.5 ? -1 : 1) * (0.6 + r() * 0.5), Math.max(q[3] * 0.74, 6.4)]);
  }
  const t = new THREE.CanvasTexture(c);
  t.anisotropy = 4;
  const geo = new Shape()
    .grid(6, 6, (u, v) => [(v - 0.5) * 2, u * 2 - 0.06, 0.22 * Math.pow(v * 2 - 1, 2)], {
      uv: (u, v) => [v, u],
      color: u => g3(0.95 + u * 0.25),
      flex: u => [u * u * 0.5, 0, 0, 0],
    })
    .geo();
  return [geo, prop({ map: t, cutout: true, keep: 0.4 })];
}

// ---- seagrass: one patch that follows the camera and only stands where the map says so ----
function seagrass(count, S) {
  const s = new Shape(),
    r = rng(8);
  for (let b = 0; b < 5; b++) {
    const a = r() * TAU,
      x = (r() - 0.5) * 0.75,
      z = (r() - 0.5) * 0.75,
      h = 0.7 + r() * 0.55,
      lean = r() * 0.35,
      w = 0.055 + r() * 0.025,
      c = Math.cos(a),
      d = Math.sin(a);
    s.grid(
      4,
      1,
      (u, v) => {
        const k = (v - 0.5) * 2 * w * (1 - u * u * 0.85);
        return [x + c * k + d * lean * u * u, u * h, z + d * k - c * lean * u * u];
      },
      { color: u => mix(hex('2f7f56'), hex(b % 2 ? 'b9dd63' : '8fce5a'), u), flex: u => [u, 0, 0, 0] },
    );
  }
  const src = s.geo(),
    g = new THREE.InstancedBufferGeometry();
  for (const k of ['position', 'normal', 'color', 'aFlex']) g.setAttribute(k, src.getAttribute(k));
  g.setIndex(src.index);
  const off = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    off[i * 4] = r() * S;
    off[i * 4 + 1] = r() * S;
    off[i * 4 + 2] = r() * TAU;
    off[i * 4 + 3] = r();
  }
  g.setAttribute('aOff', new THREE.InstancedBufferAttribute(off, 4));
  g.instanceCount = count;
  const m = new THREE.Mesh(
    g,
    material({
      side: THREE.DoubleSide,
      uniforms: { uSpan: { value: S } },
      vertex: `attribute vec3 color; attribute vec4 aFlex, aOff; uniform float uSpan; varying vec3 vP, vC;
      void main(){
        vec2 c = uCam.xz + uFwd.xz*uSpan*.34; vec2 o = aOff.xy + floor((c - aOff.xy)/uSpan + .5)*uSpan;
        vec4 g = groundAll(o); float k = smoothstep(aOff.w*.55, aOff.w*.55 + .25, g.g)*smoothstep(uSpan*.5, uSpan*.36, length(o - c));
        float s = sin(aOff.z), t = cos(aOff.z); vec3 p = position; p.xz = vec2(p.x*t - p.z*s, p.x*s + p.z*t); p *= vec3(1.25, 1.7 + aOff.w*1.5, 1.25)*k; p += vec3(o.x, g.r - .08, o.y);
        float f = aFlex.x*aFlex.x*k; float roll = sin(uTime*.9 + o.x*.12 + o.y*.07); p.x += (roll*.62 + .2*sin(uTime*1.7 + o.y*.6))*f; p.z += .35*cos(uTime*.8 + o.x*.2)*f; p.y -= abs(roll)*.22*f;
        vec3 q = p - uHero.xyz; float near = smoothstep(2.4, .2, length(q*vec3(1., .6, 1.))); p.xz += normalize(q.xz + .001)*near*f*1.5; p.y -= near*f*.7;
        vP = p; vC = color*(.82 + .3*fract(aOff.w*7.)); gl_Position = k < .01 ? vec4(2., 2., 2., 1.) : projectionMatrix*viewMatrix*vec4(p, 1.);
      }`,
      fragment: `varying vec3 vP, vC; void main(){ gl_FragColor = vec4(haze(shade(vC, normalize(vec3(.1, 1., .1)), vP, .12), vP, 0.), 1.); }`,
    }),
  );
  m.frustumCulled = false;
  return m;
}

// ---- landmarks, drawn at whichever repeat of the sea is nearest ----
const marks = [];
function place(scene, mesh, x, y, z, reach = 130) {
  mesh.position.set(x, y, z);
  mesh.userData = { x, z, reach };
  mesh.updateMatrixWorld();
  marks.push(mesh);
  scene.add(mesh);
  return mesh;
}
const at = (m, x, y, z) => V0.set(x, y, z).applyMatrix4(m.matrixWorld);

function mangroves(scene, small) {
  const r = rng(31),
    wood = new Shape(),
    bark = hex('8c6a58'),
    dark = hex('5a4440');
  const leafy = new Shape(),
    f = lump(3, 1.7),
    f2 = lump(8, 4.2);
  const tree = (x, z, h) => {
    const y = ground(x, z),
      a0 = r() * TAU,
      lx = (r() - 0.5) * 1.4,
      lz = (r() - 0.5) * 1.4,
      top = Math.max(y, 0) + h;
    wood.tube(
      [
        [x, Math.max(y, 0) + 1.15, z, 0.19],
        [x + lx * 0.3, lerp(1.1, top, 0.5), z + lz * 0.3, 0.17],
        [x + lx, top, z + lz, 0.1],
      ],
      { seg: 7, rows: 6, color: u => mix(dark, bark, 0.3 + u) },
    );
    for (let i = 0; i < 7; i++) {
      // prop roots, arching down into the water
      const a = a0 + (i / 7) * TAU + r() * 0.4,
        d = 1.1 + r() * 1.3,
        X = x + Math.cos(a) * d,
        Z = z + Math.sin(a) * d,
        b = ground(X, Z),
        hh = Math.max(y, 0) + 0.8 + r() * 0.7;
      wood.tube(
        [
          [x, hh, z, 0.09],
          [lerp(x, X, 0.55), hh + 0.12, lerp(z, Z, 0.55), 0.075],
          [lerp(x, X, 0.92), lerp(b, hh, 0.45), lerp(z, Z, 0.92), 0.065],
          [X, b - 0.2, Z, 0.05],
        ],
        { seg: 5, rows: 7, color: (u, v, p) => mix(p[1] < 0.15 ? hex('6f7a4a') : bark, dark, 0.25) },
      );
    }
    for (let i = 0, n = 4; i < n; i++) {
      const a = r() * TAU,
        d = i ? 0.8 + r() * 1 : 0,
        R = (i ? 1.05 : 1.45) + r() * 0.5,
        X = x + lx + Math.cos(a) * d,
        Z = z + lz + Math.sin(a) * d,
        Y = top + (i ? r() * 0.7 - 0.35 : 0.55);
      leafy.ball(X, Y, Z, R, {
        seg: small ? 14 : 20,
        rows: small ? 9 : 12,
        sy: 0.72,
        lump: (nx, ny, nz) => 1 + f(nx + i, ny, nz) * 0.3 + f2(nx, ny + i, nz) * 0.22,
        color: (px, py, pz) => mix(hex('2f6f4c'), hex('a9d25c'), smooth(-0.6, 0.9, (py - Y) / R + f2(px, py, pz) * 0.5)),
      });
    }
  };
  for (let i = 0; i < 26; i++) {
    const a = 0.42 + (i / 26) * (TAU - 0.84) + Math.PI / 2,
      d = i % 3 === 0 ? 21.5 + r() * 2.5 : i % 3 === 1 ? 17 + r() * 2 : 24.5 + r() * 2;
    tree(Math.cos(a) * d, Math.sin(a) * d, 2.6 + r() * 1.7);
  }
  place(scene, new THREE.Mesh(wood.geo(), prop({ sway: 0, keep: 0.3, side: THREE.FrontSide })), 0, 0, 0, 270);
  place(scene, new THREE.Mesh(leafy.geo(), prop({ sway: 0, keep: 0.35, side: THREE.FrontSide })), 0, 0, 0, 270);
}

function sign(scene) {
  // a driftwood sign by the pool
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#c89a6b';
  g.fillRect(0, 0, 512, 256);
  g.strokeStyle = '#a87a50';
  g.lineWidth = 5;
  for (let i = 0; i < 9; i++) {
    g.beginPath();
    const y = 14 + i * 29;
    g.moveTo(0, y);
    g.bezierCurveTo(150, y + 14, 320, y - 14, 512, y + 6);
    g.stroke();
  }
  g.fillStyle = '#4a2c22';
  g.font = '900 104px "Sour Gummy", sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('Puddle’s', 256, 82);
  g.fillText('puddle', 256, 178);
  const t = new THREE.CanvasTexture(c);
  t.anisotropy = 4;
  const s = new Shape();
  s.tube(
    [
      [0, -0.8, -0.08, 0.07],
      [0.03, 0.5, -0.08, 0.065],
      [0, 1.5, -0.08, 0.05],
    ],
    { seg: 6, rows: 4, color: hex('8c6a58') },
  );
  const p = new THREE.Mesh(s.geo(), prop({ sway: 0, keep: 0.3 }));
  const b = new THREE.Mesh(
    new Shape()
      .grid(
        4,
        8,
        (u, v) => [(v - 0.5) * 1.9 + 0.03 * Math.sin(u * 7), 1.42 - u * 0.92 + 0.05 * Math.sin(v * 5), 0.03 * Math.sin(v * 9)],
        { uv: (u, v) => [v, 1 - u] },
      )
      .geo(),
    prop({ sway: 0, keep: 0.4, map: t }),
  );
  p.add(b);
  place(scene, p, -5.6, ground(-5.6, 10) - 0.1, 10, 60);
  p.rotation.set(0, 0.5, 0.06);
  p.updateMatrixWorld();
}

function palm(scene, x, z) {
  const s = new Shape(),
    y = ground(x, z),
    top = [1.5, 6.2, 0.4];
  s.tube(
    [
      [0, -0.6, 0, 0.3],
      [0.15, 1.6, 0, 0.2],
      [0.65, 4, 0.15, 0.17],
      [...top, 0.14],
    ],
    { seg: 8, rows: 16, color: u => mix(hex('9b7a5f'), hex('c4a27c'), 0.5 + 0.5 * Math.sin(u * 60)) },
  );
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * TAU + 0.2,
      L = 2.7 + (i % 3) * 0.35,
      c = Math.cos(a),
      d = Math.sin(a),
      up = 0.55 + (i % 2) * 0.35;
    s.ribbon(
      [
        [top[0], top[1], top[2], 0.06],
        [top[0] + c * L * 0.4, top[1] + up, top[2] + d * L * 0.4, 0.34],
        [top[0] + c * L * 0.8, top[1] + up * 0.3, top[2] + d * L * 0.8, 0.3],
        [top[0] + c * L, top[1] - 0.9, top[2] + d * L, 0.02],
      ],
      {
        side: [-d, 0.0, c],
        rows: 16,
        cols: 4,
        color: (u, v) => mix(hex('3f8a4f'), hex('b2d65f'), 0.35 + 0.4 * u + 0.25 * Math.sin(u * 70)),
        flex: u => [u * u, 0, 0, 0],
      },
    );
  }
  for (let i = 0; i < 3; i++)
    s.ball(top[0] + Math.cos(i * 2.1) * 0.2, top[1] - 0.15, top[2] + Math.sin(i * 2.1) * 0.2, 0.17, {
      color: hex('6d4a33'),
      seg: 8,
      rows: 6,
    });
  place(scene, new THREE.Mesh(s.geo(), prop({ keep: 0.35 })), x, y, z, 270);
}

// Soft light around lanterns and vents, once it is dark enough to need it.
function halos(list, color, size) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(list.flat(), 3));
  const m = new THREE.Points(
    g,
    material({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { uSize: U.uSize, uColor: { value: new THREE.Vector3(...hex(color)) }, uBig: { value: size } },
      vertex: `uniform float uSize, uBig; varying float vA; void main(){ vec4 w = modelMatrix*vec4(position, 1.); vA = max(uNight, smoothstep(24., 70., -w.y))*exp(-length(w.xyz - uCam)*.022)*(.9 + .1*sin(uTime*3. + position.x*9.)); gl_Position = projectionMatrix*viewMatrix*w; gl_PointSize = min(uSize*uBig/max(gl_Position.w, .5), 420.); }`,
      fragment: `uniform vec3 uColor; varying float vA; void main(){ float r = length(gl_PointCoord - .5)*2., a = max(0., 1. - r); gl_FragColor = vec4(uColor*(a*a*.55 + pow(a, 7.)*.5)*vA, 1.); }`,
    }),
  );
  m.frustumCulled = false;
  m.renderOrder = 6;
  return m;
}

function boat(scene) {
  const T = 256,
    c = document.createElement('canvas');
  c.width = T * 2;
  c.height = T;
  const g = c.getContext('2d'),
    r = rng(14);
  for (let i = 0; i < 12; i++) {
    const k = 0.8 + r() * 0.35;
    g.fillStyle = `rgb(${(128 * k) | 0},${(88 * k) | 0},${(64 * k) | 0})`;
    g.fillRect(0, (i * T) / 12, T * 2, T / 12 - 1.6);
    g.fillStyle = 'rgba(40,24,22,.75)';
    g.fillRect(0, ((i + 1) * T) / 12 - 2.4, T * 2, 2.4);
    for (let j = 0; j < 5; j++) g.fillRect(r() * T * 2, (i * T) / 12, 2, T / 12);
  }
  for (let i = 0; i < 70; i++) {
    g.fillStyle = `rgba(${(90 + r() * 40) | 0},${(130 + r() * 50) | 0},${(90 + r() * 30) | 0},.5)`;
    g.beginPath();
    g.ellipse(r() * T * 2, r() * T, 5 + r() * 22, 3 + r() * 7, 0, 0, TAU);
    g.fill();
  }
  g.globalCompositeOperation = 'destination-out';
  const hole = (x, y, w, h) => {
    g.beginPath();
    for (let i = 0; i <= 12; i++) {
      const a = (i / 12) * TAU,
        k = 0.75 + r() * 0.4;
      g.lineTo(x + Math.cos(a) * w * k, y + Math.sin(a) * h * k);
    }
    g.fill();
  };
  hole(205, 205, 48, 34);
  hole(330, 58, 20, 15);
  hole(98, 48, 15, 12);
  hole(420, 200, 17, 11);
  const map = new THREE.CanvasTexture(c);
  map.anisotropy = 4;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  const H = [
    [-12, 2.3, -1.3, 3.3],
    [-10, 2.9, -2, 2.8],
    [-5, 3.5, -2.5, 2.2],
    [1, 3.55, -2.6, 2],
    [6, 2.9, -2.4, 2.3],
    [10, 1.5, -1.7, 3],
    [12.8, 0.05, 0.3, 3.9],
  ];
  const hull = (s, t) => {
    const q = along(H, s),
      k = Math.abs(t);
    return [Math.sign(t) * q[1] * Math.pow(Math.sin((k * Math.PI) / 2), 0.8), q[2] + (q[3] - q[2]) * Math.pow(k, 1.9), q[0]];
  };
  const s = new Shape(),
    wood = new Shape(),
    brown = hex('7d5a45'),
    pale = hex('a88468');
  s.grid(36, 22, (u, v) => hull(u, v * 2 - 1), { uv: (u, v) => [u, v], color: (u, v) => g3(0.92 + 0.2 * Math.abs(v * 2 - 1)) });
  s.grid(
    6,
    22,
    (u, v) => {
      const e = hull(0, v * 2 - 1),
        k = hull(0, 0);
      return [e[0] * u, lerp(3.1, lerp(k[1], e[1], 1), u), -12];
    },
    { uv: (u, v) => [v * 0.3, u * 0.5 + 0.25], color: g3(0.95) },
  );
  s.grid(
    4,
    6,
    (u, v) => {
      const z = lerp(-12, -6.5, u),
        e = hull((z + 12) / 24.8, 1);
      return [e[0] * (v * 2 - 1) * 0.98, e[1] - 0.45, z];
    },
    { uv: (u, v) => [u * 0.2, v * 0.5], color: g3(1.1) },
  );
  s.grid(
    4,
    6,
    (u, v) => {
      const z = lerp(6.5, 11.6, u),
        e = hull((z + 12) / 24.8, 1);
      return [e[0] * (v * 2 - 1) * 0.98, e[1] - 0.4, z];
    },
    { uv: (u, v) => [u * 0.2, v * 0.5], color: g3(1.1) },
  );
  for (let i = 1; i < 11; i++) {
    const k = i / 11,
      L = [];
    for (let j = 0; j <= 10; j++) {
      const p = hull(k, j / 5 - 1);
      L.push([p[0] * 0.965, p[1] + 0.05, p[2], 0.1]);
    }
    wood.tube(L, { seg: 5, rows: 22, color: brown });
  }
  for (const e of [-1, 1]) {
    const L = [];
    for (let j = 0; j <= 14; j++) {
      const p = hull(j / 14, e);
      L.push([p[0], p[1] + 0.06, p[2], 0.13]);
    }
    wood.tube(L, { seg: 6, rows: 40, color: pale });
  }
  wood.tube(
    [
      [0, -2, 1.5, 0.3],
      [0.1, 3, 1.4, 0.26],
      [0.5, 8.2, 0.8, 0.2],
    ],
    { seg: 9, rows: 10, color: u => mix(brown, pale, u) },
  );
  wood.tube(
    [
      [-3.2, 6.4, 0.4, 0.09],
      [0.35, 6.7, 1, 0.13],
      [3.6, 6.1, 1.6, 0.08],
    ],
    { seg: 6, rows: 8, color: pale },
  );
  wood.tube(
    [
      [5, -1.9, -7, 0.22],
      [6.4, -1.5, 0, 0.2],
      [7.2, -1.7, 6, 0.13],
    ],
    { seg: 7, rows: 8, color: brown },
  );
  const lampAt = [
    [0, 4.6, -11.7],
    [-2.75, 6.1, 0.5],
    [2.6, 5.95, 1.4],
  ];
  for (const [x, y, z] of lampAt) {
    wood.ring(x, y + 0.36, z, 0.1, 0.025, { color: hex('4b3b3a') });
    wood.ball(x, y, z, 0.27, { color: hex('ffd27a'), flex: [0, 1, 1.2, 0], seg: 10, rows: 8 });
    wood.ball(x, y + 0.26, z, 0.17, { color: hex('4b3b3a'), sy: 0.5, seg: 8, rows: 5 });
    wood.ball(x, y - 0.26, z, 0.15, { color: hex('4b3b3a'), sy: 0.4, seg: 8, rows: 5 });
  }
  wood.tube(
    [
      [0, 2.8, -11.8, 0.09],
      [0, 4.7, -11.75, 0.06],
    ],
    { seg: 6, rows: 3, color: brown },
  );
  const cloth = new Shape().grid(
    10,
    10,
    (u, v) => {
      const w = 5 * (1 - u * 0.35);
      return [
        (v - 0.5) * w + 0.3,
        6.35 - u * 3.3 * (0.75 + 0.25 * Math.sin(v * 9)),
        1 + (v - 0.5) * 1.1 + 0.3 * Math.sin(v * 6 + u * 3),
      ];
    },
    { color: (u, v) => mix(hex('e9d9b8'), hex('a9b79a'), u * 0.7 + 0.15 * Math.sin(v * 20)), flex: u => [u * 1.4, 0, 0, 0] },
  );
  const m = place(
    scene,
    new THREE.Mesh(s.geo(), prop({ sway: 0, map, cutout: true })),
    PLACES.boat.x,
    ground(PLACES.boat.x, PLACES.boat.z) + 1.75,
    PLACES.boat.z,
  );
  m.rotation.set(-0.05, 0.7, 0.24, 'YXZ');
  m.add(
    new THREE.Mesh(wood.geo(), prop({ sway: 0, keep: 0.25 })),
    new THREE.Mesh(cloth.geo(), prop({ sway: 0.5, keep: 0.25 })),
    halos(lampAt, 'ffb45e', 6),
  );
  m.updateMatrixWorld(true);
  for (let i = 0; i <= 15; i++)
    for (const t of [-0.95, -0.62, 0, 0.62, 0.95]) {
      const k = i / 15;
      if (t === 0.62 && k > 0.28 && k < 0.52) continue;
      const p = hull(k, t);
      at(m, p[0] * 1.08, p[1] - (t ? 0 : 0.4), p[2]);
      solid(V0.x, V0.y, V0.z, 0.85);
    }
  for (let i = 0; i < 5; i++) {
    at(m, 0.1 + i * 0.08, -1 + i * 2.2, 1.45 - i * 0.15);
    solid(V0.x, V0.y, V0.z, 0.45);
  }
  return { hull, m };
}

const CRUST = ['ff8fa3', 'ffb35c', 'b58cf0', '7fd6b0', 'f7d774'].map(hex),
  STONE = hex('a79cb4');
const crusty = f => (x, y, z) => {
  const a = f(x * 0.62, y * 0.62, z * 0.62),
    b = f(z * 0.16 + 3, x * 0.16, y * 0.16 + 1);
  return mix(
    mix(STONE, [0.47, 0.44, 0.57], 0.45 - a * 1.6),
    CRUST[Math.floor((b + 1) * 4.5 + 50) % 5],
    smooth(0.02, 0.2, a) * 0.9 * smooth(-3, 2, y),
  );
};
function arches(scene, small) {
  const out = [];
  [
    [-9, -13, 7.4, 0.5],
    [5, 0, 6.2, 0.95],
    [15, 16, 8.2, 1.3],
  ].forEach(([dx, dz, R, yaw], i) => {
    const f = lump(60 + i, 1.1),
      f2 = lump(70 + i, 2.6),
      x = PLACES.arches.x + dx,
      z = PLACES.arches.z + dz,
      y = ground(x, z) - 1.2;
    const s = new Shape().grid(
      small ? 26 : 40,
      small ? 11 : 16,
      (u, v) => {
        const a = u * Math.PI,
          b = v * TAU,
          r =
            (2.05 - 0.75 * Math.sin(a)) *
            (1 + 0.3 * f(Math.cos(a) * 2, Math.sin(a) * 2, b * 0.4) + 0.16 * f2(Math.cos(a) * 3, Math.cos(b), Math.sin(b))),
          k = R + Math.cos(b) * r;
        return [Math.cos(a) * k, Math.sin(a) * k * 1.08, Math.sin(b) * r * 1.15];
      },
      { closed: true, color: (u, v, p) => crusty(f2)(...p) },
    );
    const m = place(scene, new THREE.Mesh(s.geo(), prop({ sway: 0, side: THREE.FrontSide })), x, y, z);
    m.rotation.y = yaw;
    m.updateMatrixWorld();
    for (let k = 0; k <= 14; k++) {
      const a = (k / 14) * Math.PI;
      at(m, Math.cos(a) * R, Math.sin(a) * R * 1.08, 0);
      solid(V0.x, V0.y, V0.z, 2.1 - 0.7 * Math.sin(a));
    }
    out.push({ x, y: y + R * 0.5, z, R: R - 1.2, nx: Math.sin(yaw), nz: Math.cos(yaw) });
  });
  return out;
}

function shell(scene, small) {
  const R0 = 7.6,
    b = 0.176,
    wide = 0.47,
    x = PLACES.shell.x,
    z = PLACES.shell.z,
    y = ground(x, z) + R0 + R0 * wide - 1.1;
  const centre = (f, k = 0) => {
    const r = R0 * Math.exp(-b * f),
      a = -Math.PI / 2 - f;
    return [0, Math.sin(a) * r, Math.cos(a) * r + k, r * wide, a];
  };
  const at3 = (f, v) => {
    const [, cy, cz, r, a] = centre(f),
      t = v * TAU,
      k = r * (1 + (f < 0.3 ? 0.12 * (1 - f / 0.3) : 0)),
      o = Math.cos(t) * k;
    return [Math.sin(t) * k * 1.02, cy + Math.sin(a) * o, cz + Math.cos(a) * o];
  };
  const c = document.createElement('canvas'),
    CW = 256,
    CH = 2048;
  c.width = CW;
  c.height = CH;
  const g = c.getContext('2d'),
    r = rng(6); // flame stripes, painted: x runs round the tube, y along it
  g.fillStyle = '#fff1dc';
  g.fillRect(0, 0, CW, CH);
  const blush = g.createLinearGradient(0, 0, CW, 0);
  blush.addColorStop(0, '#ffd9b0');
  blush.addColorStop(0.5, '#fff6e8');
  blush.addColorStop(1, '#ffd9b0');
  g.fillStyle = blush;
  g.fillRect(0, 0, CW, CH);
  g.fillStyle = '#d2553a';
  for (let y = CH * 0.085; y < CH; y += 30 + r() * 14)
    for (const side of [0, 1]) {
      const L = CW * (0.2 + r() * 0.13),
        w = 8 + r() * 6,
        bend = 12 + r() * 14,
        X = q => (side ? CW - q : q);
      g.beginPath();
      g.moveTo(X(-2), y - w);
      g.quadraticCurveTo(X(L * 0.5), y - w * 0.9 + bend * 0.3, X(L), y + bend);
      g.quadraticCurveTo(X(L * 0.5), y + w * 0.9 + bend * 0.6, X(-2), y + w);
      g.fill();
    }
  const map = new THREE.CanvasTexture(c);
  map.flipY = false;
  map.anisotropy = 4;
  const s = new Shape().grid(small ? 74 : 110, small ? 22 : 32, (u, v) => at3(-0.32 + u * 15.8, v), {
    closed: true,
    uv: (u, v) => [v, u],
  });
  const m = place(
    scene,
    new THREE.Mesh(
      s.geo(),
      prop({
        sway: 0,
        keep: 0.35,
        map,
        paint:
          `if (back > .5) { float k = dot(n, -normalize(vP - uCam)); c = .62 + .38*cos(6.283*(k*.9 + vec3(0., .12, .28)) + vP.y*.35); c = mix(vec3(1., .93, .9), c, .32); l0 = 1.; }`.replace(
            'l0 = 1.;',
            '',
          ),
      }),
    ),
    x,
    y,
    z,
  );
  m.rotation.y = 0.9;
  m.updateMatrixWorld();
  for (let i = 0; i < 12; i++) {
    const f = -0.2 + i * 0.2;
    for (let j = 0; j < 10; j++) {
      const [, cy, cz, r, a] = centre(f),
        t = (j / 10) * TAU,
        o = Math.cos(t) * (r + 0.7);
      at(m, Math.sin(t) * (r + 0.7), cy + Math.sin(a) * o, cz + Math.cos(a) * o);
      solid(V0.x, V0.y, V0.z, 1.15);
    }
  }
  {
    const c = centre(2.15);
    at(m, 0, c[1], c[2]);
    solid(V0.x, V0.y, V0.z, 3);
    at(m, 0, 0, 0);
    solid(V0.x, V0.y, V0.z, 5.2);
    at(m, 0, 4.5, -0.5);
    solid(V0.x, V0.y, V0.z, 4.2);
  }
  const inside = centre(0.9);
  at(m, 0, inside[1], inside[2]);
  return { x: V0.x, y: V0.y, z: V0.z };
}

function chimneys(scene) {
  const s = new Shape(),
    r = rng(77),
    P = PLACES.lift,
    f = lump(90, 1.2),
    base = ground(P.x, P.z),
    tops = [];
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU,
      d = i % 2 ? 7.5 + r() * 2 : 4.6 + r(),
      x = Math.cos(a) * d,
      z = Math.sin(a) * d,
      h = 4 + r() * 9,
      w = 0.8 + r() * 0.7,
      y = ground(P.x + x, P.z + z) - base - 1;
    s.tube(
      [
        [x, y, z, w * 1.7],
        [x + 0.2, y + h * 0.3, z, w * 1.1],
        [x - 0.1, y + h * 0.7, z + 0.2, w * 0.8],
        [x, y + h, z, w * 0.9],
      ],
      {
        seg: 10,
        rows: 12,
        color: (u, v, p) => mix(mix(hex('4a4458'), hex('8a7f94'), 0.5 + f(...p)), hex('f0b35a'), smooth(0.8, 1, u) * 0.8),
      },
    );
    s.tube(
      [
        [x, y + h, z, w * 0.9],
        [x, y + h - 0.15, z, w * 0.55],
        [x, y + h * 0.7, z, w * 0.4],
      ],
      { seg: 10, rows: 3, color: u => mix(hex('ffb84d'), hex('ff6a3d'), u), flex: [0, 1, 0.9, 0] },
    );
    for (let k = 0; k < 4; k++) solid(P.x + x, base + y + (h * k) / 3.6, P.z + z, w * 1.25);
    tops.push([x, y + h + 0.1, z]);
  }
  const m = place(scene, new THREE.Mesh(s.geo(), prop({ sway: 0 })), P.x, base, P.z);
  m.add(halos(tops, 'ff8a45', 11));
  m.updateMatrixWorld(true);
}

export class Scenery {
  constructor(scene, { small }) {
    const r = rng(2024),
      n = { x: 0, y: 1, z: 0 },
      C = l => l.map(hex),
      kinds = (this.many = []);
    const many = (geo, max, reach, mat = prop()) => {
      const m = new Many(scene, geo, mat, max, reach);
      kinds.push(m);
      return m;
    };
    const solidMat = prop({ sway: 0, side: THREE.FrontSide }),
      rockMat = prop({ sway: 0, side: THREE.FrontSide, keep: 0.12 });
    const rocks = [many(rock(1), 300, 1.15, rockMat), many(rock(2), 300, 1.15, rockMat)];
    const tables = many(table(), 220, 1, prop({ sway: 0 })),
      horns = [many(staghorn(3), 150, 0.85, solidMat), many(staghorn(7), 150, 0.85, solidMat)],
      brains = many(brain(), 200, 1, solidMat),
      tubes = many(pipes(5), 190, 0.85, prop({ sway: 0 }));
    const trees = many(puffTree(9), 220, 0.8, prop({ sway: 0.5, side: THREE.FrontSide, keep: 0.3 })),
      nems = many(anemone(), 120, 0.7, prop({ sway: 0.45, side: THREE.FrontSide, keep: 0.3 })),
      clams = many(clam(), 50, 0.8, prop({ sway: 0, keep: 0.35 })),
      stars = many(star(), 90, 0.5, prop({ sway: 0, keep: 0.3 })),
      fans = many(...(f => [f[0], 240, 0.95, f[1]])(fanCoral()));
    const TABLE = C(['c792dd', 'e3a765', '8fd0b4', 'f2c6a0']),
      HORN = C(['ff86ad', '7d97ff', 'ffd069', 'ff9e7a', 'c9a2ff']),
      BRAIN = C(['9ed277', 'f09a76', 'e0bd72', 'c98ad0']),
      TUBE = C(['a86bec', 'ffd84d', 'ff7d74', '58c7d8']),
      TREE = C(['ff6a80', 'ffa6c1', 'ffbb77', 'f58ae0']),
      NEM = C(['f9eccd', 'd2f5b0', 'c7b5ff']),
      CLAM = C(['3f7bff', '20d0d8', 'a25bff', '37e08e']),
      STAR = C(['ff8a3d', '3f7bff', 'ff5f6d', 'ffd24d']),
      FAN = C(['ef4a8b', 'ff9549', '9b62ff', 'ffcf52', 'ff5f5f']),
      ROCKS = C(['857d99', '9b8f9f', '746f8f']);
    const any = a => a[Math.floor(r() * a.length)],
      turn = () => r() * TAU;
    const plant = (x, z, big) => {
      const y = ground(x, z);
      if (y > -1.2) return;
      slope(x, z, n);
      const steep = 1 - n.y,
        q = r(),
        color = any,
        deep = y < -48;
      const lean = { x: n.x * 0.7, y: n.y, z: n.z * 0.7 };
      {
        const l = Math.hypot(lean.x, lean.y, lean.z);
        lean.x /= l;
        lean.y /= l;
        lean.z /= l;
      }
      const low = clamp((-y - 1) / 5, 0.25, 1); // shallow coral stays small enough to keep under water
      if (steep > 0.16 && q < 0.55) {
        const s = (1.8 + r() * 2) * (deep ? 0.8 : 1);
        fans.add(x, y, z, s, { turn: Math.atan2(n.x, n.z) + (r() - 0.5), lean, color: any(FAN) });
        return;
      }
      if (deep) {
        if (q < 0.25) tubes.add(x, y, z, 0.8 + r() * 0.8, { turn: turn(), lean, color: any(TUBE) });
        else if (q < 0.4) fans.add(x, y, z, 0.8 + r(), { turn: turn(), color: any(FAN) });
        return;
      }
      if (q < 0.17) tables.add(x, y, z, (1.5 + r() * 2.4) * low, { turn: turn(), color: any(TABLE) });
      else if (q < 0.38) any(horns).add(x, y, z, (1.4 + r() * 1.5) * low, { turn: turn(), lean, color: any(HORN) });
      else if (q < 0.5) {
        const s = (big ? 1.7 + r() * 2 : 0.7 + r() * 0.9) * low;
        brains.add(x, y - s * 0.15, z, s, { turn: turn(), lean, color: any(BRAIN) });
        if (s > 1.1) solid(x, y, z, s * 0.95);
      } else if (q < 0.63) tubes.add(x, y, z, (1.2 + r() * 1.3) * low, { turn: turn(), lean, color: any(TUBE) });
      else if (q < 0.77) trees.add(x, y, z, (1.4 + r() * 1.5) * low, { turn: turn(), lean, color: any(TREE) });
      else if (q < 0.86) nems.add(x, y, z, (1.1 + r() * 1) * low, { turn: turn(), lean, color: any(NEM) });
      else if (q < 0.9) clams.add(x, y - 0.05, z, (0.8 + r() * 0.8) * low, { turn: turn(), lean, color: any(CLAM) });
      else fans.add(x, y, z, (1.2 + r() * 1.3) * low, { turn: turn(), color: any(FAN) });
    };
    const S = 5,
      K = W / S;
    for (let j = 0; j < K; j++)
      for (let i = 0; i < K; i++) {
        const x = (i + r()) * S,
          z = (j + r()) * S,
          c = read(reef, x, z),
          home = Math.hypot(wrap(x), wrap(z));
        if (r() > c * 0.8) {
          if (home < 70 && home > 30 && r() < 0.05) {
            const y = ground(x, z);
            if (y < -1.5) stars.add(x, y + 0.02, z, 0.28 + r() * 0.22, { turn: turn(), color: any(STAR) });
          }
          continue;
        }
        const y = ground(x, z),
          rocky = r() < 0.3;
        if (rocky && y < -2.4) {
          const s = (0.7 + r() * r() * 2.6) * clamp(-y / 9, 0.4, 1);
          any(rocks).add(x, y + s * 0.05, z, s * (0.8 + r() * 0.5), {
            sy: s * (0.7 + r() * 0.4),
            sz: s,
            turn: turn(),
            color: any(ROCKS),
          });
          if (s > 1) solid(x, y + s * 0.05, z, s * 0.86);
        } else plant(x, z, true);
        for (let k = 0, m = c > 0.6 ? 4 : 1; k < m; k++)
          if (r() < c * 0.85) plant(x + (r() - 0.5) * 5.5, z + (r() - 0.5) * 5.5, false);
        if (r() < 0.12) {
          const X = x + r() * 3,
            Z = z + r() * 3,
            h = ground(X, Z);
          if (h < -1.5 && h > -30) stars.add(X, h + 0.02, Z, 0.3 + r() * 0.25, { turn: turn(), color: any(STAR) });
        }
      }
    // a few stones along the beaches, and a skirt of boulders round the needle
    for (let i = 0; i < 40; i++) {
      const a = r() * TAU,
        d = 24 + r() * 14,
        x = Math.cos(a) * d,
        z = Math.sin(a) * d;
      if (Math.abs(x) < 6 && z > 0) continue;
      const s = 0.25 + r() * r() * 1.1;
      any(rocks).add(x, ground(x, z), z, s, { sy: s * 0.8, turn: turn(), color: any(ROCKS), dry: true });
      if (s > 0.8) solid(x, ground(x, z), z, s * 0.8);
    }
    for (let i = 0; i < 90; i++) {
      const a = r() * TAU,
        d = 4 + r() * 22,
        x = PLACES.spire.x + Math.cos(a) * d,
        z = PLACES.spire.z + Math.sin(a) * d,
        y = ground(x, z),
        s = 0.8 + r() * 1.8;
      any(rocks).add(x, y, z, s, { sy: s * 1.2, turn: turn(), color: any(ROCKS), dry: true });
      if (s > 1.2) solid(x, y, z, s * 0.9);
    }
    const dry = prop({ sway: 0.22, keep: 0.4 }),
      tufts = many(tuft(), 200, 1.3, dry),
      blooms = many(flowers(), 60, 1.2, dry),
      shells = many(seashell(), 70, 0.8, prop({ sway: 0, keep: 0.4 }));
    for (const [p, reach, n] of [
      [PLACES.home, 24, 520],
      [PLACES.cay, 15, 260],
      [PLACES.spire, 5, 40],
    ])
      for (let i = 0; i < n; i++) {
        const a = r() * TAU,
          d = Math.sqrt(r()) * reach,
          x = p.x + Math.cos(a) * d,
          z = p.z + Math.sin(a) * d,
          y = ground(x, z),
          q = r();
        if (y > 0.75 && q < 0.42) tufts.add(x, y, z, 0.7 + r() * 0.75, { turn: turn(), dry: true });
        else if (y > 0.5 && q < 0.56) blooms.add(x, y - 0.02, z, 0.8 + r() * 0.7, { turn: turn(), dry: true });
        else if (y > 0.05 && y < 0.7 && q < 0.3)
          shells.add(x, y, z, 0.28 + r() * 0.3, {
            turn: turn(),
            tilt: 0.1,
            color: any(C(['ffd9c4', 'fff3dd', 'f7b7a3', 'e8d3f0'])),
            dry: true,
          });
      }
    this.grass = seagrass(small ? 1700 : 3600, small ? 58 : 74);
    scene.add(this.grass);
    mangroves(scene, small);
    sign(scene);
    palm(scene, PLACES.cay.x - 1, PLACES.cay.z + 1);
    palm(scene, PLACES.spire.x, PLACES.spire.z);
    const b = boat(scene);
    this.arches = arches(scene, small);
    this.shell = shell(scene, small);
    chimneys(scene);
    for (let i = 0; i < 26; i++) {
      // coral that has moved in on the boat
      const k = 0.06 + r() * 0.85,
        t = (r() < 0.5 ? -1 : 1) * (0.55 + r() * 0.45),
        p = b.hull(k, t);
      at(b.m, p[0] * 1.02, p[1], p[2]);
      const s = 0.45 + r() * 0.6,
        kind = any([trees, tubes, trees, fans, nems]);
      kind.add(V0.x, V0.y - 0.05, V0.z, s, {
        turn: turn(),
        color: any(kind === fans ? FAN : kind === tubes ? TUBE : kind === nems ? NEM : TREE),
      });
    }
    for (const A of this.arches)
      for (let i = 0; i < 16; i++) {
        // and on the arches
        const a = 0.35 + r() * 2.45,
          k = A.R + 1.2 + 1.2,
          X = A.x + Math.cos(a) * k * A.nz,
          Z = A.z - Math.cos(a) * k * A.nx,
          Y = A.y - (A.R + 1.2) * 0.5 + Math.sin(a) * k * 1.08,
          kind = any([trees, fans, tubes, any(horns), trees]);
        kind.add(X, Y - 0.35, Z, 0.8 + r() * 0.8, {
          turn: turn(),
          lean: { x: Math.cos(a) * A.nz * 0.8, y: Math.max(0.35, Math.sin(a)), z: -Math.cos(a) * A.nx * 0.8 },
          color: any(kind === fans ? FAN : kind === tubes ? TUBE : kind === trees ? TREE : HORN),
        });
      }
    for (let i = 0; i < 260; i++) {
      // sea fans all the way down the needle
      const a = r() * TAU,
        d = 6.5 + r() * r() * 15,
        x = PLACES.spire.x + Math.cos(a) * d,
        z = PLACES.spire.z + Math.sin(a) * d,
        y = ground(x, z);
      if (y > -3 || y < -66) continue;
      slope(x, z, n);
      const kind = any([fans, fans, trees, tubes]);
      kind.add(x, y, z, 1.1 + r() * 1.7, {
        turn: Math.atan2(n.x, n.z) + (r() - 0.5),
        lean: { x: n.x * 0.8, y: n.y + 0.35, z: n.z * 0.8 },
        color: any(kind === fans ? FAN : kind === tubes ? TUBE : TREE),
      });
    }
    this.last = null;
    this.dist = small ? 68 : 96;
  }
  update(cam, dt) {
    const c = cam.position,
      l = this.last,
      f = U.uFwd.value,
      up = Math.abs(f.y) > 0.8,
      k = Math.hypot(f.x, f.z) || 1,
      fx = f.x / k,
      fz = f.z / k;
    if (!l || Math.hypot(c.x - l.x, c.z - l.z) > 4 || fx * l.fx + fz * l.fz < 0.975 || up !== l.up) {
      this.last = { x: c.x, z: c.z, fx, fz, up };
      const wide = up ? 99 : Math.tan(Math.min(1.35, Math.atan(Math.tan((cam.fov * Math.PI) / 360) * cam.aspect) + 0.32));
      for (const m of this.many) m.refresh(c.x, c.z, fx, fz, wide, this.dist);
    }
    this.grass.visible = c.y > -30;
    for (const m of marks) {
      const u = m.userData,
        dx = wrap(u.x - c.x),
        dz = wrap(u.z - c.z);
      m.visible = Math.hypot(dx, dz) < u.reach;
      if (m.visible && (m.position.x !== c.x + dx || m.position.z !== c.z + dz)) {
        const X = u.x + Math.round((c.x + dx - u.x) / W) * W,
          Z = u.z + Math.round((c.z + dz - u.z) / W) * W;
        if (m.position.x !== X || m.position.z !== Z) {
          m.position.x = X;
          m.position.z = Z;
          m.updateMatrixWorld(true);
        }
      }
    }
  }
}
