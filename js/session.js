// A swim from start to finish: becoming an animal, setting off, and going back to the main menu.
import * as THREE from '../vendor/three.module.min.js';
import { clamp } from './util.js';
import { U } from './water.js';
import { ground, spot } from './world.js';
import { iceAt } from './scenery.js';
import { Animal, load } from './animal.js';
import { BY } from './species.js';
import { Body } from './swim.js';
import { $, G, unlocked } from './state.js';
import { dark, goTo, input, life, scene, sound, terrain, traffic } from './stage.js';
import { aim, face } from './camera.js';
import { clearTrace, note, setFast, startTips } from './hud.js';
import { card, strip } from './picker.js';
import { unboard } from './ride.js';

const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z),
  body = document.body;

export async function become(id, fresh = true) {
  const mine = ++G.token,
    sp = BY[id],
    first = !G.me,
    model = await load(id, true).catch(() => null);
  if (mine !== G.token) return;
  if (!model) return note('Could not load that animal', 'Check your connection, then choose it again.');
  if (!first) await dark(true);
  if (mine !== G.token) return;
  goTo(sp.sea);
  if (G.an) G.an.free();
  G.an = new Animal(sp);
  await G.an.ready(true);
  scene.add(G.an.group);
  G.me = new Body(sp, model.head);
  G.an.glow = sp.glow ? v3(0.02, 0.09, 0.07) : null;
  start(sp);
  if (fresh) {
    life.use();
    traffic.use();
  }
  clearTrace();
  G.past = null;
  G.playing = null;
  G.swam = false;
  G.snap = true;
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
    y = sp.rest ? g + G.me.half * 0.9 + 0.05 : clamp(-sp.at, g + sp.len * 0.3 + 0.3, -G.me.half - 0.1),
    s = Math.atan2(ground(x + 4, z) - g, 4),
    q = Math.atan2(ground(x, z + 4) - g, 4);
  // set off along the slope rather than into it
  G.me.place(x, y, z, Math.atan2(-q, s) + Math.PI / 2 || 0.6);
}
export function prime() {
  aim(1);
  for (let i = 0; i < 40; i++) if (!terrain.update(G.me.pos, 6)) break;
}

export async function play(again) {
  if (!G.me || G.me.sp.id !== G.pick || !unlocked(G.me.sp)) return;
  sound.start();
  if (again && G.playing === G.me && G.swam) {
    await dark(true);
    G.past = null;
    goTo(G.me.sp.sea);
    start(G.me.sp);
    G.me.air = G.me.kick = 1;
    clearTrace();
    G.snap = true;
    prime();
    dark(false);
  }
  G.mode = 'play';
  G.playing = G.me;
  body.classList.remove('menu');
  input.on = true;
  G.view = 0;
  face(G.me.yaw);
  $('who').textContent = G.me.sp.name;
  $('ping').hidden = !(G.me.sp.click || G.me.sp.kind === 'whale');
  $('ping').textContent = G.me.sp.click ? 'Click' : 'Call';
  $('air').hidden = !G.me.sp.breath;
  $('back').hidden = !G.past;
  startTips(again || !G.swam);
  document.activeElement?.blur();
}
export function menu() {
  if (G.mode === 'menu') return;
  G.mode = 'menu';
  unboard();
  setFast(false);
  input.on = false;
  input.release();
  input.free();
  U.uPing.value.w = 0;
  body.classList.add('menu');
  $('note').classList.remove('on');
  $('tip').classList.remove('on');
  card();
  strip();
  $('resume').hidden ? $('swim').focus({ preventScroll: true }) : $('resume').focus({ preventScroll: true });
}
