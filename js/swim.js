// Swimming, worked out from forces in real units: newtons, kilograms, metres and seconds.
//   Thrust  a beating tail pushes with a force that grows with (beats per second x sweep) squared and falls to
//           nothing once the body moves too fast for that beat. The balance point is a Strouhal number near 0.28,
//           where fish, dolphins and whales are all found to cruise.
//   Drag    skin friction on the animal's real skin area, from its Reynolds number; more while the body is bending.
//   Weight  body density against seawater, plus lung air squeezed by depth (Boyle's law).
//   Air     out of the water there is only gravity, 9.81 m/s2, so leaps follow the true curve.
import * as THREE from '../vendor/three.module.min.js';
import { TAU, clamp, ease, lerp, smooth, turn } from './util.js';
import { U, waveAt } from './water.js';
import { ground, slopeAt } from './world.js';
import { iceAt } from './scenery.js';

export const RHO = 1025,
  GRAV = 9.81,
  NU = 1.05e-6;
const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z),
  F = v3(),
  T = v3(),
  N = v3(),
  E = new THREE.Euler(),
  S0 = 0.2; // below this Strouhal number the tail only feathers through the water

export class Body {
  constructor(sp, head) {
    this.sp = sp;
    const L = (this.L = sp.len);
    this.mass = head.vol * L ** 3 * RHO * sp.dense;
    this.vol = head.vol * L ** 3;
    this.area = head.area * L * L;
    this.flat = head.wide * 2 * L * L * 0.62; // what it shows to the water when it sinks
    this.fat = (head.wide * 2 + head.tall) / 2; // thickness over length
    this.com = head.com;
    this.half = (head.tall / 2) * L;
    this.pos = v3();
    this.vel = v3();
    this.rot = new THREE.Quaternion();
    this.yaw = this.pitch = this.roll = 0;
    this.wy = this.wp = 0;
    this.beat = 0;
    this.phase = Math.random() * TAU;
    this.amp = 0.2;
    this.kick = 1; // sprint left in white muscle
    this.air = 1; // oxygen left
    this.speed = 0;
    this.dry = 0;
    this.rest = 0;
    this.spun = 0;
    this.wet = 1;
    // steady Strouhal number: a little lower for the biggest animals
    this.st = lerp(0.3, 0.26, smooth(2, 20, L));
    // the fastest beat is the one that balances drag at top speed
    this.top = (this.st * sp.burst) / (0.2 * L);
    this.K = this.drag(sp.burst, 1) / (sp.burst ** 2 * (this.st ** 2 - S0 ** 2)) ;
  }
  // drag in newtons at speed u; work is 0 for a glide and 1 for hard swimming
  drag(u, work) {
    if (u < 1e-3) return 0;
    const re = (u * this.L) / NU,
      cf = 0.455 / Math.log10(Math.max(re, 1e4)) ** 2.58,
      d = this.fat,
      form = 1 + 1.5 * d ** 1.5 + 7 * d ** 3;
    return 0.5 * RHO * this.area * cf * form * (1 + 0.7 * work) * u * u;
  }
  place(x, y, z, yaw) {
    this.pos.set(x, y, z);
    this.true = null;
    this.yaw = yaw;
    this.pitch = this.roll = this.wy = this.wp = 0;
    this.speed = this.sp.cruise;
    this.vel.set(Math.sin(yaw), 0, Math.cos(yaw)).multiplyScalar(this.speed);
    this.set();
  }
  set() {
    this.rot.setFromEuler(E.set(-this.pitch, this.yaw, this.roll + this.tip, 'YXZ'));
  }
  tip = 0;
  // o: dir (where to head, unit vector), push 0 to 1 (1 is everyday speed), sprint, stay (lie down or hang still), brake
  step(o, dt) {
    const sp = this.sp,
      L = this.L,
      f = F.set(0, 0, 1).applyQuaternion(this.rot),
      surf = waveAt(this.pos.x, this.pos.z),
      depth = surf - this.pos.y,
      thick = Math.max(this.half * 1.1, Math.abs(f.y) * L * 0.3);
    this.wet = clamp(0.5 + depth / (2 * thick));
    const tail = this.pos.y - f.y * L * (1 - this.com) * 0.9 < surf ? 1 : 0;

    // ---- the tail ----
    const needAir = sp.breath && this.air < 0.12,
      sprint = o.sprint && this.kick > 0.02,
      cruise = (this.st * sp.cruise) / (0.2 * L);
    let want = o.stay ? 0 : o.push * cruise;
    // how hard you push sets the beat: a slow swim, then everyday speed, then a fast one at the very end
    if (o.throttle) want = cruise * lerp(0.45, 1.15, smooth(0, 0.7, o.throttle)) + (o.brisk ? smooth(0.62, 1, o.throttle) * Math.max(lerp(cruise, this.top, 0.24) - cruise * 1.15, 0) : 0);
    if (sprint) want = this.top;
    // most sharks must keep moving to breathe; only the bottom-dwellers and air-breathers can stop
    if (!sp.rest && !sp.breath && want < cruise * 0.55) want = cruise * 0.55;
    this.beat = ease(this.beat, want, 2.2 + 3 / Math.sqrt(L), dt);
    const u = this.vel.dot(f),
      sweep = 0.2 * L * clamp(this.beat / Math.max(cruise, 0.01), 0.45, 1),
      fa = this.beat * sweep,
      slip = fa * fa - (S0 * Math.max(u, 0)) ** 2;
    let push = this.K * Math.max(slip, 0) * tail * clamp(this.wet * 2.4);
    push = Math.min(push, this.drag(sp.burst, 1) * 2.3);
    const work = clamp(this.beat / Math.max(cruise, 0.01));
    this.power = (push * Math.max(u, 0)) / 0.8;

    // ---- turning: a curved path needs a sideways force, so there is a tightest circle and a hardest pull ----
    const v = this.vel.length(),
      most = Math.min(v / (sp.radius * L), (sp.pull * GRAV) / Math.max(v, 0.3)) + 0.55 / (1 + L * 0.35);
    if (this.wet > 0.35) {
      const d = o.dir,
        yaw = Math.hypot(d.x, d.z) > 0.05 ? Math.atan2(d.x, d.z) : this.yaw,
        pit = clamp(Math.asin(clamp(d.y, -1, 1)), -1.45, 1.45),
        lag = 2.4 / (0.35 + 0.16 * L);
      const dy = turn(yaw - this.yaw),
        dp = pit - this.pitch;
      const k = Math.min(1, dt * lag),
        // small animals could spin on the spot, which is no fun to steer
        cap = o.turn === undefined ? most : Math.min(most * 0.8, 1.15);
      // a heavy body answers late, so it starts to straighten up before it gets there and does not swing past
      const ahead = Math.max(0, 1.7 * Math.sqrt(1.9 / lag) - 1);
      this.wy += ((o.turn ? o.turn * cap : clamp(dy * 1.9 - ahead * this.wy, -cap, cap)) - this.wy) * k;
      this.wp += (clamp(dp * 1.7 - ahead * this.wp, -cap * 0.85, cap * 0.85) - this.wp) * k;
    }
    this.yaw = turn(this.yaw + this.wy * dt);
    this.pitch = clamp(this.pitch + this.wp * dt * (this.wet > 0.35 ? 1 : 0.6), -1.5, 1.5);
    if (this.wet < 0.35) {
      // in the air the body tips to follow its own arc down
      const arc = Math.asin(clamp(this.vel.y / Math.max(v, 0.5), -1, 1));
      this.pitch = ease(this.pitch, arc, 0.9, dt);
    }
    // bank into the turn, as sharks and dolphins do
    const bank = clamp(Math.atan((v * this.wy) / GRAV) * 1.7 + this.wy * 0.5, -1.1, 1.1);
    this.roll = ease(this.roll, -bank, 2.6 / (1 + L * 0.05), dt);
    const side = sp.tilt && this.speed < sp.cruise * 2 && !this.dry ? (Math.sin(U.uTime.value * 0.085) > -0.9 ? Math.sign(Math.sin(U.uTime.value * 0.031) + 0.2) * sp.tilt * 0.01745 : 0) : 0;
    this.tip = ease(this.tip, side, 0.7, dt);
    if (sp.spin && (this.dry > 0.02 || (sprint && this.pitch > 0.7 && depth < 6))) {
      this.spun += dt * sp.spin * TAU * (this.dry > 0.02 ? 0.95 : 0.3);
      this.tip = turn(this.spun);
    } else this.spun = this.tip;
    this.set();

    // ---- forces ----
    f.set(0, 0, 1).applyQuaternion(this.rot);
    const M = this.mass,
      added = 1 + 0.08 * this.wet,
      a = T.set(0, 0, 0);
    a.addScaledVector(f, push / M);
    if (o.brake || o.stay) a.addScaledVector(this.vel, -clamp(0.5 * RHO * this.flat * 0.25 * v / M, 0, 3) * this.wet * (o.brake ? 1 : 0.35));
    if (v > 1e-3) a.addScaledVector(this.vel, (-this.drag(v, work) / (v * M)) * this.wet);
    // the body turns the water's push along its own line: slipping sideways costs a lot
    const along = this.vel.dot(f);
    N.copy(this.vel).addScaledVector(f, -along);
    const grip = clamp((0.5 * RHO * this.flat * (0.9 * v + 0.15) * 2.4) / M, 0, 12) * this.wet;
    N.multiplyScalar(1 - Math.exp(-grip * dt));
    this.vel.sub(N);
    if (this.wet > 0.5 && v > 0.2) {
      // a turn gives some of that back, but never more speed than the body went into it with
      this.vel.addScaledVector(f, Math.min(N.length() * 0.35, 0.02 * v));
      const now = this.vel.length();
      if (now > v) this.vel.multiplyScalar(v / now);
    }
    // buoyancy and weight
    const atm = 1 + Math.max(-this.pos.y, 0) / 10.06,
      lung = sp.breath ? (sp.lung * M * 0.001 * 0.8 * (0.35 + 0.65 * this.air)) / atm : 0,
      lift = RHO * (this.vol + (atm < 9 ? lung : 0)) * this.wet * GRAV,
      down = M * GRAV;
    let net = (lift - down) / (M * added);
    // fins hold the body up once it is moving fast enough
    const hold = clamp((0.5 * RHO * this.flat * 0.5 * v * v) / Math.max(Math.abs(lift - down), 1));
    if (this.wet > 0.97) net *= 1 - hold * 0.94;
    this.sink = this.wet > 0.97 ? net : 0;
    a.multiplyScalar(1 / added);
    a.y += net;
    this.vel.addScaledVector(a, dt);
    if (this.wet > 0.9) {
      const vy = this.vel.y - f.y * this.vel.dot(f),
        term = (0.5 * RHO * this.flat * Math.abs(vy)) / M;
      this.vel.y -= vy * Math.min(term * dt, 0.5);
    }
    this.pos.addScaledVector(this.vel, dt);
    this.speed = this.vel.length();

    // ---- the sea floor, the ice and the limits of the species ----
    const gy = ground(this.pos.x, this.pos.z),
      lie = this.half * (sp.rest ? 0.75 : 1.25) + (sp.walk ? 0.012 : 0),
      // a long body must clear the slope at its nose and tail too
      ends = L > 1.5 ? Math.max(ground(this.pos.x + f.x * L * 0.38, this.pos.z + f.z * L * 0.38) - f.y * L * 0.38, ground(this.pos.x - f.x * L * 0.38, this.pos.z - f.z * L * 0.38) + f.y * L * 0.38) + this.half * 0.55 : -1e9,
      low = Math.max(gy + lie, Math.min(ends, gy + lie + L * 0.4)),
      nose = ground(this.pos.x + f.x * L * 0.45, this.pos.z + f.z * L * 0.45) + this.half * 0.8 - (this.pos.y + f.y * L * 0.4);
    this.rest = 0;
    if (nose > 0 && this.wet > 0.3) this.pitch = Math.min(this.pitch + nose * dt * (4 / Math.max(L, 1.2)), 1.2);
    if (this.pos.y < low) {
      const [sx, sz] = slopeAt(this.pos.x, this.pos.z, Math.max(0.6, L * 0.3));
      N.set(-sx, 1, -sz).normalize();
      this.pos.y = low;
      const into = this.vel.dot(N);
      if (into < 0) this.vel.addScaledVector(N, -into);
      if (sp.rest && o.push < 0.3) {
        this.rest = 1;
        this.vel.multiplyScalar(Math.exp(-3 * dt));
        this.pitch = ease(this.pitch, Math.asin(clamp(-(sx * Math.sin(this.yaw) + sz * Math.cos(this.yaw)) * -0.8, -0.6, 0.6)), 3, dt);
      }
    }
    this.floor = this.pos.y - gy;
    const roof = iceAt(this.pos.x, this.pos.z);
    if (roof > 0.15) {
      const hi = -roof - this.half * 1.15;
      if (this.pos.y > hi) {
        this.pos.y = hi;
        if (this.vel.y > 0) this.vel.y = 0;
        this.pitch = Math.min(this.pitch, 0.05);
      }
    }
    this.roof = roof;
    if (sp.deep && -this.pos.y > sp.deep) {
      this.pos.y = -sp.deep;
      if (this.vel.y < 0) this.vel.y = 0;
      this.pitch = Math.max(this.pitch, 0);
    }
    // out of the water altogether?
    const was = this.dry;
    if (this.wet < 0.12 || -depth > this.half * 0.9 + Math.abs(f.y) * L * 0.08) this.dry += dt;
    else this.dry = 0;
    this.left = !was && this.dry > 0;
    this.back = was > 0.12 && !this.dry ? was : 0;
    if (this.dry) this.height = Math.max(this.height || 0, this.pos.y - surf);
    else if (!this.back) this.height = 0;

    // ---- what it costs ----
    if (sprint) this.kick = Math.max(0, this.kick - dt / lerp(14, 34, smooth(2, 20, L)));
    else this.kick = Math.min(1, this.kick + dt / 75);
    if (sp.breath) {
      const hole = 0.09 * L * (sp.lean ? 0.5 : 1),
        canAir = depth < this.half + Math.max(hole * 0.6, 0.12) + Math.max(f.y, 0) * L * 0.33 && roof < 0.15;
      this.atAir = canAir;
      if (!canAir) this.air = Math.max(0, this.air - (dt / (sp.breath * 60 * 0.9)) * (0.55 + 0.45 * work ** 2 + (sprint ? 5 : 0)));
      this.under = canAir ? 0 : (this.under || 0) + dt;
    }
    this.need = needAir;

    // ---- how it looks ----
    this.phase += this.beat * TAU * dt;
    const show = o.stay && this.speed < 0.15 ? 0.06 : clamp(0.25 + 0.75 * clamp(this.beat / Math.max(cruise * 0.8, 0.01)), 0.1, 1);
    this.amp = ease(this.amp, show * (sprint ? 1.12 : 1), 3, dt);
  }
  // hand the pose to the animal on screen
  show(an, dt = 1 / 60) {
    an.pos.copy(this.pos);
    an.rot.copy(this.rot);
    an.phase = this.phase;
    an.amp = this.amp;
    const v = Math.max(this.speed, 0.2),
      curl = clamp((this.wy * this.L) / v, -1.6, 1.6),
      nod = clamp((this.wp * this.L) / v, -1.4, 1.4),
      give = this.sp.whale ? 0.5 : 1;
    an.bend = ease(an.bend, curl * give * 0.75, 6, dt);
    an.arch = ease(an.arch, nod * (this.sp.whale ? 0.8 : 0.35), 6, dt);
    const fin = an.fins,
      up = clamp(this.wp * 0.9, -0.5, 0.5),
      rl = clamp(this.wy * 0.5, -0.35, 0.35);
    if (this.sp.walk && this.rest === 0 && this.floor < this.half * 2.2 && this.speed < this.sp.cruise * 1.8) {
      // walking: opposite corners step together, like a lizard
      const s = Math.sin(this.phase),
        c = Math.max(Math.cos(this.phase), 0),
        c2 = Math.max(-Math.cos(this.phase), 0);
      fin[0].set(0, 0.75 * s, 0.25 * c - 0.35);
      fin[1].set(0, 0.75 * s, -0.25 * c2 + 0.35);
      fin[2].set(0, -0.65 * s, 0.2 * c2 - 0.3);
      fin[3].set(0, -0.65 * s, -0.2 * c + 0.3);
    } else {
      const flap = this.sp.wing ? 0.2 * Math.sin(U.uTime.value * 0.55) : 0.03 * Math.sin(this.phase * 0.5),
        rest = this.rest ? 0.28 : 0;
      fin[0].set(-up - rl, 0, flap + rest);
      fin[1].set(-up + rl, 0, -flap - rest);
      fin[2].set(-up * 0.5, 0, rest * 0.5);
      fin[3].set(-up * 0.5, 0, -rest * 0.5);
    }
  }
}
