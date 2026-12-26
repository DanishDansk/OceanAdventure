// The trench is deeper than any animal here can go, so you ride down with the research submersible.
// It waits on the slope about 900 m down. The trip is speeded up: a real one takes about four hours each way.
import * as THREE from '../vendor/three.module.min.js';
import { TAU, lerp, smooth } from './util.js';
import { RIDE, ground, seaName } from './world.js';
import { craft } from './craft.js';
import { KNOWN } from './traffic.js';
import { PLACES } from './encounters.js';
import { $, G, keep, met } from './state.js';
import { dark, scene, sound } from './stage.js';
import { note, setFast } from './hud.js';

const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z),
  FROM = v3(...RIDE.from).add(v3(0, 5, 0)),
  SECS = 80,
  // what you are told on the way down, by depth in metres
  SAID = [
    [1000, 'The midnight zone', 'Below 1,000 m no sunlight is left at all. Most of the sea is like this.'],
    [3700, '3,700 m', 'The deepest a cookiecutter shark has been tracked. No animal you can be in this game has been recorded any deeper.'],
    [6000, 'The hadal zone', 'Below 6,000 m there are only the trenches. They are named after Hades, the underworld.'],
  ];
let sub = null,
  fish = [],
  u = 0, // how far along the trip: 0 at the slope, 1 on the bottom
  said = 0,
  busy = false;

function build() {
  sub = craft('submersible');
  sub.position.copy(FROM);
  sub.rotation.set(0, RIDE.yaw, 0, 'YXZ');
  scene.add(sub);
  for (let i = 0; i < 7; i++) {
    const m = craft('snailfish'),
      a = (i / 7) * TAU + 0.4,
      r = 2.6 + (i % 3) * 1.1;
    m.position.set(RIDE.to[0] + Math.sin(a) * r, RIDE.to[1] + 0.5 + (i % 4) * 0.45, RIDE.to[2] + Math.cos(a) * r);
    m.userData = { ...m.userData, a, r, t: i * 1.7 };
    scene.add(m);
    fish.push(m);
  }
}
const where = (k, out) => {
  // down the slope and out over the trench, keeping clear of the ground until the landing
  const e = smooth(0, 1, k),
    x = lerp(RIDE.from[0], RIDE.to[0], e),
    z = lerp(RIDE.from[2], RIDE.to[2], e);
  return out.set(x, ground(x, z) + 4 + 70 * Math.sin(Math.PI * e) ** 0.7, z);
};
// called once a frame while you play
export function ride(dt) {
  const here = seaName() === RIDE.sea && !G.past,
    me = G.me,
    d = here ? me.pos.distanceTo(sub ? sub.position : FROM) : 1e9;
  if (here && d < 260 && !sub) build();
  if (sub) sub.visible = here && (d < 260 || G.ride);
  for (const m of fish) {
    m.visible = here && G.ride && u > 0.9;
    if (!m.visible) continue;
    const q = m.userData;
    q.t += dt;
    q.a += dt * 0.035;
    m.position.x = RIDE.to[0] + Math.sin(q.a) * q.r;
    m.position.z = RIDE.to[2] + Math.cos(q.a) * q.r;
    m.position.y = ground(m.position.x, m.position.z) + 0.5 + 0.3 * Math.sin(q.t * 0.3) + (q.r - 2.6) * 0.5;
    m.rotation.set(0, q.a + Math.PI / 2, 0, 'YXZ');
    m.material.uniforms.uAnim.value = q.t * 0.8;
  }
  const b = $('rideb');
  b.hidden = !(G.mode === 'play' && here && (G.ride || d < 14 + me.L)) || busy;
  b.textContent = G.ride ? 'Back to your animal' : 'Ride the submersible down';
  if (!G.ride || !sub) return;
  // the trip itself
  const was = u;
  u = Math.min(1, u + (dt * (G.fast ? 3 : 1)) / SECS);
  where(u, sub.position);
  sub.rotation.set(-0.5 * Math.sin(Math.PI * smooth(0, 1, u)), RIDE.yaw, 0, 'YXZ');
  sub.material.uniforms.uSpin.value += dt * (u < 1 ? 9 : 0);
  me.pos.copy(sub.position);
  me.true?.copy(me.pos);
  const depth = -sub.position.y;
  if (said < SAID.length && depth > SAID[said][0]) note(SAID[said][1], SAID[said++][2], 9);
  if (u === 1 && was < 1) {
    sound.found();
    note(`The bottom of the trench, ${(Math.round(depth / 10) * 10).toLocaleString('en')} m`, PLACES.trench[1], 14);
    for (const id of ['!trench', '+snailfish']) met.add(id);
    keep();
    setTimeout(() => G.ride && note(...KNOWN.snailfish, 12), 15000);
  }
}
export async function board() {
  if (busy || G.mode !== 'play') return;
  busy = true;
  setFast(false);
  if (G.ride) {
    // back up: this part is skipped
    await dark(true);
    G.ride = false;
    G.an.group.visible = true;
    const a = RIDE.yaw + Math.PI;
    G.me.place(FROM.x + Math.sin(a) * (8 + G.me.L), FROM.y + 2, FROM.z + Math.cos(a) * (8 + G.me.L), a);
    if (G.me.sp.breath) G.me.air = 1;
    sub.position.copy(FROM);
    sub.rotation.set(0, RIDE.yaw, 0, 'YXZ');
  } else {
    if (!sub) build();
    await dark(true);
    G.ride = true;
    u = said = 0;
    G.an.group.visible = false;
    G.look.yaw = RIDE.yaw;
    G.look.pitch = -0.25;
    note('Going down', 'The trip is speeded up. A real dive to the bottom of a trench takes about four hours each way.', 9);
  }
  G.snap = true;
  await dark(false);
  busy = false;
}
// leaving the game or the sea ends the trip
export function unboard() {
  if (G.ride) {
    G.ride = false;
    if (G.an) G.an.group.visible = true;
  }
}
