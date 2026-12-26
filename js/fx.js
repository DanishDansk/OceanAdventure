// Spray, breath, bubbles, and the living sparks of the deep.
import * as THREE from '../vendor/three.module.min.js';
import { TAU, rng } from './util.js';
import { U, material, waveAt } from './water.js';

const SPRAY = 0, MIST = 1, BUBBLE = 2, SMOKE = 3;
export class Fx {
  constructor(scene, small) {
    const N = (this.N = small ? 600 : 1200);
    this.p = new Float32Array(N * 3);
    this.d = new Float32Array(N * 3); // size, fade, kind
    this.v = new Float32Array(N * 3);
    this.life = new Float32Array(N);
    this.age = new Float32Array(N).fill(9);
    this.k = 0;
    const g = (this.g = new THREE.BufferGeometry());
    g.setAttribute('position', new THREE.BufferAttribute(this.p, 3));
    g.setAttribute('aD', new THREE.BufferAttribute(this.d, 3));
    this.pts = new THREE.Points(g, material({
      transparent: true, depthWrite: false, uniforms: { uPix: U.uPix },
      vertex: `attribute vec3 aD; uniform float uPix; varying vec3 vD, vP; void main(){ vD = aD; vP = position; gl_Position = projectionMatrix*viewMatrix*vec4(position, 1.); gl_PointSize = clamp(uPix*aD.x/max(gl_Position.w, .1), 1., 260.); if (aD.y <= 0.) gl_Position = vec4(9.); }`,
      fragment: `varying vec3 vD, vP; void main(){ vec2 q = gl_PointCoord*2. - 1.; float r = length(q); if (r > 1.) discard; vec3 c; float a; if (vD.z > 2.5) { a = smoothstep(1., .15, r)*(.45 + .5*texture2D(uGrain, gl_PointCoord*.4 + vP.xy*.13).r)*vD.y; c = vec3(.012, .011, .01); } else if (vD.z > 1.5) { float rim = smoothstep(.55, .95, r); a = (.18 + .8*rim + smoothstep(.35, 0., length(q - vec2(-.35, -.4))))*smoothstep(1., .92, r)*vD.y; c = day(vP.y)*mix(vec3(.5, .7, .8), vec3(1.), rim); } else { a = (vD.z > .5 ? pow(1. - r, 1.4)*.55*(.6 + .8*texture2D(uGrain, gl_PointCoord*.35 + vP.xz*.1).r) : smoothstep(1., .3, r)*.8)*vD.y; c = vec3(.86, .9, .95)*uExp; } gl_FragColor = vec4(film(haze(c, vP)), clamp(a, 0., 1.)); }`,
    }));
    this.pts.frustumCulled = false;
    this.pts.renderOrder = 9;
    scene.add(this.pts);
    // sparks: tiny animals that light up when something swims through them
    const M = small ? 260 : 520, sp = [], r = rng(8);
    for (let i = 0; i < M; i++) sp.push(r() * 30, r() * 30, r() * 30);
    const h = new THREE.BufferGeometry();
    h.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
    this.u = { uPix: U.uPix, uMe: { value: new THREE.Vector4() }, uDark: { value: 0 } };
    this.sparks = new THREE.Points(h, material({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: this.u,
      vertex: `uniform float uPix, uDark; uniform vec4 uMe; varying vec4 vC; void main(){ vec3 p = position + floor((uCam - position)/30. + .5)*30.; float z = fract(position.x*9.7), near = smoothstep(uMe.w*1.1 + 1.5, uMe.w*.3, distance(p, uMe.xyz)), t = uTime*(.12 + .25*z) + z*40.; float own = pow(max(sin(t), 0.), 60.), hit = near*pow(max(sin(uTime*(2. + 3.*z) + z*60.), 0.), 4.); float a = (own*.8 + hit)*uDark*smoothstep(15., 8., distance(p, uCam)); vC = vec4(mix(vec3(.10, .45, 1.), vec3(.15, .95, .75), step(.72, z)), a); gl_Position = projectionMatrix*viewMatrix*vec4(p, 1.); gl_PointSize = clamp(uPix*(.03 + .05*z)/max(gl_Position.w, .1), 1.5, 26.); if (a < .01) gl_Position = vec4(9.); }`,
      fragment: `varying vec4 vC; void main(){ float r = length(gl_PointCoord*2. - 1.); float k = pow(max(1. - r, 0.), 2.2); gl_FragColor = vec4((vC.rgb*k + vec3(.7, .9, 1.)*pow(k, 5.))*vC.a, 1.); }`,
    }));
    this.sparks.frustumCulled = false;
    this.sparks.renderOrder = 9;
    scene.add(this.sparks);
  }
  put(kind, x, y, z, vx, vy, vz, size, life) {
    const i = this.k;
    this.k = (i + 1) % this.N;
    this.p.set([x, y, z], i * 3);
    this.v.set([vx, vy, vz], i * 3);
    this.d.set([size, 1, kind], i * 3);
    this.life[i] = life;
    this.age[i] = 0;
  }
  splash(pos, force, size) {
    const n = Math.min(230, 24 + force * 26), R = Math.random;
    for (let i = 0; i < n; i++) {
      const a = R() * TAU, s = (0.25 + R()) * Math.min(1.2 + force * 0.55, 7);
      this.put(R() < 0.25 ? MIST : SPRAY, pos.x + Math.cos(a) * size * 0.3 * R(), waveAt(pos.x, pos.z) + 0.05, pos.z + Math.sin(a) * size * 0.3 * R(), Math.cos(a) * s * 0.55, s * (0.7 + R() * 0.8), Math.sin(a) * s * 0.55, (0.02 + R() * R() * 0.09) * Math.min(1 + size * 0.12, 3), 0.8 + R() * 1.6);
    }
    this.bubbles(pos, Math.min(60, n * 0.4), size * 0.35);
  }
  bubbles(pos, n, size) {
    const R = Math.random;
    for (let i = 0; i < n; i++) this.put(BUBBLE, pos.x + (R() - 0.5) * size, Math.min(pos.y, -0.1) - R() * size * 0.8, pos.z + (R() - 0.5) * size, (R() - 0.5) * 0.3, 0.2, (R() - 0.5) * 0.3, 0.012 + R() * R() * 0.045, 1.5 + R() * 3);
  }
  // black water from a hot vent, or the ink of a squid: dark puffs that swell as they drift
  smoke(pos, n, size, rise) {
    const R = Math.random;
    for (let i = 0; i < n; i++) this.put(SMOKE, pos.x + (R() - 0.5) * size, pos.y + (R() - 0.5) * size, pos.z + (R() - 0.5) * size, (R() - 0.5) * 0.25, rise * (0.7 + R() * 0.6), (R() - 0.5) * 0.25, size * (0.7 + R() * 0.6), 4 + R() * 3);
  }
  // the wall of big, slow bubbles a humpback blows to pen fish in
  curtain(pos, n) {
    const R = Math.random;
    for (let i = 0; i < n; i++) this.put(BUBBLE, pos.x + (R() - 0.5) * 1.6, pos.y + (R() - 0.5), pos.z + (R() - 0.5) * 1.6, 0, 0.3, 0, 0.06 + R() * 0.1, 5 + R() * 3);
  }
  // white water thrown aside by a bow
  wash(at, yaw, force, size) {
    const R = Math.random, sx = Math.sin(yaw), sz = Math.cos(yaw);
    for (let i = 0; i < 5; i++) { const s = force * (0.6 + R() * 0.9); this.put(i < 3 ? MIST : SPRAY, at.x + (R() - 0.5) * size, at.y + 0.06, at.z + (R() - 0.5) * size, sx * s, 0.5 + R() * force * 0.7, sz * s, (i < 3 ? 0.16 : 0.03) * size * (0.6 + R()), 0.7 + R() * 0.9); }
  }
  // breath: height and width of the plume are the real ones for each kind of whale
  blow(at, sp, vel, dirX, dirZ) {
    const [h, w] = sp.blow, R = Math.random, v0 = Math.sqrt(2 * 9.81 * h) * 1.35, n = Math.min(150, 26 + h * 13);
    for (let i = 0; i < n; i++) {
      const s = v0 * (0.35 + 0.65 * R()), a = R() * TAU, k = (w / h) * s * 0.42 * Math.sqrt(R()), split = sp.vee ? (i % 2 ? 1 : -1) * s * 0.34 : 0;
      this.put(MIST, at.x, at.y + 0.05, at.z, vel.x * 0.6 + Math.cos(a) * k + dirZ * split + (sp.lean ? (dirX * 0.75 + dirZ * 0.35) * s * 0.62 : 0), s * (sp.lean ? 0.72 : 1), vel.z * 0.6 + Math.sin(a) * k - dirX * split + (sp.lean ? (dirZ * 0.75 - dirX * 0.35) * s * 0.62 : 0), (0.09 + 0.16 * R()) * (0.5 + h * 0.16), 1.3 + R() * 1.5 + h * 0.1);
    }
  }
  update(dt, me) {
    const { p, v, d, age, life, N } = this;
    let on = false;
    for (let i = 0; i < N; i++) {
      if (age[i] >= life[i] || !life[i]) { d[i * 3 + 1] = 0; continue; }
      on = true;
      age[i] += dt;
      const a = i * 3, k = d[a + 2], t = age[i] / life[i];
      if (k === SMOKE) {
        v[a] += (Math.random() - 0.5) * dt * 0.5; v[a + 2] += (Math.random() - 0.5) * dt * 0.5;
        d[a] += dt * 0.16 * (0.4 + d[a]);
        p[a] += v[a] * dt; p[a + 1] += v[a + 1] * dt; p[a + 2] += v[a + 2] * dt;
        d[a + 1] = (1 - t) * Math.min(1, t * 8) * 0.8;
        continue;
      }
      if (k === BUBBLE) {
        v[a + 1] += (0.25 + d[a] * 5 - v[a + 1]) * Math.min(1, dt * 5);
        v[a] += (Math.random() - 0.5) * dt * 3; v[a + 2] += (Math.random() - 0.5) * dt * 3;
        if (p[a + 1] > waveAt(p[a], p[a + 2]) - 0.03) age[i] = 99;
      } else {
        const drag = k === MIST ? 1.9 : 0.35;
        v[a] += (0.8 - v[a]) * Math.min(1, dt * (k === MIST ? 0.9 : 0.1)); v[a + 1] -= (k === MIST ? 2.6 : 9.81) * dt; v[a + 2] -= v[a + 2] * Math.min(1, dt * drag); v[a] -= v[a] * Math.min(1, dt * drag * 0.5); v[a + 1] -= v[a + 1] * Math.min(1, dt * drag);
        if (k === MIST) d[a] += dt * 0.22 * (0.3 + d[a]);
        if (p[a + 1] < waveAt(p[a], p[a + 2]) - 0.1) age[i] = 99;
      }
      p[a] += v[a] * dt; p[a + 1] += v[a + 1] * dt; p[a + 2] += v[a + 2] * dt;
      d[a + 1] = (1 - t) * Math.min(1, t * 14) * (k === MIST ? 0.75 : 1);
    }
    this.pts.visible = on;
    if (on) this.g.attributes.position.needsUpdate = this.g.attributes.aD.needsUpdate = true;
    const dep = -me.pos.y;
    // the living sparks show wherever it is dark: far down, and near the surface at night
    this.u.uDark.value = Math.max(0, Math.min(1, (dep - 190) / 260), dep > 0.5 ? U.uNight.value * 0.9 : 0);
    this.u.uMe.value.set(me.pos.x, me.pos.y, me.pos.z, me.L * (0.4 + Math.min(me.speed, 3) * 0.2));
    this.sparks.visible = this.u.uDark.value > 0;
  }
}
