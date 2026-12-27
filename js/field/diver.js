// You, under water: how a diver moves, breathes down a tank and takes up nitrogen.
import * as THREE from '../../vendor/three.module.min.js';
import { clamp, ease, smooth } from '../util.js';
import { waveAt } from '../water.js';
import { ground } from '../world.js';
import { PER_M, SURFACE, Tissues, pressure } from './deco.js';

export const FULL = 200, // bar in a full tank
  RESERVE = 50, // bar to be back on the boat with
  UP = 9, // metres a minute: the fastest safe way up
  STOP = [3, 6.5, 3]; // the safety stop: between these depths, for this many minutes
const E = new THREE.Euler(0, 0, 0, 'YXZ'),
  V = new THREE.Vector3();

export class Diver {
  constructor() {
    this.pos = new THREE.Vector3();
    this.vel = new THREE.Vector3();
    this.rot = new THREE.Quaternion();
    this.L = 1.5; // just under the size that makes turtles and rays shy off by themselves: the field rules decide that here
    this.half = 0.3;
    // the other parts of the sea treat the diver as one more animal, and read these
    this.sp = { id: 'diver', name: 'Diver', len: 1.8, deep: 60, burst: 1.05, cruise: 0.5 };
    this.tis = new Tissues();
    this.tank = 12; // litres of water the tank would hold
    this.begin(0, 0, 0);
  }
  begin(x, z, yaw, o2 = 0.21, tis = null) {
    this.pos.set(x, waveAt(x, z) + 0.1, z);
    this.vel.set(0, 0, 0);
    Object.assign(this, { yaw, pitch: 0, speed: 0, floor: 10, phase: 0, amp: 0, kick: 1, rate: 0, o2, litres: this.tank * FULL, time: 0, wet: false, max: 0, sum: 0, ndl: 999, ceil: 0, fast: 0, missed: 0, over: 0, ox: 0, narc: 0, stopLeft: STOP[2], stopDone: false, sprinting: false, used: 0, lungs: 0, out: false, end: '', low: 999 });
    this.tis = new Tissues();
    if (tis) this.tis.p = tis.slice();
  }
  get depth() {
    return Math.max(-this.pos.y, 0);
  }
  get bar() {
    return Math.max(this.litres / this.tank, 0);
  }
  get up() {
    return this.pos.y > waveAt(this.pos.x, this.pos.z) - 0.6;
  }
  // order: where you look, how hard you fin (-1 to 1), a sprint, and whether a tool is in your hands
  step(o, dt) {
    const top = waveAt(this.pos.x, this.pos.z);
    this.sprinting = !!o.sprint && o.swim > 0 && this.kick > 0.05;
    this.kick = clamp(this.kick + (this.sprinting ? -dt / 14 : dt / 40));
    const v = o.swim > 0 ? (this.sprinting ? 1.05 : o.slow ? 0.28 : 0.5) * o.swim : o.swim * 0.18;
    V.copy(o.dir).multiplyScalar(v);
    // A trained diver comes up no faster than nine metres a minute. Only a sprint for the surface breaks that.
    if (!this.sprinting && this.pos.y < top - 1.2) V.y = clamp(V.y, -0.33, (UP / 60) * 0.97);
    this.vel.lerp(V, 1 - Math.exp(-dt * (o.swim ? 1.9 : 0.75)));
    this.pos.addScaledVector(this.vel, dt);
    // at the top the jacket holds your head out of the water
    if (this.pos.y > top - 0.5 && o.dir.y > -0.25) this.pos.y = ease(this.pos.y, top + 0.1, 2.5, dt);
    if (this.pos.y > top + 0.16) {
      this.pos.y = top + 0.16;
      this.vel.y = Math.min(this.vel.y, 0);
    }
    const g = ground(this.pos.x, this.pos.z) + 0.5;
    if (this.pos.y < g) {
      this.pos.y = g;
      this.vel.y = Math.max(this.vel.y, 0);
    }
    this.floor = this.pos.y - g + 0.5;
    this.speed = this.vel.length();
    this.yaw = Math.atan2(o.dir.x, o.dir.z);
    this.pitch = Math.asin(clamp(o.dir.y, -1, 1));
    this.rot.setFromEuler(E.set(-this.pitch, this.yaw, 0));
    this.rate = ease(this.rate, this.vel.y * 60, 2.5, dt);
    this.amp = ease(this.amp, clamp(this.speed * 1.6), 3, dt);
    this.phase += dt * (1.6 + this.speed * 4.5);
    // one breath: in, then out in a rush of bubbles
    this.lungs += dt * (this.sprinting ? 0.5 : this.speed > 0.15 ? 0.3 : 0.2);
    this.out = false;
    if (this.lungs > 1) {
      this.lungs = 0;
      this.out = this.pos.y < top - 0.5;
    }
  }
  // mins of the dive computer's clock have gone by
  breathe(mins, temp, cert) {
    const d = this.depth,
      P = pressure(d),
      under = d > 0.5;
    if (under) {
      // litres a minute at the surface, times the pressure: at 20 m every breath takes three times the gas
      const work = (this.sprinting ? 50 : this.speed > 0.15 ? 20 : 13) * (temp < 16 ? 1.15 : 1),
        took = Math.min(work * P * mins, this.litres);
      this.litres -= took;
      this.used += took;
      this.rateNow = work * P;
      this.wet = true;
      this.time += mins;
      this.sum += d * mins;
      this.max = Math.max(this.max, d);
      if (d > cert + 1.5) this.over += mins;
    }
    this.tis.soak(d, mins, under ? this.o2 : 0.21);
    this.ceil = this.tis.ceiling();
    this.ndl = this.tis.noStop(d, this.o2);
    if (this.ceil > 0 && d < this.ceil - 0.6 && this.wet) this.missed += mins;
    if (under && d > 1.5 && this.rate > 12) this.fast += mins;
    // the safety stop: three minutes in the shallows on the way up from anything deeper than ten metres
    this.needStop = this.max > 10 && !this.stopDone;
    if (this.needStop && d >= STOP[0] && d <= STOP[1] && this.time > 1) {
      this.stopLeft -= mins;
      if (this.stopLeft <= 0) this.stopDone = true;
    }
    const po2 = P * this.o2;
    this.po2 = po2;
    if (po2 > 1.6) this.ox += mins;
    // nitrogen dulls the mind below about thirty metres, as a drink would
    this.narc = smooth(30, 48, (P * ((1 - this.o2) / 0.79) - SURFACE) / PER_M);
    this.low = this.bar;
    if (!this.end) {
      if (this.litres <= 0) this.end = 'air';
      else if (this.ox > 0.5) this.end = 'ox';
    }
  }
  // minutes of gas left at this depth and this rate of work
  get gasTime() {
    return this.rateNow ? Math.max(this.litres - RESERVE * this.tank, 0) / this.rateNow : 99;
  }
}
// how a dive went, in the words of the dive log
export function grade(d, cert) {
  const bad = [];
  if (d.end === 'air') bad.push('Ran out of gas');
  if (d.end === 'ox') bad.push('Breathed the gas too deep');
  if (d.missed > 0.15) bad.push('Came up past a decompression stop');
  if (d.fast > 0.12) bad.push('Came up too fast');
  if (d.max > 10 && !d.stopDone && d.end !== 'air') bad.push('Skipped the safety stop');
  if (d.over > 0.3) bad.push(`Went below ${cert} m`);
  if (d.bar < RESERVE - 2 && d.end !== 'air') bad.push(`Back with less than ${RESERVE} bar`);
  return bad;
}
