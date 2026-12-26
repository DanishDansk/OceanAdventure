// Ties it together: the buttons and keys, and the loop that moves and draws everything.
import * as THREE from '../vendor/three.module.min.js';
import { clamp, ease, smooth } from './util.js';
import { U } from './water.js';
import { ground, seaName } from './world.js';
import { iceAt } from './scenery.js';
import { BY, SPECIES } from './species.js';
import { $, G, STEP, keep, met, open, phone, unlocked } from './state.js';
import { cam, encounters, fx, ice, input, life, pace, setQuality, renderer, scene, scenery, sound, terrain, traffic, water } from './stage.js';
import { aim } from './camera.js';
import { dir, gaze, steer } from './steer.js';
import { breathe, call, events, pulse } from './events.js';
import { fade, nextTip, quiet, readout, setFast, tip, warnings } from './hud.js';
import { FOSSILS, backInTime, fossils, hideBones, sight, today } from './finds.js';
import { card, choose, step, strip, tabs } from './picker.js';
import { become, menu, play } from './session.js';
import { logbook } from './logbook.js';
import { board, ride } from './ride.js';
import { drift, sea, weather } from './weather.js';

const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z),
  body = document.body;

// ---- buttons and keys ----
const mute = () => {
  sound.mute(sound.on);
  G.mute = !sound.on;
  for (const b of document.querySelectorAll('.mute')) b.textContent = sound.on ? 'Sound on' : 'Sound off';
  keep();
};

// ---- settings. Graphics on auto looks after itself, the other levels hold the picture where you put it ----
const LEVELS = ['auto', 'low', 'medium', 'high'],
  FEEL = [[0.6, 'slow'], [1, 'normal'], [1.5, 'fast']],
  SKY = { cycle: 'Day and night', day: 'Always day', night: 'Always night' },
  next = (list, now) => list[(list.indexOf(now) + 1) % list.length],
  labels = () => {
    $('quality').textContent = G.quality[0].toUpperCase() + G.quality.slice(1);
    $('fpsb').textContent = G.fps ? 'On' : 'Off';
    $('feel').textContent = FEEL.find(f => f[0] === G.feel)[1].replace(/^./, c => c.toUpperCase());
    $('flip').textContent = G.flip ? 'Drag down to look up' : 'Drag up to look up';
    $('fps').hidden = !G.fps;
    $('skyb').textContent = SKY[G.sky];
    $('wildb').textContent = G.wild ? 'On' : 'Off';
  },
  setting = (id, change) =>
    ($(id).onclick = () => {
      change();
      labels();
      keep();
    });
setting('quality', () => setQuality(next(LEVELS, G.quality)));
setting('fpsb', () => (G.fps = !G.fps));
setting('feel', () => (G.feel = next(FEEL.map(f => f[0]), G.feel)));
setting('flip', () => (input.flip = G.flip = !G.flip));
setting('skyb', () => (G.sky = next(Object.keys(SKY), G.sky)));
setting('wildb', () => (G.wild = !G.wild));
labels();
$('settings').onclick = () => $('set').showModal();
$('logb').onclick = logbook;
$('newsb').onclick = () => $('news').showModal();
$('newsshut').onclick = () => $('news').close();
$('done').onclick = () => $('set').close();

$('tabs').addEventListener('click', e => {
  const k = e.target.dataset?.k;
  if (!k || k === G.kind) return;
  G.kind = k;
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
$('fast').onclick = () => setFast(!G.fast);
$('view').onclick = () => (G.view = (G.view + 1) % 4);
$('ping').onclick = call;
$('back').onclick = today;
$('rideb').onclick = board;
$('about').onclick = () => {
  $('controls').textContent = input.touch ? 'Left thumb: push up to swim, sideways to turn, down to slow. Right thumb: drag to look around. The animal swims where you look. Hold Sprint for a burst. The buttons at the top change the view, speed up time and take you back to the main menu.' : 'Move the mouse to look around. Hold the left button or W to swim where you look, S to slow down. A and D turn, E and Q tilt up and down. Space or the right button to sprint, C to click or call, V for the view, F to fast-forward, Esc to free the mouse, Esc again for the main menu. A gamepad works too: left stick to swim, right stick to look.';
  $('info').showModal();
  $('info').scrollTop = 0;
};
$('shut').onclick = () => $('info').close();
for (const b of document.querySelectorAll('.mute')) b.onclick = mute;
input.onKey = e => {
  if ($('info').open || $('set').open) return;
  if (G.mode === 'menu') {
    if (e.code === 'ArrowRight') step(1);
    else if (e.code === 'ArrowLeft') step(-1);
    return;
  }
  if (e.code === 'Escape' || e.code === 'KeyM') menu();
  else if (e.code === 'KeyF') setFast(!G.fast);
  else if (e.code === 'KeyV') G.view = (G.view + 1) % 4;
  else if (e.code === 'KeyC' && !$('ping').hidden) call();
};
// while the game holds the mouse pointer the buttons cannot be clicked, so say how to get it back
input.onLock = on => {
  body.classList.toggle('held', on);
  if (on && !hinted) {
    hinted = true;
    tip('Esc gives the mouse pointer back.', 4);
  }
};
let hinted = false;
const touchy = v => body.classList.toggle('touch', v);
input.onTouch = touchy;
touchy(input.touch);

// ---- the loop ----
const LAMP = v3();
function tick(dt) {
  if (!G.me) return;
  const steps = G.fast && G.mode === 'play' ? 10 : 1,
    p = G.me.pos;
  if (G.me.true) p.copy(G.me.true);
  if (G.mode === 'play') {
    input.read(dt);
    gaze(dt);
  }
  // the body moves in even steps, and the picture shows the exact moment between two of them,
  // so the swimming stays smooth at any frame rate
  late += dt;
  const n = G.ride ? 0 : Math.min(Math.floor(late / STEP), 4);
  late = Math.min(late - n * STEP, STEP);
  for (let k = 0; k < steps * n; k++) {
    if (k === steps * n - 1 || !k) {
      was.copy(p);
      wasRot.copy(G.me.rot);
    }
    G.time += STEP;
    U.uTime.value = G.time;
    if (k % 2 === 0 || steps === 1) order = steer();
    G.me.step(order, STEP);
    if (G.mode === 'play') drift(G.me, STEP);
    if (G.mode === 'play') traffic.bump(G.me);
    events(STEP);
  }
  if (G.mode === 'play') ride(dt);
  G.me.true ??= v3();
  G.me.true.copy(p);
  if (G.ride) was.copy(p);
  if (was.distanceTo(p) > 3 + G.me.L) was.copy(p);
  p.lerpVectors(was, G.me.true, late / STEP);
  if (!G.ride) G.me.show(G.an, dt);
  G.an.rot.slerpQuaternions(wasRot, G.me.rot, late / STEP);
  pulse(dt);
  aim(dt);
  terrain.update(G.me.pos, phone ? 1 : 2);
  scenery.update(terrain, cam.position);
  ice.update(cam.position);
  G.shade = ease(G.shade, seaName() === 'ice' ? (iceAt(cam.position.x, cam.position.z) > 0.2 ? 0.72 : 0.42) : 0, 1.5, dt);
  if (seaName() === 'ice' && cam.position.y > 0) G.shade = ease(G.shade, 0.1, 8, dt);
  life.update(G.me, cam, dt, steps, G.me.sp.id, q => q.sp.blow && q.b.pos.distanceTo(cam.position) < 160 && breathe(q.b, q.sp));
  if (G.mode === 'play') {
    traffic.update(G.me, cam, dt, steps);
    encounters.update(G.me, G.look.yaw, dt, steps);
    // say what is coming, once the first tips are out of the way
    if (traffic.news && quiet()) {
      tip(traffic.news, 5);
      traffic.news = '';
    }
  }
  if (G.mode === 'play' && Math.random() < dt * 0.03) {
    const s = life.all.find(q => q.sp.whale);
    if (s) sound.call(s.sp, clamp(1.1 - s.b.pos.distanceTo(G.me.pos) / 130, 0.1, 0.8));
  }
  // the day goes by in about twelve minutes and the night in about three; the main menu is always in daylight
  if (G.mode === 'play' && G.sky === 'cycle') G.hour = (G.hour + (dt * steps) / (water.night > 0.5 ? 400 : 1300)) % 1;
  const hour = G.mode !== 'play' || G.sky === 'day' ? 0.5 : G.sky === 'night' ? 0 : G.hour;
  if (hour !== water.hour) water.sky(hour);
  weather(dt, steps);
  // the lamp rides beside the camera once daylight has gone
  U.uLampUp.value = 1 + G.me.L / 9;
  LAMP.copy(cam.position).lerp(G.me.pos, 0.45).y += G.me.L * 0.35 + 0.8;
  water.update(cam, Math.max(cam.position.y - ground(cam.position.x, cam.position.z), 0.1), LAMP, G.shade, G.mode === 'menu' ? 1.18 : 1);
  const far = cam.position.distanceTo(G.me.pos);
  // a locked animal is only a shape in the murk
  U.uClearer.value = G.mode === 'menu' ? (unlocked(G.me.sp) ? clamp(4.5 / far, 0.15, 0.8) : 27 / far) : ease(Math.min(U.uClearer.value, 1), clamp(5.5 / far, 0.3, 0.72) * (1 - 0.25 * water.lamp), 3, dt);
  const s = terrain.look.uShadow.value,
    h = G.me.floor;
  s.set(G.me.pos.x - (U.uSunW.value.x / U.uSunW.value.y) * h, G.me.pos.z - (U.uSunW.value.z / U.uSunW.value.y) * h, G.me.L * 0.32 + h * 0.12, clamp(1 - h / (G.me.L * 2.5 + 3)) * U.uDirect.value * smooth(60, 10, -G.me.pos.y));
  fx.update(dt * Math.min(steps, 3), G.me);
  G.an.draw(cam);
  if (G.mode === 'play') {
    sight(dt);
    fossils();
    readout(dt * steps);
    warnings(dt);
    nextTip(dt);
  } else hideBones();
  fade(dt);
  sound.tick({ above: cam.position.y > U.uWave.value.x, depth: Math.max(-cam.position.y, 0), speed: G.me.speed, stroke: Math.abs(Math.sin(G.me.phase)) * G.me.amp, engine: G.mode === 'play' ? traffic.noise : 0 });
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
  shown = 0,
  count = 0;
function frame(t) {
  requestAnimationFrame(frame);
  const raw = (t - last) / 1000,
    dt = Math.min(raw, 0.05);
  last = t;
  if (!dt || document.hidden || $('info').open || $('set').open) return;
  tick(dt);
  if (G.me) draw();
  pace(raw);
  // frames a second, averaged over half a second
  count++;
  if (G.fps && t - shown > 500) {
    $('fps').textContent = `${Math.round((count * 1000) / (t - shown))} fps`;
    shown = t;
    count = 0;
  } else if (!G.fps) {
    shown = t;
    count = 0;
  }
}

for (const b of document.querySelectorAll('.mute')) b.textContent = sound.on ? 'Sound on' : 'Sound off';
tabs();
strip();
card();
const boot = d => {
  const id = BY[d?.pick] && unlocked(BY[d.pick]) ? d.pick : G.pick;
  G.pick = id;
  G.kind = BY[id].kind;
  tabs();
  strip();
  become(id).then(() => {
    if (d?.playing) play(true);
  });
};
window.claude?.hot?.snapshot?.(() => ({ pick: G.pick, playing: G.mode === 'play' }));
if (window.claude?.hot?.ready) window.claude.hot.ready(boot);
else boot(window.claude?.hot?.data);
if (location.hash === '#test' && /^(localhost|127\.)/.test(location.hostname))
  window.game = { encounters, sea, drift, traffic, tick, draw, renderer, life, terrain, water, scenery, fx, input, met, open, backInTime, today, FOSSILS, BY, cam, choose, play, menu, G, get me() { return G.me; }, get an() { return G.an; }, get mode() { return G.mode; }, set view(v) { G.view = v; }, run(n, dt = STEP) { for (let i = 0; i < n; i++) tick(dt); draw(); }, snap() { G.snap = true; } };
else requestAnimationFrame(frame);
