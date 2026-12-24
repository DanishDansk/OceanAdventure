// The other animals: the same species you can choose, living at the depths where they are really found,
// plus shoals of small fish that school by three rules (keep apart, match your neighbours, stay together).
import * as THREE from '../vendor/three.module.min.js';
import { TAU, clamp, ease, lerp, rng, smooth, turn } from './util.js';
import { U, material, waveAt } from './water.js';
import { Animal, load } from './animal.js';
import { SPECIES } from './species.js';
import { Body } from './swim.js';
import { ground, seaName, theSea } from './world.js';
import { iceAt } from './scenery.js';

const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z),
  D = v3(),
  D2 = v3();
const PODS = { orca: 4, bottlenose: 5, common: 7, spinner: 7, dall: 4, porpoise: 2, risso: 4, pilot: 4, beluga: 5, narwhal: 4, scalloped: 7, sperm: 2, greyreef: 4, blacktipreef: 3, spinnershark: 3, dogfish: 4, humpback: 2 };
// a few animals turn up outside the sea where you would start with them
const ALSO = { ice: ['orca'], kelp: ['humpback', 'bottlenose', 'whitetip'], coral: ['mako', 'blue', 'orca', 'risso', 'sixgill'], miocene: [], eocene: [], permian: [] };

export class Life {
  constructor(scene, small) {
    this.scene = scene;
    this.most = small ? 6 : 10;
    this.all = [];
    this.wait = 0;
    this.shoals = [0, 1].map(i => new Shoal(scene, small ? 90 : 170, i));
  }
  use() {
    for (const a of this.all) a.an.free();
    this.all = [];
    this.wait = 0.5;
    this.star = null;
    for (const s of this.shoals) s.gone = 0;
  }
  fits(sp, depth, floor) {
    if (sp.rest) return floor > sp.floor * 0.45 && floor < sp.floor * 2.6 + 3 && floor - depth < 30;
    if (floor < Math.min(sp.floor * 0.4, 400)) return false;
    if (sp.breath) return depth < Math.min(sp.deep * 0.45, 700) && floor > sp.len * 1.5;
    const lo = sp.at * 0.35,
      hi = Math.max(sp.at * 3, 45);
    return depth > lo - 25 && depth < hi + 25;
  }
  async add(sp, pos, yaw, o = {}) {
    const an = new Animal(sp),
      h = (await load(sp.id, true)).head;
    await an.ready(false);
    if (o.sea && o.sea !== seaName()) return an.free();
    const b = new Body(sp, h);
    b.place(pos.x, pos.y, pos.z, yaw);
    b.air = 0.4 + Math.random() * 0.6;
    this.scene.add(an.group);
    const n = { sp, an, b, yaw, want: pos.y, t: Math.random() * 5, lead: null, off: v3(), dir: v3(0, 0, 1), nosy: Math.random() < 0.75 ? 16 : 0, ...o };
    this.all.push(n);
    return n;
  }
  spawn(me, avoid) {
    const depth = -me.pos.y,
      sea = seaName(),
      a = me.yaw + (Math.random() - 0.5) * (Math.random() < 0.75 ? 1.9 : TAU), // mostly up ahead, just past where you can see
      R = (sea === 'kelp' ? 40 : 50) + Math.random() * 16,
      x = me.pos.x + Math.sin(a) * R,
      z = me.pos.z + Math.cos(a) * R,
      floor = -ground(x, z);
    if (floor < 1) return;
    const have = new Set(this.all.map(n => n.sp.id)),
      list = SPECIES.filter(s => (s.sea === sea || ALSO[sea].includes(s.id)) && (s.kind !== 'extinct' || theSea().old) && !have.has(s.id) && s.id !== avoid && this.fits(s, depth, floor));
    // the kind you are playing turns up too, now and then
    if (!list.length) return;
    const sp = list[Math.floor(Math.random() * list.length)],
      n = Math.min(PODS[sp.id] ? 1 + Math.floor(Math.random() * PODS[sp.id]) : 1, this.most - this.all.length),
      y = sp.rest ? -floor + 0.6 : clamp(-depth + (Math.random() - 0.5) * 24, -floor + sp.len * 0.5 + 1, -(sp.len * 0.25 + 1)),
      yaw = a + Math.PI + (Math.random() - 0.5) * 0.5;
    let lead = null;
    for (let i = 0; i < n; i++) {
      const off = v3((Math.random() - 0.5) * sp.len * 4.5, (Math.random() - 0.5) * sp.len * 1.4, (Math.random() - 0.5) * sp.len * 5);
      const p = v3(x, y, z).add(i ? off : v3());
      p.y = Math.min(p.y, -sp.len * 0.2 - 0.4);
      this.add(sp, p, yaw, { sea, lead: null, off, pod: i ? 1 : 0 }).then(q => {
        if (!q) return;
        if (i === 0) lead = q;
        else q.lead = () => lead;
      });
    }
  }
  steer(n, me, dt) {
    const { b, sp } = n,
      gy = ground(b.pos.x + n.dir.x * sp.len * 1.5, b.pos.z + n.dir.z * sp.len * 1.5);
    n.t -= dt;
    const L0 = n.lead && n.lead(),
      L = L0 && L0 !== n ? L0 : null;
    if (n.star) {
      // the giant circles you, now closer, now further
      const r = sp.len * (0.9 + 0.35 * Math.sin(U.uTime.value * 0.09)) + me.L,
        a = Math.atan2(b.pos.x - me.pos.x, b.pos.z - me.pos.z) + (sp.cruise * 1.2) / r + 0.35;
      D.set(me.pos.x + Math.sin(a) * r, clamp(me.pos.y - sp.len * 0.12 + Math.sin(U.uTime.value * 0.07) * 5, gy + sp.len * 0.3, -sp.len * 0.22), me.pos.z + Math.cos(a) * r).sub(b.pos).normalize();
      n.dir.lerp(D, 1 - Math.exp(-dt)).normalize();
      const far = b.pos.distanceTo(me.pos);
      b.step({ dir: n.dir, push: far > r * 1.6 ? 2.4 : 1.15 }, dt);
      if (sp.breath) b.air = 1;
      return;
    }
    if (n.t < 0) {
      n.t = 5 + Math.random() * 9;
      n.yaw += (Math.random() - 0.5) * 0.9;
      n.want = b.pos.y + (Math.random() - 0.5) * Math.min(16, sp.len * 3);
      const away = Math.hypot(me.pos.x - b.pos.x, me.pos.z - b.pos.z);
      // most animals come over for a look before they move on
      if (!L && n.nosy > 0 && away > 9 + sp.len * 1.5) {
        n.nosy--;
        n.t = 3;
        n.yaw = Math.atan2(me.pos.x + me.vel.x * 6 - b.pos.x, me.pos.z + me.vel.z * 6 - b.pos.z) + (Math.random() - 0.5) * 0.3;
        n.hurry = 1.7;
        n.lazy = false;
        if (!sp.rest) n.want = me.pos.y + (Math.random() - 0.4) * 5;
      } else n.hurry = 0.95;
      n.lazy = sp.rest && Math.random() < 0.55;
    }
    if (sp.breath && b.air < 0.45) n.up = true;
    if (n.up && b.air > 0.97) {
      n.up = false;
      n.want = b.pos.y - 12;
    }
    let y = n.up ? -0.1 : clamp(n.want, gy + (sp.rest ? 0.4 : sp.len * 0.45 + 0.8), -Math.max(sp.len * 0.2, 0.7));
    if (iceAt(b.pos.x, b.pos.z) > 0.2) {
      y = Math.min(y, -7);
      if (sp.breath) b.air = Math.max(b.air, 0.3);
    }
    if (L) {
      D2.copy(L.b.pos).addScaledVector(L.dir, sp.len * 2).add(n.off);
      D.copy(D2).sub(b.pos);
      const far = D.length();
      D.normalize().lerp(L.dir, clamp(1 - far / (sp.len * 8), 0, 0.8));
      n.hurry = clamp(0.85 + (far - sp.len * 3) / (sp.len * 10), 0.8, 1.9);
      if (n.up) D.y = 0.5;
    } else {
      const uphill = gy > b.pos.y - sp.len * 0.35 ? 1.4 : 0;
      n.yaw += uphill * dt;
      D.set(Math.sin(n.yaw), clamp((y - b.pos.y) / (sp.len * 2.2 + 4), -0.45, 0.45), Math.cos(n.yaw));
    }
    // keep a body length of water between us
    D2.copy(b.pos).sub(me.pos);
    const gap = D2.length(),
      room = (sp.len + me.L) * 0.55;
    if (gap < room) D.addScaledVector(D2.normalize(), (1 - gap / room) * 1.5);
    n.dir.lerp(D.normalize(), 1 - Math.exp(-dt * 1.2)).normalize();
    b.step({ dir: n.dir, push: n.lazy ? 0 : n.hurry || 0.95, stay: n.lazy && b.floor < b.half * 2 }, dt);
    if (sp.breath && b.atAir) b.air = Math.min(1, b.air + dt * 0.12);
  }
  update(me, cam, dt, steps, avoid, onBlow) {
    this.wait -= dt * Math.min(steps, 3);
    if (this.wait < 0 && this.all.length < this.most && !theSea().old) {
      this.wait = this.all.length < 2 ? 2 : 3 + Math.random() * 5;
      this.spawn(me, avoid);
    }
    for (let i = this.all.length - 1; i >= 0; i--) {
      const n = this.all[i],
        d = n.b.pos.distanceTo(me.pos);
      if (!n.star && d > 125 + n.sp.len * 2) {
        n.an.free();
        this.all.splice(i, 1);
        continue;
      }
      for (let s = 0; s < steps; s++) this.steer(n, me, dt);
      if (n.sp.breath && n.b.atAir && !n.blew) {
        n.blew = 5 + n.sp.len * 0.4;
        onBlow(n);
      }
      if (n.blew) n.blew = Math.max(0, n.blew - dt * steps);
      n.b.show(n.an);
      const dc = n.b.pos.distanceTo(cam.position);
      if (!n.an.hi && !n.asked && n.sp.len / Math.max(dc - n.sp.len * 0.4, 0.2) > 0.12) {
        n.asked = true;
        n.an.ready(true);
      }
      n.an.draw(cam);
    }
    this.shoals.forEach(s => s.update(me, this.all, cam, dt * Math.min(steps, 2)));
  }
}

// ---- shoals ----
const FISH = {
  coral: { n: 'fusilier', len: 0.26, back: [0.05, 0.2, 0.42], side: [0.22, 0.45, 0.62], belly: [0.7, 0.72, 0.7], tail: [0.6, 0.48, 0.06], v: 0.9 },
  coral2: { len: 0.13, back: [0.5, 0.2, 0.07], side: [0.62, 0.26, 0.1], belly: [0.7, 0.42, 0.24], tail: [0.5, 0.18, 0.2], v: 0.5 },
  kelp: { len: 0.24, back: [0.05, 0.1, 0.12], side: [0.5, 0.55, 0.56], belly: [0.75, 0.76, 0.75], tail: [0.18, 0.2, 0.2], v: 1.1 },
  ice: { len: 0.2, back: [0.17, 0.14, 0.09], side: [0.4, 0.37, 0.3], belly: [0.62, 0.6, 0.55], tail: [0.2, 0.17, 0.12], v: 0.5 },
  deep: { len: 0.09, back: [0.04, 0.04, 0.05], side: [0.2, 0.22, 0.25], belly: [0.12, 0.12, 0.14], tail: [0.08, 0.08, 0.09], v: 0.35, glow: 1 },
};
function fishShape() {
  const p = [], n = [], c = [], i = [], R = 9, S = 8;
  const prof = [[0, 0.004, 0.004], [0.06, 0.055, 0.035], [0.16, 0.098, 0.055], [0.32, 0.125, 0.064], [0.5, 0.115, 0.055], [0.66, 0.08, 0.036], [0.78, 0.045, 0.019], [0.85, 0.034, 0.011], [0.88, 0.03, 0.006]];
  prof.forEach(([s, h, w], r) => { for (let k = 0; k < S; k++) { const a = (k / S) * TAU; p.push(Math.sin(a) * w, Math.cos(a) * h - 0.008, 0.45 - s); n.push(Math.sin(a) / w, Math.cos(a) / h, 0); c.push(Math.cos(a), s, 0); } });
  for (let r = 0; r < R - 1; r++) for (let k = 0; k < S; k++) { const a = r * S + k, b = r * S + ((k + 1) % S); i.push(a, a + S, b, b, a + S, b + S); }
  const fin = pts => { const b = p.length / 3; for (const [s, y] of pts) { p.push(0, y, 0.45 - s); n.push(1, 0.2, 0); c.push(0, s, 1); } for (let k = 1; k < pts.length - 1; k++) i.push(b, b + k, b + k + 1); };
  fin([[0.84, 0], [0.88, 0.035], [1.02, 0.13], [0.94, 0]]);
  fin([[0.84, 0], [0.94, 0], [1.02, -0.14], [0.88, -0.035]]);
  fin([[0.3, 0.105], [0.38, 0.17], [0.6, 0.12], [0.62, 0.085]]);
  fin([[0.55, -0.1], [0.62, -0.15], [0.74, -0.075], [0.73, -0.06]]);
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
  g.setAttribute('aC', new THREE.Float32BufferAttribute(c, 3));
  g.setIndex(i);
  return g;
}
class Shoal {
  constructor(scene, count, i) {
    this.i = i;
    this.N = count;
    this.p = new Float32Array(count * 3);
    this.v = new Float32Array(count * 3);
    this.r = rng(100 + i);
    this.c = v3();
    this.go = v3(1, 0, 0);
    this.gone = 0;
    const g = fishShape();
    this.ap = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4);
    this.av = new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3);
    g.setAttribute('aP', this.ap);
    g.setAttribute('aV', this.av);
    g.instanceCount = count;
    this.u = { uLen: { value: 0.2 }, uBack: { value: v3() }, uSide: { value: v3() }, uBelly: { value: v3() }, uTail: { value: v3() }, uShine: { value: 0 } };
    this.mesh = new THREE.Mesh(g, material({
      side: THREE.DoubleSide, uniforms: this.u,
      vertex: `attribute vec3 aC, aV; attribute vec4 aP; uniform float uLen; varying vec3 vP, vN, vC; void main(){ vec3 f = normalize(aV), r = normalize(cross(vec3(0., 1., 0.), f)), u = cross(f, r); vec3 p = position*uLen*(.85 + .3*fract(aP.w*7.)); float s = aC.y; p.x += uLen*(.012 + .10*s*s)*sin(aP.w - s*5.5); vP = aP.xyz + r*p.x + u*p.y + f*p.z; vec3 n = normalize(normal); vN = r*n.x + u*n.y + f*n.z; vC = aC; gl_Position = projectionMatrix*viewMatrix*vec4(vP, 1.); }`,
      fragment: `varying vec3 vP, vN, vC; uniform vec3 uBack, uSide, uBelly, uTail; uniform float uShine; void main(){ vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n; vec3 a = mix(uSide, uBack, smoothstep(.25, .6, vC.x)); a = mix(a, uBelly, smoothstep(-.2, -.75, vC.x)); if (vC.z > .5) a = mix(uBack, uTail, smoothstep(.6, .9, vC.y)); a = mix(a, vec3(.01), smoothstep(.028, .018, length(vec2(vC.y - .085, (vC.x - .25)*.07)))*(1. - vC.z)); vec3 c = a*light(n, vP, .5); vec3 d = normalize(vP - uCam), h = normalize(uSunW - d); c += day(vP.y)*uDirect*pow(max(dot(n, h), 0.), 14.)*.35*(1. - vC.z); c += vec3(.15, .55, .9)*uShine*smoothstep(.6, 1., fract(vC.y*9.))*step(vC.x, -.35)*(1. - vC.z)*.9; gl_FragColor = vec4(film(haze(c, vP)) + dither(gl_FragCoord.xy), 1.); }`,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    scene.add(this.mesh);
  }
  born(me) {
    const sea = seaName(), dep = -me.pos.y, a = this.r() * TAU, R = 26 + this.r() * 12, x = me.pos.x + Math.sin(a) * R, z = me.pos.z + Math.cos(a) * R, g = ground(x, z), dark = dep > 230;
    if (g > -4 || theSea().old && dep > 200 || dep > 900) return;
    const k = (this.k = dark ? FISH.deep : sea === 'coral' && this.i ? FISH.coral2 : FISH[sea] || FISH.kelp);
    this.c.set(x, clamp(me.pos.y + (this.r() - 0.3) * 10, g + (this.i && !dark ? 1.5 : 3), -2), z);
    this.u.uLen.value = k.len;
    for (const [q, w] of [['uBack', k.back], ['uSide', k.side], ['uBelly', k.belly], ['uTail', k.tail]]) this.u[q].value.set(...w);
    this.u.uShine.value = k.glow ? 1 : 0;
    const w = this.N ** 0.4 * k.len * 1.5;
    for (let i = 0; i < this.N; i++) {
      this.p[i * 3] = x + (this.r() - 0.5) * w * 2;
      this.p[i * 3 + 1] = Math.min(this.c.y + (this.r() - 0.5) * w, -0.5);
      this.p[i * 3 + 2] = z + (this.r() - 0.5) * w * 2;
      const b = a + Math.PI + (this.r() - 0.5);
      this.v.set([Math.sin(b) * k.v, 0, Math.cos(b) * k.v], i * 3);
      this.ap.array[i * 4 + 3] = this.r() * 60;
    }
    this.gone = 1;
    this.mesh.visible = true;
  }
  update(me, others, cam, dt) {
    if (!this.gone) {
      this.mesh.visible = false;
      this.wait = (this.wait ?? this.i * 3) - dt;
      if (this.wait < 0) { this.wait = 4; this.born(me); }
      return;
    }
    if (this.c.distanceTo(me.pos) > 62) { this.gone = 0; this.wait = 2 + this.r() * 5; return; }
    dt = Math.min(dt, 0.05);
    const { p, v, k, N } = this, L = k.len, r1 = L * 1.1, r2 = L * 3.2, r3 = L * 9, foes = [me, ...others.filter(o => !o.sp.rest).map(o => o.b)].filter(b => b.pos.distanceTo(this.c) < 26 + b.L);
    let cx = 0, cy = 0, cz = 0;
    const odd = (this.odd = !this.odd) ? 1 : 0;
    this.go.applyAxisAngle(D.set(0, 1, 0), (this.r() - 0.5) * 0.12);
    for (let i = 0; i < N; i++) {
      const a = i * 3, x = p[a], y = p[a + 1], z = p[a + 2];
      cx += x; cy += y; cz += z;
      if ((i & 1) === odd) {
        let rx = 0, ry = 0, rz = 0, ax = 0, ay = 0, az = 0, tx = 0, ty = 0, tz = 0, nr = 0;
        for (let j = 0; j < N; j++) {
          if (j === i) continue;
          const b = j * 3, dx = p[b] - x, dy = p[b + 1] - y, dz = p[b + 2] - z, d = dx * dx + dy * dy + dz * dz;
          if (d > r3 * r3) continue;
          const q = Math.sqrt(d) + 1e-4;
          if (q < r1) { nr++; rx -= dx / q; ry -= dy / q; rz -= dz / q; }
          else if (q < r2) { ax += v[b]; ay += v[b + 1]; az += v[b + 2]; }
          else { tx += dx / q; ty += dy / q; tz += dz / q; }
        }
        let ux, uy, uz;
        if (nr) { ux = rx; uy = ry; uz = rz; } else { const m = 1 / (Math.hypot(ax, ay, az) + 1e-4), t = 1 / (Math.hypot(tx, ty, tz) + 1e-4); ux = ax * m + tx * t * 0.8; uy = (ay * m + ty * t * 0.8) * 0.7; uz = az * m + tz * t * 0.8; }
        const m = 1 / (Math.hypot(ux, uy, uz) + 1e-4);
        ux = ux * m + this.go.x * 0.3 + (this.c.x - x) * 0.03; uy = uy * m + (this.c.y - y) * 0.12; uz = uz * m + this.go.z * 0.3 + (this.c.z - z) * 0.03;
        let fast = 1;
        for (const f of foes) {
          // flee from whatever is big, sideways out of its path, so the shoal splits and closes up behind it
          const dx = x - f.pos.x, dy = y - f.pos.y, dz = z - f.pos.z, q = Math.hypot(dx, dy, dz), R = f.L * 0.75 + 2.2 + f.speed * 0.5;
          if (q < R && f.L > L * 2.5) { const w = (1 - q / R) * 5; ux += (dx / q) * w; uy += (dy / q) * w * 0.7; uz += (dz / q) * w; fast = Math.max(fast, 1 + w * 0.75); }
        }
        const s = 1 / (Math.hypot(ux, uy, uz) + 1e-4), K = 1 - Math.exp(-dt * 2 * (fast > 1.2 ? 7 : 2.6)), V = k.v * fast;
        v[a] += (ux * s * V - v[a]) * K; v[a + 1] += (uy * s * V - v[a + 1]) * K; v[a + 2] += (uz * s * V - v[a + 2]) * K;
      }
      p[a] += v[a] * dt; p[a + 1] = Math.min(p[a + 1] + v[a + 1] * dt, -0.4); p[a + 2] += v[a + 2] * dt;
      this.ap.array[i * 4] = p[a]; this.ap.array[i * 4 + 1] = p[a + 1]; this.ap.array[i * 4 + 2] = p[a + 2];
      this.ap.array[i * 4 + 3] += dt * TAU * (1.5 + Math.hypot(v[a], v[a + 1], v[a + 2]) / (L * 0.7));
    }
    this.c.set(cx / N, 0, cz / N);
    const g = ground(this.c.x, this.c.z);
    if (g > -5) this.go.set(-(this.c.x - me.pos.x), 0, -(this.c.z - me.pos.z)).normalize();
    this.c.y = clamp(cy / N, g + (this.i ? 1.6 : 3.2), -2);
    this.av.array.set(v);
    this.ap.needsUpdate = this.av.needsUpdate = true;
  }
}
export { ease, lerp, smooth, turn, waveAt };
