// Steering: what your hands ask for, turned into where the animal should head and how hard it should swim.
import * as THREE from '../vendor/three.module.min.js';
import { TAU, clamp, turn } from './util.js';
import { ground, seaName } from './world.js';
import { iceAt } from './scenery.js';
import { G, STEP } from './state.js';
import { input } from './stage.js';

const A = new THREE.Vector3();
export const dir = new THREE.Vector3(0, 0, 1); // where the animal is asked to head
let auto = 0;
function hole() {
  const me = G.me;
  // nearest open water in the ice
  for (let r = 0; r < 260; r += 6)
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * TAU + r,
        x = me.pos.x + Math.cos(a) * r,
        z = me.pos.z + Math.sin(a) * r;
      if (iceAt(x, z) === 0) return [x, z];
    }
  return null;
}
let vent = null;
export function steer() {
  const me = G.me;
  const o = { dir, push: 0, sprint: false, stay: false, brake: false },
    sp = me.sp;
  if (G.mode === 'menu') {
    auto += STEP;
    const g = ground(me.pos.x + Math.sin(me.yaw) * sp.len * 3, me.pos.z + Math.cos(me.yaw) * sp.len * 3),
      want = sp.rest ? g + me.half * 1.6 + (sp.walk ? 0 : 0.5) : clamp(-sp.at, g + sp.len * 0.55 + 0.8, -me.half - sp.len * 0.12 - 0.4),
      block = g > me.pos.y - sp.len * 0.1 ? 1.2 : 0;
    const a = me.yaw + 0.16 * Math.sin(auto * 0.21) + block;
    dir.set(Math.sin(a), clamp((want - me.pos.y) / (sp.len * 3 + 3), -0.3, 0.3), Math.cos(a)).normalize();
    o.push = 0.9;
    if (sp.breath) me.air = 1;
    return o;
  }
  const i = input,
    going = i.swim > 0 || i.puff;
  if (going) G.swam = true;
  const low = sp.breath && me.air < 0.07;
  // swimming, it heads where you look; left alone, it carries on level the way it was going
  let pit = going ? G.look.pitch : 0,
    yaw = going ? G.look.yaw : me.yaw;
  if (!going) o.stay = !!(sp.rest || sp.breath);
  o.push = i.swim > 0 ? 1 : 0;
  o.throttle = Math.max(i.swim, 0);
  o.brisk = i.swim > 0 && !sp.walk;
  if (sp.walk && me.floor < me.half * 2.5 && G.look.pitch < 0.25) o.brisk = false;
  o.brake = i.swim < 0;
  if (o.brake && sp.back) {
    o.stay = false;
    me.vel.addScaledVector(A.set(0, 0, 1).applyQuaternion(me.rot), -STEP * 1.2 * (me.speed < 1 ? 1 : 0));
  }
  o.sprint = i.puff;
  if (low) {
    // too little air left to argue: it heads for the surface by itself
    if (seaName() === 'ice' && me.roof > 0.1) {
      vent ??= hole();
      if (vent) yaw = Math.atan2(vent[0] - me.pos.x, vent[1] - me.pos.z);
    }
    const near = vent ? Math.hypot(vent[0] - me.pos.x, vent[1] - me.pos.z) : 0;
    pit = near > 18 ? clamp((-10 - me.pos.y) * 0.1, -0.4, 0.8) : 1.1;
    o.push = 1.4;
    o.throttle = 1;
    o.brisk = true;
    o.stay = false;
  } else vent = null;
  if (sp.breath && me.atAir && me.air < 0.9 && !i.swim) pit = 0.12;
  dir.set(Math.sin(yaw) * Math.cos(pit), Math.sin(pit), Math.cos(yaw) * Math.cos(pit));
  return o;
}

// Looking around: a drag of the mouse or a finger turns your view at once, the stick and the keys turn it steadily.
// It runs once a frame, on real time, so fast-forward does not spin you round.
export function gaze(dt) {
  const me = G.me,
    L = G.look,
    [lx, ly] = input.take();
  if (G.snap) {
    L.yaw = me.yaw;
    L.pitch = clamp(me.pitch, -1.2, 1.2);
  }
  L.yaw = turn(L.yaw - lx * G.feel - input.turn * 1.45 * dt);
  L.pitch = clamp(L.pitch + ly * G.feel + input.climb * 1.0 * dt, -1.35, 1.35);
  // out of air it swims itself to the surface, and in the air it follows its own arc: the view goes with it
  if ((me.sp.breath && me.air < 0.07) || me.dry > 0.05) {
    const k = 1 - Math.exp(-dt * 2.5);
    L.yaw = turn(L.yaw + turn(me.yaw - L.yaw) * k);
    L.pitch += (clamp(me.pitch, -1.2, 1.2) - L.pitch) * k;
  }
}
