// What you find: other animals and ships you meet, the fossils, and the ancient seas the fossils take you to.
import * as THREE from '../vendor/three.module.min.js';
import { clamp, turn } from './util.js';
import { FOSSILS, ground, seaName, spot } from './world.js';
import { BY } from './species.js';
import { KNOWN } from './traffic.js';
import { $, G, keep, met, open } from './state.js';
import { cam, dark, encounters, goTo, life, scene, sound, traffic } from './stage.js';
import { FISH } from './life.js';
import { PLACES } from './encounters.js';
import { look } from './camera.js';
import { clearTrace, note, setFast } from './hud.js';
import { strip } from './picker.js';
import { prime } from './session.js';

const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z),
  A = v3(),
  B = v3();

// ---- meeting other animals ----
let gaze = 0,
  gazed = null;
export function sight(dt) {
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
  // schools of fish
  for (const s of [...life.shoals, encounters.ball]) {
    if (!s.gone || !FISH[s.id] || met.has('~' + s.id)) continue;
    const d = Math.max(B.subVectors(s.c, cam.position).length(), 0.1);
    if (d > 15 + s.k.len * 6) continue;
    const c = B.dot(A) / d + 0.06;
    if (c > b) {
      b = c;
      best = s;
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
  if (gaze > 1.3 && best.k) {
    met.add('~' + best.id);
    keep();
    sound.found();
    note(best.k.name, best.k.fact, 8);
  } else if (gaze > 1.3 && !best.sp) {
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
export function fossils() {
  let near = null,
    nd = 1e9;
  for (const b of bones) {
    const on = b.f.sea === seaName() && !G.past,
      d = on ? Math.hypot(b.f.x - G.me.pos.x, b.f.y - G.me.pos.y, b.f.z - G.me.pos.z) : 1e9;
    b.g.visible = on && d < 90;
    if (b.g.visible) {
      const k = 0.5 + 0.35 * Math.sin(G.time * 2.2);
      b.s.scale.setScalar(1 + d * 0.055);
      b.s.material.opacity = 0.35 + k * 0.6;
      b.q.material.color.setRGB(0.95 * k + 0.2, 0.72 * k + 0.15, 0.42 * k + 0.1);
    }
    if (on && !open.has(b.f.id) && d < nd && (!G.me.sp.deep || G.me.sp.deep > b.f.floor)) {
      nd = d;
      near = b.f;
    }
  }
  // the arrow points at the nearest thing worth swimming to: a hunt going on, a fossil, or a place on the sea floor
  const me = G.me.pos,
    m = encounters.mark,
    md = m && !met.has('!' + m.id) ? Math.hypot(m.x - me.x, m.y - me.y, m.z - me.z) : 1e9;
  let t = near && { ...near, what: 'Fossil on the sea floor', d: nd };
  if (md < 1e9 && (!t || md < nd || !m.floor)) t = { ...m, d: md };
  if (m && md < m.near + G.me.L * 0.6) {
    met.add('!' + m.id);
    keep();
    sound.found();
    note(PLACES[m.id][0], PLACES[m.id][1], 10);
  }
  const el = $('find');
  el.hidden = !t || G.mode !== 'play';
  if (t) {
    const a = turn(Math.atan2(t.x - me.x, t.z - me.z) - Math.atan2(look.x - cam.position.x, look.z - cam.position.z)),
      flat = Math.hypot(t.x - me.x, t.z - me.z),
      far = flat > 950 ? (flat / 1000).toFixed(1) + ' km' : Math.round(flat / 10) * 10 + ' m';
    el.firstElementChild.style.transform = `rotate(${(-a * 180) / Math.PI}deg)`;
    el.lastElementChild.textContent = t.what + (t.floor ? `, ${Math.round(t.floor / 10) * 10} m down` : '') + (flat > 25 ? `, ${far} away` : me.y - t.y > 20 ? `, ${Math.round(me.y - t.y)} m below you` : `, ${Math.round(t.d)} m away. Swim up to it`);
  }
  if (near && nd < 8 + G.me.L * 0.8 && !leaving) backInTime(near);
}
let leaving = false;
export async function backInTime(f) {
  leaving = true;
  const sp = BY[f.id];
  setFast(false);
  sound.deep();
  note(`You found ${f.name}`, f.long, 6);
  await new Promise(r => setTimeout(r, 2600));
  await dark(true);
  G.past = { sea: seaName(), pos: G.me.pos.clone(), yaw: G.me.yaw, air: G.me.air };
  goTo(sp.sea);
  const [x, z] = spot(sp.sea, sp.floor);
  G.me.place(x, clamp(-sp.at, ground(x, z) + 4, -G.me.half - 1), z, 0.7);
  G.me.air = 1;
  G.snap = true;
  prime();
  clearTrace();
  const a = G.me.yaw + 0.5,
    r = sp.len * 1.5 + 14;
  life.add(sp, v3(G.me.pos.x + Math.sin(a) * r, G.me.pos.y - 3, G.me.pos.z + Math.cos(a) * r), a + Math.PI, { star: true, sea: sp.sea });
  $('back').hidden = false;
  dark(false);
  leaving = false;
  note(`${sp.years} years ago`, `Something is circling you. Keep it in view to unlock it.`, 8);
}
export async function today() {
  if (!G.past) return;
  const p = G.past;
  await dark(true);
  goTo(p.sea);
  G.me.place(p.pos.x, p.pos.y + 6, p.pos.z, p.yaw + 2.5);
  G.me.air = p.air;
  G.past = null;
  $('back').hidden = true;
  clearTrace();
  G.snap = true;
  prime();
  dark(false);
}
export const hideBones = () => {
  for (const b of bones) b.g.visible = false;
};
export { FOSSILS };
