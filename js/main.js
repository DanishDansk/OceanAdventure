// Ties it together: the main menu, the camera, your animal, and what you find.
import * as THREE from '../vendor/three.module.min.js';
import { TAU, clamp, ease, lerp, smooth, turn } from './util.js';
import { U, Water, waveAt } from './water.js';
import { FOSSILS, SEAS, ground, seaName, setSea, spot, theSea } from './world.js';
import { Terrain } from './terrain.js';
import { Ice, Scenery, iceAt } from './scenery.js';
import { Animal, load } from './animal.js';
import { BY, KINDS, SPECIES } from './species.js';
import { Body, RHO } from './swim.js';
import { Life } from './life.js';
import { Fx } from './fx.js';
import { KNOWN, Traffic } from './traffic.js';
import { Input } from './input.js';
import { Sound } from './sound.js';

const $ = id => document.getElementById(id),
  body = document.body,
  v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z),
  STEP = 1 / 60,
  phone = matchMedia('(pointer: coarse)').matches && Math.min(innerWidth, innerHeight) < 820;

// ---- what is remembered between visits, on this device ----
const saved = (() => {
  try {
    return JSON.parse(localStorage.getItem('deep-time') || '{}');
  } catch {
    return {};
  }
})();
const open = new Set(saved.open || []),
  met = new Set(saved.met || []);
let pick = BY[saved.pick] && unlocked(BY[saved.pick]) ? saved.pick : 'greatwhite';
const keep = () => {
  try {
    localStorage.setItem('deep-time', JSON.stringify({ open: [...open], met: [...met], pick, mute: !sound.on }));
  } catch {
    /* private window: nothing is kept */
  }
};
function unlocked(sp) {
  return sp.kind !== 'extinct' || open.has(sp.id);
}

// ---- the scene ----
const canvas = $('sea'),
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
renderer.autoClear = false;
const scene = new THREE.Scene(),
  cam = new THREE.PerspectiveCamera(55, 1, 0.12, 4000),
  water = new Water(renderer, scene, phone),
  terrain = new Terrain(scene),
  scenery = new Scenery(scene, phone),
  ice = new Ice(scene),
  life = new Life(scene, phone),
  fx = new Fx(scene, phone),
  traffic = new Traffic(scene, fx, phone),
  sound = new Sound(),
  input = new Input(canvas, $('stick'), $('dash'));
sound.on = !saved.mute;
const DPR = devicePixelRatio || 1;
let scale = Math.min(DPR, 2),
  best = scale,
  lite = 0; // 0 is everything on; 1 and 2 leave out effects before the picture is allowed to get softer
function resize() {
  const w = innerWidth,
    h = innerHeight;
  renderer.setPixelRatio(scale);
  renderer.setSize(w, h, false);
  cam.aspect = w / h;
  cam.fov = w < h ? 68 : 55;
  cam.updateProjectionMatrix();
  U.uPix.value = (h * scale) / (2 * Math.tan((cam.fov * Math.PI) / 360));
}
addEventListener('resize', resize);
resize();

let me = null, // the body you steer
  an = null, // how it looks
  mode = 'menu',
  view = 0,
  fast = false,
  playing = null, // the animal of the swim you can go back to
  token = 0,
  past = null, // where you came from, while you are in an ancient sea
  shade = 0,
  time = 0;

// ---- moving between seas ----
function goTo(sea) {
  if (seaName() === sea && terrain.ready) return;
  setSea(sea);
  water.use(sea);
  terrain.use();
  terrain.ready = true;
  scenery.use(theSea());
  life.use();
  traffic.use();
}
const dark = on => {
  $('dark').classList.toggle('on', on);
  return new Promise(r => setTimeout(r, on ? 380 : 0));
};
async function become(id, fresh = true) {
  const mine = ++token,
    sp = BY[id],
    first = !me,
    model = await load(id, true).catch(() => null);
  if (mine !== token) return;
  if (!model) return note('Could not load that animal', 'Check your connection, then choose it again.');
  if (!first) await dark(true);
  if (mine !== token) return;
  goTo(sp.sea);
  if (an) an.free();
  an = new Animal(sp);
  await an.ready(true);
  scene.add(an.group);
  me = new Body(sp, model.head);
  an.glow = sp.glow ? v3(0.02, 0.09, 0.07) : null;
  start(sp);
  if (fresh) {
    life.use();
    traffic.use();
  }
  trace.length = 0;
  past = null;
  playing = null;
  swam = false;
  snap = true;
  prime();
  body.classList.remove('loading');
  dark(false);
  card();
  if (first && parent !== window) parent.postMessage('ready', '*');
}
function start(sp) {
  let [x, z] = spot(sp.sea, sp.floor, (Math.random() - 0.5) * 0.1);
  if (sp.sea === 'ice' && sp.breath) {
    // start beside open water
    for (let r = 0; r < 160; r += 4) {
      const a = r * 0.7;
      if (iceAt(x + Math.cos(a) * r, z + Math.sin(a) * r) === 0) {
        x += Math.cos(a) * r;
        z += Math.sin(a) * r;
        break;
      }
    }
  }
  const g = ground(x, z),
    y = sp.rest ? g + me.half * 0.9 + 0.05 : clamp(-sp.at, g + sp.len * 0.3 + 0.3, -me.half - 0.1),
    s = Math.atan2(ground(x + 4, z) - g, 4),
    q = Math.atan2(ground(x, z + 4) - g, 4);
  // set off along the slope rather than into it
  me.place(x, y, z, Math.atan2(-q, s) + Math.PI / 2 || 0.6);
}
function prime() {
  aim(1);
  for (let i = 0; i < 40; i++) if (!terrain.update(me.pos, 6)) break;
}

// ---- the camera ----
const at = v3(),
  eye = v3(),
  A = v3(),
  B = v3();
let snap = true,
  lift = 0,
  out = 0,
  orbit = 0,
  heading = 0,
  tilt = 0;
function aim(dt) {
  const L = me.L,
    menu = mode === 'menu',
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
    heading = snap ? me.yaw : heading + turn(me.yaw - heading) * (1 - Math.exp(-dt * (1.6 + 2.6 / (1 + L * 0.2))));
    tilt = snap ? me.pitch : ease(tilt, me.pitch, 1.7, dt);
    const [turned, dist, up] = [[0.36, 1.02, 0.2], [1.45, 1.0, 0.05], [2.75, 0.95, 0.02], [0, 1.7, 0.7]][view],
      d = (L * dist + 0.8) * narrow * (1 + clamp(me.speed / me.sp.burst - 0.3) * 0.22),
      a = heading + Math.PI - turned,
      p = view === 0 || view === 3 ? tilt * 0.75 : 0;
    eye.set(me.pos.x + Math.sin(a) * d * Math.cos(p), me.pos.y + L * up + 0.25 - Math.sin(p) * d, me.pos.z + Math.cos(a) * d * Math.cos(p));
    at.addScaledVector(A.set(Math.sin(heading), Math.sin(tilt), Math.cos(heading)), view === 0 ? L * 0.35 : 0);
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
  lift = snap ? Math.min(rise, L * 1.3 + 0.7) : ease(lift, Math.min(rise, L * 1.3 + 0.7), rise > lift ? 6 : 1.2, dt);
  eye.y += lift;
  // follow a leap up into the air
  if (me.dry > 0.05) out = 0.7;
  else out -= dt;
  if (out > 0 && !menu) eye.y = Math.max(eye.y, top + 0.8 + L * 0.16);
  const k = snap ? 1 : 1 - Math.exp(-dt * (menu ? 3 : out > 0 ? 9 : 5));
  // ease the camera's place relative to the animal, not in the open sea, so it never lags or shakes with speed
  if (snap) lens.subVectors(eye, me.pos);
  else lens.lerp(A.subVectors(eye, me.pos), k);
  cam.position.addVectors(me.pos, lens);
  const f = ground(cam.position.x, cam.position.z) + Math.min(0.1 + L * 0.08, 0.35);
  if (cam.position.y < f) cam.position.y = f;
  if (snap) gazeAt.subVectors(at, me.pos);
  else gazeAt.lerp(A.subVectors(at, me.pos), 1 - Math.exp(-dt * 5));
  look.addVectors(me.pos, gazeAt);
  cam.up.set(0, 1, 0);
  cam.lookAt(look);
  cam.near = clamp(L * 0.03, 0.05, 0.5);
  cam.updateProjectionMatrix();
  cam.updateMatrixWorld();
  snap = false;
}
const look = v3(),
  lens = v3(),
  gazeAt = v3();

// ---- steering ----
const dir = v3(0, 0, 1);
let auto = 0,
  swam = false;
function hole() {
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
function steer() {
  const o = { dir, push: 0, sprint: false, stay: false, brake: false },
    sp = me.sp;
  if (mode === 'menu') {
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
  const i = input;
  if (i.swim || i.puff) swam = true;
  const low = sp.breath && me.air < 0.07;
  let pit = i.y * 1.3,
    yaw = me.yaw - i.x * 1.5;
  if (!i.swim && !i.puff) {
    o.stay = !!(sp.rest || sp.breath);
    pit = o.stay ? 0 : 0;
  }
  o.push = i.swim > 0 ? 1 : 0;
  o.throttle = Math.max(i.swim, 0);
  o.brisk = i.swim > 0 && !sp.walk;
  if (sp.walk && me.floor < me.half * 2.5 && i.y < 0.2) o.brisk = false;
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
  o.turn = low ? undefined : Math.abs(i.x) > 0.004 ? -i.x : 0;
  return o;
}

// ---- things that happen ----
let blew = 0,
  ping = 9,
  called = 0;
function breathe(b, sp, mine) {
  const a = mine ? an : null,
    y = sp.whale && a?.head?.blow ? a.point(-a.head.blow[0] || 0, a.head.blow[1], a.head.blow[2], v3()) : b.pos.clone().add(A.set(0, b.half, b.L * 0.25).applyQuaternion(b.rot));
  y.y = Math.max(y.y, waveAt(y.x, y.z));
  fx.blow(y, sp, b.vel, Math.sin(b.yaw), Math.cos(b.yaw));
  const d = y.distanceTo(cam.position);
  sound.blow(sp.len, clamp(1.4 - d / 90, 0.05, 1));
}
function events(dt) {
  const sp = me.sp;
  if (sp.breath && me.atAir) {
    me.air = Math.min(1, me.air + dt * 0.11);
    blew -= dt;
    if (blew < 0) {
      blew = 4 + sp.len * 0.3;
      breathe(me, sp, true);
    }
  } else blew = Math.min(blew, 0.15);
  if (me.left && me.speed > 1.5) {
    fx.splash(me.pos, me.speed * 0.6 * Math.min(1, me.L / 3), me.L);
    sound.splash(me.speed * 0.5);
  }
  if (me.back) {
    fx.splash(me.pos, 3 + me.speed * Math.min(1.4, me.L / 3), me.L);
    sound.splash(2 + me.speed * Math.min(1.5, me.L / 4));
    if (mode === 'play' && me.height > 0.6) note(`${me.height.toFixed(1)} m clear of the water`, `Left at ${(Math.sqrt(2 * 9.81 * Math.max(me.height, 0)) * 3.6).toFixed(0)} km/h straight up, ${me.back.toFixed(1)} s in the air.`, 3);
    me.height = 0;
  }
}
function call() {
  const sp = me.sp;
  if (called > 0) return;
  called = sp.click ? 0.9 : 3.5;
  if (sp.click) {
    an.point(0, 0, 0.02, A);
    U.uPing.value.set(A.x, A.y, A.z, sp.click === 2 ? 1.1 : 0.8);
    ping = 0;
    let d = Math.min(me.floor, 900);
    for (let r = 10; r < 700; r += 10) if (ground(A.x + dir.x * r, A.z + dir.z * r) > A.y + dir.y * r) { d = Math.min(d, r); break; }
    sound.click(sp, d);
    if (sp.click === 1 && Math.random() < 0.4) sound.call(sp, 0.8);
  } else sound.call(sp);
}

// ---- messages ----
let noteT = 0,
  tipT = 0;
function note(head, text = '', secs = 5) {
  const n = $('note');
  n.textContent = '';
  const s = document.createElement('strong');
  s.textContent = head;
  n.append(s, text);
  n.classList.add('on');
  noteT = secs;
}
function tip(text, secs = 6) {
  $('tip').textContent = text;
  $('tip').classList.add('on');
  tipT = secs;
}

// ---- meeting other animals ----
let gaze = 0,
  gazed = null;
function sight(dt) {
  let best = null,
    b = 0.9;
  cam.getWorldDirection(A);
  for (const n of life.all) {
    if (met.has(n.sp.id) && !n.star) continue;
    const d = B.subVectors(n.b.pos, cam.position).length();
    if (d > 26 + n.sp.len * 2.2) continue;
    const c = B.dot(A) / d;
    if (c > b) {
      b = c;
      best = n;
    }
  }
  // people, their ships, and the other sea life
  for (const n of traffic.all) {
    if (!KNOWN[n.id] || met.has('+' + n.id)) continue;
    const d = Math.max(B.subVectors(n.pos, cam.position).length(), 0.1);
    if (d > 20 + Math.min(n.L, 60) * 1.1) continue;
    const c = B.dot(A) / d + Math.min(n.L / d, 1) * 0.12;
    if (c > b) {
      b = c;
      best = n;
    }
  }
  if (best !== gazed) {
    gazed = best;
    gaze = 0;
  }
  if (!best) return;
  gaze += dt;
  if (best.star) {
    if (gaze > 6 && !open.has(best.sp.id)) {
      open.add(best.sp.id);
      met.add(best.sp.id);
      keep();
      sound.found();
      note(`${best.sp.name} unlocked`, 'You can now swim as it. Choose it from the main menu.', 9);
      strip();
    }
    return;
  }
  if (gaze > 1.3 && !best.sp) {
    met.add('+' + best.id);
    keep();
    sound.found();
    note(...KNOWN[best.id], 8);
  } else if (gaze > 1.3) {
    met.add(best.sp.id);
    keep();
    sound.found();
    note(best.sp.name, best.sp.fact, 8);
  }
}

// ---- fossils, and the seas they came from ----
const GLINT = (() => {
  const c = document.createElement('canvas'),
    x = c.getContext('2d');
  c.width = c.height = 64;
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,225,170,1)');
  g.addColorStop(0.16, 'rgba(255,200,130,.42)');
  g.addColorStop(1, 'rgba(255,170,90,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
})();
const bones = FOSSILS.map(f => {
  const g = new THREE.Group(),
    m = new THREE.MeshBasicMaterial({ color: 0xffffff }),
    q = new THREE.Mesh(relic(f.id), m);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLINT, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
  s.position.y = 0.25;
  g.add(q, s);
  g.position.set(f.x, f.y, f.z);
  g.visible = false;
  scene.add(g);
  return { f, g, q, s };
});
function relic(id) {
  if (id === 'basilosaurus') return new THREE.CylinderGeometry(0.17, 0.17, 0.42, 14).rotateZ(1.45).translate(0, 0.16, 0);
  if (id === 'helicoprion') {
    const p = [];
    for (let i = 0; i < 90; i++) p.push(v3(Math.cos(i * 0.21) * (0.05 + i * 0.0028), 0.06 + (i % 3 === 0 ? 0.035 : 0), Math.sin(i * 0.21) * (0.05 + i * 0.0028)));
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p), 180, 0.02, 5);
  }
  const h = id === 'megalodon' ? 0.17 : 0.36,
    w = id === 'megalodon' ? 0.07 : 0.06;
  return new THREE.ConeGeometry(w, h, id === 'megalodon' ? 4 : 12).scale(1, 1, id === 'megalodon' ? 0.35 : 1).rotateZ(1.2).translate(0, w * 0.8, 0);
}
function fossils() {
  let near = null,
    nd = 1e9;
  for (const b of bones) {
    const on = b.f.sea === seaName() && !past,
      d = on ? Math.hypot(b.f.x - me.pos.x, b.f.y - me.pos.y, b.f.z - me.pos.z) : 1e9;
    b.g.visible = on && d < 90;
    if (b.g.visible) {
      const k = 0.5 + 0.35 * Math.sin(time * 2.2);
      b.s.scale.setScalar(1 + d * 0.055);
      b.s.material.opacity = 0.35 + k * 0.6;
      b.q.material.color.setRGB(0.95 * k + 0.2, 0.72 * k + 0.15, 0.42 * k + 0.1);
    }
    if (on && !open.has(b.f.id) && d < nd && (!me.sp.deep || me.sp.deep > b.f.floor)) {
      nd = d;
      near = b.f;
    }
  }
  const el = $('find');
  el.hidden = !near || mode !== 'play';
  if (!near) return;
  const a = turn(Math.atan2(near.x - me.pos.x, near.z - me.pos.z) - Math.atan2(look.x - cam.position.x, look.z - cam.position.z)),
    flat = Math.hypot(near.x - me.pos.x, near.z - me.pos.z);
  el.firstElementChild.style.transform = `rotate(${(-a * 180) / Math.PI}deg)`;
  el.lastElementChild.textContent = `Fossil on the sea floor, ${Math.round(near.floor / 10) * 10} m down${flat > 25 ? `, ${flat > 950 ? (flat / 1000).toFixed(1) + ' km' : Math.round(flat / 10) * 10 + ' m'} away` : (me.pos.y - near.y > 20 ? `, ${Math.round(me.pos.y - near.y)} m below you` : `, ${Math.round(nd)} m away. Swim up to it`)}`;
  if (nd < 8 + me.L * 0.8 && !leaving) backInTime(near);
}
let leaving = false;
async function backInTime(f) {
  leaving = true;
  const sp = BY[f.id];
  setFast(false);
  sound.deep();
  note(`You found ${f.name}`, f.long, 6);
  await new Promise(r => setTimeout(r, 2600));
  await dark(true);
  past = { sea: seaName(), pos: me.pos.clone(), yaw: me.yaw, air: me.air };
  goTo(sp.sea);
  const [x, z] = spot(sp.sea, sp.floor);
  me.place(x, clamp(-sp.at, ground(x, z) + 4, -me.half - 1), z, 0.7);
  me.air = 1;
  snap = true;
  prime();
  trace.length = 0;
  const a = me.yaw + 0.5,
    r = sp.len * 1.5 + 14;
  life.add(sp, v3(me.pos.x + Math.sin(a) * r, me.pos.y - 3, me.pos.z + Math.cos(a) * r), a + Math.PI, { star: true, sea: sp.sea });
  $('back').hidden = false;
  dark(false);
  leaving = false;
  note(`${sp.years} years ago`, `Something is circling you. Keep it in view to unlock it.`, 8);
}
async function today() {
  if (!past) return;
  const p = past;
  await dark(true);
  goTo(p.sea);
  me.place(p.pos.x, p.pos.y + 6, p.pos.z, p.yaw + 2.5);
  me.air = p.air;
  past = null;
  $('back').hidden = true;
  trace.length = 0;
  snap = true;
  prime();
  dark(false);
}

// ---- main menu ----
let kind = BY[pick].kind;
const COLS = 8,
  ORDER = SPECIES.map(s => s.id),
  kmh = v => (v * 3.6 < 10 ? (v * 3.6).toFixed(1) : Math.round(v * 3.6)) + ' km/h',
  kilos = m => (m >= 1000 ? `${m >= 20000 ? Math.round(m / 1000) : (m / 1000).toFixed(1)} t` : m >= 10 ? `${Math.round(m / (m > 100 ? 10 : 1)) * (m > 100 ? 10 : 1)} kg` : `${m.toFixed(1)} kg`),
  sprite = (id, w) => {
    const i = ORDER.indexOf(id);
    return `background-size:${w * COLS}px auto;background-position:${-(i % COLS) * w}px ${-Math.floor(i / COLS) * w * (104 / 256)}px`;
  };
function tabs() {
  $('tabs').innerHTML = KINDS.map(([k, n]) => `<button data-k="${k}" aria-pressed="${k === kind}">${n} ${SPECIES.filter(s => s.kind === k).length}</button>`).join('');
}
function strip() {
  const w = innerWidth <= 700 ? 104 : 128;
  $('strip').innerHTML = SPECIES.filter(s => s.kind === kind)
    .map(s => `<li tabindex="0" role="option" data-id="${s.id}" aria-selected="${s.id === pick}" class="${unlocked(s) ? '' : 'lock'}"><i style="${sprite(s.id, w)}"></i>${unlocked(s) ? s.name : 'Locked'}</li>`)
    .join('');
  const li = $('strip').querySelector('[aria-selected=true]');
  if (li) $('strip').scrollLeft = li.offsetLeft - $('strip').clientWidth / 2 + li.offsetWidth / 2;
}
const DIVER = '<path d="M3 24c8-5 17-6 26-5l9-4c5-2 8 0 9 3l12 2 26 1 16-4 4 3-15 7-32 3-28 0c-9 1-17-1-27-6z"/>';
function card() {
  const sp = BY[pick],
    ok = unlocked(sp),
    est = k => (sp.guess.includes(k) ? ' <small>est.</small>' : ''),
    head = me && me.sp === sp ? me : null;
  $('name').textContent = ok ? sp.name : 'Locked';
  $('latin').textContent = ok ? sp.latin + (sp.when ? `, ${sp.when}` : '') : BY[pick].when;
  const f = FOSSILS.find(q => q.id === sp.id);
  $('fact').textContent = ok
    ? sp.fact
    : `Its fossil lies ${f.floor.toLocaleString('en')} m down in the ${SEAS[f.sea].name === 'Coral island' ? 'sea off the coral island' : SEAS[f.sea].name === 'Kelp coast' ? 'canyon off the kelp coast' : 'Arctic'}. Dive to it and you will meet the living animal. ${reach(f)}`;
  const s = $('scale');
  s.className = ok ? '' : 'lock';
  const room = Math.min(($('card').clientWidth || 380) - 24, 380),
    px = Math.min(room / (Math.max(sp.len, 1.9) + 2.4), 60, 190 / sp.len),
    w = sp.len * px * 1.06,
    h = (w * 104) / 256;
  s.innerHTML = `<i style="width:${w}px;height:${h}px;left:0;bottom:0;${sprite(sp.id, w)}"></i><svg viewBox="0 0 104 36" style="left:${w + 10}px;width:${1.9 * px}px;bottom:${h * 0.38}px">${DIVER}</svg>`;
  s.style.height = Math.max(30, h) + 'px';
  const row = (t, v) => `<div><dt>${t}</dt><dd>${v}</dd></div>`;
  $('nums').innerHTML = ok
    ? row('Length', `${sp.len} m${est('size')}`) + (head ? row('Weight', kilos(head.mass) + est('size')) : '') + row('Top speed', kmh(sp.burst) + est('burst')) + row('Cruises at', kmh(sp.cruise) + est('cruise')) + (sp.deep ? row('Deepest record', `${sp.deep.toLocaleString('en')} m${est('deep')}`) : '') + (sp.breath ? row('Longest breath', `${sp.breath} min${est('breath')}`) : '')
    : '';
  $('how').textContent = ok ? `The species grows to about ${sp.grows} m. ${sp.id === 'epaulette' ? 'Swim along the bottom to walk.' : sp.whale ? 'Has to come up for air.' : sp.rest ? 'Can stop and rest on the bottom.' : 'Has to keep swimming to breathe.'}` : '';
  $('swim').textContent = ok ? 'Swim' : 'Locked';
  $('swim').disabled = !ok || !head;
  $('resume').hidden = !(playing && me && playing === me && swam);
  $('swim').textContent = ok ? (playing === me && swam && me ? 'Start again' : 'Swim') : 'Locked';
}
function reach(f) {
  const l = SPECIES.filter(s => s.kind !== 'extinct' && s.sea === f.sea && s.deep > f.floor)
    .sort((a, b) => b.cruise - a.cruise)
    .slice(0, 3)
    .map(s => s.name.toLowerCase().replace('cuvier', 'Cuvier').replace('greenland', 'Greenland'));
  return `Good divers for it: ${l.slice(0, -1).join(', ')} or ${l[l.length - 1]}.`;
}
function choose(id) {
  if (!BY[id]) return;
  pick = id;
  if (BY[id].kind !== kind) {
    kind = BY[id].kind;
    tabs();
    strip();
  }
  for (const li of $('strip').children) {
    const on = li.dataset.id === id;
    li.setAttribute('aria-selected', on);
    if (on) $('strip').scrollTo({ left: li.offsetLeft - $('strip').clientWidth / 2 + li.offsetWidth / 2, behavior: 'smooth' });
  }
  card();
  if (!me || me.sp.id !== id) become(id);
  if (unlocked(BY[id])) keep();
}
const step = d => {
  const l = SPECIES.filter(s => s.kind === kind);
  choose(l[(l.findIndex(s => s.id === pick) + d + l.length) % l.length].id);
};
async function play(again) {
  if (!me || me.sp.id !== pick || !unlocked(me.sp)) return;
  sound.start();
  if (again && playing === me && swam) {
    await dark(true);
    past = null;
    goTo(me.sp.sea);
    start(me.sp);
    me.air = me.kick = 1;
    trace.length = 0;
    snap = true;
    prime();
    dark(false);
  }
  mode = 'play';
  playing = me;
  body.classList.remove('menu');
  input.on = true;
  view = 0;
  heading = me.yaw;
  $('who').textContent = me.sp.name;
  $('ping').hidden = !(me.sp.click || me.sp.kind === 'whale');
  $('ping').textContent = me.sp.click ? 'Click' : 'Call';
  $('air').hidden = !me.sp.breath;
  $('back').hidden = !past;
  tips = again || !swam ? guide() : [];
  tipWait = 1.2;
  document.activeElement?.blur();
}
function menu() {
  if (mode === 'menu') return;
  mode = 'menu';
  setFast(false);
  input.on = false;
  input.release();
  U.uPing.value.w = 0;
  body.classList.add('menu');
  $('note').classList.remove('on');
  $('tip').classList.remove('on');
  card();
  strip();
  $('resume').hidden ? $('swim').focus({ preventScroll: true }) : $('resume').focus({ preventScroll: true });
}
let tips = [],
  tipWait = 0;
function guide() {
  const sp = me.sp,
    t = input.touch,
    g = [t ? 'Drag anywhere to swim and steer.' : 'Hold the mouse button to swim towards the pointer. Or use W, A, D, with E and Q for up and down.'];
  g.push(t ? 'Hold Sprint for a burst. Muscles tire quickly.' : 'Hold Space for a sprint. Muscles tire quickly.');
  if (sp.walk) g.push('Stay close to the bottom to walk on your fins.');
  else if (sp.breath) g.push('You breathe air. Come up when it runs low, and sprint straight up to leap.');
  else if (sp.rest) g.push('Let go to sink and rest on the bottom.');
  else if (sp.burst > 4.5) g.push('Sprint straight up from below to leap out of the water.');
  if (sp.click) g.push(t ? 'Tap Click to see by sound in the dark.' : 'Press C to click and see by sound. It helps most in the dark.');
  g.push(t ? 'Fast-forward speeds up long dives.' : 'Press F to fast-forward long dives, V to change the view, Esc for the main menu.');
  return g;
}
const setFast = v => {
  fast = v;
  $('fast').setAttribute('aria-pressed', v);
  $('fast').textContent = v ? 'Time × 10' : 'Fast-forward';
};
const mute = () => {
  sound.mute(sound.on);
  for (const b of document.querySelectorAll('.mute')) b.textContent = sound.on ? 'Sound on' : 'Sound off';
  keep();
};

$('tabs').addEventListener('click', e => {
  const k = e.target.dataset?.k;
  if (!k || k === kind) return;
  kind = k;
  tabs();
  strip();
  choose(SPECIES.find(s => s.kind === k).id);
});
$('strip').addEventListener('click', e => choose(e.target.closest('li')?.dataset.id));
$('strip').addEventListener('keydown', e => {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    choose(e.target.dataset.id);
  }
});
$('strip').addEventListener('wheel', e => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) $('strip').scrollLeft += e.deltaY; }, { passive: true });
$('prev').onclick = () => step(-1);
$('next').onclick = () => step(1);
$('swim').onclick = () => play(true);
$('resume').onclick = () => play(false);
$('home').onclick = menu;
$('fast').onclick = () => setFast(!fast);
$('view').onclick = () => (view = (view + 1) % 4);
$('ping').onclick = call;
$('back').onclick = today;
$('about').onclick = () => {
  $('controls').textContent = input.touch ? 'Drag anywhere to swim and steer. Hold Sprint for a burst. The buttons at the top change the view, speed up time and take you back to the main menu.' : 'Hold the mouse to swim towards the pointer, or W to swim, A and D to turn, E and Q for up and down, S to slow down. Space to sprint, C to click or call, V for the view, F to fast-forward, Esc for the main menu. A gamepad works too.';
  $('info').showModal();
  $('info').scrollTop = 0;
};
$('shut').onclick = () => $('info').close();
for (const b of document.querySelectorAll('.mute')) b.onclick = mute;
input.onKey = e => {
  if ($('info').open) return;
  if (mode === 'menu') {
    if (e.code === 'ArrowRight') step(1);
    else if (e.code === 'ArrowLeft') step(-1);
    return;
  }
  if (e.code === 'Escape' || e.code === 'KeyM') menu();
  else if (e.code === 'KeyF') setFast(!fast);
  else if (e.code === 'KeyV') view = (view + 1) % 4;
  else if (e.code === 'KeyC' && !$('ping').hidden) call();
};
const touchy = v => body.classList.toggle('touch', v);
input.onTouch = touchy;
touchy(input.touch);

// ---- the readout: what a tag on the animal's back would record ----
const trace = [],
  tc = $('trace').getContext('2d');
let traceT = 0,
  hudT = 0;
function readout(dt) {
  const d = Math.max(-me.pos.y, 0);
  traceT -= dt;
  if (traceT < 0) {
    traceT = 1;
    trace.push(d);
    if (trace.length > 240) trace.splice(0, trace.length - 240);
  }
  hudT -= dt;
  if (hudT > 0) return;
  hudT = 0.12;
  $('depth').firstElementChild.textContent = d < 10 ? d.toFixed(1) : Math.round(d).toLocaleString('en');
  const l = 100 * water.left(d) * (seaName() === 'ice' ? 1 - shade * 0.8 : 1);
  $('read').textContent = `${kmh(me.speed)}, ${me.beat.toFixed(me.beat < 1 ? 2 : 1)} beats/s\n${water.temp(d).toFixed(1)} °C, ${(1 + d / 10.06).toFixed(d < 90 ? 1 : 0)} atm\nDaylight ${l > 1 ? Math.round(l) + '%' : l > 0.01 ? l.toFixed(2) + '%' : 'none'}`;
  $('air').querySelector('b').style.transform = `scaleX(${me.air})`;
  $('air').classList.toggle('low', me.air < 0.25);
  $('kick').querySelector('b').style.transform = `scaleX(${me.kick})`;
  $('kick').classList.toggle('low', me.kick < 0.2);
  const w = 400,
    h = 120,
    mx = Math.max(12, ...trace) * 1.12;
  tc.clearRect(0, 0, w, h);
  tc.fillStyle = 'rgba(120,200,215,.28)';
  tc.beginPath();
  tc.moveTo(0, 4);
  const n = Math.max(trace.length - 1, 40);
  trace.forEach((v, i) => tc.lineTo((i / n) * w, 4 + (v / mx) * (h - 10)));
  tc.lineTo(((trace.length - 1) / n) * w, 4);
  tc.fill();
  tc.strokeStyle = '#f1f8f7';
  tc.lineWidth = 4;
  tc.lineJoin = 'round';
  tc.beginPath();
  trace.forEach((v, i) => tc[i ? 'lineTo' : 'moveTo']((i / n) * w, 4 + (v / mx) * (h - 10)));
  tc.stroke();
}
let warned = 0;
function warnings(dt) {
  warned -= dt;
  const sp = me.sp;
  if (warned > 0) return;
  if (sp.breath && me.air < 0.07 && !me.atAir) {
    tip('Out of air. Heading for the surface.', 4);
    warned = 12;
  } else if (sp.breath && me.air < 0.25 && !me.atAir) {
    tip('Running low on air. Head up.', 4);
    warned = 20;
  } else if (sp.deep && -me.pos.y > sp.deep - 1) {
    tip(`${sp.deep.toLocaleString('en')} m. No ${sp.name.toLowerCase()} has been recorded any deeper, so it stops here.`, 6);
    warned = 30;
  }
}

// ---- the loop ----
const LAMP = v3();
function tick(dt) {
  if (!me) return;
  const steps = fast && mode === 'play' ? 10 : 1,
    p = me.pos;
  if (me.true) p.copy(me.true);
  if (mode === 'play') input.read(dt);
  // the body moves in even steps, and the picture shows the exact moment between two of them,
  // so the swimming stays smooth at any frame rate
  late += dt;
  const n = Math.min(Math.floor(late / STEP), 4);
  late = Math.min(late - n * STEP, STEP);
  for (let k = 0; k < steps * n; k++) {
    if (k === steps * n - 1 || !k) {
      was.copy(p);
      wasRot.copy(me.rot);
    }
    time += STEP;
    U.uTime.value = time;
    if (k % 2 === 0 || steps === 1) order = steer();
    me.step(order, STEP);
    if (mode === 'play') traffic.bump(me);
    events(STEP);
  }
  me.true ??= v3();
  me.true.copy(p);
  if (was.distanceTo(p) > 3 + me.L) was.copy(p);
  p.lerpVectors(was, me.true, late / STEP);
  me.show(an, dt);
  an.rot.slerpQuaternions(wasRot, me.rot, late / STEP);
  called -= dt;
  if (ping < 5) {
    ping += dt;
    U.uPingR.value = ping * 150;
    if (ping >= 4.8) U.uPing.value.w = 0;
    else U.uPing.value.w *= Math.exp(-dt * 0.35);
  }
  aim(dt);
  terrain.update(me.pos, phone ? 1 : 2);
  scenery.update(terrain, cam.position);
  ice.update(cam.position);
  shade = ease(shade, seaName() === 'ice' ? (iceAt(cam.position.x, cam.position.z) > 0.2 ? 0.72 : 0.42) : 0, 1.5, dt);
  if (seaName() === 'ice' && cam.position.y > 0) shade = ease(shade, 0.1, 8, dt);
  life.update(me, cam, dt, steps, me.sp.id, q => q.sp.blow && q.b.pos.distanceTo(cam.position) < 160 && breathe(q.b, q.sp));
  if (mode === 'play') {
    traffic.update(me, cam, dt, steps);
    // say what is coming, once the first tips are out of the way
    if (traffic.news && !tips.length && tipT <= 0) {
      tip(traffic.news, 5);
      traffic.news = '';
    }
  }
  if (mode === 'play' && Math.random() < dt * 0.03) {
    const s = life.all.find(q => q.sp.whale);
    if (s) sound.call(s.sp, clamp(1.1 - s.b.pos.distanceTo(me.pos) / 130, 0.1, 0.8));
  }
  // the lamp rides beside the camera once daylight has gone
  U.uLampUp.value = 1 + me.L / 9;
  LAMP.copy(cam.position).lerp(me.pos, 0.45).y += me.L * 0.35 + 0.8;
  water.update(cam, Math.max(cam.position.y - ground(cam.position.x, cam.position.z), 0.1), LAMP, shade, mode === 'menu' ? 1.18 : 1);
  const far = cam.position.distanceTo(me.pos);
  // a locked animal is only a shape in the murk
  U.uClearer.value = mode === 'menu' ? (unlocked(me.sp) ? clamp(4.5 / far, 0.15, 0.8) : 27 / far) : ease(Math.min(U.uClearer.value, 1), clamp(5.5 / far, 0.3, 0.72) * (1 - 0.25 * water.lamp), 3, dt);
  const s = terrain.look.uShadow.value,
    h = me.floor;
  s.set(me.pos.x - (U.uSunW.value.x / U.uSunW.value.y) * h, me.pos.z - (U.uSunW.value.z / U.uSunW.value.y) * h, me.L * 0.32 + h * 0.12, clamp(1 - h / (me.L * 2.5 + 3)) * U.uDirect.value * smooth(60, 10, -me.pos.y));
  fx.update(dt * Math.min(steps, 3), me);
  an.draw(cam);
  if (mode === 'play') {
    sight(dt);
    fossils();
    readout(dt * steps);
    warnings(dt);
    if (tips.length && (tipWait -= dt) < 0) {
      tip(tips.shift(), 6);
      tipWait = 8.5;
    }
  } else for (const b of bones) b.g.visible = false;
  if (noteT > 0 && (noteT -= dt) <= 0) $('note').classList.remove('on');
  if (tipT > 0 && (tipT -= dt) <= 0) $('tip').classList.remove('on');
  sound.tick({ above: cam.position.y > U.uWave.value.x, depth: Math.max(-cam.position.y, 0), speed: me.speed, stroke: Math.abs(Math.sin(me.phase)) * me.amp, engine: mode === 'play' ? traffic.noise : 0 });
}
let order = { dir, push: 1 },
  late = 0;
const was = v3(),
  wasRot = new THREE.Quaternion();
function draw() {
  renderer.clear();
  renderer.render(scene, cam);
}
let last = 0,
  slow = 0,
  quick = 0;
function frame(t) {
  requestAnimationFrame(frame);
  const raw = (t - last) / 1000,
    dt = Math.min(raw, 0.05);
  last = t;
  if (!dt || document.hidden || $('info').open) return;
  tick(dt);
  if (me) draw();
  // when a device cannot keep up, drop the sunbeams and far scenery first, and only then draw fewer pixels,
  // never so few that the picture turns blurry
  if (raw > 0.034 && raw < 0.4) slow += raw;
  else slow = Math.max(0, slow - raw * 0.7);
  quick = raw < 0.0185 ? quick + raw : 0;
  const least = Math.min(DPR, phone ? 1.15 : 0.8);
  if (slow > 1.6) {
    slow = 0;
    if (lite < 2) setLite(lite + 1);
    else if (scale > least) {
      scale = Math.max(least, scale * 0.86);
      resize();
    }
  } else if (quick > 12) {
    quick = 0;
    if (scale < best) {
      scale = Math.min(best, scale * 1.12);
      resize();
    }
  }
}
function setLite(v) {
  lite = v;
  water.lite = v > 0;
  scenery.lite(v);
}

for (const b of document.querySelectorAll('.mute')) b.textContent = sound.on ? 'Sound on' : 'Sound off';
tabs();
strip();
card();
const boot = d => {
  const id = BY[d?.pick] && unlocked(BY[d.pick]) ? d.pick : pick;
  pick = id;
  kind = BY[id].kind;
  tabs();
  strip();
  become(id).then(() => {
    if (d?.playing) play(true);
  });
};
window.claude?.hot?.snapshot?.(() => ({ pick, playing: mode === 'play' }));
if (window.claude?.hot?.ready) window.claude.hot.ready(boot);
else boot(window.claude?.hot?.data);
if (location.hash === '#test' && /^(localhost|127\.)/.test(location.hostname))
  window.game = { traffic, tick, draw, renderer, life, terrain, water, scenery, fx, input, met, open, backInTime, today, FOSSILS, BY, cam, choose, play, menu, get me() { return me; }, get an() { return an; }, get mode() { return mode; }, set view(v) { view = v; }, run(n, dt = STEP) { for (let i = 0; i < n; i++) tick(dt); draw(); }, snap() { snap = true; } };
else requestAnimationFrame(frame);
export { RHO, lerp };
