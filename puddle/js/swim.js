// How Puddle moves, and how the camera follows him.
import * as THREE from '../../vendor/three.module.min.js';
import { TAU, clamp, lerp, damp, smooth, wrap, turn } from './util.js';
import { ground, slope, solidsNear, read, grass } from './world.js';
import { U, waveAt } from './water.js';

const CRUISE = 8.5,
  FALL = 16,
  SIZE = 0.42;
const N = { x: 0, y: 1, z: 0 },
  F = new THREE.Vector3(),
  V = new THREE.Vector3();

export class Swimmer {
  constructor() {
    this.pos = new THREE.Vector3(0, -0.4, 2);
    this.vel = new THREE.Vector3();
    this.drift = new THREE.Vector3();
    this.flowing = new THREE.Vector3();
    Object.assign(this, {
      yaw: 0,
      pitch: 0,
      roll: 0,
      frame: 0,
      mode: 'water',
      full: 0,
      puff: 0,
      jet: 0,
      jets: 1,
      skips: 0,
      hop: 0,
      hopT: 0,
      flip: 0,
      flipV: 0,
      flipRoll: false,
      speed: 0,
      idle: 0,
      airT: 0,
      deepest: 0,
      crew: 0,
      heights: new Array(60).fill(-1),
      tick: 0,
      bumpT: 0,
      dizzy: 0,
    });
  }
  aim(up = 0) {
    const p = this.pitch + up;
    return F.set(Math.sin(this.yaw) * Math.cos(p), Math.sin(p), Math.cos(this.yaw) * Math.cos(p));
  }

  // c is what the player asks for, life is the neighbourhood, say(name, amount, extra) reports what happened.
  step(c, dt, life, say) {
    const p = this.pos,
      v = this.vel,
      busy = c.swim !== 0 || c.puff;
    this.idle = busy ? 0 : this.idle + dt;
    let wave = waveAt(p.x, p.z),
      bed = ground(p.x, p.z);
    this.airT = this.mode === 'air' ? this.airT + dt : 0;
    this.bumpT -= dt;

    // cheeks: fill while held, whoosh when let go
    if (c.puff) {
      if (this.full === 0) say('puff');
      this.full = Math.min(1, this.full + dt / 1.05);
      this.puff = 0.28 + 0.72 * this.full;
    } else if (this.full > 0) {
      const k = this.full;
      this.full = 0;
      this.puff = 0;
      if (this.mode !== 'air' || this.jets > 0) {
        if (this.mode === 'air') this.jets--;
        if (this.mode === 'land') {
          v.x += Math.sin(this.yaw) * (3 + 7 * k);
          v.z += Math.cos(this.yaw) * (3 + 7 * k);
          v.y = 5 + 7.5 * k;
          this.mode = 'air';
          this.jets = 1;
        } else {
          this.aim(this.mode === 'air' ? 0.32 : 0);
          const s = (this.mode === 'air' ? 5 : 7) + (this.mode === 'air' ? 8 : 12.5) * k;
          if (this.mode === 'air') v.y = Math.max(v.y, 0);
          v.addScaledVector(F, s);
        }
        this.jet = 0.28 + 0.5 * k;
        say('jet', k);
        if (this.mode === 'air' && k > 0.5) {
          this.flipV = TAU / 0.75;
          this.flip = 0.001;
          this.flipRoll = Math.random() < 0.5;
        }
      }
    }
    this.jet = Math.max(0, this.jet - dt);

    // turning
    const grip = this.mode === 'land' ? 3.4 : this.mode === 'air' ? 1.7 : 2.25,
      tx = c.x * Math.abs(c.x) * 0.45 + c.x * 0.55;
    this.yaw -= tx * grip * dt;
    if (this.mode === 'water') this.pitch = damp(this.pitch, c.swim ? c.y * 1.28 : 0, c.swim ? 3.6 : 1.4, dt);
    this.roll = damp(this.roll, this.mode === 'land' ? 0 : tx * (0.3 + 0.3 * clamp(this.speed / 12)), 4, dt);
    this.frame += turn(this.yaw - this.frame) * (1 - Math.exp(-2.4 * dt));

    if (this.mode === 'water') {
      const want = c.swim > 0 ? CRUISE * c.swim * (1 - 0.5 * this.puff) : c.swim < 0 ? -2.6 : 0;
      this.aim();
      let along = v.dot(F);
      V.copy(v)
        .addScaledVector(F, -along)
        .multiplyScalar(Math.exp(-(3.4 - 1.6 * this.puff) * dt));
      along = along < want ? damp(along, want, 2.6, dt) : damp(along, want, c.swim > 0 ? 0.95 : 1.35, dt);
      v.copy(V).addScaledVector(F, along);
      v.y +=
        (this.puff * 9 +
          (this.idle > 0.5 ? Math.sin(U.uTime.value * 1.4) * 0.22 : 0) +
          (this.idle > 1.2 && p.y > wave - 2.2 ? 2.2 : 0)) *
        dt; // resting near the top, he bobs up if (this.puff && v.y > 5.5) v.y = damp(v.y, 5.5, 3, dt);
      life.flow(p, this.flowing);
      this.drift.lerp(this.flowing, 1 - Math.exp(-2.6 * dt));
      if (life.riding > 0.3 && Math.abs(c.x) < 0.2 && Math.abs(c.y) < 0.25) {
        const d = life.along,
          y = Math.atan2(d.x, d.z),
          e = turn(y - this.yaw);
        this.yaw += (Math.abs(e) < 1.9 ? e : 0) * (1 - Math.exp(-2.2 * life.riding * dt));
      } // the current turns him to face the way it goes
      p.addScaledVector(v, dt).addScaledVector(this.drift, dt);
      wave = waveAt(p.x, p.z);
      bed = ground(p.x, p.z);
      const top = wave - 0.2 + this.puff * 0.34,
        rise = v.y + this.drift.y;
      if (p.y > top) {
        if (rise > 3.3 && bed < -0.6) {
          v.y = rise;
          v.x += this.drift.x;
          v.z += this.drift.z;
          this.drift.set(0, 0, 0);
          this.mode = 'air';
          this.jets = 1;
          this.skips = 0;
          say('out', rise);
          if (rise > 11) {
            this.flipV = TAU / clamp(rise / 11, 1, 1.9);
            this.flip = 0.001;
            this.flipRoll = Math.random() < 0.4;
          }
        } else {
          p.y = damp(p.y, top, 14, dt);
          if (v.y > 0) v.y *= Math.exp(-9 * dt);
        }
      }
      if (bed > wave - 0.5) this.mode = 'land';
    } else if (this.mode === 'air') {
      v.y -= FALL * (1 - 0.5 * this.puff) * dt;
      const hs = Math.hypot(v.x, v.z),
        k = 1 - Math.exp(-1.7 * dt),
        a = Math.atan2(v.x, v.z),
        b = a + turn(this.yaw - a) * k;
      v.x = Math.sin(b) * hs;
      v.z = Math.cos(b) * hs;
      if (this.puff) {
        v.x *= Math.exp(-0.12 * dt);
        v.z *= Math.exp(-0.12 * dt);
      }
      this.pitch = damp(this.pitch, clamp(Math.atan2(v.y, Math.max(hs, 2.5)), -1.2, 1.2), 7, dt);
      p.addScaledVector(v, dt);
      wave = waveAt(p.x, p.z);
      bed = ground(p.x, p.z);
      if (p.y < Math.max(bed + SIZE * 0.8, -99) && bed > wave - 0.5) {
        // came down on sand
        const hit = -v.y;
        p.y = bed + SIZE * 0.8;
        this.flipV = 0;
        if (this.puff && hit > 2.2) {
          v.y = hit * 0.74;
          say('boing', hit);
        } else {
          this.mode = 'land';
          v.multiplyScalar(this.hopT > 0 ? 0.5 : 0.35);
          v.y = 0;
          say('land', hit);
        }
      } else if (p.y < wave - 0.08 && v.y < 0) {
        // came down on water
        const hit = -v.y;
        if (this.puff > 0.3 && hs > 6 && hit < hs * 1.05) {
          v.y = Math.max(3.6, hit * 0.68);
          v.x *= 0.93;
          v.z *= 0.93;
          p.y = wave;
          this.skips++;
          this.jets = 1;
          say('skip', this.skips);
        } else {
          this.mode = 'water';
          v.y *= 0.6;
          if (this.skips > 1) say('skipped', this.skips);
          this.skips = 0;
          this.hopT = 0;
          say('in', hit);
          this.pitch = clamp(Math.atan2(v.y, Math.max(hs, 1)), -1.1, 0.2);
        }
      }
    } else {
      // on land he hops, or sits and looks about
      this.pitch = damp(this.pitch, 0.06, 8, dt);
      this.hopT -= dt;
      v.x *= Math.exp(-7 * dt);
      v.z *= Math.exp(-7 * dt);
      p.x += v.x * dt;
      p.z += v.z * dt;
      bed = ground(p.x, p.z);
      wave = waveAt(p.x, p.z);
      p.y = damp(p.y, Math.max(bed + SIZE * 0.8, wave - 0.2), 18, dt);
      this.jets = 1;
      this.skips = 0;
      if (c.swim > 0 && this.hopT <= 0 && !c.puff) {
        v.set(Math.sin(this.yaw) * 5.6, 4.7, Math.cos(this.yaw) * 5.6);
        this.mode = 'air';
        this.hopT = 0.4;
        say('hop');
      }
      if (bed < wave - 0.62) {
        this.mode = 'water';
      }
      this.drift.set(0, 0, 0);
    }
    this.hop = this.mode === 'land' ? 0 : damp(this.hop, 0, 4, dt);
    if (this.flipV) {
      this.flip += this.flipV * dt;
      if (this.flip >= TAU) {
        this.flip = 0;
        this.flipV = 0;
      }
    } else if (this.flip) {
      this.flip = this.flip > 3.1 ? this.flip + dt * 12 : this.flip - dt * 12;
      if (this.flip <= 0 || this.flip >= TAU) this.flip = 0;
    }

    // the seabed
    this.near = 0;
    if (this.mode === 'water') {
      bed = ground(p.x, p.z);
      const r = SIZE * (1 + 0.45 * this.puff),
        gap = p.y - bed;
      slope(p.x, p.z, N);
      if (gap < r) {
        p.y = bed + r;
        const into = v.x * N.x + v.y * N.y + v.z * N.z;
        if (into < 0) {
          const back = this.puff > 0.4 && into < -4 ? 1.7 : 1;
          v.x -= N.x * into * back;
          v.y -= N.y * into * back;
          v.z -= N.z * into * back;
          if (back > 1) say('boing', -into);
          else if (into < -5) say('sand', -into);
        }
      }
      if (gap < 1.5 && N.y > 0.8 && bed < -0.7 && this.speed > 2)
        this.near = smooth(1.5, 0.55, gap) * (1 - 0.8 * read(grass, p.x, p.z));
    }
    // rocks, arches, the boat
    for (const s of solidsNear(p.x, p.z)) {
      const dx = wrap(p.x - s.x),
        dy = p.y - s.y,
        dz = wrap(p.z - s.z),
        r = s.r + SIZE * (0.85 + 0.5 * this.puff),
        d2 = dx * dx + dy * dy + dz * dz;
      if (d2 >= r * r || d2 < 1e-6) continue;
      const d = Math.sqrt(d2),
        nx = dx / d,
        ny = dy / d,
        nz = dz / d,
        push = Math.min(r - d, 0.5);
      p.x += nx * push;
      p.y += ny * push;
      p.z += nz * push;
      const into = v.x * nx + v.y * ny + v.z * nz;
      if (into < 0) {
        const back = this.puff > 0.3 ? 1.85 : 1.05;
        v.x -= nx * into * back;
        v.y -= ny * into * back;
        v.z -= nz * into * back;
        if (this.puff > 0.3 && into < -2 && this.bumpT < 0) {
          this.bumpT = 0.25;
          say('boing', -into);
        }
      }
    }
    // jellyfish are trampolines
    const j = life.touch(p, SIZE * (1 + 0.5 * this.puff));
    if (j) {
      const dx = p.x - j.X,
        dy = Math.max(p.y - j.Y, 0.35 * j.r),
        dz = p.z - j.Z,
        l = Math.hypot(dx, dy, dz),
        s = Math.max(12, this.speed * 0.9 + 3);
      v.set((dx / l) * s * 0.7 + v.x * 0.3, (dy / l) * s + 2.5, (dz / l) * s * 0.7 + v.z * 0.3);
      say('jelly', j.note, j);
    }

    const l = v.length();
    if (l > 36) v.multiplyScalar(36 / l);
    this.speed = Math.hypot(v.x + this.drift.x, v.y + this.drift.y, v.z + this.drift.z);
    if (this.mode === 'land') this.speed = Math.hypot(v.x, v.z);
    this.bed = bed;
    this.wave = wave;
    this.tick += dt;
    while (this.tick > 1 / 30) {
      this.tick -= 1 / 30;
      this.heights.unshift(p.y);
      this.heights.pop();
    }
  }
}

// Follows from behind, a little late. Never sits exactly in the surface, never goes into the sand.
export class Chase {
  constructor(cam) {
    this.cam = cam;
    Object.assign(this, {
      yaw: 0,
      pitch: 0,
      dist: 4.8,
      side: 0,
      orbit: 0,
      look: new THREE.Vector3(),
      at: new THREE.Vector3(),
      fov: 60,
      shake: 0,
      intro: 0,
    });
    this.at.set(0, -0.2, 5);
    this.calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  }
  update(s, dt, face = 0) {
    // face 0..1 brings the camera round to see his face
    const cam = this.cam,
      tall = cam.aspect < 0.8,
      p = s.pos,
      up = s.mode === 'air' ? clamp(s.vel.y * 0.018, -0.32, 0.22) : s.mode === 'land' ? -0.12 : s.pitch * 0.74;
    this.yaw += turn(s.yaw - this.yaw) * (1 - Math.exp(-(s.mode === 'air' ? 2 : 3.1) * dt));
    this.pitch = damp(this.pitch, up, s.mode === 'air' ? 1.8 : 2.7, dt);
    this.orbit = face > 0 ? damp(this.orbit, face, 1, dt) : damp(this.orbit, 0, 2.2, dt);
    const quick = clamp((s.speed - 6) / 22),
      want = (tall ? 6 : 4.7) + quick * 1.5 + s.puff * 0.7 + (s.crew > 2 ? 0.7 : 0) + (s.crew > 5 ? 0.6 : 0) - this.orbit * 1;
    this.dist = damp(this.dist, want, 2.2, dt);
    const y = this.yaw + this.orbit * Math.PI * 0.86,
      cp = Math.cos(this.pitch),
      fx = Math.sin(y) * cp,
      fy = Math.sin(this.pitch),
      fz = Math.cos(y) * cp,
      high = 1.2 * (1 - 0.45 * Math.abs(fy)) * (1 - this.orbit * 0.55);
    const at = this.at;
    at.set(p.x - fx * this.dist, p.y - fy * this.dist + high, p.z - fz * this.dist);
    const bed = ground(at.x, at.z);
    at.y = Math.max(at.y, bed + (bed > -1.2 ? 1.25 : 0.95));
    // pick a side of the surface and stay there for a while
    const w = waveAt(at.x, at.z),
      gap = at.y - w,
      under = s.mode === 'water' && p.y < w - 0.75;
    if (Math.abs(gap) < 0.55) {
      const go = under ? -0.55 : 0.5;
      this.side = damp(this.side, bed > -1.6 ? 0.5 : go, 6, dt);
      at.y = damp(at.y, w + this.side, 1e3, dt);
    } else this.side = clamp(gap, -0.6, 0.6);
    if (this.intro > 0) {
      const k = smooth(0, 1, this.intro),
        b = Math.sin(k * Math.PI);
      at.lerp(this.from, k);
      at.x -= b * 3.6;
      at.y += b * 0.7;
    } // swing round him, not through him
    if (this.shake > 0) {
      this.shake = Math.max(0, this.shake - dt * 1.6);
      if (!this.calm) {
        const a = this.shake * this.shake * 0.16;
        at.x += (Math.random() - 0.5) * a;
        at.y += (Math.random() - 0.5) * a;
      }
    }
    cam.position.copy(at);
    this.look.set(
      p.x + fx * 3.4 * (1 - this.orbit),
      p.y + fy * 3 + 0.42 + (s.mode === 'air' ? clamp(-s.vel.y * 0.03, -0.2, 0.5) : 0),
      p.z + fz * 3.4 * (1 - this.orbit),
    );
    if (this.intro > 0) this.look.lerp(this.fromLook, smooth(0, 1, this.intro));
    cam.up.set(0, 1, 0);
    cam.lookAt(this.look);
    const roll = this.calm ? 0 : -s.roll * 0.16;
    cam.rotateZ(roll);
    const fov = (tall ? 70 : 58) + (this.calm ? 0 : quick * 13);
    this.fov = damp(this.fov, fov, 3, dt);
    cam.fov = this.intro > 0 ? lerp(this.fov, this.fromFov, smooth(0, 1, this.intro)) : this.fov;
    cam.near = this.intro > 0 ? lerp(0.45, this.fromNear, this.intro) : 0.45;
    cam.updateProjectionMatrix();
    if (this.intro > 0) this.intro = Math.max(0, this.intro - dt / 2.3);
  }
}

// Swims by himself, on a tour of the sea.
const STOPS = [
  [24, 52, -3],
  [-70, 60, -5],
  [-112, 52, 2.2],
  [-150, 72, 2.1],
  [-190, 60, 2.4],
  [-226, 14, 5],
  [-238, -44, 9],
  [-176, -96, 9],
  [-138, -128, 9.5],
  [-92, -168, 6],
  [-62, -226, -2.6],
  [2, -222, 6],
  [80, -218, 6],
  [150, -236, -9],
  [203, -246, -12],
  [226, -268, -14],
  [250, -240, -10],
  [216, -196, -14],
  [176, -110, 7],
  [160, -50, 4],
  [138, -8, 3.4],
  [116, 30, 4],
  [136, 84, 6],
  [150, 118, 5.2],
  [150, 160, 8],
  [84, 158, 6],
  [20, 164, 3],
  [-14, 150, 4],
  [6, 96, -4],
];
export class Drift {
  constructor() {
    this.i = -1;
    this.c = { x: 0, y: 0, swim: 1, puff: false };
    this.t = 0;
    this.act = 0;
  }
  start(p) {
    let best = 1e9;
    STOPS.forEach((s, i) => {
      const d = Math.hypot(wrap(s[0] - p.x), wrap(s[1] - p.z));
      if (d < best && d > 18) {
        best = d;
        this.i = i;
      }
    });
    this.t = 6;
  }
  read(s, dt) {
    const c = this.c,
      p = s.pos;
    let q = STOPS[this.i],
      dx = wrap(q[0] - p.x),
      dz = wrap(q[1] - p.z),
      d = Math.hypot(dx, dz);
    if (d < 13) {
      this.i = (this.i + 1) % STOPS.length;
      q = STOPS[this.i];
      dx = wrap(q[0] - p.x);
      dz = wrap(q[1] - p.z);
      d = Math.hypot(dx, dz);
    }
    const e = turn(Math.atan2(dx, dz) - s.yaw),
      fx = Math.sin(s.yaw),
      fz = Math.cos(s.yaw);
    let y = q[2] < 0 ? q[2] : ground(q[0], q[1]) + q[2];
    y = Math.min(y, -1.7);
    let floor = -99;
    for (const k of [3, 8, 14]) floor = Math.max(floor, ground(p.x + fx * k, p.z + fz * k) + 1.7 - k * 0.05);
    y = Math.max(y, floor);
    c.x = clamp(-e * 1.5, -0.85, 0.85);
    c.swim = 0.82;
    c.puff = false;
    let pitch = clamp((y - p.y) * 0.16, -0.6, 0.6);
    this.t -= dt;
    if (this.act > 0) {
      this.act -= dt;
      if (this.act > 1.5) ((c.puff = true), (pitch = 0.3));
      else if (this.act > 0.9) pitch = 0.75;
      if (s.mode === 'air') c.puff = this.act > 0.4 && this.leap === 2;
    } else if (
      this.t < 0 &&
      p.y > -6.5 &&
      ground(p.x, p.z) < -4.5 &&
      ground(p.x + fx * 26, p.z + fz * 26) < -4 &&
      s.mode === 'water'
    ) {
      this.act = 2.5;
      this.leap = Math.random() < 0.4 ? 2 : 1;
      this.t = 14 + Math.random() * 16;
    }
    c.y = pitch;
    c.x *= this.act > 0 ? 0.3 : 1;
    return c;
  }
}
