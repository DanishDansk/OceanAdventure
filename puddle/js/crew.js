// Puddle at Sea. This file runs the clock: every frame, and carrying a swim across when the page is updated.
import * as THREE from '../../vendor/three.module.min.js';
import { U, setHour } from './water.js';
import { FRIENDS } from './friends.js';
import { SPARK } from './fx.js';
import { $, G, keep, save, small, sound } from './state.js';
import { crew, friends, fx, me, puddle, renderer } from './stage.js';

// ---- friends ----
export const pictures = {};
export function portrait(id) {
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
    at = G.hour,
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
export function tally() {
  const n = FRIENDS.filter(d => save.met[d.id]).length;
  $('count').textContent = n ? n : '';
  $('met').textContent = `${n} of ${FRIENDS.length} met`;
  const c = crew();
  me && (me.crew = c.length);
  sound.crew = new Set(c.map(f => f.def.id));
}
export function meet(f) {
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
  G.cardTimer = 9.5;
  if (all) setTimeout(() => say('That’s everybody. Now you really are just swimming.', 8), 10500);
}
export function say(text, secs = 5.5) {
  const c = $('card'),
    p = document.createElement('p');
  c.className = 'plain';
  p.textContent = text;
  c.replaceChildren(p);
  requestAnimationFrame(() => c.classList.add('on'));
  G.cardTimer = secs;
}
