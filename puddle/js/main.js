// Puddle at Sea. This file starts everything up and runs the clock.
import * as THREE from '../vendor/three.module.min.js';
import { TAU, W, clamp, lerp, damp, smooth, wrap, turn } from './util.js';
import { PLACES, ground, placeAt } from './world.js';
import { U, setHour, fillTextures, waveAt } from './water.js';
import { Sea } from './sea.js';
import { Scenery } from './scenery.js';
import { Puddle } from './puddle.js';
import { FRIENDS, Friend } from './friends.js';
import { Life } from './life.js';
import { Particles, Rings, BUBBLE, SPRAY, SAND, GLOW, SPARK } from './fx.js';
import { Swimmer, Chase, Drift } from './swim.js';
import { Input } from './input.js';
import { Sound } from './sound.js';
import { Others } from './others.js';

const $ = id => document.getElementById(id),
  body = document.body;
const TEST = location.hash === '#test';

// ---- what gets remembered between visits ----
const KEY = 'puddle-at-sea-1',
  fresh = { met: {}, stay: {}, sound: true, music: true, flip: false, tips: {}, skips: 0 };
let save = { ...fresh };
try {
  const s = JSON.parse(localStorage.getItem(KEY) || 'null');
  if (s && typeof s === 'object') save = { ...fresh, ...s, met: { ...s.met }, stay: { ...s.stay }, tips: { ...s.tips } };
} catch {
  /* private window: play without saving */
}
const keep = () => {
  try {
    localStorage.setItem(KEY, JSON.stringify(save));
  } catch {
    /* same */
  }
};

// ---- set up ----
const small = matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 900;
let renderer, scene, cam, sea, scenery, puddle, friends, life, fx, rings, me, chase, drift, input, others;
const sound = new Sound();
sound.on = save.sound;
sound.tunes = save.music;
let mode = 'title',
  hour = 0.62,
  hourTo = null,
  drifting = false,
  last = 0,
  clock = 0,
  sharp = 1,
  fades = 0;
const crew = () => friends.filter(f => f.state === 'with');

async function boot(kept) {
  const start = $('start');
  try {
    await Promise.race([
      Promise.all([document.fonts.load('900 60px "Sour Gummy"'), document.fonts.load('500 17px "Sour Gummy"')]),
      new Promise(r => setTimeout(r, 1500)),
    ]);
  } catch {
    /* a plain font will do */
  }
  const canvas = $('sea');
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: TEST,
    });
  } catch {
    start.textContent = 'No 3D here';
    $('about').textContent =
      'This browser can’t draw 3D right now. Try another browser, or turn on hardware acceleration in its settings.';
    body.classList.remove('loading');
    return;
  }
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  const breathe = () => new Promise(r => setTimeout(r, 0)); // let the page draw between the heavy steps
  scene = new THREE.Scene();
  cam = new THREE.PerspectiveCamera(58, 1, 0.45, 760);
  fillTextures();
  setHour(hour);
  await breathe();
  sea = new Sea(scene, renderer, { small });
  await breathe();
  scenery = new Scenery(scene, { small });
  await breathe();
  puddle = new Puddle(0);
  scene.add(puddle.group);
  friends = FRIENDS.map(d => new Friend(d, scene));
  await breathe();
  life = new Life(scene, { small });
  fx = new Particles(scene, small ? 520 : 900);
  rings = new Rings(scene);
  others = new Others(scene);
  others.splash = (p, v) => splash(p, clamp(v / 14, 0.2, 1), true);
  others.onChange = (n, d) => {
    if (d > 0) say(n === 1 ? 'Someone else is swimming here too.' : `${n} others are swimming here too.`);
  };
  me = new Swimmer();
  chase = new Chase(cam);
  drift = new Drift();
  input = new Input(canvas, $('stick'), $('puff'));
  input.flip = save.flip;
  input.onTouch = words;
  input.onKey = shortcut;
  for (const f of friends)
    if (save.met[f.def.id] && f.def.at) {
      if (!save.stay[f.def.id]) {
        f.state = 'with';
        f.time = 9;
        f.pos.set(me.pos.x + f.def.at[0], -2, me.pos.z + 12);
      }
    }
  tally();
  resize();
  addEventListener('resize', resize);
  words(input.touch);
  pose();
  await breathe();
  renderer.compile(scene, cam);
  frame(performance.now());
  body.classList.remove('loading');
  start.textContent = 'Go for a swim';
  start.disabled = false;
  $('hud').hidden = false;
  others.join();
  if (kept?.playing) resume(kept);
  for (const f of friends) {
    await new Promise(r => setTimeout(r, 160));
    portrait(f.def.id);
  } // have the cards' pictures ready before anyone asks
}

function resize() {
  const w = innerWidth,
    h = innerHeight;
  if (!w || !h) return;
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, small ? 1.6 : 2) * sharp);
  renderer.setSize(w, h, false);
  cam.aspect = w / h;
  me.narrow = cam.aspect < 0.85;
  cam.updateProjectionMatrix();
  U.uSize.value = h * renderer.getPixelRatio();
}

// ---- the title picture: half in the water, half out ----
const T = { x: 0.9, z: 34.5 };
function pose() {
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
function front(dt) {
  // Puddle treading water in front of the camera
  pose();
  const w = waveAt(me.pos.x, me.pos.z),
    t = clock;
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
function wetTitle() {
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
      py = (1 - (y + 1) / 2) * innerHeight + Math.sin(px * 0.021 + clock * 2.1) * 3 + Math.sin(px * 0.047 - clock * 1.6) * 1.6;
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
  wet.style.transform = `translateX(${(5 + Math.sin(clock * 1.3) * 4).toFixed(1)}px) skewX(${(-3 + Math.sin(clock * 1.1) * 1.6).toFixed(2)}deg)`;
}

// ---- starting, and coming back after the page has been updated ----
function begin() {
  if (mode !== 'title') return;
  sound.start();
  sound.click();
  mode = 'play';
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
  launch = 1.1;
  setTimeout(() => showPlace('home', true), 1500);
}
let launch = 0; // he sets off by himself: puff, then whoosh
function resume(k) {
  begin();
  launch = 0;
  chase.intro = 0;
  const n = v => (Number.isFinite(v) ? v : 0);
  me.pos.set(n(k.x), Math.max(n(k.y), ground(n(k.x), n(k.z)) + 1), n(k.z));
  me.yaw = me.frame = chase.yaw = n(k.yaw);
  hour = n(k.hour);
  for (const f of crew()) f.pos.copy(me.pos);
}

// ---- things that happen ----
const V = new THREE.Vector3(),
  Z = new THREE.Vector3();
function splash(p, size, into) {
  rings.add(p.x, p.z, 0.7 + size * 2.2);
  if (size > 0.35) rings.add(p.x, p.z, 0.4 + size * 1.5, 0.16);
  const n = Math.round(6 + size * 26);
  V.set(me.vel.x * 0.25, 1.5 + size * 4, me.vel.z * 0.25);
  Z.set(p.x, waveAt(p.x, p.z) + 0.05, p.z);
  fx.burst(SPRAY, Z, n, 0.2 + size * 0.3, 2 + size * 4, 0.1 + size * 0.09, 0.9 + size * 0.5, V);
  if (into) {
    Z.y -= 0.5;
    V.set(0, -1.5 - size * 2.5, 0);
    fx.burst(BUBBLE, Z, Math.round(n * 0.7), 0.3 + size * 0.3, 1.4 + size * 1.6, 0.12 + size * 0.05, 1.7, V);
  }
}
let skipTimer = 0,
  archRun = 0,
  archAt = -99,
  sandWait = 0;
function happened(what, a, b) {
  const p = me.pos;
  if (what === 'puff') sound.puffStart();
  else if (what === 'jet') {
    sound.jet(a);
    puddle.bump(1.6 + a * 2.6);
    done('jet');
    chase.shake = Math.max(chase.shake, a * 0.5);
    me.aim();
    V.set(Math.sin(me.yaw) * -Math.cos(me.pitch), -Math.sin(me.pitch), Math.cos(me.yaw) * -Math.cos(me.pitch));
    Z.copy(p).addScaledVector(V, 0.7);
    V.multiplyScalar(3 + 5 * a);
    fx.burst(me.mode === 'air' ? SPRAY : BUBBLE, Z, Math.round(10 + a * 24), 0.16, 1.3 + a * 1.4, 0.13 + a * 0.06, 1.6, V);
  } else if (what === 'out') {
    splash(p, clamp(a / 20, 0.15, 1.1), false);
    sound.splash(clamp(a / 18, 0.15, 1.2), false);
    if (a > 7) done('leap');
  } else if (what === 'in') {
    splash(p, clamp(a / 17, 0.12, 1.2), true);
    sound.splash(clamp(a / 15, 0.12, 1.3), true);
    puddle.bump(-clamp(a / 7, 0, 2));
    chase.shake = Math.max(chase.shake, clamp(a / 26, 0, 0.7));
  } else if (what === 'skip') {
    splash(p, 0.45, false);
    sound.skip(a);
    puddle.bump(-2.2);
    const s = $('skips');
    s.textContent = a === 1 ? '1 skip' : `${a} skips`;
    s.classList.remove('pop');
    void s.offsetWidth;
    s.classList.add('on', 'pop');
    skipTimer = 1.6;
    done('skip');
  } else if (what === 'skipped') {
    if (a > save.skips) {
      save.skips = a;
      keep();
      if (a > 2) {
        $('skips').textContent = `${a} skips. Your best yet`;
        skipTimer = 2.6;
      }
    }
  } else if (what === 'boing') {
    sound.boing(a);
    puddle.bump(-clamp(a / 5, 0.6, 2.6));
  } else if (what === 'hop') {
    sound.hop();
    puddle.bump(1.5);
    me.hop = 1;
    if (ground(p.x, p.z) > 0.1) fx.burst(SAND, p, 3, 0.2, 0.8, 0.22, 0.5);
  } else if (what === 'land') {
    sound.sand();
    puddle.bump(-clamp(a / 5, 0.4, 2));
    fx.burst(SAND, p, 7, 0.25, 1.6, 0.3, 0.7);
  } else if (what === 'sand') {
    sound.sand();
    puddle.bump(-1.4);
    fx.burst(SAND, p, 9, 0.3, 1.8, 0.4, 1.1);
  } else if (what === 'jelly') {
    sound.jelly(a);
    puddle.bump(2.4);
    fx.burst(GLOW, b ? Z.set(b.X, b.Y + b.r * 0.7, b.Z) : p, 14, 0.6, 2.6, 0.16, 1.1);
  }
}
const hooks = {
  splash(f, size, into, v) {
    const p = f.pos,
      near = clamp(1 - Math.hypot(p.x - me.pos.x, p.z - me.pos.z) / (size > 3 ? 190 : 40));
    if (near <= 0) return;
    if (size > 3) {
      for (let i = 0; i < 6; i++) {
        Z.set(
          p.x + Math.sin(f.yaw) * (i - 2.5) * 2.6 + (Math.random() - 0.5) * 4,
          0,
          p.z + Math.cos(f.yaw) * (i - 2.5) * 2.6 + (Math.random() - 0.5) * 4,
        );
        splash(Z, 1.5, into);
        rings.add(Z.x, Z.z, 5 + i, i * 0.08);
        V.set(0, 9, 0);
        fx.burst(SPRAY, Z, small ? 14 : 26, 1.8, 7, 0.55, 1.9, V);
      }
      sound.splash(5 * near, true);
      if (near > 0.6) chase.shake = 1;
    } else {
      splash(p, clamp(size * 0.5 + v * 0.02, 0.15, 1), into);
      sound.splash(size * 0.55 * near, into);
    }
  },
};

// ---- friends ----
const pictures = {};
function portrait(id) {
  // draw a friend by itself, for the cards
  if (pictures[id]) return pictures[id];
  const f = friends.find(q => q.def.id === id),
    d = f.def,
    w = 400,
    h = 240,
    m = f.m,
    rt = new THREE.WebGLRenderTarget(w, h, { samples: 4 }),
    s = new THREE.Scene(),
    c = new THREE.PerspectiveCamera(30, w / h, 0.1, 200),
    mesh = new THREE.Mesh(m.geo, m.mat);
  s.add(mesh);
  const u = m.mat.uniforms;
  u.uWaveK.value.set(...m.wave);
  u.uMove.value.set(...m.move(3));
  u.uPhase.value = 1.2;
  m.geo.computeBoundingSphere();
  const b = m.geo.boundingSphere,
    view = {
      sunfish: [0.95, 0.04],
      manta: [0.55, 0.5],
      turtle: [0.7, 0.42],
      seahorse: [1.1, 0.02],
      walkingShark: [0.95, 0.35],
      whale: [0.8, 0.1],
      cuttlefish: [0.85, 0.32],
    }[d.model] || [0.7, 0.14],
    dist =
      b.radius *
      (d.model === 'seahorse' || d.model === 'sunfish' ? 4.1 : d.model === 'boxfish' ? 3 : d.model === 'whale' ? 3 : 2.3);
  mesh.position.set(0, -2.5, 0);
  const o = b.center;
  c.position.set(
    o.x + Math.sin(view[0]) * Math.cos(view[1]) * dist,
    -2.5 + o.y + Math.sin(view[1]) * dist,
    o.z + Math.cos(view[0]) * Math.cos(view[1]) * dist,
  );
  c.lookAt(o.x, -2.5 + o.y, o.z);
  c.updateMatrixWorld();
  const k = ['uFog', 'uNight', 'uTime', 'uCaustic'].map(n => [n, U[n].value]),
    was = U.uCam.value.clone(),
    at = hour,
    hw = U.uHero.value.w;
  U.uHero.value.w = 0;
  U.uFog.value = 1e-5;
  U.uTime.value = 5;
  setHour(1);
  U.uCaustic.value = 0.25;
  U.uCam.value.copy(c.position);
  const px = new Uint8Array(w * h * 4),
    col = renderer.getClearColor(new THREE.Color()),
    al = renderer.getClearAlpha();
  renderer.setRenderTarget(rt);
  renderer.setClearColor(0, 0);
  renderer.clear();
  renderer.render(s, c);
  renderer.readRenderTargetPixels(rt, 0, 0, w, h, px);
  renderer.setRenderTarget(null);
  renderer.setClearColor(col, al);
  setHour(at);
  for (const [n, v] of k) U[n].value = v;
  U.uCam.value.copy(was);
  U.uHero.value.w = hw;
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const g = cv.getContext('2d'),
    im = g.createImageData(w, h);
  for (let y = 0; y < h; y++) im.data.set(px.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4);
  g.putImageData(im, 0, 0);
  rt.dispose();
  return (pictures[id] = cv.toDataURL('image/png'));
}
function tally() {
  const n = FRIENDS.filter(d => save.met[d.id]).length;
  $('count').textContent = n ? n : '';
  $('met').textContent = `${n} of ${FRIENDS.length} met`;
  const c = crew();
  me && (me.crew = c.length);
  sound.crew = new Set(c.map(f => f.def.id));
}
let cardTimer = 0;
function meet(f) {
  const d = f.def;
  save.met[d.id] = true;
  delete save.stay[d.id];
  keep();
  const all = FRIENDS.every(q => save.met[q.id]);
  if (d.at) f.greet();
  tally();
  sound.meet(all);
  puddle.happy = 1.6;
  puddle.bump(2);
  fx.burst(SPARK, f.pos, small ? 16 : 26, 0.5 + Math.min(d.size, 4) * 0.4, 2.2 + Math.min(d.size, 4), 0.3, 1.5);
  fx.burst(SPARK, me.pos, 8, 0.4, 1.8, 0.22, 1.2);
  const c = $('card');
  c.className = '';
  c.replaceChildren();
  const im = new Image();
  im.alt = '';
  im.src = portrait(d.id);
  const t = document.createElement('div'),
    h = document.createElement('h3'),
    k = document.createElement('small'),
    p = document.createElement('p');
  h.textContent = d.at ? `${d.name} is coming too` : `You found ${d.name}`;
  k.textContent = d.kind;
  h.append(k);
  p.textContent = d.fact;
  t.append(h);
  c.append(im, t);
  t.append(p);
  if (innerWidth <= 560) c.append(p);
  if (innerWidth < innerHeight) $('place').classList.remove('on');
  requestAnimationFrame(() => c.classList.add('on'));
  cardTimer = 9.5;
  if (all) setTimeout(() => say('That’s everybody. Now you really are just swimming.', 8), 10500);
}
function say(text, secs = 5.5) {
  const c = $('card'),
    p = document.createElement('p');
  c.className = 'plain';
  p.textContent = text;
  c.replaceChildren(p);
  requestAnimationFrame(() => c.classList.add('on'));
  cardTimer = secs;
}

// ---- place names, and a few tips the first time ----
let here = null,
  seenPlace = {},
  placeTimer = 0,
  inShell = 0;
function showPlace(id, force) {
  if (!force && clock - (seenPlace[id] ?? -999) < 90) return;
  seenPlace[id] = clock;
  const e = $('place');
  e.textContent = PLACES[id].name;
  e.classList.add('on');
  placeTimer = 3.6;
}
const TIPS = [
  [
    'move',
    () => (input.touch ? 'Drag anywhere to swim.' : '<b>Hold the mouse</b> and he swims towards it. Or use <b>W A S D</b>.'),
  ],
  [
    'jet',
    () =>
      input.touch ? '<b>Hold the button</b> to puff up. Let go to whoosh.' : '<b>Hold Space</b> to puff up. Let go to whoosh.',
  ],
  ['leap', () => 'Point him at the sky and whoosh to jump right out of the water.'],
  ['eyes', () => 'Watch his eyes. If he keeps looking to one side, turn that way to find a friend.'],
  ['skip', () => 'Stay puffed up as you come down and he’ll skip across the water.'],
];
let tip = null,
  tipWait = 3.2,
  tipShown = 0,
  moved = 0;
function done(id) {
  if (save.tips[id]) return;
  save.tips[id] = 1;
  keep();
  if (tip === id) {
    $('tip').classList.remove('on');
    tip = null;
    tipWait = 2.4;
  }
}
function tips(dt) {
  if (tip) {
    tipShown += dt;
    if (tip === 'eyes' && tipShown > 8) done('eyes');
    else if (tipShown > 26) {
      $('tip').classList.remove('on');
      tip = null;
      tipWait = 30;
    }
    return;
  }
  if (cardTimer > 0 || drifting) return;
  tipWait -= dt;
  if (tipWait > 0) return;
  const next = TIPS.find(t => !save.tips[t[0]] && !(t[0] === 'skip' && !save.tips.leap));
  if (!next) {
    tipWait = 99;
    return;
  }
  tip = next[0];
  tipShown = 0;
  $('tip').innerHTML = next[1]();
  $('tip').classList.add('on');
}
function words(touch) {
  body.classList.toggle('touch', touch);
  $('how').textContent = touch
    ? 'Drag to swim. Hold the button to puff up, let go to whoosh.'
    : 'Hold the mouse to swim towards it, or use W A S D. Hold Space to puff up, let go to whoosh.';
  const K = touch
    ? [
        ['Drag', 'Swim and steer'],
        ['Hold the button', 'Puff up. He floats, and gets bouncy'],
        ['Let go', 'Whoosh'],
      ]
    : [
        ['Hold the mouse', 'Swim towards it'],
        ['W A S D', 'Swim, turn and back up. Move the mouse to steer'],
        ['E and Q', 'Up and down'],
        ['Hold Space', 'Puff up. He floats, and gets bouncy'],
        ['Let go', 'Whoosh'],
        ['F9 or H', 'Hide the buttons'],
      ];
  $('keys').replaceChildren(
    ...K.flatMap(([a, b]) => {
      const t = document.createElement('dt'),
        d = document.createElement('dd');
      t.textContent = a === 'F9 or H' ? 'H' : a;
      d.textContent = b;
      return [t, d];
    }),
  );
}

// ---- buttons and panels ----
function setDrift(v) {
  drifting = v;
  $('b-drift').setAttribute('aria-pressed', v);
  if (v) {
    input.release();
    input.kx = input.ky = 0;
    drift.start(me.pos);
    $('tip').classList.remove('on');
    tip = null;
  }
}
function nextHour() {
  const from = hourTo ?? hour;
  hourTo = Math.floor(from + 1.02);
  if (hourTo - hour < 0.3) hourTo++;
  sound.click();
}
function open(id) {
  if (mode !== 'play' || document.querySelector('dialog[open]')) return;
  input.release();
  input.on = false;
  sound.click();
  $(id).showModal();
}
for (const d of document.querySelectorAll('dialog')) {
  d.addEventListener('close', () => {
    input.on = mode === 'play';
    $('sea').focus({ preventScroll: true });
  });
  d.addEventListener('click', e => {
    if (e.target === d) {
      const r = d.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) d.close();
    }
  });
  d.querySelector('.x').addEventListener('click', () => d.close());
}
function listFriends() {
  $('list').replaceChildren(
    ...friends.map(f => {
      const d = f.def,
        met = !!save.met[d.id],
        li = document.createElement('li'),
        im = new Image(),
        t = document.createElement('div'),
        h = document.createElement('h3'),
        k = document.createElement('small'),
        p = document.createElement('p');
      if (!met) li.className = 'new';
      im.alt = met ? `${d.name} the ${d.kind.toLowerCase()}` : 'Someone you haven’t met yet';
      im.src = portrait(d.id);
      h.textContent = met ? d.name : 'Not met yet';
      if (met) {
        k.textContent = d.kind;
        h.append(k);
      }
      p.textContent = met ? d.fact : `${d.hint}.`;
      t.append(h, p);
      if (met && d.at) {
        const b = document.createElement('button'),
          label = () => {
            b.textContent = f.state === 'with' ? 'Send home' : 'Bring along';
          };
        label();
        b.addEventListener('click', () => {
          if (f.state === 'with') {
            f.state = 'leaving';
            save.stay[d.id] = 1;
          } else {
            if (f.state === 'home')
              f.pos.set(me.pos.x - Math.sin(me.yaw) * 24, Math.min(me.pos.y, -2.5), me.pos.z - Math.cos(me.yaw) * 24);
            f.state = 'with';
            f.time = 0;
            f.vel.set(0, 0, 0);
            delete save.stay[d.id];
          }
          keep();
          tally();
          label();
          sound.click();
        });
        t.append(b);
      }
      const pic = document.createElement('figure');
      pic.append(im);
      li.append(pic, t);
      return li;
    }),
  );
}
$('start').addEventListener('click', begin);
for (const b of document.querySelectorAll('#tools button'))
  b.addEventListener('click', () => {
    if (!document.querySelector('dialog[open]')) $('sea').focus({ preventScroll: true });
  }); // so Space goes back to puffing
$('b-friends').addEventListener('click', () => {
  listFriends();
  open('friends');
});
$('b-hour').addEventListener('click', nextHour);
$('b-drift').addEventListener('click', () => {
  sound.click();
  setDrift(!drifting);
  if (drifting) say('He’ll swim by himself for a while. Steer whenever you want him back.', 4.5);
});
$('b-menu').addEventListener('click', () => {
  $('s-sound').checked = save.sound;
  $('s-music').checked = save.music;
  $('s-flip').checked = save.flip;
  $('together').hidden = !others.room;
  open('menu');
});
$('resume').addEventListener('click', () => $('menu').close());
$('s-sound').addEventListener('change', e => {
  save.sound = e.target.checked;
  sound.setOn(save.sound);
  keep();
});
$('s-music').addEventListener('change', e => {
  save.music = e.target.checked;
  sound.setTunes(save.music);
  keep();
});
$('s-flip').addEventListener('change', e => {
  save.flip = input.flip = e.target.checked;
  keep();
});
$('home').addEventListener('click', () => {
  $('menu').close();
  setDrift(false);
  fadeInto(goHome);
});
$('quit').addEventListener('click', () => {
  $('menu').close();
  setDrift(false);
  fadeInto(toTitle);
});
let halfway = null; // what to do while the screen is dark
function fadeInto(fn) {
  halfway = fn;
  fades = 1;
}
function toTitle() {
  goHome();
  mode = 'title';
  body.classList.add('title');
  input.on = false;
  launch = 0;
  chase.intro = 0;
  for (const id of ['place', 'skips', 'card', 'tip']) $(id).classList.remove('on');
  pose();
  $('start').focus({ preventScroll: true });
}
function goHome() {
  me.pos.set(W * Math.round(me.pos.x / W), -0.35, W * Math.round(me.pos.z / W) + 3);
  me.vel.set(0, 0, 0);
  me.drift.set(0, 0, 0);
  me.mode = 'water';
  me.yaw = me.frame = chase.yaw = 0;
  me.pitch = chase.pitch = 0;
  for (const f of crew()) f.pos.set(me.pos.x + f.def.at[0] * 1.5, -3, me.pos.z + 40);
  chase.at.set(me.pos.x, 1.4, me.pos.z - 6);
  showPlace('home', true);
}
function shortcut(e) {
  if (document.querySelector('dialog[open]') || mode !== 'play') {
    if (
      mode === 'title' &&
      (e.code === 'Enter' || e.code === 'Space') &&
      document.activeElement !== $('start') &&
      !$('start').disabled
    )
      begin();
    return;
  }
  const go = {
    Escape: () => $('b-menu').click(),
    KeyP: () => $('b-photo').click(),
    KeyJ: () => $('b-friends').click(),
    Tab: null,
    KeyT: nextHour,
    KeyG: () => $('b-drift').click(),
    KeyM: () => {
      save.sound = !save.sound;
      sound.setOn(save.sound);
      keep();
      say(save.sound ? 'Sound on' : 'Sound off', 1.5);
    },
    KeyH: () => body.classList.toggle('bare'),
  }[e.code];
  if (go) {
    go();
    e.preventDefault();
  }
}

// ---- postcards ----
let shot = null,
  downloads = null;
async function postcard() {
  draw();
  const src = renderer.domElement,
    w = 1500,
    h = 1000,
    m = 44,
    foot = 96,
    cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const g = cv.getContext('2d'),
    iw = w - m * 2,
    ih = h - m - foot,
    k = Math.max(iw / src.width, ih / src.height),
    sw = iw / k,
    sh = ih / k;
  g.fillStyle = '#fff5df';
  g.fillRect(0, 0, w, h);
  g.drawImage(src, (src.width - sw) / 2, (src.height - sh) * 0.5, sw, sh, m, m, iw, ih);
  g.fillStyle = '#073544';
  g.textBaseline = 'middle';
  g.font = '800 40px "Sour Gummy", sans-serif';
  const id = placeAt(me.pos.x, me.pos.z),
    n = crew().length;
  g.fillText(id ? PLACES[id].name : me.pos.y < -30 ? 'Somewhere deep' : 'Somewhere out at sea', m, h - foot / 2 + 2);
  g.textAlign = 'right';
  g.font = '600 30px "Sour Gummy", sans-serif';
  g.fillStyle = '#27707d';
  g.fillText(n ? `Puddle and ${n === 1 ? crew()[0].def.name : `${n} friends`}` : 'Puddle at Sea', w - m, h - foot / 2 + 2);
  shot = await new Promise(r => cv.toBlob(r, 'image/jpeg', 0.92));
  if (!shot) return;
  const img = $('shot');
  if (img.src) URL.revokeObjectURL(img.src);
  img.src = URL.createObjectURL(shot);
  $('shotnote').textContent = downloads ? '' : 'To keep it, right-click the picture, or press and hold it on a phone.';
  $('saveshot').hidden = !downloads;
  open('photo');
}
$('b-photo').addEventListener('click', () => {
  if (mode === 'play') postcard();
});
$('saveshot').addEventListener('click', async () => {
  if (!shot || !downloads) return;
  try {
    await downloads.save({ filename: 'puddle-postcard.jpg', data: shot });
    $('shotnote').textContent = 'Saved.';
  } catch (e) {
    if (e?.code !== 'declined')
      $('shotnote').textContent = 'That didn’t save. You can right-click the picture, or press and hold it, to keep it.';
  }
});
(async () => {
  try {
    downloads = (await window.claude?.use?.('downloads')) ?? null;
  } catch {
    downloads = null;
  }
})();

// ---- every frame ----
const LOOK = new THREE.Vector3();
let songWait = 9,
  glowWait = 0;
function tick(dt) {
  clock += dt;
  U.uTime.value = clock;
  if (hourTo !== null) {
    hour += dt * 0.42;
    if (hour >= hourTo) {
      hour = hourTo;
      hourTo = null;
    }
  } else if (mode === 'play') hour += dt / 210;
  if (hour >= 4 && (hourTo === null || hourTo >= 4)) {
    hour -= 4;
    if (hourTo !== null) hourTo -= 4;
  }
  setHour(hour);
  body.dataset.hour = Math.floor((hour + 0.5) % 4);
  let want = input.read(dt),
    face = 0;
  if (mode === 'title') front(dt);
  else {
    if (launch > 0) {
      launch -= dt;
      want = { x: 0, y: -0.12, swim: 1, puff: launch > 0.35 };
    } else if (drifting) {
      if (input.busy) setDrift(false);
      else want = drift.read(me, dt);
    }
    me.step(want, dt, life, happened);
    if (want.swim > 0 && launch <= 0 && !drifting) {
      moved += dt;
      if (moved > 2) done('move');
    }
    face = !drifting && me.idle > 9 ? smooth(9, 14, me.idle) : 0;
    chase.update(me, dt, face);
  }
  const p = me.pos;
  U.uHero.value.set(p.x, p.y, p.z, clamp(Math.max(U.uNight.value * 0.75, smooth(-26, -62, p.y))));
  // who are his eyes on?
  let near = null,
    best = 1e9;
  if (mode === 'play')
    for (const f of friends) {
      if (save.met[f.def.id]) continue;
      const d = Math.hypot(wrap(f.pos.x - p.x), f.pos.y - p.y, wrap(f.pos.z - p.z));
      if (d < best) {
        best = d;
        near = f;
      }
      if (d < (f.def.size > 5 ? 17 : 3.4 + f.def.size * 1.7) && mode === 'play' && launch <= 0) {
        meet(f);
        near = null;
        best = 1e9;
        break;
      }
    }
  const look =
    mode === 'title' || face > 0.4
      ? cam.position
      : near
        ? LOOK.set(p.x + wrap(near.pos.x - p.x), near.pos.y + 1, p.z + wrap(near.pos.z - p.z))
        : null;
  puddle.update(
    {
      pos: p,
      yaw: me.yaw,
      pitch: me.pitch,
      roll: me.roll,
      speed: me.speed,
      puff: me.puff,
      mode: me.mode,
      look,
      hop: me.hop,
      jet: clamp(me.jet * 3),
    },
    dt,
  );
  puddle.model.rotation.x = me.flipRoll ? 0 : -me.flip;
  puddle.model.rotation.z = me.flipRoll ? me.flip : 0;
  let i = 0;
  for (const f of friends) f.update(dt, clock, me, f.state === 'with' ? i++ : 0, hooks);
  life.update(dt, clock, me);
  others.update(dt, me, cam.position);

  // soft shadows on the sand below him and whoever is close
  const S = U.uShadow.value,
    sizes = [[p, 0.75 + me.puff * 0.3]];
  for (const f of friends)
    if (sizes.length < 6 && f.mesh.visible && Math.hypot(f.pos.x - p.x, f.pos.z - p.z) < 26)
      sizes.push([f.pos, Math.min(f.def.size, 4.5) * 1.05]);
  for (let k = 0; k < 6; k++) {
    const q = sizes[k];
    if (q) S[k].set(q[0].x, q[0].y, q[0].z, q[1]);
    else S[k].w = 0;
  }
  // marks in the sand, bubbles, and light in the water at night
  if (sea.marks.update(p, mode === 'play' ? me.near || 0 : 0, dt) && Math.random() < 0.5)
    fx.add(
      SAND,
      p.x,
      me.bed + 0.15,
      p.z,
      (Math.random() - 0.5) * 1.4,
      0.5 + Math.random() * 0.6,
      (Math.random() - 0.5) * 1.4,
      0.28,
      1,
    );
  glowWait -= dt;
  if (me.mode === 'water' && mode === 'play' && glowWait < 0) {
    const dark = Math.max(U.uNight.value, smooth(-40, -75, p.y));
    glowWait = 0.028;
    if (dark > 0.3 && me.speed > 2)
      for (let k = 0; k < (small ? 1 : 2); k++)
        fx.add(
          GLOW,
          p.x + (Math.random() - 0.5) * 0.7,
          p.y + (Math.random() - 0.5) * 0.5,
          p.z + (Math.random() - 0.5) * 0.7,
          (Math.random() - 0.5) * 0.8,
          (Math.random() - 0.5) * 0.8,
          (Math.random() - 0.5) * 0.8,
          0.1 + Math.random() * 0.1,
          1.2 + Math.random(),
        );
    if ((me.jet > 0 || me.speed > 15) && Math.random() < 0.55)
      fx.add(
        BUBBLE,
        p.x + (Math.random() - 0.5) * 0.4,
        p.y + (Math.random() - 0.5) * 0.4,
        p.z + (Math.random() - 0.5) * 0.4,
        0,
        0,
        0,
        0.1 + Math.random() * 0.1,
        1.4,
      );
    else if (Math.random() < 0.018)
      fx.add(BUBBLE, p.x + Math.sin(me.yaw) * 0.7, p.y + 0.05, p.z + Math.cos(me.yaw) * 0.7, 0, 0.3, 0, 0.09, 2);
    if (p.y > me.wave - 0.7 && me.speed > 6 && Math.random() < 0.3) rings.add(p.x, p.z, 0.5);
  }
  fx.flush();
  if (mode === 'play') {
    const at = placeAt(p.x, p.z);
    if (at !== here) {
      here = at;
      if (at) showPlace(at);
    }
    scenery.arches.forEach((a, n) => {
      const dx = wrap(p.x - a.x),
        dz = wrap(p.z - a.z),
        d = dx * a.nx + dz * a.nz,
        s = Math.sign(d) || 1,
        was = a.was;
      a.was = s;
      if (was && was !== s && Math.hypot(dx * a.nz - dz * a.nx, p.y - a.y) < a.R && Math.abs(d) < 2) {
        archRun = clock - archAt < 9 ? archRun + 1 : 0;
        archAt = clock;
        sound.chime(Math.min(archRun, 5));
        fx.burst(SPARK, p, 14, 0.6, 2.4, 0.24, 1.2);
        puddle.happy = 1;
      }
    });
    const q = scenery.shell,
      inside = Math.hypot(wrap(p.x - q.x), p.y - q.y, wrap(p.z - q.z)) < 3.4;
    inShell = inside ? inShell + dt : inShell > 900 ? 1000 : 0;
    if (inside && inShell > 0.7 && inShell < 900) {
      say('If you hold still in here, you can hear the ocean.', 6);
      inShell = 1000;
    } else if (!inside && inShell >= 1000 && Math.hypot(wrap(p.x - q.x), wrap(p.z - q.z)) > 30) inShell = 0;
    tips(dt);
    placeTimer -= dt;
    if (placeTimer < 0) $('place').classList.remove('on');
    skipTimer -= dt;
    if (skipTimer < 0) $('skips').classList.remove('on');
    cardTimer -= dt;
    if (cardTimer < 0) $('card').classList.remove('on');
    songWait -= dt;
    if (songWait < 0) {
      const f = friends.find(q => q.def.id === 'lownote'),
        d = Math.hypot(wrap(f.pos.x - p.x), wrap(f.pos.z - p.z));
      if (d < 210) sound.whale(clamp(1.05 - d / 210) * (cam.position.y < U.uWave.value.x ? 1 : 0.25));
      songWait = 13 + Math.random() * 9;
    }
  }
  if (fades > 0) {
    fades -= dt * 2.4;
    if (halfway && fades <= 0.5) {
      const fn = halfway;
      halfway = null;
      fn();
    }
    $('sea').style.transition = 'none';
    $('sea').style.opacity = clamp(Math.abs(fades - 0.5) * 2);
    if (fades <= 0) {
      $('sea').style.opacity = '';
      $('sea').style.transition = '';
    }
  }
  // the camera's own place in the water
  cam.updateMatrixWorld();
  const e = cam.matrixWorld.elements,
    k = Math.tan((cam.fov * Math.PI) / 360),
    a = cam.aspect;
  U.uCam.value.copy(cam.position);
  U.uFwd.value.set(-e[8], -e[9], -e[10]);
  U.uNear.value = cam.near;
  waveAt(cam.position.x, cam.position.z, U.uWave.value);
  U.uRay.value.set(e[0] * k * a, e[4] * k, -e[8], e[1] * k * a, e[5] * k, -e[9], e[2] * k * a, e[6] * k, -e[10]);
  sea.update(cam);
  scenery.update(cam, dt);
  if (mode === 'title') wetTitle();
  sound.update({
    under: cam.position.y < U.uWave.value.x,
    deep: smooth(-12, -70, p.y),
    night: U.uNight.value,
    speed: mode === 'play' && me.mode !== 'land' ? me.speed : 0,
    wild: life.riding || 0,
    lift: life.lifting || 0,
    dt,
  });
}
const draw = () => renderer.render(scene, cam);

let slow = 0,
  seen = 0;
function frame(now) {
  if (!TEST) requestAnimationFrame(frame);
  const raw = (now - last) / 1000,
    dt = clamp(raw, 0.001, 0.05);
  last = now;
  tick(dt);
  draw();
  // if the machine is struggling, draw a little less sharply and not so far
  if (raw < 0.4 && document.visibilityState === 'visible') {
    slow += (raw - slow) * 0.04;
    if (++seen > 100) {
      if (slow > 1 / 42 && (sharp > 0.55 || scenery.dist > 46)) {
        sharp = Math.max(0.55, sharp * 0.84);
        scenery.dist = Math.max(44, scenery.dist * 0.86);
        scenery.last = null;
        resize();
        seen = 0;
      } else if (slow < 1 / 57 && sharp < 1 && seen > 900) {
        sharp = Math.min(1, sharp * 1.12);
        resize();
        seen = 0;
      }
    }
  }
}
document.addEventListener('visibilitychange', () => sound.sleep(document.hidden));

// Pages here can be swapped for a newer version while open: carry the swim across.
const hot = window.claude?.hot;
hot?.snapshot?.(() => ({
  playing: mode === 'play',
  x: me ? wrap(me.pos.x) : 0,
  y: me?.pos.y ?? 0,
  z: me ? wrap(me.pos.z) : 0,
  yaw: me ? turn(me.yaw) : 0,
  hour,
}));
const go = kept =>
  boot(kept).catch(e => {
    console.error(e);
    $('start').textContent = 'Something broke';
    $('about').textContent = 'The sea didn’t load properly. Reloading the page usually sorts it out.';
    body.classList.remove('loading');
  });
if (parent !== window) parent.postMessage('ready', '*');
if (hot?.ready) hot.ready(go);
else go(hot?.data ?? {});

if (TEST)
  window.game = {
    get me() {
      return me;
    },
    get cam() {
      return cam;
    },
    get friends() {
      return friends;
    },
    get life() {
      return life;
    },
    get scenery() {
      return scenery;
    },
    get input() {
      return input;
    },
    get renderer() {
      return renderer;
    },
    get chase() {
      return chase;
    },
    get others() {
      return others;
    },
    get mode() {
      return mode;
    },
    sound,
    save,
    U,
    PLACES,
    begin,
    tick,
    draw,
    meet,
    say,
    setDrift,
    ground,
    set hour(v) {
      hour = v;
      hourTo = null;
    },
    get hour() {
      return hour;
    },
    run(n, dt = 1 / 30, fn) {
      for (let i = 0; i < n; i++) {
        fn?.(i);
        tick(dt);
      }
    },
    ready: () => !$('start').disabled,
  };
