// Puddle at Sea. This file runs the clock: every frame, and carrying a swim across when the page is updated.
import { Sound } from './sound.js';

export const $ = id => document.getElementById(id),
  body = document.body;
export const TEST = location.hash === '#test';

// ---- what gets remembered between visits ----
export const KEY = 'puddle-at-sea-1',
  fresh = { met: {}, stay: {}, sound: true, music: true, flip: false, tips: {}, skips: 0 };
export let save = { ...fresh };
try {
  const s = JSON.parse(localStorage.getItem(KEY) || 'null');
  if (s && typeof s === 'object') save = { ...fresh, ...s, met: { ...s.met }, stay: { ...s.stay }, tips: { ...s.tips } };
} catch {
  /* private window: play without saving */
}
export const keep = () => {
  try {
    localStorage.setItem(KEY, JSON.stringify(save));
  } catch {
    /* same */
  }
};
export const small = matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 900;
export const sound = new Sound();
sound.on = save.sound;
sound.tunes = save.music;
// what changes as you play
export const G = { mode: 'title', hour: 0.62, hourTo: null, drifting: false, last: 0, clock: 0, sharp: 1, fades: 0, launch: 0, tip: null, moved: 0, here: null, archRun: 0, archAt: -99, inShell: 0, placeTimer: 0, skipTimer: 0, cardTimer: 0, halfway: null } // launch: he sets off by himself, puff, then whoosh. tip: the tip on screen;
