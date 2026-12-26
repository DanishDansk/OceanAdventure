// Puddle at Sea. This file runs the clock: every frame, and carrying a swim across when the page is updated.
import * as THREE from '../../vendor/three.module.min.js';
import { clamp, lerp } from './util.js';
import { ground } from './world.js';
import { U, waveAt } from './water.js';
import { $, G, body, sound } from './state.js';
import { cam, chase, crew, input, me } from './stage.js';
import { showPlace } from './places.js';

// ---- the title picture: half in the water, half out ----
export const T = { x: 0.9, z: 34.5 };
export function pose() {
  const tall = cam.aspect < 1,
    wide = clamp((cam.aspect - 1) / 0.8);
  me.pos.set(T.x, -0.2, T.z);
  me.yaw = 0.12;
  me.frame = me.yaw;
  me.pitch = 0;
  chase.from ??= new THREE.Vector3();
  chase.fromLook ??= new THREE.Vector3();
  const cx = T.x - (tall ? 0 : lerp(0.95, 1.42, wide)),
    dist = tall ? 5.7 : 4.5,
    w = waveAt(cx, T.z + dist);
  chase.from.set(cx, w * 0.78 + (tall ? 0.02 : 0.015), T.z + dist);
  chase.fromLook.set(cx, chase.from.y + (tall ? 0.1 : 0.02), T.z);
  chase.fromFov = tall ? 50 : 41;
  chase.fromNear = 1.05;
}
export function front(dt) {
  // Puddle treading water in front of the camera
  pose();
  const w = waveAt(me.pos.x, me.pos.z),
    t = G.clock;
  me.pos.y = w - (cam.aspect < 1 ? 0.03 : 0.13) + Math.sin(t * 1.7) * 0.025;
  me.yaw = 0.1 + Math.sin(t * 0.35) * 0.2;
  me.pitch = 0.13 + Math.sin(t * 0.9) * 0.04;
  me.roll = Math.sin(t * 1.1) * 0.06;
  me.speed = 1.6;
  me.mode = 'water';
  me.idle = 9;
  cam.position.copy(chase.from);
  cam.fov = chase.fromFov;
  cam.near = chase.fromNear;
  cam.up.set(0, 1, 0);
  cam.lookAt(chase.fromLook);
  cam.rotateZ(Math.sin(t * 0.5) * 0.012);
  cam.updateProjectionMatrix();
}
export function wetTitle() {
  // the water's edge crosses the lettering
  const mark = $('mark'),
    r = mark.getBoundingClientRect();
  if (!r.width) return;
  const e = cam.matrixWorld.elements,
    k = Math.tan((cam.fov * Math.PI) / 360),
    gx = U.uWave.value.y,
    gz = U.uWave.value.z,
    d = (cam.position.y - U.uWave.value.x) / cam.near;
  const s = i => e[i + 1] - gx * e[i] - gz * e[i + 2],
    a = s(0) * k * cam.aspect,
    b = s(4) * k,
    c = -s(8) + d,
    pts = [],
    n = 18;
  for (let i = 0; i <= n; i++) {
    const px = r.left + (r.width * i) / n,
      ndc = (px / innerWidth) * 2 - 1,
      y = -(c + a * ndc) / b,
      py = (1 - (y + 1) / 2) * innerHeight + Math.sin(px * 0.021 + G.clock * 2.1) * 3 + Math.sin(px * 0.047 - G.clock * 1.6) * 1.6;
    pts.push([(i / n) * 100, py - r.top]);
  }
  const line = pts.map(p => `${p[0].toFixed(1)}% ${p[1].toFixed(1)}px`).join(','),
    dry = mark.firstElementChild,
    wet = mark.lastElementChild;
  dry.style.clipPath = `polygon(-10% -60%,110% -60%,${pts
    .slice()
    .reverse()
    .map(p => `${p[0].toFixed(1)}% ${p[1].toFixed(1)}px`)
    .join(',')})`;
  wet.style.clipPath = `polygon(${line},110% 200%,-10% 200%)`;
  wet.style.transform = `translateX(${(5 + Math.sin(G.clock * 1.3) * 4).toFixed(1)}px) skewX(${(-3 + Math.sin(G.clock * 1.1) * 1.6).toFixed(2)}deg)`;
}

// ---- starting, and coming back after the page has been updated ----
export function begin() {
  if (G.mode !== 'title') return;
  sound.start();
  sound.click();
  G.mode = 'play';
  body.classList.remove('title');
  $('sea').focus({ preventScroll: true });
  chase.intro = 1;
  chase.yaw = me.yaw;
  chase.pitch = 0;
  chase.at.set(me.pos.x, 0.8, me.pos.z - 5);
  me.vel.set(0, 0, 0);
  me.idle = 0;
  me.heights.fill(me.pos.y);
  input.on = true;
  G.launch = 1.1;
  setTimeout(() => showPlace('home', true), 1500);
}
export function resume(k) {
  begin();
  G.launch = 0;
  chase.intro = 0;
  const n = v => (Number.isFinite(v) ? v : 0);
  me.pos.set(n(k.x), Math.max(n(k.y), ground(n(k.x), n(k.z)) + 1), n(k.z));
  me.yaw = me.frame = chase.yaw = n(k.yaw);
  G.hour = n(k.hour);
  for (const f of crew()) f.pos.copy(me.pos);
}
