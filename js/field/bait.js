// The baited camera: a camera on a weighted frame on the sea bed, with a bag of crushed fish on an arm
// in front of the lens. Sharks follow the smell in while you wait on the boat. Afterwards you read the
// tape for MaxN: the most of one kind in view at the same moment.
import * as THREE from '../../vendor/three.module.min.js';
import { clamp } from '../util.js';
import { ground, seaName } from '../world.js';
import { BY } from '../species.js';
import { G } from '../state.js';
import { cam, dark, encounters, goTo, life, scene, scenery, sound, terrain, traffic } from '../stage.js';
import { SITES } from './sites.js';
import { $, S, el } from './store.js';
import { F, look, me, moor, reef } from './ctx.js';
import { tubes } from './parts.js';
import { landed } from './base.js';

// for each kind: the most that turn up together, how often it comes, and how to tell it on the tape
export const BAIT = {
  coral: {
    greyreef: [3, 2.2, 'Grey, with a broad black edge down the whole back of the tail. No white on the dorsal fin.'],
    blacktipreef: [2, 1.6, 'Sandy brown. A sharp black tip on the dorsal fin with a pale band under it.'],
    whitetipreef: [2, 1.2, 'Slender, blunt head. White tips on the dorsal fin and the top of the tail.'],
    zebra: [1, 0.7, 'Pale with dark spots, ridges along the body, a tail as long as the rest of it.'],
    tiger: [1, 0.12, 'Very big, with a blunt square head and faded bars down the flanks.'],
  },
  kelp: {
    leopard: [3, 2, 'Dark saddles and spots on a pale grey body. Slim, about as long as you are tall.'],
    sevengill: [2, 1.2, 'Broad blunt head and one dorsal fin set far back. Small dark freckles.'],
    dogfish: [3, 1, 'Small and slim, grey with a few white spots.'],
    greatwhite: [1, 0.1, 'Heavy body, pointed snout, a sharp line between grey back and white belly.'],
  },
};
export const TAPE = 100, // seconds you watch
  HOUR = 60; // minutes on the sea bed that it stands for
export const lab = { empty: false };
const P = new THREE.Vector3(),
  rand = (a, b) => a + Math.random() * (b - a);
let R = null;
export const now = () => R;

export async function drop(job) {
  await dark(true);
  const site = SITES[job.site],
    list = BAIT[site.sea];
  goTo(site.sea);
  life.use();
  traffic.use();
  encounters.use();
  encounters.next = 1e9;
  moor(job.site);
  reef.clear();
  reef.fill(site.sea, site.zone, S.day * 13 + S.part * 5 + 1, F.at.x, F.at.z);
  // A level patch of bottom a short way from the boat, facing down the clearest line: no slope
  // beside the lens and no coral head in front of it.
  me.begin(F.at.x, F.at.z, 0);
  for (let i = 0; i < 40; i++) if (!terrain.update(me.pos, 6)) break;
  const things = [];
  for (const m of terrain.near().values()) {
    m.things ||= scenery.plant(m);
    for (const t of m.things) if (Math.hypot(t[1] - F.at.x, t[3] - F.at.z) < 36) things.push(t);
  }
  let best = null;
  for (let i = 0; i < 44; i++) {
    const a = i * 0.9,
      r = 5 + (i % 6) * 1.8,
      x = F.at.x + Math.sin(a) * r,
      z = F.at.z + Math.cos(a) * r,
      y = ground(x, z);
    // stay at the depth the site is known for
    let ring = Math.abs(-y - F.at.floor) * 5;
    for (let k = 0; k < 8; k++) for (const d of [1.5, 3.5]) ring += Math.max(ground(x + Math.sin(k * 0.785) * d, z + Math.cos(k * 0.785) * d) - y - 0.5, 0) * 2;
    for (let k = 0; k < 8; k++) {
      const yaw = k * 0.785,
        sx = Math.sin(yaw),
        cz = Math.cos(yaw);
      let bad = ring;
      for (let d = 1; d <= 10; d++) {
        const h = ground(x + sx * d, z + cz * d) - y;
        bad += Math.max(h - 0.4, 0) * 3 + Math.abs(h) * 0.15;
      }
      for (const t of things) {
        const dx = t[1] - x,
          dz = t[3] - z,
          d = Math.hypot(dx, dz),
          kelp = t[0] === 'kelp',
          size = kelp ? 0.3 : t[4] * 0.9 + 0.3,
          ahead = (dx * sx + dz * cz) / (d || 1);
        if (d > 8) continue;
        if (d < size + 0.7) bad += kelp ? 2 : 6;
        else if (ahead > 0.7) bad += ((size * 6) / d) * ((ahead - 0.7) / 0.3);
      }
      if (!best || bad < best.bad) best = { x, y, z, yaw, bad };
    }
  }
  const { x, y, z, yaw } = best,
    eye = new THREE.Vector3(x, y + 0.85, z),
    dir = new THREE.Vector3(Math.sin(yaw), -0.08, Math.cos(yaw)).normalize(),
    bait = new THREE.Vector3(x + Math.sin(yaw) * 1.5, y + 0.5, z + Math.cos(yaw) * 1.5),
    white = [0.78, 0.8, 0.78],
    steel = [0.32, 0.34, 0.36],
    rig = tubes([
      // the arm comes up into view from under the lens, with the bait canister on its end
      [[0, -0.46, 0.42], [0, -0.36, 1.4], 0.011, white],
      [[0, -0.36, 1.4], [0, -0.35, 1.62], 0.05, [0.12, 0.13, 0.14], 8],
      [[0, -0.35, 1.62], [0, -0.35, 1.65], 0.053, [0.9, 0.4, 0.08], 8],
      [[-0.5, -0.5, 0.5], [-0.72, -0.86, 0.95], 0.016, steel],
      [[0.5, -0.5, 0.5], [0.72, -0.86, 0.95], 0.016, steel],
    ]);
  rig.position.copy(eye);
  rig.rotation.y = yaw;
  scene.add(rig);
  me.begin(x, z, yaw);
  me.pos.copy(eye);
  // the smell brings the reef's own fish over first
  for (const f of reef.fish) {
    if (Math.hypot(f.hx - bait.x, f.hz - bait.z) > 18 || Math.random() > 0.55) continue;
    f.hx = bait.x + rand(-2.4, 2.4) + Math.sin(yaw) * 1.2;
    f.hz = bait.z + rand(-2.4, 2.4) + Math.cos(yaw) * 1.2;
    f.hy = ground(f.hx, f.hz) + rand(0.3, 1.6);
  }
  // who comes: several visits on a protected reef, few or none on a fished one
  const keys = Object.keys(list),
    sum = keys.reduce((a, k) => a + list[k][1], 0),
    visits = [],
    n = lab.empty ? 0 : site.zone === 'reserve' ? 2 + Math.floor(Math.random() * 3) : Math.random() < 0.45 ? 0 : 1 + (Math.random() < 0.25);
  for (let i = 0; i < n; i++) {
    let q = Math.random() * sum,
      sp = keys[0];
    for (const k of keys)
      if ((q -= list[k][1]) < 0) {
        sp = k;
        break;
      }
    visits.push({ sp, n: 1 + Math.floor(Math.random() ** 2.2 * list[sp][0]), t: 2 + Math.random() * 50, stay: 24 + Math.random() * 22 });
  }
  R = { job, site: job.site, sea: site.sea, t: 0, eye, aim: eye.clone().addScaledVector(dir, 5), bait, mid: bait.clone().addScaledVector(dir, 3.2), yaw, rig, visits, mine: {}, truth: {}, first: {}, speed: 1, tick: 0 };
  panel(R, list);
  look.copy(dir);
  G.look.yaw = yaw;
  G.look.pitch = -0.08;
  G.snap = true;
  F.mode = 'bait';
  document.body.classList.remove('menu');
  document.body.classList.add('rigcam');
  $('rsite').textContent = site.name;
  $('rfast').textContent = 'Faster';
  $('rsay').textContent = 'For each kind, set the most you see in view at one time.';
  for (let i = 0; i < 40; i++) if (!terrain.update(me.pos, 6)) break;
  sound.start();
  document.activeElement?.blur();
  dark(false);
}
function panel(r, list) {
  const box = $('rlist');
  box.textContent = '';
  for (const [sp, [, , mark]] of Object.entries(list)) {
    const row = el('div', 'rrow'),
      n = el('b', '', '0'),
      t = el('div'),
      btn = (txt, d, say) => {
        const b = el('button', '', txt);
        b.setAttribute('aria-label', `${say} ${BY[sp].name}`);
        b.onclick = () => (n.textContent = r.mine[sp] = clamp((r.mine[sp] || 0) + d, 0, 9));
        return b;
      };
    t.append(el('span', '', BY[sp].name), el('small', '', mark));
    row.append(t, btn('\u2212', -1, 'One fewer'), n, btn('+', 1, 'One more'));
    box.append(row);
  }
}
// a shark arrives up the smell, works round the bait for a while, loses interest and goes
function send(r, v) {
  const sp = BY[v.sp],
    low = sp.rest ? 0.45 : 1.0;
  for (let i = 0; i < v.n; i++) {
    const from = r.yaw + rand(-1.5, 1.5),
      far = rand(21, 27),
      x = r.bait.x + Math.sin(from) * far + i * 2.5,
      z = r.bait.z + Math.cos(from) * far - i * 2,
      turn = Math.random() < 0.5 ? 1 : -1;
    let a = from,
      since = 0; // when it reached the bait
    life.add(sp, new THREE.Vector3(x, Math.min(ground(x, z) + low + 0.6, -1.5), z), from + Math.PI, {
      sea: seaName(),
      keep: true,
      nosy: 0,
      plan(n, D, dt) {
        if (R !== r) return null;
        const b = n.b.pos,
          left = since ? since + v.stay + i * 5 - r.t : 99,
          dx = r.bait.x - b.x,
          dz = r.bait.z - b.z;
        if (left < 0) {
          n.keep = false;
          if (left < -25) return null;
          D.set(-dx, 0.05, -dz);
          return 1.2;
        }
        if (!since && Math.hypot(dx, dz) > 6.5) {
          D.set(dx, (r.bait.y + 0.4 - b.y) * 2, dz);
          return 1.7;
        }
        since ||= r.t;
        a += turn * dt * 0.2;
        // it works round a patch of water in front of the lens, passing the bait on each lap
        const rad = 3 + i * 0.9 + Math.sin(a * 0.6 + i) * 1.3,
          tx = r.mid.x + Math.sin(a) * rad,
          tz = r.mid.z + Math.cos(a) * rad;
        D.set(tx - b.x, (ground(tx, tz) + low + 0.3 * Math.sin(a * 1.7) - b.y) * 1.5, tz - b.z);
        return clamp(D.length() / 5, 0.7, 1.4);
      },
    });
  }
}
export function update(dt) {
  const r = R;
  if (!r) return;
  r.t += dt;
  for (const v of r.visits)
    if (!v.sent && r.t >= v.t) {
      v.sent = true;
      send(r, v);
    }
  if ((r.tick -= dt) < 0) {
    r.tick = 0.2;
    // what the tape really holds: every shark of a listed kind that is in view right now
    const n = {};
    for (const q of life.all) {
      if (!BAIT[r.sea][q.sp.id]) continue;
      const far = P.copy(q.b.pos).distanceTo(cam.position);
      P.project(cam);
      if (far < 20 && P.z < 1 && Math.abs(P.x) < 1.02 && Math.abs(P.y) < 1.05) n[q.sp.id] = (n[q.sp.id] || 0) + 1;
    }
    for (const [sp, k] of Object.entries(n)) {
      if (!r.truth[sp]) r.first[sp] = Math.max(Math.round((r.t / TAPE) * HOUR), 1);
      r.truth[sp] = Math.max(r.truth[sp] || 0, k);
    }
    const m = (Math.min(r.t / TAPE, 1) * HOUR * 60) | 0;
    $('rtime').textContent = `${String((m / 60) | 0).padStart(2, '0')}:${String(m % 60).padStart(2, '0')} of 60:00`;
  }
  if (r.t >= TAPE) finish();
}
export function faster() {
  if (!R) return;
  R.speed = R.speed === 1 ? 3 : 1;
  $('rfast').textContent = R.speed === 1 ? 'Faster' : 'Normal speed';
}
export function finish() {
  const r = R;
  if (!r) return;
  R = null;
  r.rig.removeFromParent();
  r.rig.geometry.dispose();
  for (const q of life.all) if (BAIT[r.sea][q.sp.id]) q.keep = false;
  document.body.classList.remove('rigcam');
  F.mode = 'base';
  let miss = 0,
    all = 0;
  for (const sp of Object.keys(BAIT[r.sea])) {
    const t = r.truth[sp] || 0,
      m = r.mine[sp] || 0;
    miss += Math.abs(t - m);
    all += Math.max(t, m);
  }
  landed({ job: r.job, site: r.site, sea: r.sea, truth: r.truth, mine: r.mine, first: r.first, acc: all ? clamp(1 - miss / all) : 1, whole: r.t >= TAPE * 0.98 });
}
