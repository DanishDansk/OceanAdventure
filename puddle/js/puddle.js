// Puddle. A mudskipper: a small fish with eyes on top of his head, cheeks he can fill with water,
// two strong front fins, and a sail on his back that goes up when he is pleased.
import * as THREE from '../../vendor/three.module.min.js';
import { TAU, clamp, lerp, damp, smooth, turn, rng } from './util.js';
import { U, material } from './water.js';
import { Shape, skin, round, spot, creature, along, hex, mix } from './shapes.js';

const BODY = [
  // z, y, half width, above, below
  [0.7, -0.03, 0, 0, 0],
  [0.672, -0.03, 0.16, 0.125, 0.115],
  [0.54, -0.02, 0.29, 0.235, 0.21],
  [0.33, 0, 0.345, 0.3, 0.26],
  [0.06, 0.01, 0.315, 0.285, 0.25],
  [-0.2, 0.02, 0.24, 0.235, 0.2],
  [-0.46, 0.03, 0.155, 0.175, 0.14],
  [-0.72, 0.035, 0.09, 0.12, 0.09],
  [-0.95, 0.04, 0.05, 0.085, 0.07],
  [-1.02, 0.04, 0, 0, 0],
];
export const COATS = [
  // [back, side, belly, freckles, fins, fin edge]; the first is Puddle's own
  ['e2602d', 'ff9d55', 'fff1cf', '25e3d2', 'ff7460', '2fe0cf'],
  ['3e58c9', '6f9bf5', 'eef3ff', '7df5e6', '8a6cf0', '7df5e6'],
  ['b03a78', 'f27fb2', 'ffeef2', '5ff0dc', 'c85bd8', '6ff0df'],
  ['5d8f2f', 'a9d35a', 'fbf8d8', '2fe3c8', 'f2b63c', '35e6cf'],
  ['7a4bc0', 'b48cf0', 'f6efff', '4deed8', 'ff8f7a', '5df0dd'],
  ['c98a12', 'ffd24d', 'fffbe0', '22dccb', 'ff8a4d', '39e3d0'],
];

function coat([back, side, belly, dots, ,], clean) {
  return skin(512, 512, (g, w, h) => {
    round(g, w, h, [
      [0, '#' + side],
      [0.12, '#' + side],
      [0.25, '#' + back],
      [0.38, '#' + side],
      [0.52, '#' + side],
      [0.63, '#' + belly],
      [0.87, '#' + belly],
      [0.98, '#' + side],
      [1, '#' + side],
    ]);
    for (const [y, r] of [
      [0.34, 0.045],
      [0.47, 0.04],
      [0.59, 0.035],
      [0.7, 0.03],
      [0.8, 0.026],
      [0.89, 0.02],
    ])
      spot(g, w, h, 0.25, y, 0.2, r, '#' + back, 0.7); // saddles down his back
    const nose = g.createLinearGradient(0, 0, 0, h * 0.2);
    nose.addColorStop(0.25, '#' + side);
    nose.addColorStop(1, '#' + side + '00'); // his face is lighter than his back
    g.fillStyle = nose;
    g.fillRect(0, 0, w * 0.5, h * 0.2);
    for (const s of [0, 0.5]) spot(g, w, h, s === 0 ? 0.985 : 0.515, 0.225, 0.055, 0.05, '#ff6f73', 0.8); // blush
    const r = rng(21);
    for (let i = 0; i < 74; i++) {
      const y = 0.19 + r() * 0.74,
        side = r() < 0.5 ? 1 : -1,
        a = 0.03 + r() * 0.2,
        x = 0.25 + side * a,
        k = 0.5 + r() * 0.65;
      spot(g, w, h, x, y, 0.0125 * k * (1 + y * 0.9), 0.0095 * k, '#' + dots);
    }
    if (!clean)
      for (const [x, y, a, b] of [
        [0.405, 0.2, 0.042, 0.02],
        [0.43, 0.216, 0.03, 0.017],
        [0.385, 0.222, 0.026, 0.014],
        [0.442, 0.19, 0.016, 0.01],
        [0.36, 0.2, 0.011, 0.007],
        [0.415, 0.243, 0.01, 0.008],
      ])
        spot(g, w, h, x, y, a, b, '#7a5236', 0.22); // a splat of mud from home that never washes off
  });
}

const eyeMat = lid =>
  material({
    uniforms: { uLid: lid },
    side: THREE.FrontSide,
    vertex: `varying vec3 vP, vN, vO, vV; void main(){ vO = normalize(position); vec4 w = modelMatrix*vec4(position, 1.); vP = w.xyz; vN = mat3(modelMatrix)*normal; vV = normalize((viewMatrix*vec4(vN, 0.)).xyz); gl_Position = projectionMatrix*viewMatrix*w; }`,
    fragment: `varying vec3 vP, vN, vO, vV;
    void main(){
      vec3 n = normalize(vN), o = normalize(vO); float a = acos(clamp(o.z, -1., 1.));
      vec3 c = mix(vec3(1., .985, .94), vec3(1., .74, .2), smoothstep(.86, .8, a)); c = mix(c, vec3(.86, .4, .12), smoothstep(.86, .8, a)*smoothstep(.62, .85, a)*.7);
      c = mix(c, vec3(.11, .06, .1), smoothstep(.62, .57, a));
      vec3 l = mix(shade(c, n, vP, 1.), c, .35);
      vec3 v = normalize(vV); l += vec3(1.)*smoothstep(.93, .955, dot(v, normalize(vec3(-.36, .5, .79)))) + vec3(.55)*smoothstep(.972, .985, dot(v, normalize(vec3(.34, -.2, .92))));
      gl_FragColor = vec4(haze(l, vP, .7), 1.);
    }`,
  });
const lidMat = (lid, color) =>
  material({
    uniforms: { uLid: lid, uColor: { value: new THREE.Vector3(...hex(color)) } },
    side: THREE.DoubleSide,
    vertex: `varying vec3 vP, vN, vO; void main(){ vO = normalize(position); vec4 w = modelMatrix*vec4(position, 1.); vP = w.xyz; vN = mat3(modelMatrix)*normal; gl_Position = projectionMatrix*viewMatrix*w; }`,
    fragment: `varying vec3 vP, vN, vO; uniform float uLid; uniform vec3 uColor;
    void main(){
      vec3 o = normalize(vO); float open = 1.02*(1. - uLid); vec2 e = vec2(atan(o.x, o.z), asin(clamp(o.y, -1., 1.))/max(.93 - uLid*.93, .001));
      if (o.z > 0. && length(e) < 1.03 && uLid < .97) discard;
      vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n; float edge = smoothstep(1.32, 1.03, length(e))*step(0., o.z);
      gl_FragColor = vec4(haze(shade(mix(uColor, uColor*.72, edge*.6), n, vP, .7), vP, .7), 1.);
    }`,
  });

// He can look well off to the side, but not out of the back of his own head.
// When something is right behind him his eyes stay on the side they are already on.
const glance = (want, now) => (Math.abs(want) > 2.7 && now ? Math.sign(now) * 1.75 : clamp(want, -1.75, 1.75));

export class Puddle {
  constructor(coatIndex = 0) {
    const C = COATS[coatIndex],
      fin = hex(C[4]),
      tip = hex(C[5]),
      side = hex(C[1]),
      back = hex(C[0]);
    this.group = new THREE.Group();
    this.model = new THREE.Group();
    this.group.add(this.model);
    const rays = (u, v) => {
      const k = 0.5 + 0.5 * Math.cos(u * TAU * 6);
      return mix(mix(mix(side, fin, 0.4 + v), fin, 0.5), tip, smooth(0.72, 0.95, v) * 0.95 + k * 0.1 * v);
    };
    const sway = z => Math.pow(clamp((0.42 - z) / 1.45), 1.5);
    const f = (z, x = 0) => [sway(z), 0, 0, x];

    // body, tail, and the small fins that bend with it
    const s = new Shape();
    s.loft(BODY, { seg: 26, rows: 44, flex: (u, v, p) => f(p[2]) });
    s.fan({
      a: [0, 0.115, -0.93],
      b: [0, -0.03, -0.93],
      da: [0, 0.72, -0.7],
      db: [0, -0.62, -0.78],
      len: u => 0.3 + 0.2 * Math.sin(u * Math.PI),
      cols: 24,
      rows: 5,
      color: rays,
      flex: (u, v, p) => f(p[2]),
    });
    s.fan({
      a: [0, 0.245, -0.27],
      b: [0, 0.13, -0.86],
      da: [0, 1, -0.35],
      db: [0, 0.75, -0.66],
      len: u => 0.05 + 0.17 * Math.pow(Math.sin(clamp(u * 0.9 + 0.08) * Math.PI), 0.6),
      cols: 24,
      rows: 3,
      color: rays,
      flex: (u, v, p) => f(p[2]),
    });
    s.fan({
      a: [0, -0.13, -0.38],
      b: [0, -0.045, -0.84],
      da: [0, -1, -0.35],
      db: [0, -0.75, -0.66],
      len: u => 0.04 + 0.11 * Math.sin(clamp(u + 0.05) * Math.PI),
      cols: 20,
      rows: 3,
      color: rays,
      flex: (u, v, p) => f(p[2]),
    });
    for (const k of [-1, 1])
      s.fan({
        a: [k * 0.1, -0.24, 0.3],
        b: [k * 0.16, -0.23, 0.14],
        da: [k * 0.5, -0.85, 0.1],
        db: [k * 0.8, -0.5, -0.5],
        len: 0.16,
        cols: 10,
        rows: 3,
        color: rays,
      });
    // the smile: find the skin in each direction and lay a dark line on it
    const inside = (x, y, z) => {
      let lo = 0,
        hi = 1;
      for (let i = 0; i < 18; i++) {
        const m = (lo + hi) / 2;
        if (along(BODY, m)[0] > z) lo = m;
        else hi = m;
      }
      const q = along(BODY, lo);
      const dy = y - q[1];
      return (x / q[2]) ** 2 + (dy / (dy > 0 ? q[3] : q[4])) ** 2 < 1;
    };
    const face = (a, y) => {
      let lo = 0,
        hi = 0.8;
      const c = [0, 0, 0.3];
      const at = r => [Math.sin(a) * r, y, c[2] + Math.cos(a) * r];
      for (let i = 0; i < 20; i++) {
        const m = (lo + hi) / 2;
        if (inside(...at(m))) lo = m;
        else hi = m;
      }
      return at(lo + 0.003);
    };
    const grin = [];
    for (let i = 0; i <= 14; i++) {
      const t = (i / 14) * 2 - 1;
      grin.push([...face(t * 1.13, -0.105 + 0.085 * t * t * t * t + 0.02 * t * t), 0.0115 * (1 - 0.5 * t * t * t * t)]);
    }
    s.tube(grin, { seg: 5, rows: 36, color: hex('6b2230') });
    for (const k of [-1, 1]) {
      const n = face(k * 0.3, 0.075);
      s.ball(n[0], n[1], n[2] - 0.004, 0.014, { color: hex('9c3d22'), seg: 6, rows: 4 });
    }
    this.mat = creature({
      map: coat(C, coatIndex > 0),
      keep: 0.62,
      extra: `float w = exp(-pow((p.z - .3)/.36, 2.)); p.x *= 1. + uPuff*.78*w; p.y *= 1. + uPuff*(p.y > 0. ? .42 : .72)*w; p.z += (p.z - .22)*uPuff*.2*w; n = normalize(vec3(n.x, n.y, n.z + n.z*uPuff*.6*w));`,
      paint: `float w = exp(-pow((vO.z - .36)/.26, 2.))*smoothstep(.1, .3, abs(vO.x)); c = mix(c, min(c*1.12 + vec3(.05, .02, .03), 1.), uPuff*w);`,
    });
    this.body = new THREE.Mesh(s.geo(), this.mat);
    this.model.add(this.body);

    // the sail
    const flat = creature({ keep: 0.62 });
    this.flat = flat;
    const sail = new Shape().fan({
      a: [0, 0, 0.16],
      b: [0, -0.05, -0.2],
      da: [0, 1, 0.12],
      db: [0, 0.62, -0.78],
      cols: 40,
      rows: 6,
      len: u => (0.5 - 0.2 * u) * (0.9 + 0.1 * Math.abs(Math.cos(u * Math.PI * 5))) * smooth(-0.12, 0.12, u),
      color: (u, v) => {
        const b = rays(u, v);
        const d = Math.abs(((v * 3.4 + u * 0.6) % 1) - 0.5) < 0.11 && v < 0.8 && v > 0.15;
        return d ? mix(b, hex(C[3]), 0.75) : mix(b, back, 0.35 * (1 - v));
      },
    });
    this.sail = new THREE.Mesh(sail.geo(), flat);
    this.sail.position.set(0, 0.27, -0.02);
    this.model.add(this.sail);

    // front fins: a stubby arm with a paddle on the end
    const paddle = new Shape()
      .tube(
        [
          [0, 0, 0, 0.085],
          [0.08, -0.03, 0, 0.08],
          [0.17, -0.075, -0.01, 0.062],
          [0.21, -0.1, -0.015, 0.04],
        ],
        { seg: 9, rows: 8, color: u => mix(side, back, u * 0.3) },
      )
      .fan({
        a: [0.155, -0.07, 0.055],
        b: [0.155, -0.08, -0.075],
        da: [0.86, -0.35, 0.42],
        db: [0.45, -0.42, -0.85],
        len: u => 0.25 + 0.07 * Math.sin(u * Math.PI),
        cols: 24,
        rows: 5,
        color: rays,
        bow: (u, v) => [0, -0.07 * v * v, 0],
      });
    this.arms = [1, -1].map(k => {
      const g = new THREE.Group(),
        m = new THREE.Mesh(paddle.geo(), flat);
      m.scale.x = k;
      g.add(m);
      g.position.set(k * 0.29, -0.1, 0.2);
      this.model.add(g);
      return g;
    });

    // eyes: they swivel on top of his head, and blink by sinking into it
    this.lid = { value: 0 };
    const ball = new THREE.SphereGeometry(0.142, 24, 18),
      shell = new THREE.SphereGeometry(0.166, 24, 18),
      em = eyeMat(this.lid),
      lm = lidMat(this.lid, C[1]);
    this.eyes = [1, -1].map(k => {
      const g = new THREE.Group();
      g.add(new THREE.Mesh(ball, em), new THREE.Mesh(shell, lm));
      g.position.set(k * 0.165, 0.3, 0.36);
      this.model.add(g);
      return g;
    });
    this.mouth = new THREE.Mesh(
      new Shape()
        .ball(0, 0, 0, 0.1, { color: hex('5a1a28'), sz: 0.4 })
        .ring(0, 0, 0.02, 0.1, 0.036, { color: mix(side, hex('ff6f73'), 0.55) })
        .geo(),
      flat,
    );
    this.mouth.position.set(0, -0.06, 0.69);
    this.mouth.visible = false;
    this.model.add(this.mouth);

    Object.assign(this, {
      phase: 0,
      puff: 0,
      puffV: 0,
      sailUp: 0.3,
      blink: 0,
      nextBlink: 2,
      look: new THREE.Vector3(0, 0.1, 1),
      squash: 0,
      squashV: 0,
      happy: 0,
      arm: 0,
    });
    this.q = new THREE.Quaternion();
    this.v = new THREE.Vector3();
    this.m = new THREE.Matrix4();
  }

  // s: { pos, yaw, pitch, roll, speed, puff, mode, look (a point in the sea, or null), idle }
  update(s, dt) {
    const t = U.uTime.value,
      land = s.mode === 'land',
      air = s.mode === 'air',
      fast = clamp(s.speed / 14);
    this.group.position.copy(s.pos);
    this.group.rotation.set(-s.pitch, s.yaw, s.roll, 'YXZ');
    // cheeks are on a spring, so they wobble
    this.puffV += ((s.puff - this.puff) * 190 - this.puffV * 13) * dt;
    this.puff += this.puffV * dt;
    const p = clamp(this.puff, -0.12, 1.25);
    this.mat.uniforms.uPuff.value = p;
    // tail: quick little beats when slow, long ones when fast
    this.phase += dt * (land ? 3 : air ? 16 : 4 + s.speed * 1.05) * (1 - 0.4 * clamp(p));
    this.mat.uniforms.uPhase.value = this.phase;
    this.mat.uniforms.uMove.value.x = damp(
      this.mat.uniforms.uMove.value.x,
      (land ? 0.05 : air ? 0.16 : 0.11 + fast * 0.2) * (1 - 0.35 * clamp(p)),
      5,
      dt,
    );
    this.mat.uniforms.uWaveK.value.x = 3.1;
    this.model.rotation.y = -Math.sin(this.phase + 0.9) * (land ? 0.02 : 0.05 + fast * 0.05);
    // squash and stretch
    this.squashV += (-this.squash * 210 - this.squashV * 11) * dt;
    this.squash += this.squashV * dt;
    const q = clamp(this.squash, -0.4, 0.4);
    this.model.scale.set(1 - q * 0.5, 1 - q * 0.5, 1 + q);
    // sail
    this.happy = Math.max(0, this.happy - dt * 0.5);
    this.sailUp = damp(
      this.sailUp,
      clamp(this.happy > 0 ? 1.1 : air ? 1 : land ? 0.8 : lerp(0.62, 0.12, fast) + 0.3 * clamp(p), 0, 1.1),
      7,
      dt,
    );
    this.sail.rotation.x = lerp(-1.02, 0.04, this.sailUp);
    this.sail.rotation.z = Math.sin(t * 2.1) * 0.05;
    this.sail.scale.set(1, lerp(0.62, 1, this.sailUp), 1);
    this.sail.position.y = 0.265 + clamp(p) * 0.1;
    this.flat.uniforms.uMove.value.w = 0;
    // front fins
    const beat = Math.sin(this.phase * 0.5),
      glide = clamp((s.speed - 9) / 6);
    this.arms.forEach((g, i) => {
      const k = i ? -1 : 1,
        hop = land ? s.hop || 0 : 0;
      g.position.set(k * (0.285 + clamp(p) * 0.2), -0.1 - clamp(p) * 0.03, 0.2);
      const flap = land
          ? -0.3 + hop * 0.5
          : air
            ? 0.35 + Math.sin(this.phase * 1.1) * 0.4
            : lerp(0.05 + beat * 0.42, -0.12, glide),
        sweep = land ? 0.2 - hop * 0.7 : air ? 0 : lerp(0.15 + Math.cos(this.phase * 0.5) * 0.34, 1.02, glide);
      g.rotation.set(0, k * sweep, k * flap, 'YXZ');
    });
    // eyes
    this.nextBlink -= dt;
    if (this.nextBlink < 0) {
      this.blink = 1;
      this.nextBlink = Math.random() < 0.2 ? 0.25 : 1.6 + Math.random() * 3.6;
    }
    this.blink = Math.max(0, this.blink - dt * 4.6);
    const shut = Math.sin(clamp(this.blink) * Math.PI);
    this.lid.value = damp(this.lid.value, Math.max(shut, clamp(p) * 0.12, s.squint || 0), 26, dt);
    this.v.set(0, 0.06, 1);
    if (s.look) {
      this.v.copy(s.look).sub(s.pos);
      this.q.setFromEuler(this.group.rotation).invert();
      this.v.applyQuaternion(this.q);
      this.v.y = Math.max(this.v.y, -0.45 * Math.hypot(this.v.x, this.v.z));
      if (this.v.lengthSq() < 0.01) this.v.set(0, 0, 1);
    }
    this.v.normalize();
    const ya = Math.atan2(this.look.x, this.look.z),
      yb = glance(Math.atan2(this.v.x, this.v.z), ya),
      pa = Math.asin(clamp(this.look.y, -1, 1)),
      pb = Math.asin(clamp(this.v.y, -1, 1));
    const k = 1 - Math.exp(-7 * dt),
      ny = ya + turn(yb - ya) * k,
      np = pa + (pb - pa) * k;
    this.look.set(Math.sin(ny) * Math.cos(np), Math.sin(np), Math.cos(ny) * Math.cos(np));
    this.eyes.forEach((g, i) => {
      const e = i ? -1 : 1;
      g.position.set(e * (0.165 + clamp(p) * 0.05), 0.3 + clamp(p) * 0.13 - shut * 0.12, 0.36);
      g.rotation.set(-np, ny + e * (0.2 * (1 - Math.abs(ny) / Math.PI)), 0, 'YXZ');
    });
    // mouth goes round when his cheeks are full
    const o = clamp(p * 1.6 - 0.15) + (s.jet || 0);
    this.mouth.visible = o > 0.05;
    this.mouth.scale.setScalar(clamp(o, 0.01, 1.25) * (0.72 + (s.jet || 0) * 0.5));
    this.mouth.position.z = 0.685 + clamp(p) * 0.07;
  }
  bump(v) {
    this.squashV += v;
  }
}
