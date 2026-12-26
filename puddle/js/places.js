// Puddle at Sea. This file runs the clock: every frame, and carrying a swim across when the page is updated.
import { PLACES } from './world.js';
import { $, G, body, keep, save } from './state.js';
import { input } from './stage.js';

// ---- place names, and a few tips the first time ----
export const seenPlace = {};
export function showPlace(id, force) {
  if (!force && G.clock - (seenPlace[id] ?? -999) < 90) return;
  seenPlace[id] = G.clock;
  const e = $('place');
  e.textContent = PLACES[id].name;
  e.classList.add('on');
  G.placeTimer = 3.6;
}
export const TIPS = [
  [
    'move',
    () => (input.touch ? 'Drag anywhere to swim.' : '<b>Hold the mouse</b> and he swims towards it. Or use <b>W A S D</b>.'),
  ],
  [
    'jet',
    () =>
      input.touch ? '<b>Hold the button</b> to puff up. Let go to whoosh.' : '<b>Hold Space</b> to puff up. Let go to whoosh.',
  ],
  ['leap', () => 'Point him at the sky and whoosh to jump right out of the water.'],
  ['eyes', () => 'Watch his eyes. If he keeps looking to one side, turn that way to find a friend.'],
  ['skip', () => 'Stay puffed up as you come down and he’ll skip across the water.'],
];
export let tipWait = 3.2,
  tipShown = 0;
export function done(id) {
  if (save.tips[id]) return;
  save.tips[id] = 1;
  keep();
  if (G.tip === id) {
    $('tip').classList.remove('on');
    G.tip = null;
    tipWait = 2.4;
  }
}
export function tips(dt) {
  if (G.tip) {
    tipShown += dt;
    if (G.tip === 'eyes' && tipShown > 8) done('eyes');
    else if (tipShown > 26) {
      $('tip').classList.remove('on');
      G.tip = null;
      tipWait = 30;
    }
    return;
  }
  if (G.cardTimer > 0 || G.drifting) return;
  tipWait -= dt;
  if (tipWait > 0) return;
  const next = TIPS.find(t => !save.tips[t[0]] && !(t[0] === 'skip' && !save.tips.leap));
  if (!next) {
    tipWait = 99;
    return;
  }
  G.tip = next[0];
  tipShown = 0;
  $('tip').innerHTML = next[1]();
  $('tip').classList.add('on');
}
export function words(touch) {
  body.classList.toggle('touch', touch);
  $('how').textContent = touch
    ? 'Drag to swim. Hold the button to puff up, let go to whoosh.'
    : 'Hold the mouse to swim towards it, or use W A S D. Hold Space to puff up, let go to whoosh.';
  const K = touch
    ? [
        ['Drag', 'Swim and steer'],
        ['Hold the button', 'Puff up. He floats, and gets bouncy'],
        ['Let go', 'Whoosh'],
      ]
    : [
        ['Hold the mouse', 'Swim towards it'],
        ['W A S D', 'Swim, turn and back up. Move the mouse to steer'],
        ['E and Q', 'Up and down'],
        ['Hold Space', 'Puff up. He floats, and gets bouncy'],
        ['Let go', 'Whoosh'],
        ['F9 or H', 'Hide the buttons'],
      ];
  $('keys').replaceChildren(
    ...K.flatMap(([a, b]) => {
      const t = document.createElement('dt'),
        d = document.createElement('dd');
      t.textContent = a === 'F9 or H' ? 'H' : a;
      d.textContent = b;
      return [t, d];
    }),
  );
}
