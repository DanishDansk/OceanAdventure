// The ones who come along. Each has a place where they live, a true thing about their kind,
// and a spot beside Puddle once they have met him.
import * as THREE from '../../vendor/three.module.min.js';
import { TAU, clamp, lerp, damp, smooth, wrap, turn } from './util.js';
import { PLACES, ground, slope } from './world.js';
import { U, waveAt } from './water.js';
import { MODELS } from './models.js';

const P = PLACES,
  sin = Math.sin,
  cos = Math.cos;
// home(t) says where they are and which way they face before they know you.
export const FRIENDS = [
  {
    id: 'parcel',
    name: 'Parcel',
    kind: 'Yellow boxfish',
    model: 'boxfish',
    size: 0.9,
    at: [1.95, 0.35, 1.5],
    hint: 'Pottering about just outside the lagoon',
    fact: 'The square shape is armour. Bony plates under the skin join up into one hard box.',
    home: t => ({
      x: 9 + 3.6 * sin(t * 0.31),
      z: 76 + 3 * sin(t * 0.47 + 1),
      up: 3.4 + 0.5 * sin(t * 0.7),
      yaw: 2.2 * sin(t * 0.19) + 0.5 * sin(t * 1.3),
    }),
  },
  {
    id: 'moo',
    name: 'Moo',
    kind: 'Dugong',
    model: 'dugong',
    size: 1.25,
    at: [4.4, 0.1, 3.2],
    hint: 'Somewhere in the long grass',
    fact: 'Dugongs graze on seagrass the way cows graze on grass. Their closest relatives on land are elephants.',
    home: t => {
      const a = t * 0.1;
      return {
        x: P.meadow.x + cos(a) * 15,
        z: P.meadow.z + sin(a) * 11,
        up: 1.7 + 0.35 * sin(t * 0.5),
        yaw: -a,
        pitch: -0.12 + 0.1 * sin(t * 0.5),
      };
    },
  },
  {
    id: 'comma',
    name: 'Comma',
    kind: 'Seahorse',
    model: 'seahorse',
    size: 0.7,
    at: [-1.75, 0.75, 1.7],
    hint: 'Holding on tight in the long grass',
    fact: 'Seahorse dads are the ones who carry the babies. Pairs meet up to dance together every morning.',
    home: t => ({
      x: P.meadow.x + 40 + sin(t * 0.3) * 0.8,
      z: P.meadow.z - 26 + cos(t * 0.23) * 0.8,
      up: 1.9 + 0.3 * sin(t * 0.8),
      yaw: 1.4 + 0.7 * sin(t * 0.21),
    }),
  },
  {
    id: 'compass',
    name: 'Compass',
    kind: 'Green turtle',
    model: 'turtle',
    size: 1.1,
    at: [-4.1, -0.2, 3.4],
    hint: 'Gliding over coral town',
    fact: 'Sea turtles can feel Earth’s magnetic field. Mothers use it to find their way back to the beach where they hatched.',
    home: t => {
      const a = t * 0.13;
      return {
        x: P.coral.x + 26 + cos(a) * 20,
        z: P.coral.z + 6 + sin(a) * 16,
        y: -5.5 + 1.6 * sin(t * 0.21),
        yaw: -a,
        pitch: 0.14 * cos(t * 0.21),
        roll: -0.18,
      };
    },
  },
  {
    id: 'telly',
    name: 'Telly',
    kind: 'Cuttlefish',
    model: 'cuttlefish',
    size: 0.85,
    at: [-2.6, -0.75, 2.6],
    hint: 'Showing off near the three arches',
    fact: 'Cuttlefish can match almost any colour around them in an instant. They do it without being able to see colour.',
    home: t => ({
      x: P.arches.x - 3 + 1.6 * sin(t * 0.27),
      z: P.arches.z + 6 + 1.6 * cos(t * 0.33),
      up: 4.2 + 0.3 * sin(t * 0.9),
      yaw: 3.6 + 0.8 * sin(t * 0.16),
    }),
  },
  {
    id: 'sneakers',
    name: 'Sneakers',
    kind: 'Epaulette shark',
    model: 'walkingShark',
    size: 0.85,
    at: [2.9, -0.85, 2.8],
    hint: 'Out for a walk on the low tide flats',
    fact: 'This shark really does walk. At low tide it goes from pool to pool on its fins, even across dry reef.',
    home: t => {
      const a = t * 0.16;
      return {
        x: P.flats.x + 26 * cos(a * 0.5),
        z: P.flats.z + 14 + 9 * sin(a),
        up: 0.3,
        yaw: Math.atan2(-13 * sin(a * 0.5), 9 * cos(a)),
        walk: true,
      };
    },
  },
  {
    id: 'kite',
    name: 'Kite',
    kind: 'Manta ray',
    model: 'manta',
    size: 1.6,
    at: [-5.8, 1.5, 6],
    hint: 'Circling the needle',
    fact: 'Mantas have the biggest brains of any fish. The spots on each belly are one of a kind, like a fingerprint.',
    home: t => {
      const a = t * 0.2;
      return {
        x: P.spire.x + cos(a) * 18,
        z: P.spire.z + sin(a) * 18,
        y: -11 + 3.5 * sin(t * 0.13),
        yaw: -a,
        roll: -0.35,
        pitch: 0.1 * cos(t * 0.13),
      };
    },
  },
  {
    id: 'pancake',
    name: 'Pancake',
    kind: 'Ocean sunfish',
    model: 'sunfish',
    size: 1.5,
    at: [5.9, 1.1, 6.2],
    hint: 'Lying down on top of the deep end',
    fact: 'Sunfish dive deep where it’s cold, then lie flat at the surface to warm up in the sun.',
    home: t => ({
      x: 214 + 9 * sin(t * 0.05),
      z: 208 + 9 * cos(t * 0.04),
      y: -0.5,
      yaw: 0.4 * sin(t * 0.1),
      roll: 1.38 + 0.07 * sin(t * 0.7),
      float: true,
    }),
  },
  {
    id: 'lownote',
    name: 'Low Note',
    kind: 'Humpback whale',
    model: 'whale',
    size: 13,
    at: null,
    hint: 'Going round the deep end. You’ll hear him first',
    fact: 'Male humpbacks sing. One song can last 20 minutes, and other whales can hear it from miles away.',
    home: null,
  },
];

// The whale's round: a big ring over the deep end, with a leap out of the water every so often.
const RING = 168,
  PACE = 0.036,
  LEAP = 58;
export function whaleAt(t, out) {
  const a = t * PACE,
    b = (((t % LEAP) + LEAP) % LEAP) - 30;
  let y = -17 + 3 * sin(t * 0.11);
  const mixTo = (v, k) => {
    y = lerp(y, v, k);
  };
  if (b > -7 && b <= -2.2) mixTo(-26, smooth(-7, -2.2, b));
  else if (b > -2.2 && b <= 0) {
    const k = (b + 2.2) / 2.2;
    y = -26 + 26 * k * k * (2.2 - 1.2 * k);
  } else if (b > 0 && b <= 2.7) y = 15.5 * b - 5.74 * b * b;
  else if (b > 2.7 && b < 8) mixTo(-1 - 16 * smooth(2.7, 8, b), 1 - smooth(6, 8, b));
  out.x = P.deep.x + cos(a) * RING;
  out.y = y;
  out.z = P.deep.z + sin(a) * RING;
  out.yaw = -a;
  out.air = b;
  return out;
}

const V = new THREE.Vector3(),
  N = { x: 0, y: 1, z: 0 },
  A = {},
  B = {};
export class Friend {
  constructor(def, scene) {
    this.def = def;
    const m = MODELS[def.model]();
    this.m = m;
    this.mesh = new THREE.Mesh(m.geo, m.mat);
    this.mesh.scale.setScalar(def.size < 3 ? 1 : 1);
    this.mesh.rotation.order = 'YXZ';
    scene.add(this.mesh);
    m.mat.uniforms.uWaveK.value.set(...m.wave);
    this.pos = new THREE.Vector3();
    this.vel = new THREE.Vector3();
    this.yaw = 0;
    this.pitch = 0;
    this.roll = 0;
    this.speed = 1;
    this.state = 'home';
    this.time = 0;
    this.phase = Math.random() * 6;
    this.spin = 0;
    this.wet = true;
    this.keen = 0;
    this.offset = Math.random() * 100;
  }
  home(t, o) {
    // where they would be right now if left alone, at the repeat of the sea nearest to `near`
    if (this.def.model === 'whale') return whaleAt(t, o);
    const h = this.def.home(t + this.offset * 0);
    o.x = h.x;
    o.z = h.z;
    const bed = ground(h.x, h.z);
    o.y = h.float ? waveAt(h.x, h.z) - 0.35 : h.y !== undefined ? Math.max(h.y, bed + 2) : bed + h.up;
    o.yaw = h.yaw || 0;
    o.pitch = h.pitch || 0;
    o.roll = h.roll || 0;
    o.walk = h.walk;
    if (h.float) o.y = waveAt(this.pos.x, this.pos.z) - 0.3;
    return o;
  }
  // hero: { pos, yaw, pitch, mode, speed, heights } ; hooks: { splash(x, z, size), }
  update(dt, t, hero, order, hooks) {
    const d = this.def,
      u = this.m.mat.uniforms,
      before = this.pos.y;
    this.time += dt;
    const whale = d.model === 'whale';
    if (this.state === 'home' || whale) {
      this.home(t, A);
      const k = hero.pos;
      const x = k.x + wrap(A.x - k.x),
        z = k.z + wrap(A.z - k.z);
      if (this.state === 'home' && this.keen > 0) {
        this.keen = Math.max(0, this.keen - dt * 0.4);
        this.pos.x = damp(this.pos.x, x, 1.5, dt);
        this.pos.y = damp(this.pos.y, A.y, 1.5, dt);
        this.pos.z = damp(this.pos.z, z, 1.5, dt);
      } else this.pos.set(x, A.y, z);
      this.home(t + 0.25, B);
      const s = Math.hypot(wrap(B.x - A.x), whale ? B.y - A.y : 0, wrap(B.z - A.z)) / 0.25;
      this.speed = s;
      if (whale) {
        const near = Math.hypot(wrap(B.x - A.x), wrap(B.z - A.z)) / 0.25;
        this.pitch = Math.atan2((B.y - A.y) / 0.25, near);
        this.yaw = A.yaw;
        this.roll = A.air > 0 && A.air < 2.7 ? A.air * 0.55 : damp(this.roll, 0, 1.2, dt);
      } else {
        this.yaw = damp(this.yaw, this.yaw + turn(A.yaw - this.yaw), 4, dt);
        this.pitch = damp(this.pitch, A.pitch, 4, dt);
        this.roll = damp(this.roll, A.roll, 3, dt);
      }
    } else if (this.state === 'with') {
      // a place beside Puddle, swaying about a little
      const i = order,
        sway = this.offset,
        sx = d.at[0] * (hero.narrow ? 0.56 : 1),
        sy = d.at[1] * (hero.narrow ? 1.5 : 1),
        sz = d.at[2] * (hero.narrow ? 1.5 : 1) + (hero.narrow ? 1.2 : 0),
        resting = smooth(2.5, 5, hero.idle),
        f = hero.frame,
        cp = cos(hero.pitch),
        hx = sin(f),
        hz = cos(f);
      let tx = hero.pos.x + hz * sx + hx * sz * cp,
        ty = hero.pos.y + sy + sin(hero.pitch) * sz * 0.8,
        tz = hero.pos.z - hx * sx + hz * sz * cp;
      if (resting > 0) {
        const a = t * 0.3 + (i * TAU) / Math.max(hero.crew, 1),
          r = 2.6 + d.size * 1.5;
        tx = lerp(tx, hero.pos.x + cos(a) * r, resting);
        tz = lerp(tz, hero.pos.z + sin(a) * r, resting);
      }
      tx += sin(t * 0.53 + sway) * 0.55;
      ty += sin(t * 0.71 + sway * 2) * 0.35;
      tz += cos(t * 0.47 + sway) * 0.55;
      for (let n = 0; n < 7 && ground(tx, tz) > -1.4 - d.size * 0.5; n++) {
        slope(tx, tz, N);
        const l = Math.hypot(N.x, N.z) || 1;
        tx += (N.x / l) * 3;
        tz += (N.z / l) * 3;
      } // nobody but Puddle goes ashore
      const past = hero.heights[Math.min(hero.heights.length - 1, 6 + i * 5)] ?? hero.pos.y,
        wave = waveAt(tx, tz),
        leaping = past > wave + 0.25;
      if (leaping) ty = wave + (past - wave) * (0.95 - d.size * 0.08) + sy * 0.3;
      else ty = Math.min(ty, wave - 0.35 - d.size * 0.4);
      ty = Math.max(ty, ground(tx, tz) + 0.4 + d.size * 0.35);
      const k = lerp(1.1, 4.2, smooth(0, 3.5, this.time)) * (leaping ? 1.7 : 1),
        dx = tx - this.pos.x,
        dy = ty - this.pos.y,
        dz = tz - this.pos.z,
        dist = Math.hypot(dx, dy, dz);
      if (dist > 95) this.pos.set(hero.pos.x - hx * 26 + hz * sx, Math.min(hero.pos.y, -2), hero.pos.z - hz * 26 - hx * sx);
      const cap = (hero.speed + 9 + dist * 0.5) / Math.max(dist * k, 0.001),
        q = k * Math.min(1, cap);
      this.vel.set(
        damp(this.vel.x, dx * q, 9, dt),
        damp(this.vel.y, dy * (leaping || past > wave ? k * 1.5 : q), 11, dt),
        damp(this.vel.z, dz * q, 9, dt),
      );
      this.pos.addScaledVector(this.vel, dt);
      const hs = Math.hypot(this.vel.x, this.vel.z);
      this.speed = damp(this.speed, Math.hypot(hs, this.vel.y), 4, dt);
      const lazy = clamp((hs - 0.8) / 2.5),
        want = hs > 0.6 ? Math.atan2(this.vel.x, this.vel.z) : this.yaw,
        toward = Math.atan2(hero.pos.x - this.pos.x, hero.pos.z - this.pos.z),
        yt = this.yaw + turn(want - this.yaw) * lazy + turn(toward - this.yaw) * (1 - lazy) * 0.7;
      const yv = turn(yt - this.yaw);
      this.yaw += yv * (1 - Math.exp(-4.5 * dt));
      this.pitch = damp(
        this.pitch,
        clamp(Math.atan2(this.vel.y, Math.max(hs, 2.2)), -1.1, 1.1) * (this.m.upright ? 0.35 : 1),
        5,
        dt,
      );
      this.roll = damp(this.roll, clamp(-yv * 0.9, -0.6, 0.6), 4, dt);
    } else if (this.state === 'leaving') {
      this.home(t, A);
      const k = hero.pos,
        x = this.pos.x + wrap(A.x - this.pos.x),
        z = this.pos.z + wrap(A.z - this.pos.z),
        dx = x - this.pos.x,
        dy = clamp(A.y, ground(this.pos.x, this.pos.z) + 1.5, -1.5) - this.pos.y,
        dz = z - this.pos.z,
        dist = Math.hypot(dx, dy, dz),
        s = Math.min(9, dist * 1.2);
      this.vel.set(
        damp(this.vel.x, (dx / dist) * s, 2, dt),
        damp(this.vel.y, dy, 2, dt),
        damp(this.vel.z, (dz / dist) * s, 2, dt),
      );
      this.pos.addScaledVector(this.vel, dt);
      this.speed = s;
      this.yaw += turn(Math.atan2(this.vel.x, this.vel.z) - this.yaw) * (1 - Math.exp(-3 * dt));
      this.pitch = damp(this.pitch, 0, 3, dt);
      this.roll = damp(this.roll, 0, 3, dt);
      if (dist < 2 || Math.hypot(this.pos.x - k.x, this.pos.z - k.z) > 90) {
        this.state = 'home';
        this.keen = dist < 2 ? 1 : 0;
      }
    }
    // breaking the surface
    const wave = waveAt(this.pos.x, this.pos.z),
      wet = this.pos.y < wave;
    if (wet !== this.wet && this.time > 0.1 && !d.home === whale && (this.state === 'with' || whale)) {
      const v = Math.abs((this.pos.y - before) / Math.max(dt, 0.001));
      if (v > 1.5) hooks.splash(this, clamp(d.size * 0.7, 0.4, 9), wet, v);
    }
    this.wet = wet;
    this.spin = Math.max(0, this.spin - dt * 0.75);
    const flip = this.spin * this.spin * (3 - 2 * this.spin) * TAU;
    // draw, and only bother when near
    const c = U.uCam.value,
      far = Math.hypot(this.pos.x - c.x, this.pos.z - c.z),
      seen = far < (whale ? 280 : 125);
    this.mesh.visible = seen;
    if (!seen) return;
    this.phase += dt * this.m.beat(this.speed);
    u.uPhase.value = this.phase;
    const mv = this.m.move(this.speed);
    u.uMove.value.set(mv[0], mv[1], mv[2], mv[3]);
    if (u.uShow) u.uPuff.value = damp(u.uPuff.value, this.state === 'with' ? 0.5 + 0.5 * sin(t * 0.4) : 1, 2, dt);
    this.mesh.position.copy(this.pos);
    this.mesh.rotation.set(-this.pitch + (this.m.upright ? 0 : flip), this.yaw + (this.m.upright ? flip : 0), this.roll);
  }
  greet() {
    this.state = 'with';
    this.time = 0;
    this.spin = 1;
    this.vel.set(0, 0, 0);
  }
}
