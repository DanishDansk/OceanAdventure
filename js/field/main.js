// Field Season: you are the biologist. This ties the station and the dive together and runs the loop.
// It borrows the sea, the animals and the boats from Deep Time, and keeps its own save.
import * as THREE from '../../vendor/three.module.min.js';
import { ease, turn } from '../util.js';
import { U, waveAt } from '../water.js';
import { ground } from '../world.js';
import { G, STEP, phone } from '../state.js';
import { cam, encounters, fx, ice, input, life, pace, renderer, scene, scenery, setQuality, sound, terrain, traffic, water } from '../stage.js';
import { gaze } from '../steer.js';
import { breathe } from '../events.js';
import { fade, tip } from '../hud.js';
import { drift, weather } from '../weather.js';
import { $, S, keep, reset } from './store.js';
import { F, boatHere, look, me, reef } from './ctx.js';
import * as dive from './dive.js';
import * as base from './base.js';
import * as bait from './bait.js';
import * as rov from './rov.js';
import { lab as listenLab } from './listen.js';
import { lab as castLab } from './cast.js';
import { IDS } from './id.js';
import { SITES } from './sites.js';

const body = document.body,
  canvas = $('sea'),
  AT = new THREE.Vector3(),
  LAMP = new THREE.Vector3(),
  order = { dir: look, swim: 0, sprint: false, slow: false },
  DIALOGS = ['brief', 'after', 'match', 'stop', 'info', 'set', 'news', 'bench'],
  busy = () => DIALOGS.some(id => $(id).open);

// the engine is told who is swimming, and that this is not Deep Time
G.field = true;
G.me = me;
G.wild = true;
G.sky = 'day';
G.feel = S.feel;
G.flip = input.flip = S.flip;
sound.on = !S.mute;
if (S.quality !== G.quality) setQuality(S.quality);
// a real sea is mostly empty water: fewer passers-by than in Deep Time, so that a sighting is an event
life.most = phone ? 3 : 4;

// ---- settings and buttons ----
const LEVELS = ['auto', 'low', 'medium', 'high'],
  FEEL = [[0.6, 'Slow'], [1, 'Normal'], [1.5, 'Fast']],
  next = (list, v) => list[(list.indexOf(v) + 1) % list.length],
  labels = () => {
    $('quality').textContent = S.quality[0].toUpperCase() + S.quality.slice(1);
    $('feel').textContent = FEEL.find(f => f[0] === S.feel)[1];
    $('flip').textContent = S.flip ? 'Drag down to look up' : 'Drag up to look up';
    $('clockb').textContent = S.clock === 3 ? '3 times fast' : 'Real time';
    $('muteb').textContent = S.mute ? 'Sound off' : 'Sound on';
  },
  setting = (id, change) =>
    ($(id).onclick = () => {
      change();
      labels();
      keep();
    });
setting('quality', () => setQuality((S.quality = next(LEVELS, S.quality))));
setting('feel', () => (G.feel = S.feel = next(FEEL.map(f => f[0]), S.feel)));
setting('flip', () => (input.flip = G.flip = S.flip = !S.flip));
setting('clockb', () => (S.clock = S.clock === 3 ? 1 : 3));
setting('muteb', () => {
  S.mute = !S.mute;
  sound.mute(S.mute);
});
let sure = 0;
$('wipe').onclick = () => {
  if (Date.now() - sure > 4000) {
    sure = Date.now();
    $('wipe').textContent = 'Really? Press again';
    return;
  }
  reset();
  location.reload();
};
labels();
$('settings').onclick = $('stopset').onclick = () => {
  $('wipe').textContent = 'Start again';
  sure = 0;
  $('set').showModal();
};
$('done').onclick = () => $('set').close();
$('about').onclick = $('stophow').onclick = () => {
  $('controls').textContent = input.touch
    ? 'Left thumb: push up to swim, down to back away. Right thumb: drag to look around. You swim where you look. Camera and Slate at the top take out a tool, and the round button uses it. Hold Sprint only when you must: it burns gas.'
    : 'Click the sea, then move the mouse to look. W or the left button swims where you look, S backs away, Space sprints. C takes out the camera, X the slate. A click or F uses the tool in your hands, Z or the wheel zooms the camera. Enter climbs aboard when you are at the boat. Esc gives the pointer back, M opens the dive menu.';
  $('info').showModal();
  $('info').scrollTop = 0;
};
$('shut').onclick = () => $('info').close();
$('newsb').onclick = () => $('news').showModal();
$('newsshut').onclick = () => $('news').close();
$('bno').onclick = () => $('brief').close();
$('camb').onclick = () => dive.tool('camera');
$('slateb').onclick = () => dive.tool('slate');
$('poleb').onclick = () => dive.tool('pole');
$('cutb').onclick = () => dive.tool('shears');
$('vgrab').onclick = rov.grab;
$('vup').onclick = rov.recover;
$('rfast').onclick = bait.faster;
$('rstop').onclick = bait.finish;
// the bench window is closed by its own buttons, so that nothing is left half done
$('bench').addEventListener('cancel', e => e.preventDefault());
$('zoomb').onclick = dive.zoom;
$('use').onclick = dive.use;
$('aboard').onclick = () => dive.finish('boat');

// ---- stopping in the middle of a dive ----
function pause() {
  if (F.mode !== 'dive' || busy()) return;
  F.paused = true;
  input.on = false;
  input.release();
  input.free();
  $('stopt').textContent = `${SITES[F.site].name}, ${me.depth.toFixed(1)} m down, ${Math.round(me.bar)} bar left.`;
  $('stop').showModal();
}
$('pause').onclick = pause;
$('resume').onclick = () => $('stop').close();
$('stop').addEventListener('close', () => {
  if (F.mode !== 'dive') return;
  F.paused = false;
  input.on = true;
});
$('abort').onclick = () => {
  dive.finish('abort');
  $('stop').close();
};
input.onKey = e => {
  const c = e.code;
  if (!busy() && F.mode === 'rov') {
    if (c === 'KeyF' || c === 'KeyC') rov.grab();
    else if (c === 'Enter' || c === 'NumpadEnter' || c === 'KeyB') rov.recover();
    return;
  }
  if (busy() || F.mode !== 'dive') return;
  if (c === 'Escape' || c === 'KeyM' || c === 'KeyP') pause();
  else if (c === 'KeyC' || c === 'Digit1') dive.tool('camera');
  else if (c === 'KeyX' || c === 'Digit2') dive.tool('slate');
  else if (c === 'KeyT' || c === 'Digit3') dive.tool('pole');
  else if (c === 'KeyR' || c === 'Digit4') dive.tool('shears');
  else if ((c === 'Enter' || c === 'NumpadEnter' || c === 'KeyB') && !$('aboard').hidden) dive.finish('boat');
  else if (c === 'KeyF' || c === 'Enter' || c === 'NumpadEnter') dive.use();
  else if (c === 'KeyZ') dive.zoom();
};
// With a tool out, a quick click uses it. Holding the button down still swims.
let pressed = 0,
  armed = false;
canvas.addEventListener('pointerdown', e => {
  if (e.pointerType !== 'mouse' || e.button) return;
  pressed = performance.now();
  armed = input.locked;
});
addEventListener('pointerup', e => {
  if (e.pointerType !== 'mouse' || e.button || !armed || performance.now() - pressed > 240) return;
  if (F.mode === 'rov') rov.grab();
  else if (dive.now()?.tool) dive.use();
});
canvas.addEventListener(
  'wheel',
  e => {
    const d = dive.now();
    if (d?.tool === 'camera' && (e.deltaY < 0) === (d.zoom === 1)) dive.zoom();
  },
  { passive: true },
);
let hinted = false;
input.onLock = on => {
  body.classList.toggle('held', on);
  if (on && !hinted) {
    hinted = true;
    tip('Esc gives the mouse pointer back.', 4);
  }
};
const touchy = v => body.classList.toggle('touch', v);
input.onTouch = touchy;
touchy(input.touch);

// ---- the view: through the mask on a dive, round the boat at the station ----
let fov = 55,
  orbit = 0.6;
function view(dt) {
  const tall = innerWidth < innerHeight,
    wide = tall ? 68 : 55;
  if (F.mode === 'dive') {
    const d = dive.now(),
      n = me.narc;
    cam.position.copy(me.pos);
    cam.position.y += 0.1 + Math.sin(me.phase * 2) * 0.012 * me.amp;
    cam.up.set(0, 1, 0);
    cam.lookAt(AT.copy(cam.position).add(look));
    // the head rolls a little with each kick, and more when nitrogen has got to it
    cam.rotateZ(Math.sin(me.phase) * 0.014 * me.amp + Math.sin(G.time * 0.6) * 0.07 * n);
    const want = (d?.tool === 'camera' ? (d.zoom > 1 ? 15 : Math.min(wide, 44)) : wide) + Math.sin(G.time * 0.45) * 4 * n;
    fov = G.snap ? want : ease(fov, want, 9, dt);
    cam.near = 0.07;
  } else if (F.mode === 'rov') {
    cam.position.copy(me.pos);
    cam.up.set(0, 1, 0);
    cam.lookAt(AT.copy(cam.position).add(look));
    fov = wide;
    cam.near = 0.07;
  } else if (F.mode === 'bait') {
    // the baited camera's own lens: fixed, wide, a little above the sea bed
    const r = bait.now();
    cam.position.copy(r.eye);
    cam.up.set(0, 1, 0);
    cam.lookAt(r.aim);
    fov = tall ? 80 : 66;
    cam.near = 0.07;
  } else if (F.at) {
    orbit += dt * 0.035;
    const a = F.at,
      r = tall ? 15 : 12,
      top = waveAt(a.x, a.z);
    cam.position.set(a.x + Math.sin(orbit) * r, top + 2.3, a.z + Math.cos(orbit) * r);
    cam.up.set(0, 1, 0);
    // on a wide screen the pages cover the left, so the boat sits to the right
    const k = tall ? 0 : 5.6;
    cam.lookAt(AT.set(a.x - Math.cos(orbit) * k, top + (tall ? 3.4 : 0.9), a.z + Math.sin(orbit) * k));
    fov = wide;
    cam.near = 0.12;
  }
  cam.fov = fov;
  cam.updateProjectionMatrix();
  cam.updateMatrixWorld();
  G.snap = false;
}

// ---- the loop ----
let late = 0;
function tick(dt) {
  const diving = F.mode === 'dive' && !F.paused,
    flying = F.mode === 'rov';
  G.time += dt;
  U.uTime.value = G.time;
  if (diving || flying) {
    input.read(dt);
    const y = G.look.yaw,
      p = G.look.pitch;
    gaze(dt);
    // how fast the view is swinging: no camera holds a sharp picture while it turns
    F.spin = ease(F.spin, Math.hypot(turn(G.look.yaw - y), G.look.pitch - p) / dt, 7, dt);
    look.set(Math.sin(G.look.yaw) * Math.cos(G.look.pitch), Math.sin(G.look.pitch), Math.cos(G.look.yaw) * Math.cos(G.look.pitch));
    if (flying) rov.update(dt);
  }
  if (diving) {
    order.swim = input.swim;
    order.sprint = input.puff;
    order.slow = !!dive.now()?.tool;
    late += dt;
    const n = Math.min(Math.floor(late / STEP), 4);
    late = Math.min(late - n * STEP, STEP);
    for (let k = 0; k < n; k++) {
      me.step(order, STEP);
      drift(me, STEP);
    }
  }
  view(dt);
  terrain.update(me.pos, phone ? 1 : 2);
  scenery.update(terrain, cam.position);
  ice.update(cam.position);
  life.update(me, cam, dt, 1, 'diver', q => q.sp.blow && q.b.pos.distanceTo(cam.position) < 160 && breathe(q.b, q.sp));
  traffic.update(me, cam, dt, 1);
  encounters.update(me, G.look.yaw, dt, 1);
  boatHere();
  reef.update(me, dt);
  if (diving) dive.update(dt);
  if (F.mode === 'bait') bait.update(dt);
  // morning, midday and afternoon dives, and dusk when the day's diving is done
  const hour = [0.36, 0.5, 0.64, 0.73][Math.min(S.part, 3)];
  if (hour !== water.hour) water.sky(hour);
  weather(dt, 1);
  U.uLampUp.value = flying ? 2.2 : 1.2;
  LAMP.copy(cam.position).addScaledVector(look, 0.8).y += 0.3;
  water.update(cam, Math.max(cam.position.y - ground(cam.position.x, cam.position.z), 0.1), LAMP, 0, 1);
  U.uClearer.value = 0.7;
  terrain.look.uShadow.value.set(me.pos.x, me.pos.z, 0.5, 0);
  fx.update(dt, me);
  fade(dt);
  if (diving && traffic.news) {
    tip(traffic.news, 5);
    traffic.news = '';
  }
  sound.tick({ above: cam.position.y > U.uWave.value.x, depth: Math.max(-cam.position.y, 0), speed: me.speed, stroke: Math.abs(Math.sin(me.phase)) * me.amp, engine: F.mode === 'dive' ? traffic.noise || 0 : 0 });
}
function draw() {
  renderer.clear();
  renderer.render(scene, cam);
}
let last = 0;
function frame(t) {
  requestAnimationFrame(frame);
  const raw = (t - last) / 1000,
    dt = Math.min(raw, 0.05);
  last = t;
  if (!dt || document.hidden || busy()) return;
  // reading a tape fast runs the sea several times for each picture
  for (let i = bait.now()?.speed || 1; i > 0; i--) tick(dt);
  draw();
  pace(raw);
}

// ---- start ----
base.home();
for (let i = 0; i < 40; i++) if (!terrain.update(me.pos, 6)) break;
base.show();
tick(0.016);
draw();
body.classList.remove('loading');
if (parent !== window) parent.postMessage('ready', '*');
window.claude?.hot?.snapshot?.(() => ({}));
if (location.hash === '#test' && /^(localhost|127\.)/.test(location.hostname)) window.game = { S, F, G, me, reef, dive, base, tick, draw, cam, life, traffic, encounters, input, water, renderer, look, IDS, SITES, keep, busy, THREE, bait, rov, listenLab, castLab };
else requestAnimationFrame(frame);
