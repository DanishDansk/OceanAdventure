// One dive, from rolling off the boat to climbing back aboard: the tools in your hands,
// what the dive computer says, and the animals that come past.
import * as THREE from '../../vendor/three.module.min.js';
import { clamp, smooth, turn } from '../util.js';
import { ground, seaName } from '../world.js';
import { BY } from '../species.js';
import { G } from '../state.js';
import { cam, dark, encounters, fx, goTo, input, life, renderer, scene, sound, terrain, traffic, water } from '../stage.js';
import { note, tip } from '../hud.js';
import { RESERVE, STOP, grade } from './diver.js';
import { pressure } from './deco.js';
import { IDS, entry, who } from './id.js';
import { WHERE } from './jobs.js';
import { FISH, TAPE } from './reef.js';
import { SITES } from './sites.js';
import { $, S, el } from './store.js';
import { F, look, me, moor, reef } from './ctx.js';
import { debrief } from './base.js';
import { TAGS, float, pole } from './tags.js';
import { craft } from '../craft.js';
import { tubes } from './parts.js';

const v3 = () => new THREE.Vector3(),
  P = v3(),
  V = v3(),
  N = v3(),
  AX = v3(),
  Q = new THREE.Quaternion(),
  E = new THREE.Euler(0, 0, 0, 'YXZ'),
  rand = (a, b) => a + Math.random() * (b - a);
let D = null;
export const now = () => D;

// how many of a kind travel together, and how deep they swim: [least, most] below the surface, or above the bottom
const GROUP = { whaleshark: [1, 1], humpback: [2, 2], bottlenose: [3, 5], greatwhite: [1, 1], orca: [3, 4], sevengill: [1, 2], turtle: [1, 2], manta: [1, 2] },
  SWIM = { whaleshark: [2, 8], humpback: [7, 15], bottlenose: [2, 6], greatwhite: [6, 14], orca: [3, 9], manta: [4, 8] },
  LOW = { sevengill: [1.5, 3], turtle: [0.7, 2.5] },
  WRONG = { left: 'Wrong side: you need its left flank', either: 'Get side-on to it', below: 'Get underneath it', tail: 'Get behind and below its tail' };

export async function begin(job, o2 = 0.21) {
  await dark(true);
  const site = SITES[job.site];
  goTo(site.sea);
  life.use();
  traffic.use();
  encounters.use();
  // a feeding frenzy round a bait ball is a rare sight, not an everyday one
  encounters.next = Math.random() < 0.3 ? rand(50, 160) : 1e9;
  moor(job.site);
  const at = F.at;
  me.tank = S.kit.big ? 15 : 12;
  me.begin(at.x + 2.8, at.z - 1.6, 2.2, o2, S.tis);
  reef.clear();
  let seed = S.day * 131 + S.part * 17;
  for (const ch of job.site) seed = (seed * 31 + ch.charCodeAt(0)) | 0;
  if (!site.blue) {
    if (job.type === 'count') reef.lay(at.x + 5, at.z + 4);
    reef.fill(site.sea, site.zone, seed, at.x, at.z);
  }
  D = { job, site: job.site, t: 0, acc: 0, photos: new Map(), sheet: {}, tool: '', zoom: 1, cool: 0, tape: job.type === 'count' ? 0 : -1, started: false, taped: false, spooked: 0, tagged: null, wait: rand(18, 30), made: {}, here: {}, said: {}, shots: 0, hud: 0, best: null, down: false };
  F.mode = 'dive';
  F.paused = false;
  G.mode = 'play';
  G.snap = true;
  G.look.yaw = me.yaw;
  G.look.pitch = -0.1;
  input.on = true;
  document.body.classList.remove('menu');
  $('who').textContent = site.name;
  $('slateb').hidden = job.type !== 'count';
  $('poleb').hidden = job.type !== 'tag';
  $('cutb').hidden = job.type !== 'rescue';
  if (job.type === 'rescue') tangle(D);
  $('aboard').hidden = true;
  tool('');
  slate();
  for (let i = 0; i < 40; i++) if (!terrain.update(me.pos, 6)) break;
  sound.start();
  document.activeElement?.blur();
  dark(false);
  const t = input.touch;
  if (!S.told.swim) {
    S.told.swim = 1;
    note('You are on the surface', t ? 'Left thumb swims, right thumb looks. Look down and swim to go under.' : 'Click the sea, then move the mouse to look. Hold W or the left button to swim where you look. Look down and swim to go under.', 9);
  } else note(site.name, job.type === 'count' ? 'The tape starts at the orange pole on the bottom. Take out your slate there.' : job.type === 'photo' ? `Looking for ${IDS[job.sp].name.toLowerCase()}s. ${IDS[job.sp].part} is the part to photograph.` : job.type === 'tag' ? `One tag to place on a ${IDS[job.sp].name.toLowerCase()}. Photograph it first, so you know who carries it.` : job.type === 'rescue' ? 'The turtle is in a drifting net not far from the boat. Follow the arrow, come in slowly, and take out the shears.' : job.type === 'check' ? 'Follow the line down to the bottom, then come back up slowly.' : 'No job this time: see what is here.', 8);
}

// ---- the tools ----
export function tool(name) {
  const d = D;
  if (!d) return;
  if (name === 'slate' && d.tape < 0) name = '';
  if (name === 'pole' && d.job.type !== 'tag') name = '';
  if (name === 'shears' && !d.net) name = '';
  d.tool = d.tool === name ? '' : name;
  d.zoom = 1;
  $('camb').setAttribute('aria-pressed', d.tool === 'camera');
  $('slateb').setAttribute('aria-pressed', d.tool === 'slate');
  $('poleb').setAttribute('aria-pressed', d.tool === 'pole');
  $('cutb').setAttribute('aria-pressed', d.tool === 'shears');
  stow(d);
  if (d.tool === 'pole') scene.add((d.pole = pole(!d.tagged)));
  $('view').hidden = d.tool !== 'camera';
  $('slate').hidden = d.tool !== 'slate';
  $('zoomb').hidden = d.tool !== 'camera';
  $('zoomb').textContent = 'Zoom in';
  $('use').hidden = !d.tool;
  $('use').textContent = d.tool === 'slate' ? 'Count' : d.tool === 'pole' ? 'Tag' : d.tool === 'shears' ? 'Cut' : 'Shoot';
  $('aim').textContent = '';
  if (d.tool === 'camera' && !S.told.cam) {
    S.told.cam = 1;
    tip(input.touch ? 'Tap Shoot to take a photograph. Zoom in for small marks.' : 'Click or press F to take a photograph. Z or the mouse wheel zooms.', 7);
  }
  if (d.tool === 'pole' && !S.told.pole) {
    S.told.pole = 1;
    tip(`The pole reaches ${TAGS[d.job.sp].reach} m. Aim ${TAGS[d.job.sp].spot} and ${input.touch ? 'tap Tag' : 'click or press F'}.`, 8);
  }
  if (d.tool === 'slate' && !S.told.slate) {
    S.told.slate = 1;
    tip(input.touch ? 'Look at a fish and tap Count. With a tool in hand you fin slowly.' : 'Look at a fish and click or press F to tally it. With a tool in hand you fin slowly.', 7);
  }
}
function stow(d) {
  d.pole?.removeFromParent();
  d.pole?.geometry.dispose();
  d.pole = null;
}
export function zoom() {
  const d = D;
  if (!d || d.tool !== 'camera') return;
  d.zoom = d.zoom === 1 ? 3 : 1;
  $('zoomb').textContent = d.zoom === 1 ? 'Zoom in' : 'Zoom out';
}
export function use() {
  const d = D;
  if (!d || F.paused) return;
  if (d.tool === 'camera') shoot();
  else if (d.tool === 'slate') tally();
  else if (d.tool === 'pole') dart();
  else if (d.tool === 'shears') snip();
  else if (!$('aboard').hidden) finish('boat');
}

// every animal in the water that a photograph could name
function subjects() {
  const out = [];
  for (const n of life.all) if (IDS[n.sp.id]) out.push({ sp: n.sp.id, k: n.who, pos: n.b.pos, rot: n.b.rot, L: n.sp.len, ref: n });
  for (const o of traffic.all) if (IDS[o.kind]?.traffic) out.push({ sp: o.kind, k: o.who, pos: o.pos, rot: new THREE.Quaternion().setFromEuler(E.set(-o.pitch, o.yaw, o.roll || 0)), L: o.L, ref: o });
  return out;
}
// How good a photograph of this animal would be right now, from 0 to 1, and what is wrong with it.
// It takes the right part of the body, seen from the right side, big enough in the frame, and a steady hand.
function rate(s, d) {
  const I = IDS[s.sp];
  P.set(0, (I.up || 0) * s.L, I.at * s.L)
    .applyQuaternion(s.rot)
    .add(s.pos);
  const far = P.distanceTo(cam.position);
  V.copy(cam.position).sub(P).applyQuaternion(Q.copy(s.rot).invert()).normalize();
  // +x is the animal's left
  const side = I.side === 'left' ? V.x : I.side === 'either' ? Math.abs(V.x) : I.side === 'below' ? -V.y : clamp(-V.z * 0.75 - V.y * 0.55, -1, 1);
  N.copy(P).project(cam);
  const inFrame = N.z < 1 && Math.abs(N.x) < 0.78 && Math.abs(N.y) < 0.78,
    wide = 2 * Math.atan(Math.tan((cam.fov * Math.PI) / 360) * Math.min(cam.aspect, 1.5)),
    fill = (2 * Math.atan((I.wide * s.L) / (2 * far))) / wide,
    a = smooth(0.3, 0.8, side),
    f = smooth(0.05, 0.2, fill) * smooth(2.4, 1.4, fill),
    steady = clamp(1 - smooth(0.25, 0.9, me.speed) * 0.5 - smooth(0.35, 1.6, F.spin * d.zoom) * 0.75),
    clear = smooth(26, 8, far);
  let why = '';
  if (!inFrame) why = 'Not in the frame';
  else if (fill > 1.8) why = 'Too close';
  else if (f * clear < 0.5 && fill < 0.2) why = far > 9 && d.zoom > 1 ? 'Too far: get closer' : 'Too far: get closer or zoom in';
  else if (a < 0.5) why = WRONG[I.side];
  else if (steady < 0.7) why = 'Hold steady';
  return { q: inFrame ? a * f * steady * clear : 0, why, far, s, seen: inFrame && far < 40 };
}
function finder(d) {
  let best = null;
  for (const s of subjects()) {
    if (s.k == null) continue;
    const r = rate(s, d);
    if (!r.seen) continue;
    if (!best || r.q > best.q || (r.q === best.q && r.far < best.far)) best = r;
  }
  return best;
}
// keep a small copy of what the camera saw
const small = document.createElement('canvas');
small.width = 240;
small.height = 150;
export function snap() {
  try {
    renderer.clear();
    renderer.render(scene, cam);
    const c = renderer.domElement,
      w = Math.min(c.width, c.height * 1.6) * 0.62,
      h = w / 1.6;
    small.getContext('2d').drawImage(c, (c.width - w) / 2, (c.height - h) / 2, w, h, 0, 0, 240, 150);
    return small.toDataURL('image/jpeg', 0.62);
  } catch {
    return '';
  }
}
function shoot() {
  const d = D;
  if (d.cool > 0) return;
  d.cool = 0.8;
  d.shots++;
  sound.tone([2400, 1200], 0.05, 0.12, 'square');
  sound.burst(3000, 900, 0.07, 0.2, 0.7, 0.03);
  $('view').classList.add('flash');
  setTimeout(() => $('view').classList.remove('flash'), 60);
  const b = finder(d);
  if (!b || b.q < 0.12) return tip(b ? `Not usable. ${b.why}.` : 'No animal in the frame.', 3);
  const key = b.s.sp + ':' + b.s.k,
    old = d.photos.get(key),
    I = IDS[b.s.sp];
  if (!old || b.q > old.q) d.photos.set(key, { sp: b.s.sp, k: b.s.k, q: b.q, img: snap(), shot: 1 + Math.floor(Math.random() * 1e6) });
  if (b.q >= 0.7) tip(`A clear shot. ${I.part} is sharp.`, 3.5);
  else if (b.q >= 0.4) tip(`Usable${b.why ? `, but: ${b.why.toLowerCase()}` : ''}.`, 3.5);
  else tip(`Too poor to name it. ${b.why}.`, 3.5);
}
function slate() {
  const d = D,
    ul = $('slate').querySelector('ul');
  ul.textContent = '';
  for (const [id, row] of Object.entries(d.sheet)) {
    if (!row.n) continue;
    const li = el('li');
    li.append(el('span', '', FISH[id].name), el('b', '', row.n));
    ul.append(li);
  }
  if (!ul.children.length) ul.append(el('li', 'dim', 'Nothing tallied yet'));
  $('tapeat').textContent = d.taped ? 'Tape done' : d.started ? `Tape ${Math.round(d.tape)} of ${TAPE} m` : 'Start at the orange pole';
}
function tally() {
  const d = D;
  if (d.cool > 0) return;
  d.cool = 0.25;
  const f = reef.aim(cam.position, look);
  if (!f) return tip('Look straight at a fish first.', 2.5);
  if (f.counted) return;
  if (!d.started) return tip('The count starts at the orange pole. Swim to it and follow the tape.', 4);
  if (d.taped) return tip('The count is over: you have reached the end of the tape.', 3);
  const n = reef.tally(f, d.sheet);
  if (!n) tip('That one is outside the belt, so it does not count.', 3);
  else sound.tone([900, 1300], 0.05, 0.06, 'sine');
  slate();
}

// ---- the tagging pole ----
// where the tag goes on this animal, and how the pole is lined up on it
function spot(s, T) {
  P.set(0, T.up * s.L, T.at * s.L)
    .applyQuaternion(s.rot)
    .add(s.pos);
  const far = P.distanceTo(cam.position),
    off = Math.acos(clamp(V.copy(P).sub(cam.position).normalize().dot(look), -1, 1));
  N.copy(cam.position).sub(P).applyQuaternion(Q.copy(s.rot).invert()).normalize();
  return { far, off, under: N.y < -0.3, s };
}
function reach(d) {
  let best = null;
  for (const s of subjects()) {
    if (s.sp !== d.job.sp || s.k == null || s.ref.fled) continue;
    const r = spot(s, TAGS[s.sp]);
    if (r.far < 30 && (!best || r.far < best.far)) best = r;
  }
  return best;
}
function bolt(s) {
  const r = s.ref,
    away = Math.atan2(s.pos.x - me.pos.x, s.pos.z - me.pos.z);
  r.fled = true;
  if (IDS[s.sp].traffic) Object.assign(r, { post: null, want: away, t: 9, level: r.pos.y - 3, v: r.v * 1.8 });
  else Object.assign(r, { nosy: 0, yaw: away, hurry: 2.3, t: 9, want: r.b.pos.y - (r.sp.breath ? 2 : 9), keep: false, lead: null });
}
function dart() {
  const d = D,
    T = TAGS[d.job.sp];
  if (d.cool > 0) return;
  d.cool = 0.5;
  if (d.tagged) return tip('The tag is on. There is one tag for this dive.', 3);
  const b = reach(d);
  if (!b) return tip(`No ${IDS[d.job.sp].name.toLowerCase()} within reach.`, 3);
  if (b.far > T.reach) return tip(`Out of reach. The pole is ${T.reach} m long and the spot is ${b.far.toFixed(1)} m away.`, 3.5);
  if (b.under) return tip('Not from underneath. Come in level with its back, or above it.', 3.5);
  if (b.off > 0.3) return tip(`Aim ${T.spot}.`, 3.5);
  const mesh = float();
  scene.add(mesh);
  d.tagged = { sp: b.s.sp, k: b.s.k, ref: b.s.ref, mesh };
  stow(d);
  scene.add((d.pole = pole(false)));
  sound.burst(900, 200, 0.12, 0.3, 0.8);
  sound.found();
  // a flinch and a burst of speed, which is what a tagged animal does
  bolt(b.s);
  const named = entry(b.s.sp, b.s.k) || d.photos.get(b.s.sp + ':' + b.s.k)?.q >= 0.4;
  note('Tag on', named ? 'It flinched and swam off, as they do. The tag will report by satellite each time it surfaces.' : 'It flinched and swam off, as they do. You have no photograph of this one, so nobody will know who carries the tag.', 8);
}

// ---- a turtle in a ghost net ----
// A piece of lost fishing net goes on catching for years. The turtle in this one cannot get up to breathe.
const STRANDS = [['round the left front flipper', 0.42, 0.02, 0.22], ['round the right front flipper', -0.42, 0.02, 0.22], ['round the neck', 0, 0.06, 0.44], ['across the shell', 0.05, 0.2, -0.02], ['round a hind flipper', 0.2, 0.02, -0.44]];
function tangle(d) {
  const at = F.at;
  let x = at.x + 28,
    z = at.z;
  for (let i = 0; i < 12; i++) {
    const a = Math.random() * 6.283,
      r = rand(24, 36);
    x = at.x + Math.sin(a) * r;
    z = at.z + Math.cos(a) * r;
    if (ground(x, z) < -7.5) break;
  }
  const yaw = Math.random() * 6.283,
    pos = new THREE.Vector3(x, Math.max(-5, ground(x, z) + 2.5), z),
    list = [],
    rope = [0.5, 0.57, 0.46],
    sag = (u, v) => [u, v, 0.55 * Math.exp(-(u * u + v * v) / 1.1) + 0.12 * Math.sin(u * 1.7 + v)];
  for (let i = 0; i <= 10; i++) for (let j = 0; j < 7; j++) list.push([sag(-2.5 + i * 0.5, -1.5 + j * 0.5), sag(-2.5 + i * 0.5, -1 + j * 0.5), 0.006, rope, 4]);
  for (let j = 0; j <= 7; j++) for (let i = 0; i < 10; i++) list.push([sag(-2.5 + i * 0.5, -1.5 + j * 0.5), sag(-2 + i * 0.5, -1.5 + j * 0.5), j === 7 ? 0.012 : 0.006, rope, 4]);
  for (let i = 0; i < 5; i++) list.push([[-2.2 + i * 1.1, 2.06, 0.1], [-1.95 + i * 1.1, 2.06, 0.1], 0.05, [0.9, 0.42, 0.08], 8]);
  const mesh = tubes(list),
    turtle = craft('turtle'),
    q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.15, yaw + 1.4, 0.3, 'YXZ'));
  mesh.position.copy(pos);
  mesh.rotation.y = yaw;
  turtle.position.set(0, 0, 0.42).applyAxisAngle(AX.set(0, 1, 0), yaw).add(pos);
  turtle.quaternion.copy(q);
  scene.add(mesh, turtle);
  const L = 1.15,
    cuts = STRANDS.map(([name, cx, cy, cz]) => {
      const p = new THREE.Vector3(cx * L, cy * L, cz * L).applyQuaternion(q).add(turtle.position),
        knot = tubes([[[-0.07, -0.05, 0], [0.07, 0.05, 0], 0.011, [0.95, 0.9, 0.45], 5], [[-0.07, 0.05, 0.01], [0.07, -0.05, 0.01], 0.011, [0.95, 0.9, 0.45], 5], [[0, -0.08, 0.02], [0, 0.08, -0.02], 0.011, [0.95, 0.9, 0.45], 5]]);
      knot.position.copy(p);
      knot.quaternion.copy(q);
      scene.add(knot);
      return { name, p, mesh: knot, cut: false };
    });
  d.net = { pos: turtle.position, yaw, q, mesh, turtle, cuts, left: cuts.length, air: 10, calm: 0, freed: false, lost: false, near: false };
}
function clearNet(d, all) {
  const n = d.net;
  if (!n) return;
  n.turtle.removeFromParent();
  for (const m of [...(all ? [n.mesh] : []), ...n.cuts.map(c => c.mesh)]) {
    m.removeFromParent();
    m.geometry.dispose();
  }
}
function snip() {
  const d = D,
    n = d.net;
  if (d.cool > 0) return;
  d.cool = 0.5;
  if (n.freed || n.lost) return tip(n.freed ? 'It is free. Take the net back to the boat.' : 'The turtle has gone up with your buddy.', 3);
  let best = null;
  for (const c of n.cuts) {
    if (c.cut) continue;
    const far = c.p.distanceTo(cam.position);
    if (!best || far < best.far) best = { c, far, off: Math.acos(clamp(V.copy(c.p).sub(cam.position).normalize().dot(look), -1, 1)) };
  }
  if (best.far > 1.5) return tip(`Too far to reach. The nearest strand is ${best.far.toFixed(1)} m away.`, 3);
  if (best.off > 0.42) return tip('Look at the strand you mean to cut: the pale knots.', 3);
  if (me.speed > 0.25) return tip('Hold still first. Shears next to a flipper need a steady hand.', 3);
  best.c.cut = true;
  best.c.mesh.removeFromParent();
  n.left--;
  sound.burst(2600, 700, 0.06, 0.3, 1.2);
  if (n.left) return tip(`Cut: the strand ${best.c.name}. ${n.left} to go.`, 4);
  // free: it goes up for air, and the net comes home with you
  n.freed = true;
  clearNet(d, true);
  n.free = traffic.put('turtle', undefined, n.pos.x, n.pos.y, n.pos.z, n.yaw, { v: 0.75, level: -0.7 });
  n.up = 16;
  sound.found();
  d.hush = d.t + 11;
  note('Free', 'It goes straight up for a breath. You have bundled up the net: a net left in the sea goes on catching for years. Photograph the turtle if it lets you, then head back.', 10);
}

// ---- animals coming past ----
function arrive(d) {
  const here = Object.keys(WHERE).filter(sp => WHERE[sp].includes(d.site));
  if (!here.length) return (d.wait = 60);
  const sp = d.job.sp && Math.random() < 0.8 ? d.job.sp : here[Math.floor(Math.random() * here.length)],
    I = IDS[sp],
    present = I.traffic ? traffic.all.filter(o => o.kind === sp && !o.fled).length : life.all.filter(n => n.sp.id === sp && !n.fled).length;
  d.made[sp] ||= 0;
  if (present || d.made[sp] >= 9) return (d.wait = 14);
  const n = Math.round(rand(...GROUP[sp]));
  for (let go = 0; go < 8; go++) {
    const a = me.yaw + rand(-1.1, 1.1) + (go > 4 ? Math.PI : 0),
      R = rand(40, 52),
      x = me.pos.x + Math.sin(a) * R,
      z = me.pos.z + Math.cos(a) * R,
      g = ground(x, z),
      L = I.traffic ? 2 : BY[sp].len;
    if (-g < (LOW[sp] ? 4 : L * 0.8 + 4)) continue;
    const y = LOW[sp] ? g + rand(...LOW[sp]) : Math.max(-rand(...SWIM[sp]) - (sp === 'manta' ? 0 : 0), g + L * 0.5 + 1),
      // it heads past you, not at you
      side = (Math.random() < 0.5 ? -1 : 1) * rand(5, 10),
      yaw = Math.atan2(me.pos.x - x, me.pos.z - z) + Math.atan2(side, R);
    if (I.traffic) for (let i = 0; i < n; i++) traffic.put(sp, undefined, x + i * 4, Math.min(y, -1.2), z + i * 3, yaw + rand(-0.3, 0.3), { v: sp === 'manta' ? 1.0 : 0.55 });
    else {
      let lead = null;
      for (let i = 0; i < n; i++) {
        const off = new THREE.Vector3(rand(-1, 1) * L * 2.2, rand(-0.5, 0.5) * L, rand(-1, 1) * L * 2.5);
        P.set(x, y, z);
        if (i) P.add(off);
        P.y = Math.min(P.y, -L * 0.2 - 0.5);
        life.add(BY[sp], P.clone(), yaw, { sea: seaName(), keep: true, off, nosy: i ? 0 : 4, pod: i ? 1 : 0 }).then(q => {
          if (!q) return;
          if (i === 0) lead = q;
          else q.lead = () => lead;
        });
      }
    }
    d.made[sp] += n;
    d.wait = rand(50, 85);
    return;
  }
  d.wait = 10;
}
function meet(d, dt) {
  for (const n of life.all)
    if (IDS[n.sp.id] && n.who == null) {
      const h = (d.here[n.sp.id] ||= new Set());
      h.add((n.who = who(n.sp.id, h)));
    }
  for (const o of traffic.all)
    if (IDS[o.kind]?.traffic && o.who == null) {
      const h = (d.here[o.kind] ||= new Set());
      h.add((o.who = who(o.kind, h)));
    }
  if ((d.wait -= dt) < 0) arrive(d);
  for (const s of subjects()) {
    const I = IDS[s.sp],
      r = s.ref;
    // how far you are from the nearest part of its body
    AX.set(0, 0, 1).applyQuaternion(s.rot);
    V.copy(me.pos).sub(s.pos);
    const t = clamp(V.dot(AX), -s.L / 2, s.L / 2),
      gap = V.addScaledVector(AX, -t).length() - s.L * 0.09;
    if (gap < 28 && !d.said[s.sp] && d.t > (d.hush || 0)) {
      d.said[s.sp] = 1;
      note(I.name, `${I.part} is what names it. Keep ${I.room} m of water between you.`, 7);
    }
    // an animal that comes over to look at you is welcome. It is the diver closing in that drives it off
    const closing = me.vel.dot(V.copy(s.pos).sub(me.pos).normalize());
    if (!r.fled && ((gap < I.room * (d.tool === 'pole' ? 0.25 : 0.45) && closing > 0.12) || (gap < I.room * 2 && me.sprinting && closing > 0.3))) {
      d.spooked++;
      bolt(s);
      tip(`Too close. The ${I.name.toLowerCase()} has turned away. Hang back ${I.room} m and let it come to you.`, 6);
    }
  }
}

// ---- once a frame ----
export function update(dt) {
  const d = D;
  if (!d) return;
  d.t += dt;
  d.cool -= dt;
  d.acc += dt;
  if (d.acc > 0.25) {
    me.breathe((d.acc * S.clock) / 60, water.temp(me.depth), S.cert);
    d.acc = 0;
  }
  if (me.out) {
    // breathing out: a rush of bubbles past the mask
    // they leave the regulator beside your cheek and rise behind the mask, so you see them only when you look up
    fx.bubbles(P.copy(me.pos).addScaledVector(look, -0.28).add(V.set(look.z, 0, -look.x).multiplyScalar(0.16)).setY(me.pos.y + 0.12), 7, 0.14);
    sound.burst(520, 240, 1.0, 0.11, 0.5);
    sound.burst(2600, 2200, 0.7, 0.035, 2, 1.6);
  }
  meet(d, dt);
  if (d.tape >= 0 && !d.taped) {
    const [s, off, h] = reef.along(me.pos.x, me.pos.y, me.pos.z);
    if (d.tool === 'slate' && off < 4.5 && h < 8) {
      if (!d.started && s < 4) {
        d.started = true;
        tip('Count every fish within 2.5 m of the tape. Slowly: wary fish bolt.', 6);
      }
      if (d.started) d.tape = Math.max(d.tape, s);
    }
    if (d.started && d.tape > TAPE - 1.3) {
      d.taped = true;
      sound.found();
      note('Count complete', 'You have swum the whole tape. Head back to the line and come up slowly.', 7);
      slate();
    }
  }
  if (d.tool === 'camera') {
    const b = (d.best = finder(d)),
      v = $('view');
    v.classList.toggle('good', !!b && b.q >= 0.4);
    $('hint').textContent = !b ? 'No animal in the frame' : b.q >= 0.7 ? 'Sharp. Take it.' : b.q >= 0.4 ? `Usable. ${b.why}` : b.why || 'Nearly';
  } else if (d.tool === 'pole') {
    const b = d.tagged ? null : reach(d),
      T = TAGS[d.job.sp];
    $('aim').textContent = d.tagged ? 'Tag placed' : !b ? '' : b.far > T.reach ? `The spot is ${b.far.toFixed(1)} m away. The pole reaches ${T.reach} m` : b.under ? 'Too low: come up level with its back' : b.off > 0.3 ? `Aim ${T.spot}` : 'In reach. Place the tag';
  } else if (d.tool === 'shears') {
    const n = d.net,
      c = n.freed || n.lost ? null : n.cuts.filter(c => !c.cut).sort((a, b) => a.p.distanceTo(cam.position) - b.p.distanceTo(cam.position))[0],
      far = c ? c.p.distanceTo(cam.position) : 0;
    $('aim').textContent = !c ? '' : far > 6 ? '' : far > 1.5 ? `The strand ${c.name}: ${far.toFixed(1)} m. Get within arm\u2019s reach` : me.speed > 0.25 ? 'Hold still' : `The strand ${c.name}: cut it`;
  } else if (d.tool === 'slate') {
    const f = reef.aim(cam.position, look);
    $('aim').textContent = !f ? '' : `${f.k.name}, about ${Math.max(5, Math.round((f.len * 100) / 5) * 5)} cm${f.counted ? ' (counted)' : reef.inside(f.x, f.y, f.z) ? '' : ' (outside the belt)'}`;
  }
  if (d.pole) {
    d.pole.position.copy(cam.position);
    d.pole.quaternion.copy(cam.quaternion);
  }
  const g = d.tagged;
  if (g?.mesh) {
    // the tag rides on its animal until the sea tidies the animal away
    const r = g.ref,
      T = TAGS[g.sp];
    if (!(r.b ? life.all : traffic.all).includes(r)) {
      g.mesh.removeFromParent();
      g.mesh.geometry.dispose();
      g.mesh = null;
    } else {
      if (r.b) g.mesh.quaternion.copy(r.b.rot);
      else g.mesh.quaternion.setFromEuler(E.set(-r.pitch, r.yaw, r.roll || 0));
      const L = r.b ? r.sp.len : r.L;
      g.mesh.position
        .set(0, T.up * L, T.at * L)
        .applyQuaternion(g.mesh.quaternion)
        .add(r.b ? r.b.pos : r.pos);
    }
  }
  const net = d.net;
  if (net && !net.freed && !net.lost) {
    const far = net.pos.distanceTo(me.pos);
    // its last breath is running out, faster if it is frightened
    net.air -= (dt * S.clock) / 60;
    net.calm -= dt;
    if (far < 4 && me.speed > 0.6 && net.calm < 0) {
      net.calm = 6;
      net.air -= 0.75;
      tip('It is thrashing. Slow right down: a frightened turtle burns through its air.', 5);
    }
    if (far < 12 && !net.near) {
      net.near = true;
      d.hush = d.t + 10;
      note('Green turtle, tangled', 'Five strands hold it. Come in slowly, take out the shears, and cut each pale knot from close up.', 9);
    }
    net.turtle.quaternion.copy(net.q).multiply(Q.setFromEuler(E.set(0, 0, Math.sin(d.t * (net.calm > 0 ? 9 : 2.6)) * (net.calm > 0 ? 0.16 : 0.05))));
    if (net.air <= 0) {
      net.lost = true;
      clearNet(d, true);
      d.hush = d.t + 11;
      note('Out of time', 'Your buddy has lifted the turtle to the surface, net and all, so that it can breathe. The vet on shore will have to finish the job.', 10);
    }
  }
  if (net?.free && net.up > 0) {
    // first of all it wants air
    net.up -= dt;
    net.free.level = -0.7;
    net.free.t = 2;
  }
  if (me.wet && !d.down && me.depth > 2) {
    d.down = true;
    if (!S.told.down) {
      S.told.down = 1;
      tip('The dive computer is bottom left: depth, gas, and how long you can stay.', 7);
    }
  }
  if ((d.hud -= dt) < 0) {
    d.hud = 0.1;
    hud(d);
    if (d.tool === 'slate') slate();
  }
  if (me.end) finish(me.end);
}
const stamp = m => `${Math.floor(m)}:${String(Math.floor((m % 1) * 60)).padStart(2, '0')}`;
function hud(d) {
  const depth = me.depth;
  $('depth').firstChild.textContent = depth.toFixed(1);
  $('ctime').textContent = stamp(me.time);
  const n = $('cndl'),
    deco = me.ceil > 0;
  n.firstChild.textContent = deco ? 'Ceiling' : 'No-stop';
  n.lastChild.textContent = deco ? `${Math.ceil(me.ceil / 3) * 3} m` : me.ndl > 99 ? '99+ min' : `${Math.floor(me.ndl)} min`;
  n.classList.toggle('hot', deco || me.ndl < 5);
  $('ctemp').textContent = `${Math.round(water.temp(depth))} \u00b0C`;
  const g = $('gas');
  g.firstChild.textContent = `${Math.round(me.bar)} bar`;
  g.querySelector('b').style.transform = `scaleX(${clamp(me.bar / 200)})`;
  g.classList.toggle('low', me.bar < 70);
  // one warning at a time, the most urgent first
  let w = '';
  if (deco && depth < me.ceil - 0.6 && me.wet) w = `Above your ceiling: go down to ${Math.ceil(me.ceil / 3) * 3} m`;
  else if (depth > 1.5 && me.rate > 10.5) w = 'Too fast: slow your ascent';
  else if (me.po2 > 1.4) w = 'Too deep for this gas';
  else if (me.bar < RESERVE && me.wet && depth > 0.5) w = 'Reserve gas: surface now';
  else if (deco) w = `Decompression stop: stay below ${Math.ceil(me.ceil / 3) * 3} m`;
  else if (depth > S.cert + 1.5) w = `Below your ${S.cert} m limit`;
  else if (me.needStop && depth >= STOP[0] && depth <= STOP[1]) w = `Safety stop ${stamp(Math.max(me.stopLeft, 0))}`;
  else if (me.needStop && depth < STOP[0] && me.max > 10) w = 'Safety stop not done: back down to 5 m';
  else if (me.ndl < 4 && depth > 6) w = 'No-stop time nearly gone: go up';
  else if (me.bar < 70 && depth > 0.5) w = 'Low gas: head for the line';
  else if (me.narc > 0.25) w = 'Light-headed: nitrogen narcosis';
  else if (me.stopDone && depth < 8 && depth > 0.5) w = 'Safety stop done: surface slowly';
  if (!w && d.net && !d.net.freed && !d.net.lost) w = `The turtle\u2019s air: ${stamp(Math.max(d.net.air, 0))}`;
  $('warn').textContent = w;
  if (w && w !== d.warned && /Too fast|ceiling|Reserve|Too deep/.test(w)) sound.tone([880, 880], 0.12, 0.1, 'square');
  d.warned = w;
  // the arrow: to the tape while there is a count to do, home to the line once it is time
  const at = F.at,
    home = [at.x + 1.6, Math.max(-5, -depth), at.z, 'The line'];
  let to = null;
  if (d.tape >= 0 && !d.taped) {
    const [x, z] = reef.tape[d.started ? reef.tape.length - 1 : 0];
    to = [x, ground(x, z) + 1, z, d.started ? 'End of the tape' : 'Start of the tape'];
  }
  if (d.net && !d.net.freed && !d.net.lost) to = [d.net.pos.x, d.net.pos.y, d.net.pos.z, 'The turtle'];
  const far = Math.hypot(home[0] - me.pos.x, home[2] - me.pos.z);
  if (!to && (me.bar < 100 || me.ndl < 8 || d.taped || far > 30 || me.up || me.max > 3)) to = far < 3 && depth < 1 ? null : home;
  const f = $('find');
  f.hidden = !to;
  if (to) {
    const dx = to[0] - me.pos.x,
      dz = to[2] - me.pos.z,
      dy = to[1] - me.pos.y,
      a = turn(Math.atan2(dx, dz) - G.look.yaw);
    f.firstChild.style.transform = `rotate(${-a}rad)`;
    f.lastChild.textContent = `${to[3]} ${Math.round(Math.hypot(dx, dz))} m${Math.abs(dy) > 2.5 ? `, ${Math.round(Math.abs(dy))} m ${dy > 0 ? 'up' : 'down'}` : ''}`;
  }
  $('aboard').hidden = !(me.up && me.wet && far < 14);
  $('aboard').textContent = input.touch ? 'Climb aboard' : 'Climb aboard (Enter)';
}

// the dive is over, one way or another
export function finish(how) {
  const d = D;
  if (!d) return;
  D = null;
  input.on = false;
  input.release();
  input.free();
  G.mode = 'menu';
  F.mode = 'base';
  tool('');
  stow(d);
  if (d.net && !d.net.freed && !d.net.lost) clearNet(d, true);
  if (d.tagged?.mesh) {
    d.tagged.mesh.removeFromParent();
    d.tagged.mesh.geometry.dispose();
  }
  for (const id of ['view', 'slate', 'find', 'aboard', 'use']) $(id).hidden = true;
  $('note').classList.remove('on');
  $('tip').classList.remove('on');
  const mean = me.sum / Math.max(me.time, 0.01),
    r = { how, job: d.job, site: d.site, max: me.max, time: me.time, mean, bar: me.bar, o2: me.o2, used: me.used, sac: me.time > 0.5 ? me.used / (pressure(mean) * me.time) : 0, stop: me.stopDone || me.max <= 10, ndl: me.ndl, photos: [...d.photos.values()].sort((a, b) => b.q - a.q), shots: d.shots, sheet: d.sheet, taped: d.taped, truth: d.tape >= 0 && d.started ? reef.truth() : null, spooked: d.spooked, rescue: d.net && { freed: d.net.freed, lost: d.net.lost, left: d.net.left }, tagged: d.tagged && { sp: d.tagged.sp, k: d.tagged.k, shot: d.photos.get(d.tagged.sp + ':' + d.tagged.k)?.q >= 0.4 }, tis: me.tis.p.slice() };
  r.bad = how === 'abort' ? [] : grade({ end: me.end, missed: me.missed, fast: me.fast, max: me.max, stopDone: me.stopDone, over: me.over, bar: me.bar }, S.cert);
  debrief(r);
}
