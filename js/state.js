// What every part of the game needs to know: what is saved on this device, and what is going on right now.
import { BY } from './species.js';

export const $ = id => document.getElementById(id),
  STEP = 1 / 60,
  phone = matchMedia('(pointer: coarse)').matches && Math.min(innerWidth, innerHeight) < 820;

// ---- what is remembered between visits, on this device ----
const saved = (() => {
  try {
    return JSON.parse(localStorage.getItem('deep-time') || '{}');
  } catch {
    return {};
  }
})();
export const open = new Set(saved.open || []), // extinct animals you have unlocked
  met = new Set(saved.met || []); // everything you have already been told about
export function unlocked(sp) {
  return sp.kind !== 'extinct' || open.has(sp.id);
}
const first = BY[saved.pick] && unlocked(BY[saved.pick]) ? saved.pick : 'greatwhite';

// ---- what is going on now ----
export const G = {
  me: null, // the body you steer
  an: null, // how it looks
  mode: 'menu',
  view: 0,
  fast: false,
  playing: null, // the animal of the swim you can go back to
  token: 0,
  past: null, // where you came from, while you are in an ancient sea
  shade: 0,
  time: 0,
  snap: true, // the camera jumps straight to its place on the next frame
  swam: false,
  ride: false, // going down the trench with the submersible
  field: false, // the marine biologist game is running on this engine, and keeps its own records
  look: { yaw: 0, pitch: 0 }, // where you are looking, which is where the animal heads when you swim
  pick: first, // the animal chosen in the main menu
  kind: BY[first].kind, // the open tab of the main menu
  mute: !!saved.mute,
  quality: ['low', 'medium', 'high'].includes(saved.quality) ? saved.quality : 'auto', // how much the picture asks of the device
  fps: !!saved.fps, // show frames a second while you swim
  feel: [0.6, 1, 1.5].includes(saved.feel) ? saved.feel : 1, // how far a drag turns your view: slow, normal, fast
  flip: !!saved.flip, // drag down to look up
  sky: ['day', 'night'].includes(saved.sky) ? saved.sky : 'cycle', // whether time passes, or it is always day or always night
  wild: saved.wild !== false, // storms and currents
  hour: 0.42, // time of day, 0 at midnight, 0.5 at noon
};
export const keep = () => {
  try {
    localStorage.setItem('deep-time', JSON.stringify({ open: [...open], met: [...met], pick: G.pick, mute: G.mute, quality: G.quality, fps: G.fps, feel: G.feel, flip: G.flip, sky: G.sky, wild: G.wild }));
  } catch {
    /* private window: nothing is kept */
  }
};
