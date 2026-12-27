// The ROV: a robot on a cable, flown from the research ship. It goes where no diver can:
// to a dead whale on the deep sea floor, and to the hot vents below that.
import * as THREE from '../../vendor/three.module.min.js';
import { ease } from '../util.js';
import { ground } from '../world.js';
import { BY } from '../species.js';
import { G } from '../state.js';
import { cam, dark, encounters, goTo, input, life, sound, terrain, traffic, water } from '../stage.js';
import { note, tip } from '../hud.js';
import { KNOWN } from '../traffic.js';
import { $, el } from './store.js';
import { F, look, me, reef } from './ctx.js';
import { snap } from './dive.js';
import { surfaced } from './base.js';

const LEASH = 120, // metres of tether between the ROV and its cage
  P = new THREE.Vector3(),
  N = new THREE.Vector3();
// how deep each place lies, for the job board. The sea floor is the same every time.
export const DEPTH = { coral: { fall: 990, vent: 1436 }, kelp: { fall: 615, vent: 1136 } };
export const DEEP = {
  fall: {
    name: 'the whale fall',
    tasks: { bones: 'Film the skeleton', eater: 'Film a scavenger at the bones', above: 'Hover over it and film straight down' },
    fact: {
      bones: 'Only bones are left, so this whale died years ago. Sleeper sharks and hagfish strip the meat in months. Then, for decades, bacteria feed on the fat inside the bones, and a whole community lives on the bacteria.',
      eater: 'A bluntnose sixgill. Sharks like this follow the smell of a carcass for kilometres across the dark sea floor.',
      above: 'From straight above, frames can be stitched into one picture and measured. This skeleton is about 12 m long: a small adult whale.',
    },
  },
  vent: {
    name: 'the hot vent',
    tasks: { chimney: 'Film the chimneys', temp: 'Hold the probe in the black smoke', worms: 'Film the tube worms close up' },
    fact: {
      chimney: 'The chimneys build themselves. Hot water full of dissolved metal hits cold sea and the metal drops out as solid sulphide. A young chimney can grow several centimetres in a day.',
      temp: 'Water this hot would boil at the surface. Down here the weight of the sea above keeps it liquid.',
      worms: 'Giant tube worms have no mouth and no gut. Bacteria packed inside them turn the vent\u2019s chemicals into food. The red plume is their gill, gathering what the bacteria need.',
    },
  },
};
const OTHER = { squid: 1, atolla: 1, snailfish: 1 };
let R = null;
export const now = () => R;

export async function launch(job) {
  await dark(true);
  goTo(job.sea);
  life.use();
  traffic.use();
  encounters.use();
  encounters.next = 1e9;
  reef.clear();
  const t = encounters[job.what],
    a = Math.random() * 6.283,
    x = t.pos.x + Math.sin(a) * 30,
    z = t.pos.z + Math.cos(a) * 30,
    yaw = a + Math.PI;
  me.begin(x, z, yaw);
  me.pos.set(x, ground(x, z) + 6, z);
  R = { job, what: job.what, target: t, cage: me.pos.clone(), done: {}, seen: {}, shots: [], t: 0, temp: 0, hold: 0, peak: 0, hud: 0, cool: 0, taut: 0 };
  G.look.yaw = yaw;
  G.look.pitch = -0.15;
  G.snap = true;
  G.mode = 'play';
  F.mode = 'rov';
  F.paused = false;
  input.on = true;
  document.body.classList.remove('menu');
  document.body.classList.add('rovcam');
  $('vsite').textContent = `${DEEP[job.what].name[4].toUpperCase()}${DEEP[job.what].name.slice(5)}`;
  list();
  for (let i = 0; i < 40; i++) if (!terrain.update(me.pos, 6)) break;
  sound.start();
  document.activeElement?.blur();
  dark(false);
  note(`${Math.round(-me.pos.y).toLocaleString('en-US')} metres down`, input.touch ? 'The ROV has left its cage. Left thumb drives where you look, right thumb looks. Tap Film to grab a frame.' : 'The ROV has left its cage. Click the picture, look with the mouse, hold W to drive where you look. F films what is in the frame.', 10);
}
function list() {
  const ul = $('vtasks');
  ul.textContent = '';
  for (const [id, text] of Object.entries(DEEP[R.what].tasks)) ul.append(el('li', R.done[id] ? 'done' : '', text));
}
function mark(id) {
  const r = R;
  r.done[id] = 1;
  r.shots.push({ id, img: snap() });
  list();
  sound.found();
  note(DEEP[r.what].tasks[id], DEEP[r.what].fact[id], 11);
  return true;
}
const inView = p => {
  N.copy(p).project(cam);
  return N.z < 1 && Math.abs(N.x) < 0.82 && Math.abs(N.y) < 0.82;
};
export function grab() {
  const r = R;
  if (!r || r.cool > 0) return;
  r.cool = 0.8;
  sound.tone([1800, 1200], 0.05, 0.1, 'square');
  const t = r.target,
    dx = Math.hypot(me.pos.x - t.pos.x, me.pos.z - t.pos.z),
    up = me.pos.y - t.pos.y,
    far = Math.hypot(dx, up);
  let got = false;
  if (r.what === 'fall') {
    if (inView(P.copy(t.pos).setY(t.pos.y + 0.4)) && far < 10) {
      if (!r.done.above && look.y < -0.8 && dx < 4 && up > 2.5) got = mark('above');
      else if (!r.done.bones) got = mark('bones');
    }
    if (!got && !r.done.eater && life.all.some(n => n.sp.id === t.eater && n.b.pos.distanceTo(me.pos) < 13 && inView(n.b.pos))) got = mark('eater');
  } else {
    if (!r.done.worms && dx < 4.6 && up < 2.2 && inView(P.copy(t.pos).setY(t.pos.y + 0.6))) got = mark('worms');
    else if (!r.done.chimney && far < 16 && dx > 3 && inView(P.copy(t.pos).setY(t.pos.y + 2.6))) got = mark('chimney');
  }
  // anything else alive in the frame goes in the log
  const fresh = [];
  for (const n of life.all) if (!r.seen[n.sp.id] && n.b.pos.distanceTo(me.pos) < 13 + n.sp.len && inView(n.b.pos)) fresh.push([n.sp.id, n.sp.name]);
  for (const o of traffic.all) if (OTHER[o.kind] && !r.seen[o.kind] && o.pos.distanceTo(me.pos) < 14 && inView(o.pos)) fresh.push([o.kind, KNOWN[o.kind][0]]);
  for (const [id, name] of fresh) {
    r.seen[id] = 1;
    if (!got) tip(`${name} on film.`, 4);
  }
  if (!got && !fresh.length) tip(r.what === 'fall' && far < 10 && r.done.bones && !r.done.above ? 'For the mosaic, hover a few metres over the bones and look straight down.' : 'Nothing new in the frame.', 3.5);
}
export function update(dt) {
  const r = R;
  if (!r) return;
  r.t += dt;
  r.cool -= dt;
  // thrusters: gentle, and slow to stop
  const want = input.swim ? (input.puff ? 1.25 : 0.8) : 0;
  me.vel.set(ease(me.vel.x, look.x * want, 1.5, dt), ease(me.vel.y, look.y * want, 1.5, dt), ease(me.vel.z, look.z * want, 1.5, dt));
  me.pos.addScaledVector(me.vel, dt);
  const g = ground(me.pos.x, me.pos.z);
  if (me.pos.y < g + 0.45) {
    me.pos.y = g + 0.45;
    me.vel.y = Math.max(me.vel.y, 0);
  }
  const out = me.pos.distanceTo(r.cage);
  if (out > LEASH) {
    me.pos
      .sub(r.cage)
      .multiplyScalar(LEASH / out)
      .add(r.cage);
    me.vel.multiplyScalar(0.4);
    if (!r.taut) tip('That is all the tether there is. The cage is behind you.', 4);
    r.taut = 1;
  } else if (out < LEASH - 6) r.taut = 0;
  me.speed = me.vel.length();
  // the probe: sea water down here is a degree or two above freezing, and the smoke is hot enough to melt lead
  const cold = water.temp(-me.pos.y);
  let T = cold;
  if (r.what === 'vent' && r.target.mesh)
    for (const [x, y, z] of r.target.mesh.userData.tops) {
      const rise = me.pos.y - (r.target.pos.y + y),
        off = Math.hypot(me.pos.x - r.target.pos.x - x, me.pos.z - r.target.pos.z - z);
      if (rise > -0.5 && rise < 7) T = Math.max(T, cold + (250 + r.target.floor * 0.05) * Math.exp(-((off / (0.4 + Math.max(rise, 0) * 0.13)) ** 2) - Math.max(rise, 0) / 1.2));
    }
  r.temp = ease(r.temp || T, T, 2.2, dt);
  if (r.what === 'vent' && !r.done.temp) {
    if (r.temp > 120) {
      r.hold += dt;
      r.peak = Math.max(r.peak, r.temp);
      if (r.hold > 2.5) {
        mark('temp');
        note(`${Math.round(r.peak)} \u00b0C`, DEEP.vent.fact.temp, 10);
      }
    } else r.hold = 0;
  }
  if ((r.hud -= dt) < 0) {
    r.hud = 0.15;
    const t = r.target,
      dx = t.pos.x - me.pos.x,
      dz = t.pos.z - me.pos.z,
      far = Math.hypot(dx, dz),
      turn = Math.atan2(Math.sin(Math.atan2(dx, dz) - G.look.yaw), Math.cos(Math.atan2(dx, dz) - G.look.yaw)),
      hdg = ((Math.round((G.look.yaw * 180) / Math.PI) % 360) + 360) % 360;
    $('vdepth').textContent = `${Math.round(-me.pos.y).toLocaleString('en-US')} m`;
    $('valt').textContent = `${(me.pos.y - g).toFixed(1)} m`;
    $('vhdg').textContent = `${String(hdg).padStart(3, '0')}\u00b0`;
    $('vtemp').textContent = `${r.temp < 20 ? r.temp.toFixed(1) : Math.round(r.temp)} \u00b0C`;
    $('vline').textContent = `${Math.round(out)} of ${LEASH} m`;
    $('vfind').textContent = far < 7 ? '' : `${DEEP[r.what].name[4].toUpperCase()}${DEEP[r.what].name.slice(5)}: ${Math.round(far)} m ${Math.abs(turn) < 0.5 ? 'ahead' : Math.abs(turn) > 2.4 ? 'behind you' : turn > 0 ? 'to your left' : 'to your right'}`;
  }
}
// back into the cage and up to the ship
export function recover() {
  const r = R;
  if (!r) return;
  R = null;
  input.on = false;
  input.release();
  input.free();
  G.mode = 'menu';
  F.mode = 'base';
  document.body.classList.remove('rovcam');
  $('note').classList.remove('on');
  $('tip').classList.remove('on');
  surfaced({ job: r.job, what: r.what, done: r.done, seen: r.seen, shots: r.shots, peak: Math.round(r.peak), deep: r.target.floor });
}
export const kinds = id => BY[id]?.name || KNOWN[id]?.[0] || id;
