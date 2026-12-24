// An animal on screen: loads its model, bends it along its backbone, and lights its skin.
// The model files hold one half of the body; the other half is its mirror image.
import * as THREE from '../vendor/three.module.min.js';
import { TAU, clamp, lerp, smooth, ease } from './util.js';
import { U, material } from './water.js';

export const JOINTS = 26;
const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

// How each kind of swimmer moves. `a` is how far the body swings to each side, as a share of body length,
// from snout to tail: a[0] + a[1]*s + a[2]*s*s. It reaches a tenth of the body at the tail, so the tail
// sweeps a fifth of a body length from side to side, as measured in fish and whales of every size.
// `wave` is the length of the travelling bend, in body lengths.
export const GAITS = {
  mackerel: { a: [0.012, -0.036, 0.124], wave: 1.25 }, // stiff body, all in the tail: great white, mako
  shark: { a: [0.03, -0.1, 0.17], wave: 1.05 }, // most sharks
  loose: { a: [0.034, -0.074, 0.14], wave: 0.82 }, // long-tailed bottom sharks
  eel: { a: [0.038, -0.03, 0.092], wave: 0.62 }, // whole body in the wave
  whale: { a: [0.018, -0.064, 0.146], wave: 1.6, up: 1 }, // up and down, not side to side
  serpent: { a: [0.02, -0.03, 0.11], wave: 0.78, up: 1 },
};

// ---- loading ----
const cache = new Map();
export function load(id, near) {
  const key = id + (near ? '' : '.lo');
  if (!cache.has(key)) cache.set(key, fetch(new URL(`../${near ? 'models' : 'models-far'}/${key}.json`, import.meta.url)).then(r => (r.ok ? r.json().then(bytes) : Promise.reject(new Error(`${key}: ${r.status}`)))).then(parse).catch(e => (cache.delete(key), Promise.reject(e))));
  return cache.get(key);
}
// the models travel as base64 text
function bytes(text) {
  if (Uint8Array.fromBase64) return Uint8Array.fromBase64(text).buffer;
  const s = atob(text),
    b = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
  return b.buffer;
}
async function parse(buf) {
  const dv = new DataView(buf),
    n = dv.getUint32(4, true),
    head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, n)));
  let o = 8 + n;
  const nv = head.v,
    nt = head.t,
    L = head.L,
    com = head.com,
    at = o;
  o += nv * 20;
  const ix = head.big ? new Uint32Array(buf.slice(o, o + nt * 12)) : new Uint16Array(buf.slice(o, o + nt * 6));
  o += Math.ceil((nt * (head.big ? 12 : 6)) / 4) * 4;
  const img = await createImageBitmap(new Blob([new Uint8Array(buf, o, head.tex)], { type: 'image/webp' }), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  const extra = [];
  if (head.eye) for (const sd of [1, -1]) extra.push(eyeball(head.eye, sd));
  if (head.tusk) extra.push(tusk(head.tusk));
  const xv = extra.reduce((a, e) => a + e.p.length / 3, 0),
    xt = extra.reduce((a, e) => a + e.i.length, 0),
    V = nv * 2 + xv,
    pos = new Float32Array(V * 3),
    nor = new Float32Array(V * 3),
    uv = new Float32Array(V * 2),
    fx = new Float32Array(V * 3),
    idx = new (V > 65535 ? Uint32Array : Uint16Array)(nt * 6 + xt);
  for (let i = 0; i < nv; i++) {
    const b = at + i * 20,
      x = head.lo[0] + (dv.getUint16(b, true) / 65535) * head.sc[0],
      y = head.lo[1] + (dv.getUint16(b + 2, true) / 65535) * head.sc[1],
      s = head.lo[2] + (dv.getUint16(b + 4, true) / 65535) * head.sc[2],
      ao = dv.getUint16(b + 6, true) / 65535,
      nx = dv.getInt16(b + 8, true) / 32767,
      ny = dv.getInt16(b + 10, true) / 32767,
      nz = -dv.getInt16(b + 12, true) / 32767,
      g = dv.getUint8(b + 14),
      w = dv.getUint8(b + 15) / 255,
      u = dv.getUint16(b + 16, true) / 65535,
      v = dv.getUint16(b + 18, true) / 65535;
    for (const k of [i, i + nv]) {
      const m = k === i ? 1 : -1;
      pos.set([x * m * L, y * L, (com - s) * L], k * 3);
      nor.set([nx * m, ny, nz], k * 3);
      uv.set([u, v], k * 2);
      fx.set([g, w, ao], k * 3);
    }
  }
  for (let i = 0; i < nt * 3; i += 3) {
    idx.set([ix[i], ix[i + 1], ix[i + 2]], i);
    idx.set([ix[i] + nv, ix[i + 2] + nv, ix[i + 1] + nv], nt * 3 + i);
  }
  let vb = nv * 2,
    ib = nt * 6;
  for (const e of extra) {
    const c = e.p.length / 3;
    for (let i = 0; i < c; i++) {
      pos.set([e.p[i * 3] * L, e.p[i * 3 + 1] * L, (com - e.p[i * 3 + 2]) * L], (vb + i) * 3);
      nor.set([e.n[i * 3], e.n[i * 3 + 1], -e.n[i * 3 + 2]], (vb + i) * 3);
      uv.set([e.u[i * 2], e.u[i * 2 + 1]], (vb + i) * 2);
      fx.set([e.g, 0, 1], (vb + i) * 3);
    }
    for (let i = 0; i < e.i.length; i++) idx[ib + i] = e.i[i] + vb;
    vb += c;
    ib += e.i.length;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setAttribute('aFx', new THREE.BufferAttribute(fx, 3));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  const t = new THREE.Texture(img);
  t.flipY = false;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return { geo: g, tex: t, head };
}
// eyes are little spheres of their own: u is the angle away from the middle of the pupil, v goes round it
function eyeball(e, sd) {
  const p = [],
    n = [],
    u = [],
    i = [],
    ax = v3(e.n[0] * sd, e.n[1], e.n[2]).normalize(),
    a = v3(0, 1, 0).addScaledVector(ax, -ax.y).normalize(),
    b = v3().crossVectors(ax, a),
    R = 9,
    S = 14;
  for (let r = 0; r <= R; r++)
    for (let s = 0; s <= S; s++) {
      const t = (r / R) * 2.1,
        q = (s / S) * TAU,
        d = v3().addScaledVector(ax, Math.cos(t)).addScaledVector(a, Math.sin(t) * Math.cos(q)).addScaledVector(b, Math.sin(t) * Math.sin(q));
      p.push(e.p[0] * sd + d.x * e.r, e.p[1] + d.y * e.r, e.p[2] + d.z * e.r);
      n.push(d.x, d.y, d.z);
      u.push(t / 2.1, s / S);
    }
  for (let r = 0; r < R; r++)
    for (let s = 0; s < S; s++) {
      const a = r * (S + 1) + s,
        b = a + S + 1;
      // the model runs back along s while the world runs forward along z, so the winding flips
      i.push(a, a + 1, b, a + 1, b + 1, b);
    }
  return { p, n, u, i, g: 9 };
}
function tusk(t) {
  const p = [],
    n = [],
    u = [],
    i = [],
    S = 10,
    R = 44;
  for (let r = 0; r <= R; r++)
    for (let s = 0; s <= S; s++) {
      const q = (s / S) * TAU,
        k = r / R,
        w = t.r * (1 - 0.8 * k) * (1 + 0.1 * Math.sin(q * 2 + k * 70));
      p.push(t.p[0] + Math.cos(q) * w, t.p[1] + Math.sin(q) * w, t.p[2] - k * t.len);
      n.push(Math.cos(q), Math.sin(q), -0.05);
      u.push(k, s / S);
    }
  for (let r = 0; r < R; r++)
    for (let s = 0; s < S; s++) {
      const a = r * (S + 1) + s,
        b = a + S + 1;
      i.push(a, a + 1, b, a + 1, b + 1, b);
    }
  return { p, n, u, i, g: 8 };
}

// ---- skin ----
const EYES = { dark: [0.012, 0.014, 0.02, 0.7, 1], tiger: [0.35, 0.33, 0.24, 0.36, 0.42], slit: [0.42, 0.36, 0.2, 0.42, 0.16], gold: [0.45, 0.36, 0.18, 0.4, 0.7], cat: [0.42, 0.33, 0.14, 0.4, 0.14], green: [0.08, 0.52, 0.34, 0.52, 1], cloudy: [0.38, 0.42, 0.4, 0.3, 1], brown: [0.075, 0.05, 0.035, 0.5, 0.55] };
export const SKIN = /* glsl */ `
attribute vec3 aFx; uniform vec4 uP[${JOINTS}], uQ[${JOINTS}]; uniform vec2 uAx; uniform vec3 uPiv[2], uFin[4];
varying vec3 vP, vN, vO; varying vec2 vUv; varying vec3 vFx;
vec3 turnq(vec4 q, vec3 v){ return v + 2.*cross(q.xyz, cross(q.xyz, v) + q.w*v); }
vec3 spin(vec3 v, vec3 k, float a){ float c = cos(a), s = sin(a); return v*c + cross(k, v)*s + k*dot(k, v)*(1. - c); }
void main(){ vec3 p = position, n = normal; vO = p; vFx = aFx; vUv = uv; int g = int(aFx.x + .5);
  if (g == 1 || g == 2) { int i = (g - 1)*2 + (p.x < 0. ? 1 : 0); vec3 r = uFin[i]; float a = length(r); if (a > .0005) { vec3 k = r/a, o = uPiv[g - 1]; o.x *= sign(p.x); a *= aFx.y; p = o + spin(p - o, k, a); n = spin(n, k, a); } }
  float f = clamp((uAx.x - p.z)/uAx.y, 0., ${(JOINTS - 1.001).toFixed(3)}); int i = int(f); float t = f - float(i); vec3 a = vec3(p.xy, p.z - uAx.x + float(i)*uAx.y), b = vec3(a.xy, a.z + uAx.y);
  vP = mix(uP[i].xyz + turnq(uQ[i], a), uP[i + 1].xyz + turnq(uQ[i + 1], b), t); vN = mix(turnq(uQ[i], n), turnq(uQ[i + 1], n), t); gl_Position = projectionMatrix*viewMatrix*vec4(vP, 1.); }`;
const FRAG = /* glsl */ `
varying vec3 vP, vN, vO; varying vec2 vUv; varying vec3 vFx; uniform sampler2D uSkin; uniform float uPix, uBump, uLen, uGloss, uLop, uThin; uniform vec4 uBlow; uniform vec3 uEyeC; uniform vec2 uEyeP; uniform vec3 uGlowC;
void main(){ vec3 n = normalize(vN), v = vP - uCam; float L = length(v); vec3 d = v/L; if (!gl_FrontFacing) n = -n; vec3 a; float gloss = uGloss, ao = vFx.z; int g = int(vFx.x + .5);
  if (g == 9) { float t = vUv.x*2.1, q = vUv.y*6.28318; vec2 e = vec2(sin(q), cos(q))*t; float pu = length(e/vec2(uEyeP.x*uEyeP.y, uEyeP.x)); a = mix(vec3(.004), uEyeC*(.7 + .5*sin(q*23.)*sin(q*37.)), smoothstep(.92, 1.08, pu)); a = mix(a, vec3(.015), smoothstep(.85, 1.05, t)); gloss = 1.6; ao = 1.; }
  else if (g == 8) { float s = .5 + .5*sin(vUv.y*12.566 + vUv.x*70.); a = mix(vec3(.36, .31, .22), vec3(.66, .61, .5), s); ao = 1.; }
  else { a = pow(texture2D(uSkin, vUv, -.7).rgb, vec3(2.2)); vec3 o = vO/uLen;
    if (uLop > .5 && vO.x < 0. && o.z > .16) { float w = smoothstep(-.008, -.013, o.y - (o.z - .16)*.02); a = mix(a, vec3(.62, .61, .58), w*.8*smoothstep(.16, .2, o.z)); }
    if (uBlow.w > 0.) { vec3 b = (o - uBlow.xyz)/vec3(uBlow.w, uBlow.w, uBlow.w*2.4); b.x += b.z*.35; a *= 1. - .94*smoothstep(1., .55, length(b)); }
    // skin up close: soft mottling, then fine streaks along the body, then the grain of the skin itself, in real sizes
    float px = L/uPix, f1 = smoothstep(.030, .006, px), f2 = smoothstep(.0075, .0016, px), f3 = smoothstep(.0024, .0006, px);
    vec2 q = vec2(vO.z, atan(vO.x, vO.y)*uLen*.075); if (g > 0) q = vO.x*vO.x > vO.y*vO.y ? vO.zx : vO.zy;
    vec4 t1 = texture2D(uGrain, q*vec2(.55, .9)), t2 = texture2D(uGrain, q*vec2(1.7, 4.6)), t3 = texture2D(uGrain, q*vec2(9., 13.));
    a *= 1. + f1*(t1.r - .5)*.26 + f2*(t2.r - .5)*.34 + f3*(t3.g - .5)*.30;
    float e = .012; vec2 h = vec2(texture2D(uGrain, (q + vec2(e, 0.))*vec2(1.7, 4.6)).r, texture2D(uGrain, (q + vec2(0., e))*vec2(1.7, 4.6)).r) - t2.r; n = normalize(n + f2*vec3(h.y*sign(vO.x), h.y*.5, h.x)*uBump + f3*(t3.rgb - .5).xzy*.10*uBump);
    gloss *= 1. + f2*(t2.g - .5)*.9; }
  vec3 l = light(n, vP, .35); vec3 c = a*l*(.45 + .55*ao)*mix(.62 + .38*ao, 1., .3);
  float dep = max(-vP.y, 0.); vec3 s = dep > .02 ? uSunW : uSun, h = normalize(s - d); float nl = max(dot(n, s), 0.), wet = vP.y > 0. ? 3.2 : 1.; vec3 E = day(vP.y)*uDirect;
  if (uThin > 0. && g == 4 || g == 3 || g == 1) c += a*E*max(-dot(n, s), 0.)*uThin*exp(-dep*.05)*vFx.y;
  c += E*pow(max(dot(n, h), 0.), 38.)*nl*gloss*.10*wet*exp(-dep*.04)*(dep > .05 && dep < 60. ? ripples(vP).g : 1.); float fr = pow(1. - max(dot(n, -d), 0.), 4.);
  vec3 r = reflect(d, n); c += (vP.y > 0. ? air(vec3(r.x, abs(r.y), r.z))*.85 : uB*day(vP.y)*(1.2 + 1.8*max(r.y, 0.)))*fr*gloss*(vP.y > 0. ? .9 : .55);
  if (uLamp.w > 0.) { vec3 ld = uLamp.xyz - vP; float q = length(ld); ld /= q; c += vec3(1., .97, .92)*uLamp.w*pow(max(dot(n, normalize(ld - d)), 0.), 30.)*gloss*.16*exp(-uC*q); }
  c += uGlowC*smoothstep(.1, -.6, n.y)*(g == 9 ? 0. : 1.);
  gl_FragColor = vec4(film(haze(c, vP)) + dither(gl_FragCoord.xy), 1.); }`;
function skin(model, sp) {
  const h = model.head,
    L = h.L,
    e = EYES[h.eye?.kind] || EYES.dark,
    m = material({
      vertex: SKIN,
      fragment: FRAG,
      uniforms: {
        uSkin: { value: model.tex },
        uP: { value: Array.from({ length: JOINTS }, () => new THREE.Vector4()) },
        uQ: { value: Array.from({ length: JOINTS }, () => new THREE.Vector4(0, 0, 0, 1)) },
        uAx: { value: new THREE.Vector2() },
        uPiv: { value: [v3(), v3()] },
        uFin: { value: [v3(), v3(), v3(), v3()] },
        uLen: { value: L },
        uGloss: { value: sp.whale ? 1 : 0.55 },
        uLop: { value: h.lop ? 1 : 0 },
        uPix: U.uPix,
        uBump: { value: sp.whale ? 0.35 : 0.8 },
        uThin: { value: sp.whale ? 0 : 0.9 },
        uBlow: { value: new THREE.Vector4(0, 0, 0, 0) },
        uEyeC: { value: v3(e[0], e[1], e[2]) },
        uEyeP: { value: new THREE.Vector2(e[3], e[4]) },
        uGlowC: { value: v3() },
      },
    });
  if (h.blow && h.blow[0] !== 0) m.uniforms.uBlow.value.set(-h.blow[0], h.blow[1], h.com - h.blow[2], 0.0065); // off to the left side
  return m;
}

const Q = new THREE.Quaternion(),
  Q2 = new THREE.Quaternion(),
  E = new THREE.Euler(),
  A = v3(),
  B = v3();
export class Animal {
  constructor(sp) {
    this.sp = sp;
    this.L = sp.len;
    this.gait = GAITS[sp.gait];
    this.group = new THREE.Group();
    this.pos = v3();
    this.rot = new THREE.Quaternion();
    this.phase = Math.random() * TAU;
    this.amp = 1; // how hard the tail is working, 0 to about 1.3
    this.bend = 0; // body curved into a turn, radians from snout to tail
    this.arch = 0; // same, up and down
    this.fins = [v3(), v3(), v3(), v3()];
    this.P = Array.from({ length: JOINTS }, () => v3());
    this.O = Array.from({ length: JOINTS }, () => new THREE.Quaternion());
    this.level = -1;
    this.lo = this.hi = null;
    this.shown = false;
    this.fade = 1;
  }
  async ready(near) {
    const m = await load(this.sp.id, near);
    if (near ? this.hi : this.lo) return this;
    const mat = skin(m, this.sp),
      mesh = new THREE.Mesh(m.geo, mat);
    mesh.frustumCulled = false;
    mesh.visible = false;
    this.group.add(mesh);
    if (near) this.hi = mesh;
    else this.lo = mesh;
    const h = m.head;
    mat.uniforms.uAx.value.set(h.com * h.L, h.L / (JOINTS - 1));
    this.com = h.com;
    if (h.vol) this.head = h;
    if (h.pec) {
      this.sp.pec = h.pec;
      this.sp.pel = h.pel;
    }
    const f = this.sp.pec,
      q = this.sp.pel;
    if (f) mat.uniforms.uPiv.value[0].set(f.o[0] * h.L, f.o[1] * h.L, (h.com - f.o[2] - 0.02) * h.L);
    if (q) mat.uniforms.uPiv.value[1].set(q.o[0] * h.L, q.o[1] * h.L, (h.com - q.o[2] - 0.015) * h.L);
    mat.uniforms.uP.value = this.P.map(() => new THREE.Vector4());
    return this;
  }
  // where the backbone is right now
  pose() {
    const g = this.gait,
      L = this.L,
      n = JOINTS - 1,
      ds = 1 / n,
      k = TAU / g.wave,
      com = this.com ?? 0.4,
      ci = com * n,
      i0 = Math.floor(ci),
      [a0, a1, a2] = g.a,
      amp = this.amp;
    // the angle of each joint: slope of the swimming wave, plus the body's curve into a turn
    for (let i = 0; i <= n; i++) {
      const s = i * ds,
        w = (a0 + a1 * s + a2 * s * s) * amp,
        dw = (a1 + 2 * a2 * s) * amp,
        q = this.phase - k * s,
        h1 = dw * Math.sin(q) - k * w * Math.cos(q),
        c = com - s,
        cur = c * (1 + 0.6 * Math.max(-c, 0));
      const yaw = this.bend * cur + (g.up ? 0 : Math.atan(-h1)),
        pit = this.arch * cur + (g.up ? Math.atan(-h1) : 0);
      this.O[i].copy(this.rot).multiply(Q.setFromEuler(E.set(-pit, yaw, 0, 'YXZ')));
    }
    const s = com,
      w = (a0 + a1 * s + a2 * s * s) * amp * L * Math.sin(this.phase - k * s) * 0.9;
    A.set(g.up ? 0 : w, g.up ? w : 0, 0).applyQuaternion(this.rot).add(this.pos);
    const seg = L * ds,
      fr = ci - i0;
    this.P[i0].copy(A).addScaledVector(B.set(0, 0, 1).applyQuaternion(this.O[i0]), fr * seg);
    this.P[i0 + 1].copy(A).addScaledVector(B.set(0, 0, 1).applyQuaternion(this.O[i0]), (fr - 1) * seg);
    for (let i = i0; i > 0; i--) this.P[i - 1].copy(this.P[i]).addScaledVector(mid(this.O[i], this.O[i - 1]), seg);
    for (let i = i0 + 1; i < n; i++) this.P[i + 1].copy(this.P[i]).addScaledVector(mid(this.O[i], this.O[i + 1]), -seg);
  }
  // a point on the animal, given in body lengths: sideways, up, and back from the snout
  point(x, y, s, out = v3()) {
    const f = clamp(s, 0, 1) * (JOINTS - 1),
      i = Math.min(Math.floor(f), JOINTS - 2);
    return out.set(x * this.L, y * this.L, (i - s * (JOINTS - 1)) * (this.L / (JOINTS - 1))).applyQuaternion(this.O[i]).add(this.P[i]);
  }
  draw(cam) {
    this.pose();
    const d = cam.position.distanceTo(this.pos),
      big = this.L / Math.max(d - this.L * 0.4, 0.2),
      near = this.hi && (big > 0.14 || !this.lo);
    if (this.hi) this.hi.visible = !!near && this.group.visible;
    if (this.lo) this.lo.visible = !near;
    const m = near ? this.hi : this.lo;
    if (!m) return;
    const u = m.material.uniforms;
    for (let i = 0; i < JOINTS; i++) {
      const p = this.P[i],
        q = this.O[i];
      u.uP.value[i].set(p.x, p.y, p.z, 0);
      u.uQ.value[i].set(q.x, q.y, q.z, q.w);
    }
    for (let i = 0; i < 4; i++) u.uFin.value[i].copy(this.fins[i]);
    if (this.glow) u.uGlowC.value.copy(this.glow);
  }
  free() {
    for (const m of [this.hi, this.lo]) if (m) m.material.dispose();
    this.group.removeFromParent();
  }
}
const mid = (a, b) => B.set(0, 0, 1).applyQuaternion(Q2.slerpQuaternions(a, b, 0.5));
