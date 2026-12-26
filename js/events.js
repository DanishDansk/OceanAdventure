// Things that happen while you swim: breaths, splashes, leaps, clicks and calls.
import * as THREE from '../vendor/three.module.min.js';
import { clamp } from './util.js';
import { U, waveAt } from './water.js';
import { ground } from './world.js';
import { G } from './state.js';
import { cam, fx, sound } from './stage.js';
import { dir } from './steer.js';
import { note } from './hud.js';

const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z),
  A = v3();
let blew = 0,
  ping = 9,
  called = 0;
export function breathe(b, sp, mine) {
  const a = mine ? G.an : null,
    y = sp.whale && a?.head?.blow ? a.point(-a.head.blow[0] || 0, a.head.blow[1], a.head.blow[2], v3()) : b.pos.clone().add(A.set(0, b.half, b.L * 0.25).applyQuaternion(b.rot));
  y.y = Math.max(y.y, waveAt(y.x, y.z));
  fx.blow(y, sp, b.vel, Math.sin(b.yaw), Math.cos(b.yaw));
  const d = y.distanceTo(cam.position);
  sound.blow(sp.len, clamp(1.4 - d / 90, 0.05, 1));
}
export function events(dt) {
  const sp = G.me.sp;
  if (sp.breath && G.me.atAir) {
    G.me.air = Math.min(1, G.me.air + dt * 0.11);
    blew -= dt;
    if (blew < 0) {
      blew = 4 + sp.len * 0.3;
      breathe(G.me, sp, true);
    }
  } else blew = Math.min(blew, 0.15);
  if (G.me.left && G.me.speed > 1.5) {
    fx.splash(G.me.pos, G.me.speed * 0.6 * Math.min(1, G.me.L / 3), G.me.L);
    sound.splash(G.me.speed * 0.5);
  }
  if (G.me.back) {
    fx.splash(G.me.pos, 3 + G.me.speed * Math.min(1.4, G.me.L / 3), G.me.L);
    sound.splash(2 + G.me.speed * Math.min(1.5, G.me.L / 4));
    if (G.mode === 'play' && G.me.height > 0.6) note(`${G.me.height.toFixed(1)} m clear of the water`, `Left at ${(Math.sqrt(2 * 9.81 * Math.max(G.me.height, 0)) * 3.6).toFixed(0)} km/h straight up, ${G.me.back.toFixed(1)} s in the air.`, 3);
    G.me.height = 0;
  }
}
export function call() {
  const sp = G.me.sp;
  if (called > 0) return;
  called = sp.click ? 0.9 : 3.5;
  if (sp.click) {
    G.an.point(0, 0, 0.02, A);
    U.uPing.value.set(A.x, A.y, A.z, sp.click === 2 ? 1.1 : 0.8);
    ping = 0;
    let d = Math.min(G.me.floor, 900);
    for (let r = 10; r < 700; r += 10) if (ground(A.x + dir.x * r, A.z + dir.z * r) > A.y + dir.y * r) { d = Math.min(d, r); break; }
    sound.click(sp, d);
    if (sp.click === 1 && Math.random() < 0.4) sound.call(sp, 0.8);
  } else sound.call(sp);
}
// the click's ring of sound spreads out and fades
export function pulse(dt) {
  called -= dt;
  if (ping < 5) {
    ping += dt;
    U.uPingR.value = ping * 150;
    if (ping >= 4.8) U.uPing.value.w = 0;
    else U.uPing.value.w *= Math.exp(-dt * 0.35);
  }
}
