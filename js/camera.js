// The camera: beside the animal in the main menu, behind it while you swim.
import * as THREE from '../vendor/three.module.min.js';
import { clamp, ease, lerp, turn } from './util.js';
import { waveAt } from './water.js';
import { ground } from './world.js';
import { iceAt } from './scenery.js';
import { G, unlocked } from './state.js';
import { cam } from './stage.js';

const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z),
  at = v3(),
  eye = v3(),
  A = v3(),
  B = v3();
let lift = 0,
  out = 0,
  orbit = 0,
  heading = 0,
  tilt = 0;
export const look = v3(); // the point the camera is looking at
const lens = v3(),
  gazeAt = v3();
// turn the camera to face the way the animal is heading, at once
export const face = yaw => (heading = yaw);
export function aim(dt) {
  const me = G.me;
  const L = G.ride ? 8 : me.L,
    menu = G.mode === 'menu',
    narrow = innerWidth < innerHeight ? 1.35 : 1;
  at.copy(me.pos);
  if (menu) {
    // beside the animal, a little ahead of it, drifting slowly round
    orbit += dt * 0.05;
    const wide = innerWidth > innerHeight,
      a = me.yaw + 1.02 + Math.sin(orbit) * 0.42,
      d = (L * (wide ? 0.98 : 1.1) + 0.35) * narrow * (unlocked(me.sp) ? 1 : 1.25);
    eye.set(me.pos.x + Math.sin(a) * d, me.pos.y + L * (0.05 + 0.1 * Math.sin(orbit * 0.7)), me.pos.z + Math.cos(a) * d);
    A.subVectors(me.pos, eye).normalize();
    B.set(A.z, 0, -A.x).normalize();
    at.addScaledVector(B, wide ? L * 0.26 : 0).y += wide ? -L * 0.03 : -L * 0.36 * narrow;
  } else {
    // the camera looks where you look, and the animal comes round to it as fast as its body allows
    heading = G.snap ? G.look.yaw : heading + turn(G.look.yaw - heading) * (1 - Math.exp(-dt * 16));
    tilt = G.snap ? G.look.pitch : ease(tilt, G.look.pitch, 16, dt);
    const [turned, dist, up] = [[0.36, 1.02, 0.2], [1.45, 1.0, 0.05], [2.75, 0.95, 0.02], [0, 1.7, 0.7]][G.view],
      d = (L * dist + 0.8) * narrow * (1 + clamp(me.speed / me.sp.burst - 0.3) * 0.22),
      a = heading + Math.PI - turned,
      p = tilt * (G.view === 0 || G.view === 3 ? 0.9 : 0.6);
    eye.set(me.pos.x + Math.sin(a) * d * Math.cos(p), me.pos.y + L * up + 0.25 - Math.sin(p) * d, me.pos.z + Math.cos(a) * d * Math.cos(p));
    at.addScaledVector(A.set(Math.sin(heading), Math.sin(tilt), Math.cos(heading)), G.view === 0 ? L * 0.35 : 0);
  }
  const g = ground(eye.x, eye.z) + Math.min(0.12 + L * 0.13, 1.15);
  if (eye.y < g) eye.y = g;
  const roof = iceAt(eye.x, eye.z);
  if (roof > 0.1 && eye.y > -roof - 0.7 && !me.dry) eye.y = Math.min(eye.y, -roof - 0.7);
  // stay on the animal's own side of the surface
  const top = waveAt(eye.x, eye.z);
  if (me.wet > 0.98 && -me.pos.y > me.half + 0.25) eye.y = Math.min(eye.y, top - 0.35);
  // no hill between the camera and the animal
  let rise = 0;
  for (let i = 1; i < 7; i++) {
    const t = i / 7,
      need = ground(lerp(eye.x, me.pos.x, t), lerp(eye.z, me.pos.z, t)) + Math.min(0.4, L * 0.12) * (1 - t) - (me.half + 0.05) * t - lerp(eye.y, me.pos.y, t);
    if (need > 0) rise = Math.max(rise, need / (1 - t));
  }
  lift = G.snap ? Math.min(rise, L * 1.3 + 0.7) : ease(lift, Math.min(rise, L * 1.3 + 0.7), rise > lift ? 6 : 1.2, dt);
  eye.y += lift;
  // follow a leap up into the air
  if (me.dry > 0.05) out = 0.7;
  else out -= dt;
  if (out > 0 && !menu) eye.y = Math.max(eye.y, top + 0.8 + L * 0.16);
  const k = G.snap ? 1 : 1 - Math.exp(-dt * (menu ? 3 : 10));
  // ease the camera's place relative to the animal, not in the open sea, so it never lags or shakes with speed
  if (G.snap) lens.subVectors(eye, me.pos);
  else lens.lerp(A.subVectors(eye, me.pos), k);
  cam.position.addVectors(me.pos, lens);
  const f = ground(cam.position.x, cam.position.z) + Math.min(0.1 + L * 0.08, 0.35);
  if (cam.position.y < f) cam.position.y = f;
  if (G.snap) gazeAt.subVectors(at, me.pos);
  else gazeAt.lerp(A.subVectors(at, me.pos), 1 - Math.exp(-dt * (menu ? 5 : 10)));
  look.addVectors(me.pos, gazeAt);
  cam.up.set(0, 1, 0);
  cam.lookAt(look);
  cam.near = clamp(L * 0.03, 0.05, 0.5);
  cam.updateProjectionMatrix();
  cam.updateMatrixWorld();
  G.snap = false;
}
