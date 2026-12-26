// The rest of the neighbourhood: schools of fish, garden eels, jellyfish, birds, the bubble lift, and the current.
import * as THREE from '../../vendor/three.module.min.js';
import { W, TAU, clamp, lerp, damp, smooth, wrap, rng } from './util.js';
import { PLACES, ground } from './world.js';
import { U, material } from './water.js';
import { Shape, creature, hex, mix } from './shapes.js';
import { Neighbours } from './neighbours.js';

const P = PLACES;

// ---- schools ----
function fishShape({ deep = 0.3, wide = 0.13, body, back, belly, fin, stripe, tail = 0.34, front }) {
  const B = hex(body),
    K = hex(back),
    Y = hex(belly),
    F = hex(fin),
    S = stripe && hex(stripe),
    Q = front && hex(front),
    s = new Shape();
  const col = (u, v) => {
    const up = Math.sin(v * TAU);
    let c = mix(B, up > 0 ? K : Y, smooth(0.1, 0.8, Math.abs(up)));
    if (S) c = mix(c, S, smooth(0.2, 0.5, Math.sin(u * 27 + 0.6)));
    if (Q) c = mix(Q, c, smooth(0.42, 0.5, u));
    return c;
  };
  s.loft(
    [
      [0.5, 0, 0, 0, 0],
      [0.46, 0, wide * 0.5, deep * 0.4, deep * 0.36],
      [0.26, 0.01, wide, deep * 0.92, deep * 0.86],
      [0, 0.01, wide * 0.95, deep, deep * 0.95],
      [-0.28, 0, wide * 0.5, deep * 0.5, deep * 0.46],
      [-0.44, 0, wide * 0.2, deep * 0.22, deep * 0.22],
      [-0.5, 0, 0, deep * 0.2, deep * 0.2],
    ],
    { seg: 9, rows: 11, skin: false, color: col, flex: (u, v, p) => [smooth(0.2, -0.6, p[2]), 0, 0, 0] },
  );
  s.fan({
    a: [0, deep * 0.18, -0.46],
    b: [0, -deep * 0.18, -0.46],
    da: [0, 0.8, -0.8],
    db: [0, -0.8, -0.8],
    len: u => tail * (0.72 + 0.5 * Math.abs(u * 2 - 1)),
    cols: 6,
    rows: 1,
    color: F,
    flex: (u, v) => [1 + v * 0.5, 0, 0, 0],
  });
  s.fan({
    a: [0, deep * 0.8, 0.16],
    b: [0, deep * 0.4, -0.3],
    da: [0, 1, -0.4],
    db: [0, 0.6, -0.9],
    len: u => 0.13 + 0.08 * Math.sin(u * 3.1),
    cols: 5,
    rows: 1,
    color: F,
    flex: (u, v, p) => [smooth(0.2, -0.6, p[2]), 0, 0, 0],
  });
  s.fan({
    a: [0, -deep * 0.6, -0.06],
    b: [0, -deep * 0.36, -0.32],
    da: [0, -1, -0.4],
    db: [0, -0.6, -0.9],
    len: 0.13,
    cols: 4,
    rows: 1,
    color: F,
    flex: (u, v, p) => [smooth(0.2, -0.6, p[2]), 0, 0, 0],
  });
  for (const k of [-1, 1]) {
    s.ball(k * wide * 0.62, deep * 0.2, 0.33, 0.04, { color: hex('17131c'), seg: 6, rows: 4 });
    s.ball(k * wide * 0.78, deep * 0.2 + 0.015, 0.35, 0.014, { seg: 4, rows: 3 });
  }
  return s.geo();
}
const ring = (p, r, w, y) => t => {
  const a = t * w;
  return [p.x + Math.cos(a) * r, y, p.z + Math.sin(a) * r * 0.8];
};
const SCHOOLS = [
  {
    look: { deep: 0.15, wide: 0.1, body: 'bfe3ee', back: '3d86c6', belly: 'f4fbff', fin: '7fb6d8', tail: 0.26 },
    n: 80,
    size: 0.55,
    box: [5, 1.5, 5],
    path: ring({ x: 6, z: 70 }, 15, 0.07, -4),
    swirl: 0.25,
  },
  {
    look: { deep: 0.36, wide: 0.1, body: 'ffd84a', back: 'ffc02e', belly: 'fff0a0', fin: 'ffb01f', tail: 0.22 },
    n: 30,
    size: 0.7,
    box: [5, 2, 5],
    path: ring(P.coral, 30, 0.05, -7),
    swirl: 0.2,
  },
  {
    look: { deep: 0.22, wide: 0.1, body: 'ff8fae', back: 'ff6f7e', belly: 'ffd3c4', fin: 'c86bff', tail: 0.3 },
    n: 64,
    size: 0.45,
    box: [6, 2, 6],
    path: ring({ x: P.coral.x + 10, z: P.coral.z - 18 }, 12, 0.06, -8.5),
    swirl: 0.3,
  },
  {
    look: { deep: 0.3, wide: 0.11, body: 'eaf3df', back: 'f4e066', belly: 'ffffff', fin: '5a6b7c', stripe: '2c3444', tail: 0.28 },
    n: 34,
    size: 0.62,
    box: [5, 2.4, 5],
    path: ring(P.boat, 9, 0.09, -19),
    swirl: 0.35,
  },
  {
    look: { deep: 0.25, wide: 0.12, body: 'cfdbe4', back: '6f8ea8', belly: 'f5fafc', fin: 'e6c95a', tail: 0.36 },
    n: 90,
    size: 1.25,
    box: [9, 7, 9],
    path: ring(P.spire, 4, 0.02, -22),
    swirl: 0.55,
    tube: 13,
  },
  {
    look: { deep: 0.24, wide: 0.13, body: '3fc7b4', back: '2f9fc0', belly: 'ff9ec0', fin: 'ff7fb0', tail: 0.24 },
    n: 9,
    size: 1.35,
    box: [7, 1, 7],
    path: ring({ x: P.coral.x - 10, z: P.coral.z + 30 }, 24, 0.05, -9),
    swirl: 0.1,
  },
  {
    look: { deep: 0.2, wide: 0.1, body: 'ffd23f', back: 'ffc328', belly: 'ffe98a', fin: 'ffd95e', front: '9a4be0', tail: 0.22 },
    n: 30,
    size: 0.42,
    box: [4, 1.6, 4],
    path: ring(P.arches, 9, 0.08, -12),
    swirl: 0.3,
  },
  {
    look: { deep: 0.17, wide: 0.1, body: '9ff0d8', back: '35b5a5', belly: 'effff4', fin: '7fe0c8', tail: 0.28 },
    n: 46,
    size: 0.42,
    box: [5, 0.9, 5],
    path: ring(P.meadow, 34, 0.04, -4),
    swirl: 0.25,
  },
];
class School {
  constructor(scene, o, seed, small) {
    this.o = o;
    const n = (this.n = small ? Math.ceil(o.n * 0.6) : o.n),
      r = rng(seed);
    this.p = new Float32Array(n * 3);
    this.v = new Float32Array(n * 3);
    this.s = new Float32Array(n * 4);
    this.live = false;
    for (let i = 0; i < n; i++) {
      const a = r() * TAU,
        d = o.tube ? 1 : Math.sqrt(r());
      this.s[i * 4] = Math.cos(a) * d;
      this.s[i * 4 + 1] = r() * 2 - 1;
      this.s[i * 4 + 2] = Math.sin(a) * d;
      this.s[i * 4 + 3] = 0.8 + r() * 0.45;
    }
    this.mat = creature({
      keep: 0.5,
      extra: 'float gi = float(gl_InstanceID)*2.4; p.x += sin(uPhase*(.9 + .2*fract(gi*.37)) + gi + p.z*4.)*aFlex.x*.13;',
    });
    this.mesh = new THREE.InstancedMesh(fishShape(o.look), this.mat, n);
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);
    this.phase = 0;
  }
  update(dt, t, hero, cam) {
    const o = this.o,
      c = o.path(t),
      X = cam.x + wrap(c[0] - cam.x),
      Z = cam.z + wrap(c[2] - cam.z),
      far = Math.hypot(X - cam.x, Z - cam.z);
    this.mesh.visible = far < 92;
    if (!this.mesh.visible) {
      this.live = false;
      return;
    }
    const Y = Math.min(Math.max(c[1], ground(c[0], c[2]) + 2.2 + o.box[1]), -1.2 - (o.tube ? o.box[1] : 0)),
      [bx, by, bz] = o.box,
      turnBy = t * o.swirl,
      C = Math.cos(turnBy),
      S = Math.sin(turnBy),
      M = this.mesh.instanceMatrix.array,
      scare = 3.2 + clamp(hero.speed / 10) * 2.6;
    this.phase += dt * 13;
    this.mat.uniforms.uPhase.value = this.phase;
    for (let i = 0; i < this.n; i++) {
      const j = i * 3,
        k = i * 4,
        a = this.s[k],
        b = this.s[k + 1],
        e = this.s[k + 2],
        R = o.tube ? o.tube : 1,
        sx = o.tube ? 1 : bx,
        sz = o.tube ? 1 : bz;
      const tx = X + (a * C - e * S) * R * sx,
        ty = Y + b * by + Math.sin(t * 0.8 + i) * 0.3,
        tz = Z + (a * S + e * C) * R * sz;
      if (!this.live) {
        this.p[j] = tx;
        this.p[j + 1] = ty;
        this.p[j + 2] = tz;
      }
      let vx = (tx - this.p[j]) * 1.5,
        vy = (ty - this.p[j + 1]) * 1.2,
        vz = (tz - this.p[j + 2]) * 1.5;
      if (o.tube) {
        vx += -(a * S + e * C) * 6;
        vz += (a * C - e * S) * 6;
      } else {
        vx += -S * 0.9 + Math.sin(t * 0.6 + i * 1.7) * 0.9;
        vz += C * 0.9 + Math.cos(t * 0.5 + i * 2.1) * 0.9;
      }
      const hx = this.p[j] - hero.pos.x,
        hy = this.p[j + 1] - hero.pos.y,
        hz = this.p[j + 2] - hero.pos.z,
        hd = Math.hypot(hx, hy, hz);
      let quick = 2.6;
      if (hd < scare) {
        const f = ((1 - hd / scare) * 17) / (hd + 0.1);
        vx += hx * f;
        vy += hy * f * 0.7;
        vz += hz * f;
        quick = 9;
      }
      const l = Math.hypot(vx, vy, vz),
        cap = hd < scare ? 13 : 5.5;
      if (l > cap) {
        vx *= cap / l;
        vy *= cap / l;
        vz *= cap / l;
      }
      const q = 1 - Math.exp(-quick * dt);
      this.v[j] += (vx - this.v[j]) * q;
      this.v[j + 1] += (vy - this.v[j + 1]) * q;
      this.v[j + 2] += (vz - this.v[j + 2]) * q;
      this.p[j] += this.v[j] * dt;
      this.p[j + 1] = Math.min(this.p[j + 1] + this.v[j + 1] * dt, -0.5);
      this.p[j + 2] += this.v[j + 2] * dt;
      // face the way it is going
      let fx = this.v[j],
        fy = this.v[j + 1] * 0.7,
        fz = this.v[j + 2];
      const fl = 1 / (Math.hypot(fx, fy, fz) || 1);
      fx *= fl;
      fy *= fl;
      fz *= fl;
      let rx = fz,
        rz = -fx;
      const rl = 1 / (Math.hypot(rx, rz) || 1);
      rx *= rl;
      rz *= rl;
      const ux = fy * rz,
        uy = fz * rx - fx * rz,
        uz = -fy * rx,
        z = o.size * this.s[k + 3],
        m = i * 16;
      M[m] = rx * z;
      M[m + 1] = 0;
      M[m + 2] = rz * z;
      M[m + 4] = ux * z;
      M[m + 5] = uy * z;
      M[m + 6] = uz * z;
      M[m + 8] = fx * z;
      M[m + 9] = fy * z;
      M[m + 10] = fz * z;
      M[m + 12] = this.p[j];
      M[m + 13] = this.p[j + 1];
      M[m + 14] = this.p[j + 2];
      M[m + 15] = 1;
    }
    this.live = true;
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

// ---- garden eels: they stand up out of the sand and duck when you come close ----
function eels(scene, small) {
  const s = new Shape();
  s.tube(
    [
      [0, 0, 0, 0.06],
      [0, 0.9, 0, 0.062],
      [0, 1.45, 0.04, 0.064],
      [0, 1.7, 0.15, 0.07],
      [0, 1.76, 0.31, 0.055],
      [0, 1.72, 0.42, 0.01],
    ],
    {
      seg: 6,
      rows: 14,
      color: (u, v) => (Math.sin(u * 40 + Math.sin(v * TAU) * 1.5) > 0.55 ? hex('3d3345') : mix(hex('f7ecd2'), hex('ffe3a3'), u)),
      flex: u => [u, 0, 0, 0],
    },
  );
  for (const k of [-1, 1]) s.ball(k * 0.055, 1.8, 0.27, 0.028, { color: hex('17131c'), seg: 6, rows: 4 });
  const n = small ? 190 : 330,
    uLag = { value: new THREE.Vector3(0, 99, 0) },
    m = new THREE.InstancedMesh(s.geo(), creature({ keep: 0.4, uniforms: { uLag }, extra: '' }), n),
    r = rng(55),
    M = new THREE.Matrix4(),
    q = new THREE.Quaternion(),
    e = new THREE.Euler();
  m.material.vertexShader = m.material.vertexShader
    .replace(
      'vec4 w = M*vec4(p, 1.);',
      `vec4 w = M*vec4(p, 1.); { vec3 o = M[3].xyz; float ph = float(gl_InstanceID)*1.3; float a = min(length(o - uHero.xyz), length(o - uLag) + 1.), up = clamp(p.y/1.6, 0., 1.); float hide = smoothstep(8.5 + sin(ph)*1.2, 4.2, a); w.y -= hide*2.*length(M[1].xyz); w.xz += (vec2(sin(uTime*.9 + ph), cos(uTime*.7 + ph*.7))*.16 + vec2(.12, .05)*sin(uTime*.35))*up*up*(1. - hide); }`,
    )
    .replace('uniform vec4 uMove', 'uniform vec3 uLag; uniform vec4 uMove');
  for (let i = 0; i < n; i++) {
    const a = r() * TAU,
      d = 35 * Math.sqrt(r()),
      x = Math.cos(a) * d,
      z = Math.sin(a) * d,
      k = 0.85 + r() * 0.6;
    e.set(0, 0.9 + (r() - 0.5) * 0.9, 0);
    M.compose(new THREE.Vector3(x, ground(P.eels.x + x, P.eels.z + z) - 0.06, z), q.setFromEuler(e), new THREE.Vector3(k, k, k));
    m.setMatrixAt(i, M);
  }
  m.frustumCulled = false;
  scene.add(m);
  return { m, uLag };
}

// ---- jellyfish: soft lights in the deep, and they bounce ----
function jellies(scene, small) {
  const s = new Shape(),
    pale = [1, 1, 1];
  s.grid(
    9,
    20,
    (u, v) => {
      const a = u * Math.PI * 0.56,
        b = v * TAU,
        r = Math.sin(a) * (1 + 0.03 * Math.cos(b * 8) * u);
      return [Math.cos(b) * r, Math.cos(a) * 0.82, -Math.sin(b) * r];
    },
    {
      closed: true,
      color: (u, v) => mix(pale, [0.72, 0.72, 0.8], 0.5 + 0.5 * Math.cos(v * TAU * 8) * u),
      flex: u => [u * u, 0, 0, 0],
    },
  );
  s.grid(
    3,
    20,
    (u, v) => {
      const b = v * TAU,
        r = lerp(0.985, 0.3, u);
      return [Math.cos(b) * r, lerp(-0.15, 0.28, u), -Math.sin(b) * r];
    },
    { closed: true, color: [0.75, 0.75, 0.85], flex: u => [1 - u, 0, 0, 0] },
  );
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU,
      c = Math.cos(a) * 0.86,
      d = -Math.sin(a) * 0.86,
      L = 1.9 + (i % 3) * 0.5;
    s.ribbon(
      [
        [c, -0.12, d, 0.03],
        [c * 0.95, -0.12 - L * 0.5, d * 0.95, 0.026],
        [c * 0.85, -0.12 - L, d * 0.85, 0.008],
      ],
      { side: [-Math.sin(a), 0, -Math.cos(a)], rows: 9, cols: 1, color: [0.9, 0.9, 1], flex: u => [1 - u, u, 0, 0] },
    );
  }
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + 0.4,
      c = Math.cos(a) * 0.17,
      d = Math.sin(a) * 0.17;
    s.ribbon(
      [
        [c, 0.25, d, 0.1],
        [c * 1.5, -0.7, d * 1.5, 0.15],
        [c * 1.2, -1.6, d * 1.2, 0.04],
      ],
      {
        side: [Math.cos(a + 1.5), 0, Math.sin(a + 1.5)],
        rows: 10,
        cols: 2,
        color: [1, 0.92, 0.95],
        flex: u => [0, u * 0.8, 0, 0],
      },
    );
  }
  const n = small ? 34 : 54,
    items = [],
    r = rng(91),
    geo = s.geo(),
    hue = ['ff9fd0', 'b9a2ff', '8fe6ff', 'ffc3a0', 'a0ffd9'].map(hex),
    info = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4);
  const m = new THREE.InstancedMesh(
    geo,
    material({
      transparent: true,
      depthWrite: true,
      side: THREE.DoubleSide,
      vertex: `attribute vec3 color; attribute vec4 aFlex, aInfo; varying vec3 vP, vN, vC; varying float vHit, vTop;
      void main(){ mat4 M = instanceMatrix; vec3 p = position; float t = uTime*1.7 + aInfo.x, k = sin(t), hit = exp(-3.*max(uTime - aInfo.y, 0.))*step(aInfo.y, uTime); vHit = hit; vTop = aFlex.y;
        float w = aFlex.x; p.xz *= 1. + (.15*k + .3*hit)*w; p.y += -.1*k*w - .34*hit*(1. - w)*(1. - aFlex.y) + .05*k; float z = aFlex.y; p.xz += vec2(sin(uTime*1.1 + p.y*1.6 + aInfo.x), cos(uTime*.9 + p.y*1.3 + aInfo.x*2.))*.22*z*z;
        vec4 q = M*vec4(p, 1.); vP = q.xyz; vN = mat3(M)*normal; vC = color*instanceColor; gl_Position = projectionMatrix*viewMatrix*q; }`,
      fragment: `varying vec3 vP, vN, vC; varying float vHit, vTop;
      void main(){ vec3 n = normalize(vN), d = normalize(vP - uCam); float f = 1. - abs(dot(n, d)); float dark = max(uNight, smoothstep(12., 55., -vP.y)); vec3 c = vC*mix(uShade, uLight, .7)*mix(1., .75, dark) + vC*(dark*.55 + vHit*.6)*(.4 + f); float a = clamp(.42 + .5*f*f + vHit*.3, 0., .95)*smoothstep(1.2, 4.6, length(vP - uCam)); if (a < .03) discard; gl_FragColor = vec4(haze(c, vP, .5), a); }`,
    }),
    n,
  );
  geo.setAttribute('aInfo', info);
  const col = new THREE.Color();
  for (let i = 0; i < n; i++) {
    const c = i < n - 8 ? P.jelly : P.lift,
      a = r() * TAU,
      d = (i < n - 8 ? 40 : 24) * Math.sqrt(r()) + (i < n - 8 ? 0 : 7),
      z = 1 + r() * 1.35;
    const o = {
      x: c.x + Math.cos(a) * d,
      z: c.z + Math.sin(a) * d,
      y: -5 - r() * (i < n - 8 ? 34 : 70),
      r: z,
      w: 0.1 + r() * 0.12,
      f: r() * TAU,
      note: i % 10,
      hit: -9,
      X: 0,
      Y: 0,
      Z: 0,
    };
    items.push(o);
    info.setXYZW(i, o.f, -9, 0, 0);
    m.setColorAt(i, col.setRGB(...hue[i % 5]));
  }
  m.frustumCulled = false;
  m.renderOrder = 5;
  scene.add(m);
  return { m, items, info };
}

// ---- birds, up above ----
function birds(scene) {
  const s = new Shape(),
    Wt = hex('ffffff'),
    Gr = hex('8fa3b5');
  s.loft(
    [
      [0.5, 0, 0, 0, 0],
      [0.38, 0, 0.05, 0.05, 0.05],
      [0.15, 0, 0.09, 0.09, 0.08],
      [-0.2, 0, 0.06, 0.06, 0.05],
      [-0.5, 0, 0, 0, 0],
    ],
    { seg: 6, rows: 7, skin: false, color: Wt },
  );
  s.fan({
    a: [0.04, 0, -0.35],
    b: [-0.04, 0, -0.35],
    da: [0.3, 0, -1],
    db: [-0.3, 0, -1],
    len: 0.3,
    cols: 4,
    rows: 1,
    color: Wt,
  });
  s.tube(
    [
      [0, 0, 0.46, 0.02],
      [0, -0.01, 0.6, 0.004],
    ],
    { seg: 4, rows: 1, color: hex('ff7a4d') },
  );
  for (const k of [-1, 1])
    s.ribbon(
      [
        [k * 0.05, 0.02, 0.1, 0.13],
        [k * 0.5, 0.05, 0.14, 0.12],
        [k * 0.95, 0.02, -0.02, 0.08],
        [k * 1.35, 0, -0.22, 0.01],
      ],
      {
        side: [0, 0, 1],
        rows: 6,
        cols: 1,
        color: u => mix(Wt, Gr, smooth(0.6, 1, u)),
        flex: u => [0, Math.pow(u, 1.3), 0, -u * 0.8],
      },
    );
  const n = 9,
    m = new THREE.InstancedMesh(
      s.geo(),
      creature({
        keep: 0.6,
        extra:
          'p.y += sin(uTime*(5.2 + mod(float(gl_InstanceID), 3.)*.5) + float(gl_InstanceID)*2. + aFlex.w)*aFlex.y*.42*smoothstep(-.4, .5, sin(uTime*.6 + float(gl_InstanceID)*1.9));',
      }),
      n,
    );
  m.frustumCulled = false;
  scene.add(m);
  return m;
}

// ---- the bubble lift ----
function liftBubbles(scene, small) {
  const n = small ? 170 : 300,
    r = rng(17),
    p = [],
    base = ground(P.lift.x, P.lift.z);
  for (let i = 0; i < n; i++) {
    const a = r() * TAU,
      d = 3.4 * Math.sqrt(r());
    p.push(Math.cos(a) * d, r(), Math.sin(a) * d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  const m = new THREE.Points(
    g,
    material({
      transparent: true,
      depthWrite: false,
      uniforms: { uSize: U.uSize },
      vertex: `uniform float uSize; varying vec3 vP; void main(){ float h = ${(-base).toFixed(1)}, k = fract(position.y + uTime*(.13 + .05*fract(position.x*9.))); vec3 p = vec3(position.x*(.7 + k*.6) + sin(uTime*1.3 + position.y*40.)*.35, -h + 1. + k*(h - 1.), position.z*(.7 + k*.6) + cos(uTime*1.1 + position.y*31.)*.35); vec4 w = modelMatrix*vec4(p, 1.); vP = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; gl_PointSize = min(uSize*(.2 + .5*fract(position.z*7.))*(.6 + k)/max(gl_Position.w, .5), 160.); }`,
      fragment: `varying vec3 vP; void main(){ vec2 q = gl_PointCoord*2. - 1.; float r = length(q); if (r > 1.) discard; float a = smoothstep(.6, .92, r)*smoothstep(1., .94, r)*.7 + smoothstep(.3, .12, length(q + vec2(.36, .4)))*.9 + .1; gl_FragColor = vec4(haze(mix(uWater[0], vec3(1.), .65)*mix(uLight, vec3(1.), .4), vP, .5), a); }`,
    }),
  );
  m.frustumCulled = false;
  m.renderOrder = 7;
  scene.add(m);
  return m;
}

// ---- the current: a loop that passes most places; swim into it and it carries you along ----
const ROUTE = [
  [84, 8],
  [94, 50],
  [146, 64],
  [196, 84],
  [198, 138],
  [146, 172],
  [78, 158],
  [12, 134],
  [-58, 146],
  [-132, 158],
  [-206, 120],
  [-248, 46],
  [-236, -56],
  [-184, -112],
  [-112, -168],
  [-88, -222],
  [-20, -228],
  [48, -238],
  [132, -214],
  [158, -140],
  [108, -92],
  [84, -46],
];
function current(scene) {
  const c = new THREE.CatmullRomCurve3(
      ROUTE.map(([x, z]) => new THREE.Vector3(x, clamp(ground(x, z) + 6, -11, -4.6), z)),
      true,
      'centripetal',
    ),
    n = 440,
    pts = c.getSpacedPoints(n).slice(0, n),
    len = c.getLength() / n;
  for (let k = 0; k < 6; k++)
    pts.forEach((p, i) => {
      const y = (pts[(i + 1) % n].y + pts[(i + n - 1) % n].y + p.y * 2) / 4;
      p.y = Math.max(y, Math.min(ground(p.x, p.z) + 3.6, -3.4));
    });
  const dir = pts.map((p, i) =>
      pts[(i + 1) % n]
        .clone()
        .sub(pts[(i + n - 1) % n])
        .normalize(),
    ),
    R = 3.1,
    group = [],
    S = 20;
  const mat = material({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    vertex: `varying vec3 vP, vN; varying vec2 vU; void main(){ vec4 w = modelMatrix*vec4(position, 1.); vP = w.xyz; vN = normal; vU = uv; gl_Position = projectionMatrix*viewMatrix*w; }`,
    fragment: `varying vec3 vP, vN; varying vec2 vU; void main(){ float d = length(vP - uCam); vec2 q = vec2(vU.x*.0042 - uTime*.105, vU.y*1.5 + .05*sin(vU.x*.11)); float a = texture2D(uCaus, q).r + .7*texture2D(uCaus, q*vec2(1.7, 2.) + vec2(-uTime*.06, .3)).r; a = smoothstep(.12, 1.1, a)*smoothstep(2., 17., d)*smoothstep(74., 30., d); gl_FragColor = vec4(mix(uWater[0], vec3(1.), .4)*a*.2*mix(1., .6, uNight), 1.); }`,
  });
  for (let g0 = 0; g0 < n; g0 += S) {
    const o = pts[g0],
      pos = [],
      nor = [],
      uv = [],
      idx = [],
      up = new THREE.Vector3(0, 1, 0),
      a = new THREE.Vector3(),
      b = new THREE.Vector3();
    for (let i = 0; i <= S; i++) {
      const p = pts[(g0 + i) % n],
        d = dir[(g0 + i) % n];
      a.crossVectors(up, d).normalize();
      b.crossVectors(d, a);
      for (let j = 0; j <= 10; j++) {
        const t = (j / 10) * TAU,
          x = a.x * Math.cos(t) + b.x * Math.sin(t),
          y = a.y * Math.cos(t) + b.y * Math.sin(t),
          z = a.z * Math.cos(t) + b.z * Math.sin(t);
        pos.push(p.x + x * R - o.x, p.y + y * R, p.z + z * R - o.z);
        nor.push(x, y, z);
        uv.push((g0 + i) * len, j / 10);
        if (i < S && j < 10) {
          const q = i * 11 + j;
          idx.push(q, q + 11, q + 1, q + 11, q + 12, q + 1);
        }
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    const m = new THREE.Mesh(geo, mat);
    m.renderOrder = 4;
    m.userData = o;
    m.frustumCulled = false;
    scene.add(m);
    group.push(m);
  }
  return { pts, dir, R, group };
}

export class Life {
  constructor(scene, { small }) {
    this.schools = SCHOOLS.map((o, i) => new School(scene, o, 100 + i, small));
    this.eels = eels(scene, small);
    this.jelly = jellies(scene, small);
    this.birds = birds(scene);
    this.lift = liftBubbles(scene, small);
    this.current = current(scene);
    this.near = new Neighbours(scene, { small });
    this.M = new THREE.Matrix4();
    this.E = new THREE.Euler(0, 0, 0, 'YXZ');
    this.Q = new THREE.Quaternion();
    this.A = new THREE.Vector3();
    this.B = new THREE.Vector3(1, 1, 1);
  }
  update(dt, t, hero) {
    const c = U.uCam.value,
      near = (x, z) => [c.x + wrap(x - c.x), c.z + wrap(z - c.z)];
    for (const s of this.schools) s.update(dt, t, hero, c);
    this.near.update(dt, t, hero, c);
    {
      const [x, z] = near(P.eels.x, P.eels.z),
        m = this.eels.m;
      m.visible = Math.hypot(x - c.x, z - c.z) < 108;
      m.position.set(x, 0, z);
      const l = this.eels.uLag.value;
      l.x = damp(l.x, hero.pos.x, 1.3, dt);
      l.y = damp(l.y, hero.pos.y, 1.3, dt);
      l.z = damp(l.z, hero.pos.z, 1.3, dt);
    }
    {
      const [x, z] = near(P.lift.x, P.lift.z);
      this.lift.position.set(x, 0, z);
      this.lift.visible = Math.hypot(x - c.x, z - c.z) < 120;
    }
    {
      const J = this.jelly;
      let any = false;
      J.items.forEach((o, i) => {
        const [x, z] = near(o.x + Math.sin(t * o.w + o.f) * 3, o.z + Math.cos(t * o.w * 0.8 + o.f) * 3);
        o.X = x;
        o.Z = z;
        o.Y = Math.min(o.y + Math.sin(t * 0.35 + o.f) * 1.4, -2.2);
        if (Math.hypot(x - c.x, z - c.z) < 95) any = true;
        this.M.makeScale(o.r, o.r, o.r).setPosition(x, o.Y, z);
        J.m.setMatrixAt(i, this.M);
      });
      J.m.visible = any;
      if (any) J.m.instanceMatrix.needsUpdate = true;
    }
    {
      const m = this.birds,
        up = c.y > -4;
      m.visible = up;
      if (up) {
        for (let i = 0; i < 9; i++) {
          const p = i < 5 ? P.home : P.cay,
            w = 0.22 + i * 0.017,
            a = t * w + i * 1.3,
            r = 15 + i * 2.7,
            [x, z] = near(p.x + Math.cos(a) * r, p.z + Math.sin(a) * r);
          this.E.set(0, -a, -0.32);
          this.M.compose(this.A.set(x, 8.5 + i * 0.9 + Math.sin(t * 0.5 + i) * 0.8, z), this.Q.setFromEuler(this.E), this.B);
          m.setMatrixAt(i, this.M);
        }
        m.instanceMatrix.needsUpdate = true;
      }
    }
    for (const m of this.current.group) {
      const [x, z] = near(m.userData.x, m.userData.z);
      m.position.set(x, 0, z);
      m.visible = c.y < 1 && Math.hypot(x - c.x, z - c.z) < 100;
    }
  }
  // how the water is moving here, added to out
  flow(p, out) {
    out.set(0, 0, 0);
    const c = this.current;
    let best = 1e9,
      bi = -1;
    for (let i = 0; i < c.pts.length; i += 3) {
      const q = c.pts[i],
        d = wrap(q.x - p.x) ** 2 + (q.y - p.y) ** 2 + wrap(q.z - p.z) ** 2;
      if (d < best) {
        best = d;
        bi = i;
      }
    }
    const d = Math.sqrt(best);
    this.riding = 0;
    if (d < c.R * 1.5) {
      const k = smooth(c.R * 1.5, c.R * 0.6, d),
        q = c.pts[bi],
        v = c.dir[bi];
      out.set(
        v.x * 17 * k + clamp(wrap(q.x - p.x), -1, 1) * k * 1.4,
        v.y * 17 * k + clamp(q.y - p.y, -1, 1) * k * 1.4,
        v.z * 17 * k + clamp(wrap(q.z - p.z), -1, 1) * k * 1.4,
      );
      this.riding = k;
      this.along = v;
    }
    const l = Math.hypot(wrap(p.x - P.lift.x), wrap(p.z - P.lift.z));
    this.lifting = 0;
    if (l < 5.5 && p.y < 0.5) {
      const k = smooth(5.5, 2.6, l);
      out.y += 21 * k;
      this.lifting = k;
    }
    return out;
  }
  touch(p, r) {
    // did he land on a jellyfish?
    for (let i = 0; i < this.jelly.items.length; i++) {
      const o = this.jelly.items[i],
        dx = p.x - o.X,
        dy = p.y - o.Y - o.r * 0.15,
        dz = p.z - o.Z,
        R = o.r * 0.92 + r;
      if (dx * dx + dz * dz + dy * dy * 1.5 < R * R && U.uTime.value - o.hit > 0.35) {
        o.hit = U.uTime.value;
        this.jelly.info.setY(i, o.hit);
        this.jelly.info.needsUpdate = true;
        return o;
      }
    }
    return null;
  }
}
