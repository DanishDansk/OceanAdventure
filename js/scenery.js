// What grows and lies on the sea floor: corals, rocks, kelp, and the ice overhead in the Arctic.
import * as THREE from '../vendor/three.module.min.js';
import { TAU, clamp, fbm, hash, lerp, noise, rng, smooth } from './util.js';
import { U, material } from './water.js';
import { ground, seaName } from './world.js';

const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
// ---- building shapes ----
class Shape {
  constructor() {
    this.p = [];
    this.c = [];
    this.i = [];
  }
  vert(p, c) {
    this.p.push(p.x, p.y, p.z);
    this.c.push(...c);
    return this.p.length / 3 - 1;
  }
  tube(path, rad, sides, col) {
    const base = this.p.length / 3,
      up = v3(0.3, 0.1, 0.95).normalize();
    path.forEach((q, k) => {
      const d = v3().subVectors(path[Math.min(k + 1, path.length - 1)], path[Math.max(k - 1, 0)]).normalize(),
        a = v3().crossVectors(d, up).normalize(),
        b = v3().crossVectors(d, a),
        t = k / (path.length - 1);
      for (let s = 0; s < sides; s++) {
        const f = (s / sides) * TAU;
        this.vert(v3().copy(q).addScaledVector(a, Math.cos(f) * rad(t)).addScaledVector(b, Math.sin(f) * rad(t)), col(t));
      }
    });
    for (let k = 0; k < path.length - 1; k++)
      for (let s = 0; s < sides; s++) {
        const a = base + k * sides + s,
          b = base + k * sides + ((s + 1) % sides);
        this.i.push(a, a + sides, b, b, a + sides, b + sides);
      }
    const tip = this.vert(path[path.length - 1].clone(), col(1)),
      l = base + (path.length - 1) * sides;
    for (let s = 0; s < sides; s++) this.i.push(l + s, tip, l + ((s + 1) % sides));
    return this;
  }
  blob(detail, fn, col) {
    const g = new THREE.IcosahedronGeometry(1, detail),
      a = g.attributes.position,
      map = new Map();
    for (let k = 0; k < a.count; k++) {
      const d = v3(a.getX(k), a.getY(k), a.getZ(k)).normalize(),
        key = `${d.x.toFixed(3)},${d.y.toFixed(3)},${d.z.toFixed(3)}`;
      if (!map.has(key)) {
        const q = fn(d);
        map.set(key, this.vert(q, col(q, d)));
      }
      this.i.push(map.get(key));
    }
    return this;
  }
  lathe(prof, sides, wob, col) {
    const base = this.p.length / 3;
    prof.forEach(([r, y], k) => {
      for (let s = 0; s < sides; s++) {
        const f = (s / sides) * TAU,
          w = wob(f, k / (prof.length - 1));
        this.vert(v3(Math.cos(f) * r * w, y, Math.sin(f) * r * w), col(k / (prof.length - 1), f));
      }
    });
    for (let k = 0; k < prof.length - 1; k++)
      for (let s = 0; s < sides; s++) {
        const a = base + k * sides + s,
          b = base + k * sides + ((s + 1) % sides);
        this.i.push(a, a + sides, b, b, a + sides, b + sides);
      }
    return this;
  }
  done() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setIndex(this.i);
    g.computeVertexNormals();
    return g;
  }
}
const grey = v => [v, v, v];
const lump = (d, f, s) => fbm(d.x * f + 9, d.y * f + d.z * f * 1.3 + 7, 3, s);
// lo makes the simpler copies that stand in for corals and rocks too far away to see the difference
function corals(lo) {
  const r = rng(21),
    out = {};
  out.boulder = new Shape().blob(lo ? 2 : 4, d => v3(d.x, Math.max(d.y, -0.35) * 0.72, d.z).multiplyScalar(0.72 + 0.5 * lump(d, 2.2, 1) + 0.1 * lump(d, 7, 2)), q => grey(0.45 + 0.6 * smooth(-0.3, 0.6, q.y))).done();
  out.brain = new Shape().blob(lo ? 2 : 4, d => v3(d.x, Math.max(d.y, -0.3) * 0.8, d.z).multiplyScalar(0.93 + 0.12 * lump(d, 1.6, 3)), q => grey(0.4 + 0.65 * smooth(-0.3, 0.5, q.y))).done();
  const table = new Shape();
  table.tube([v3(0, -0.2, 0), v3(0.04, 0.2, 0), v3(0, 0.42, 0)], t => 0.2 - 0.05 * t + 0.16 * t * t, lo ? 4 : 7, t => grey(0.28 + 0.2 * t));
  table.lathe([[0.16, 0.36], [0.6, 0.45], [0.95, 0.53], [1, 0.58], [0.9, 0.6], [0.55, 0.555], [0.2, 0.52], [0.01, 0.51]], lo ? 12 : 26, (f, t) => 1 + 0.16 * Math.sin(f * 3 + 1) + 0.09 * Math.sin(f * 7) + 0.05 * Math.sin(f * 17), t => grey(t < 0.4 ? 0.3 : 0.75 + 0.35 * smooth(0.75, 0.45, t)));
  out.table = table.done();
  const stag = new Shape();
  const branch = (p, d, len, rad, depth) => {
    const q = p.clone().addScaledVector(d, len * 0.5).add(v3((r() - 0.5) * 0.05, 0.02, (r() - 0.5) * 0.05)),
      e = p.clone().addScaledVector(d, len).add(v3(0, len * 0.12, 0));
    stag.tube([p, q, e], t => rad * (1 - 0.45 * t), lo ? 3 : 5, t => grey(0.4 + (depth === 0 ? 0.25 : 0.4) * t + (depth === 2 ? 0.35 * t : 0)));
    if (depth < 2) for (let k = 0; k < (depth ? 1 : 3); k++) branch(p.clone().lerp(e, 0.45 + 0.5 * r()), v3(d.x + (r() - 0.5) * 1.5, Math.abs(d.y) * 0.6 + 0.35 + r() * 0.4, d.z + (r() - 0.5) * 1.5).normalize(), len * (0.55 + r() * 0.25), rad * 0.72, depth + 1);
  };
  for (let k = 0; k < 7; k++) {
    const a = (k / 7) * TAU + r();
    branch(v3(Math.cos(a) * 0.14, -0.08, Math.sin(a) * 0.14), v3(Math.cos(a) * 0.75, 0.8, Math.sin(a) * 0.75).normalize(), 0.42 + r() * 0.2, 0.036, 0);
  }
  out.stag = stag.done();
  const fing = new Shape();
  for (let k = 0; k < 17; k++) {
    const a = k * 2.4,
      q = Math.sqrt(k / 17) * 0.55,
      h = (0.5 + r() * 0.4) * (1 - q * 0.7),
      x = Math.cos(a) * q,
      z = Math.sin(a) * q;
    fing.tube([v3(x * 0.8, -0.1, z * 0.8), v3(x, h * 0.55, z), v3(x * 1.2, h * 0.92, z * 1.2), v3(x * 1.25, h, z * 1.25)], t => (t < 0.9 ? 0.082 + 0.02 * Math.sin(t * 5) : 0.045), lo ? 4 : 6, t => grey(0.32 + 0.72 * t));
  }
  out.finger = fing.done();
  const fan = new Shape(),
    net = (p, a, len, rad, n) => {
      const e = v3(p.x + Math.sin(a) * len, p.y + Math.cos(a) * len, (r() - 0.5) * 0.03);
      fan.tube([p, e], t => rad * (1 - 0.35 * t), 3, () => grey(0.6 + 0.06 * n));
      if (n < 4) {
        net(e, a - 0.25 - r() * 0.35, len * 0.82, rad * 0.68, n + 1);
        net(e, a + 0.25 + r() * 0.35, len * 0.82, rad * 0.68, n + 1);
        if (r() < 0.4) net(p.clone().lerp(e, 0.6), a + (r() < 0.5 ? -0.8 : 0.8), len * 0.6, rad * 0.5, n + 2);
      }
    };
  net(v3(0, -0.05, 0), 0.05, 0.3, 0.026, 0);
  out.fan = fan.done();
  out.barrel = new Shape().lathe([[0.3, -0.1], [0.42, 0.1], [0.52, 0.45], [0.5, 0.85], [0.42, 1.05], [0.36, 1.06], [0.36, 0.9], [0.32, 0.4], [0.02, 0.2]], lo ? 10 : 22, (f, t) => 1 + 0.07 * Math.sin(f * 11) * (t < 0.6 ? 1 : 0.3), t => grey(t < 0.55 ? 0.5 + 0.5 * t : lerp(0.75, 0.08, smooth(0.55, 0.9, t)))).done();
  const leaf = new Shape();
  for (let k = 0; k < 9; k++) {
    const a = k * 2.4,
      R = 0.35 + r() * 0.35,
      y = 0.08 + k * 0.045;
    leaf.lathe([[0.05, y - 0.06], [R * 0.6, y + 0.02], [R, y + 0.13], [R * 0.96, y + 0.145], [R * 0.55, y + 0.05], [0.03, y]], lo ? 8 : 14, f => (Math.cos(f - a) > -0.35 ? 1 + 0.12 * Math.sin(f * 5 + k) : 0.25), t => grey(t > 0.4 ? 0.95 - 0.35 * smooth(0.6, 1, t) : 0.35));
  }
  out.leaf = leaf.done();
  for (let k = 0; k < 3; k++) out['rock' + k] = new Shape().blob(lo ? 2 : 3, d => { const s = 0.62 + 0.75 * lump(d, 1.3 + k * 0.4, 30 + k) + 0.18 * lump(d, 5, 40 + k); return v3(d.x * (1 + k * 0.15), Math.max(d.y, -0.45) * (0.75 - k * 0.12), d.z).multiplyScalar(s); }, q => grey(0.5 + 0.5 * smooth(-0.3, 0.5, q.y))).done();
  return out;
}
// one giant kelp: x and z are metres from the stem, y is how far up it (0 to 1), aUp is metres above that point
function kelpShape() {
  const p = [], up = [], n = [], c = [], i = [], r = rng(5);
  const quad = (t, a, len, wid, rise) => {
    const b = p.length / 3, dx = Math.cos(a), dz = Math.sin(a), S = 6;
    for (let k = 0; k <= S; k++) {
      const u = k / S, w = wid * Math.sin(Math.min(u * 1.12 + 0.1, 1) * Math.PI) ** 0.75 * 0.5 * (1 + 0.16 * Math.sin(u * 17 + a * 5)) + 0.004, x = dx * len * u, z = dz * len * u, y = rise * u - (0.45 + 0.35 * Math.abs(Math.sin(a * 3.7))) * len * u * u;
      for (const s of [-1, 1]) {
        p.push(x - dz * w * s, t, z + dx * w * s);
        up.push(y + w * s * 0.5);
        n.push(dx * 0.3 - dz * 0.3 * s, 0.8, dz * 0.3 + dx * 0.3 * s);
        c.push(0.85 + 0.3 * u);
      }
      if (k < S) { const q = b + k * 2; i.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); }
    }
  };
  for (let s = 0; s < 3; s++) {
    const b = p.length / 3, a = s * 2.1, R = 24;
    for (let k = 0; k <= R; k++) for (let q = 0; q < 3; q++) { const f = q * 2.094; p.push(Math.cos(a) * 0.14 + Math.cos(f) * 0.013, k / R, Math.sin(a) * 0.14 + Math.sin(f) * 0.013); up.push(0); n.push(Math.cos(f), 0, Math.sin(f)); c.push(0.7); }
    for (let k = 0; k < R; k++) for (let q = 0; q < 3; q++) { const x = b + k * 3 + q, y = b + k * 3 + ((q + 1) % 3); i.push(x, x + 3, y, y, x + 3, y + 3); }
    for (let k = 1; k < 34; k++) quad(0.05 + ((k + r() * 0.7) / 34) * 0.93, k * 2.4 + a + r() * 1.6, 0.62 + r() * 0.62, 0.17 + r() * 0.1, 0.2 + r() * 0.2);
  }
  for (let k = 0; k < 26; k++) quad(1, k * 1.7, 1.2 + r() * 1.9, 0.22, 0.4);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
  g.setAttribute('aUp', new THREE.Float32BufferAttribute(up, 1));
  g.setAttribute('aC', new THREE.Float32BufferAttribute(c, 1));
  g.setIndex(i);
  return g;
}
const COLS = {
  boulder: [[0.36, 0.29, 0.13], [0.3, 0.26, 0.17], [0.34, 0.24, 0.2], [0.26, 0.29, 0.14]],
  brain: [[0.35, 0.3, 0.14], [0.24, 0.3, 0.16], [0.4, 0.33, 0.2]],
  table: [[0.34, 0.26, 0.15], [0.3, 0.22, 0.22], [0.25, 0.27, 0.2]],
  stag: [[0.42, 0.31, 0.16], [0.36, 0.33, 0.4], [0.45, 0.38, 0.22]],
  finger: [[0.45, 0.3, 0.34], [0.36, 0.34, 0.16], [0.42, 0.34, 0.26]],
  fan: [[0.44, 0.12, 0.13], [0.38, 0.16, 0.34], [0.52, 0.32, 0.08]],
  barrel: [[0.34, 0.17, 0.13], [0.3, 0.2, 0.18]],
  leaf: [[0.36, 0.3, 0.15], [0.32, 0.25, 0.26], [0.26, 0.31, 0.18]],
  rock0: [[1, 1, 1]], rock1: [[1, 1, 1]], rock2: [[1, 1, 1]],
};
const REEF = [['boulder', 0.2, 0.35, 1.5], ['brain', 0.31, 0.25, 0.8], ['table', 0.45, 0.6, 1.5], ['stag', 0.62, 0.6, 1.3], ['finger', 0.77, 0.4, 0.9], ['leaf', 0.88, 0.45, 1.1], ['fan', 0.95, 0.7, 1.3], ['barrel', 1.01, 0.5, 1.2]];

export class Scenery {
  constructor(scene, small) {
    this.scene = scene;
    this.far = this.far0 = small ? 46 : 66;
    this.cap = small ? 300 : 700;
    this.tint = { value: v3(1, 1, 1) };
    this.kinds = {}; // seen from close by
    this.afar = {}; // the same things, simpler, further off
    for (const [g, into] of [[corals(false), this.kinds], [corals(true), this.afar]]) for (const k in g) {
      const m = new THREE.InstancedMesh(g[k], material({
        side: k === 'fan' || k === 'leaf' || k === 'barrel' ? THREE.DoubleSide : THREE.FrontSide,
        uniforms: { uTint: this.tint, uSway: { value: k === 'fan' ? 1 : 0 }, uFar: { value: this.far } },
        vertex: `uniform float uSway; varying vec3 vP, vN, vC, vR; varying float vF; attribute vec3 color; uniform float uFar;
          void main(){ vec4 p = instanceMatrix*vec4(position, 1.); if (uSway > 0.) { float a = position.y*position.y*.16; p.x += a*sin(uTime*.9 + p.x*.2 + p.z*.15); p.z += a*.6*sin(uTime*.7 + p.x*.3); } vP = p.xyz; vN = mat3(instanceMatrix)*normal; vC = instanceColor*color; vR = position; vF = smoothstep(uFar, uFar*.8, distance(p.xyz, uCam)); gl_Position = projectionMatrix*viewMatrix*p; }`,
        fragment: `varying vec3 vP, vN, vC, vR; varying float vF; uniform vec3 uTint;
          void main(){ if (vF < fract(52.9829189*fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))))) discard; vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n; float L = distance(vP, uCam), near = smoothstep(16., 2., L); vec2 q = abs(n.y) > .6 ? vP.xz : vec2(vP.x + vP.z, vP.y); vec4 t = texture2D(uGrain, q*.9), u = texture2D(uGrain, q*3.3);
            vec3 a = vC*uTint*(.72 + .5*t.r); ${k === 'brain' ? 'float w = abs(fract(texture2D(uGrain, q*.55).r*9.) - .5)*2.; a *= .5 + .75*smoothstep(.15, .7, w);' : k.startsWith('rock') ? 'a *= .62 + .5*u.r; a = mix(a, vec3(.24, .13, .13), smoothstep(.52, .7, t.a)*.55*exp(vP.y*.02));' : 'a *= 1. - near*(.35 - .7*u.b)*.5;'}
            n = normalize(n + near*(u.rgb - .5).xzy*.4); gl_FragColor = vec4(film(haze(a*light(n, vP, .3), vP)) + dither(gl_FragCoord.xy), 1.); }`,
      }), 260);
      m.setColorAt(0, new THREE.Color());
      m.frustumCulled = false;
      m.count = 0;
      scene.add(m);
      into[k] = m;
    }
    this.meshes = [...Object.values(this.kinds), ...Object.values(this.afar)];
    this.kelp = new THREE.InstancedMesh(kelpShape(), material({
      side: THREE.DoubleSide,
      vertex: `attribute float aUp, aC; varying vec3 vP, vN; varying float vA, vT; void main(){ vec3 o = instanceMatrix[3].xyz; float h = instanceMatrix[1].y, t = position.y, y = t*h, ca = instanceMatrix[0].x, sa = instanceMatrix[0].z; vec2 q = mat2(ca, sa, -sa, ca)*position.xz;
        float s = uTime*.62 + o.x*.09 + o.z*.07; vec2 sw = vec2(sin(s - t*1.6), .5*sin(s*.8 + 1. - t*1.3))*(t*t*h*.075) + vec2(.7, .35)*t*t*h*.10; float over = max(o.y + y + .25, 0.)*step(.8, t);
        vec3 p = vec3(o.x + q.x + sw.x + over*1.4, o.y + y + aUp*.8, o.z + q.y + sw.y); float top = waves(p.xz).x - .06; p.y = min(p.y, top); p.xz += vec2(sin(uTime*1.3 + position.x*4. + t*30.), cos(uTime*1.1 + position.z*4. + t*26.))*.035; vP = p; vN = normal; vA = aC; vT = t; gl_Position = projectionMatrix*viewMatrix*vec4(p, 1.); }`,
      fragment: `varying vec3 vP, vN; varying float vA, vT; void main(){ vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n; vec3 a = mix(vec3(.115, .085, .022), vec3(.20, .155, .035), vA - .4)*(.75 + .5*texture2D(uGrain, vP.xy*.8).r); vec3 l = light(n, vP, .6); vec3 back = vec3(.42, .33, .05)*day(vP.y)*uDirect*max(dot(normalize(vP - uCam), uSunW), 0.)*.8*exp(vP.y*.05); gl_FragColor = vec4(film(haze(a*l + back*.5, vP)) + dither(gl_FragCoord.xy), 1.); }`,
    }), small ? 90 : 170);
    this.kelp.frustumCulled = false;
    this.kelp.count = 0;
    scene.add(this.kelp);
    this.cache = new Map();
    this.at = v3(1e9, 0, 0);
    this.seen = -1;
  }
  use(sea) {
    this.cache.clear();
    this.at.x = 1e9;
    const r = sea.rock;
    this.rock = r.map(v => v * 1.25);
    this.kelp.count = 0;
  }
  lite(v) {
    this.far = [this.far0, this.far0 * 0.8, this.far0 * 0.62][v];
    this.at.x = 1e9;
    for (const m of this.meshes) m.material.uniforms.uFar.value = this.far;
  }
  // what stands on one tile
  plant(m) {
    const { x, z } = m.userData, out = [], n = seaName(), step = n === 'coral' ? 1.45 : 2.9;
    for (let b = 0; b < 32; b += step) for (let a = 0; a < 32; a += step) {
      const ix = Math.round((x + a) * 10), iz = Math.round((z + b) * 10), h0 = hash(ix, iz, 1), h1 = hash(ix, iz, 2), h2 = hash(ix, iz, 3), h3 = hash(ix, iz, 4), px = x + a + h1 * step, pz = z + b + h2 * step, y = ground(px, pz), d = -y;
      if (d < 0.5) continue;
      const patch = noise(px * 0.05, pz * 0.05, 51) * 0.6 + noise(px * 0.17, pz * 0.17, 52) * 0.4;
      if (n === 'coral' && d < 75) {
        const dens = smooth(0.6, 2, d) * (0.2 + 0.85 * smooth(4, 7, d)) * (1 - smooth(34, 70, d) * 0.85) * smooth(0.26, 0.46, patch);
        if (h0 < dens) {
          let q = h3 + (d > 28 ? 0.35 : 0);
          if (d < 3) q *= 0.75;
          const [k, , lo, hi] = REEF.find(e => q % 1.0001 < e[1]);
          let s = lo + (hi - lo) * h1 * h1 * (k === 'boulder' ? 1.4 : 1);
          if (d < 3) s = Math.min(s * 0.6, d * 0.45);
          out.push([k, px, y, pz, s, h2 * TAU, COLS[k][Math.floor(h1 * 97) % COLS[k].length], 0.8 + h3 * 0.4]);
          continue;
        }
      }
      if (n === 'kelp' && d > 5 && d < 27 && h0 < 0.55 * smooth(0.42, 0.56, fbm(px * 0.013, pz * 0.013, 3, 44)) + 0.012) out.push(['kelp', px, y, pz, d + 1.5 + h1 * 3, h2 * TAU]);
      const rk = n === 'coral' ? 0.03 * smooth(30, 80, d) : n === 'kelp' ? 0.1 * smooth(0.4, 0.6, patch) + 0.02 : 0.045;
      if (h3 < rk) out.push(['rock' + (Math.floor(h1 * 31) % 3), px, y - 0.05, pz, 0.25 + h2 * h2 * (d > 60 ? 2.4 : 1.5), h1 * TAU, this.rock, 0.8 + h2 * 0.5]);
    }
    return out;
  }
  update(terrain, cam) {
    if (terrain.changed === this.seen && cam.distanceTo(this.at) < 5) return;
    this.seen = terrain.changed;
    this.at.copy(cam);
    const all = [];
    for (const m of terrain.near().values()) {
      const u = m.userData;
      if (Math.hypot(u.x + 16 - cam.x, u.z + 16 - cam.z) > this.far + 24) continue;
      if (!m.things) m.things = this.plant(m);
      for (const t of m.things) {
        const d = Math.hypot(t[1] - cam.x, t[2] - cam.y, t[3] - cam.z), k = t[0] === 'kelp';
        if (d < (k ? this.far + 15 : Math.min(this.far, t[0] === 'stag' || t[0] === 'fan' || t[0] === 'finger' ? 7 + t[4] * 20 : 13 + t[4] * (this.far > 50 ? 38 : 26)))) all.push([d, t]);
      }
    }
    all.sort((a, b) => a[0] - b[0]);
    const n = {}, M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), c = new THREE.Color();
    let tot = 0, kn = 0;
    for (const [d, t] of all) {
      if (t[0] === 'kelp') {
        if (kn < this.kelp.instanceMatrix.count) {
          M.set(Math.cos(t[5]), 0, 0, t[1], 0, t[4], 0, t[2], Math.sin(t[5]), 0, 1, t[3], 0, 0, 0, 1);
          this.kelp.setMatrixAt(kn++, M);
        }
        continue;
      }
      if (tot++ > this.cap) continue;
      // the fine copy only where the eye can tell: close by, a little further for the big ones
      const off = d > 11 + t[4] * 7 && t[0] !== 'fan', id = (off ? '~' : '') + t[0];
      const k = (off ? this.afar : this.kinds)[t[0]], i = n[id] || 0;
      if (i >= k.instanceMatrix.count) continue;
      n[id] = i + 1;
      const s = t[4];
      M.compose(v3(t[1], t[2], t[3]), q.setFromEuler(e.set((t[7] - 1) * 0.5, t[5], (t[7] - 1) * 0.6)), v3(s, s, s));
      k.setMatrixAt(i, M);
      k.setColorAt(i, c.setRGB(t[6][0] * t[7], t[6][1] * t[7], t[6][2] * t[7]));
    }
    for (const [set, mark] of [[this.kinds, ''], [this.afar, '~']]) for (const k in set) {
      const m = set[k];
      m.count = n[mark + k] || 0;
      m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true;
      m.visible = m.count > 0;
    }
    this.kelp.count = kn;
    this.kelp.visible = kn > 0;
    this.kelp.instanceMatrix.needsUpdate = true;
  }
}

// ---- sea ice: floes with cracks of open water between them, thick where they have been pushed together ----
export function iceAt(x, z) {
  if (seaName() !== 'ice') return 0;
  const w = fbm(x * 0.011 + 3, z * 0.011, 3, 61), lead = Math.abs(noise(x * 0.0085 + w * 0.9, z * 0.0085 - w * 0.8, 62) - 0.5), hole = noise(x * 0.021, z * 0.021, 63);
  let open = Math.max(smooth(0.055, 0.02, lead), smooth(0.8, 0.88, hole), smooth(26, 17, Math.hypot(x % 1e9, z)));
  const keel = 1 - Math.abs(noise(x * 0.034, z * 0.034, 64) * 2 - 1);
  return (0.9 + 1.1 * w + 5.2 * Math.pow(keel, 6) + 0.5 * noise(x * 0.3, z * 0.3, 65)) * Math.max(1 - open * 1.6, 0);
}
export class Ice {
  constructor(scene) {
    const C = (this.C = 110), W = C + 1, idx = [];
    for (let j = 0; j < C; j++) for (let i = 0; i < C; i++) { const a = j * W + i; idx.push(a, a + 1, a + W, a + 1, a + W + 1, a + W); }
    this.p = new Float32Array(W * W * 3);
    this.g = new THREE.BufferGeometry();
    this.g.setAttribute('position', new THREE.BufferAttribute(this.p, 3));
    this.g.setIndex(idx);
    const mk = top => {
      const m = new THREE.Mesh(this.g, material({
        side: THREE.DoubleSide,
        vertex: `varying vec3 vP; varying float vD; void main(){ vec3 p = position; vD = p.y; p.y = ${top ? 'p.y*.13 + .02' : '-p.y'}; vP = p; gl_Position = projectionMatrix*viewMatrix*vec4(p, 1.); }`,
        fragment: `varying vec3 vP; varying float vD; void main(){ if (vD < .08) discard; vec3 n = normalize(cross(dFdx(vP), dFdy(vP))); if (n.y ${top ? '<' : '>'} 0.) n = -n; vec4 t = texture2D(uGrain, vP.xz*.06), u = texture2D(uGrain, vP.xz*.35);
          ${top ? 'vec3 c = vec3(.86, .89, .93)*light(n, vec3(vP.x, 1., vP.z), .3)*(.85 + .25*t.r);' : 'float thin = exp(-vD*.75); vec3 c = vec3(.30, .72, .80)*uSunCol*(.05 + .75*thin)*(.5 + .9*t.r)*(.85 + .3*u.r); c += vec3(.5, .62, .66)*light(n, vP, .3)*.35;'} gl_FragColor = vec4(film(haze(c, vP)) + dither(gl_FragCoord.xy), 1.); }`,
      }));
      m.frustumCulled = false;
      m.renderOrder = 6;
      scene.add(m);
      return m;
    };
    this.under = mk(false);
    this.top = mk(true);
    this.x = this.z = 1e9;
  }
  update(at) {
    const on = seaName() === 'ice';
    this.under.visible = this.top.visible = on && at.y > -140;
    if (!on || at.y < -140) return;
    const S = 2.2, C = this.C, W = C + 1, cx = Math.round(at.x / S / 6) * 6, cz = Math.round(at.z / S / 6) * 6;
    if (cx === this.x && cz === this.z) return;
    this.x = cx;
    this.z = cz;
    for (let j = 0, k = 0; j < W; j++) for (let i = 0; i < W; i++, k += 3) {
      const x = (cx + i - C / 2) * S, z = (cz + j - C / 2) * S;
      this.p[k] = x;
      this.p[k + 1] = iceAt(x, z);
      this.p[k + 2] = z;
    }
    this.g.attributes.position.needsUpdate = true;
  }
}
export { U, clamp };
