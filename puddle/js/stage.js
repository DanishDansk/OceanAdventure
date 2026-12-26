// Puddle at Sea. This file runs the clock: every frame, and carrying a swim across when the page is updated.
import * as THREE from '../../vendor/three.module.min.js';
import { clamp } from './util.js';
import { U, setHour, fillTextures } from './water.js';
import { Sea } from './sea.js';
import { Scenery } from './scenery.js';
import { Puddle } from './puddle.js';
import { FRIENDS, Friend } from './friends.js';
import { Life } from './life.js';
import { Particles, Rings } from './fx.js';
import { Swimmer, Chase, Drift } from './swim.js';
import { Input } from './input.js';
import { Others } from './others.js';
import { $, G, TEST, body, save, small } from './state.js';
import { pose, resume } from './title.js';
import { splash } from './happen.js';
import { portrait, say, tally } from './crew.js';
import { words } from './places.js';
import { shortcut } from './panels.js';
import { frame } from './main.js';

let renderer, scene, cam, sea, scenery, puddle, friends, life, fx, rings, me, chase, drift, input, others;
export { renderer, scene, cam, sea, scenery, puddle, friends, life, fx, rings, me, chase, drift, input, others };
export const crew = () => friends.filter(f => f.state === 'with');

export async function boot(kept) {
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
  setHour(G.hour);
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
    if (d > 0) say(n === 1 ? 'Someone else is swimming G.here too.' : `${n} others are swimming G.here too.`);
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

export function resize() {
  const w = innerWidth,
    h = innerHeight;
  if (!w || !h) return;
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, small ? 1.6 : 2) * G.sharp);
  renderer.setSize(w, h, false);
  cam.aspect = w / h;
  me.narrow = cam.aspect < 0.85;
  cam.updateProjectionMatrix();
  U.uSize.value = h * renderer.getPixelRatio();
}
