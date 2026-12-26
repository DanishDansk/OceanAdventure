// The main menu: the tabs, the strip of animals to choose from, and the card about the one you chose.
import { kmh } from './util.js';
import { FOSSILS, SEAS } from './world.js';
import { BY, KINDS, SPECIES } from './species.js';
import { $, G, keep, unlocked } from './state.js';
import { become } from './session.js';

const COLS = 8,
  ORDER = SPECIES.map(s => s.id),
  kilos = m => (m >= 1000 ? `${m >= 20000 ? Math.round(m / 1000) : (m / 1000).toFixed(1)} t` : m >= 10 ? `${Math.round(m / (m > 100 ? 10 : 1)) * (m > 100 ? 10 : 1)} kg` : `${m.toFixed(1)} kg`),
  sprite = (id, w) => {
    const i = ORDER.indexOf(id);
    return `background-size:${w * COLS}px auto;background-position:${-(i % COLS) * w}px ${-Math.floor(i / COLS) * w * (104 / 256)}px`;
  };
export function tabs() {
  $('tabs').innerHTML = KINDS.map(([k, n]) => `<button data-k="${k}" aria-pressed="${k === G.kind}">${n} ${SPECIES.filter(s => s.kind === k).length}</button>`).join('');
}
export function strip() {
  const w = innerWidth <= 700 ? 104 : 128;
  $('strip').innerHTML = SPECIES.filter(s => s.kind === G.kind)
    .map(s => `<li tabindex="0" role="option" data-id="${s.id}" aria-selected="${s.id === G.pick}" class="${unlocked(s) ? '' : 'lock'}"><i style="${sprite(s.id, w)}"></i>${unlocked(s) ? s.name : 'Locked'}</li>`)
    .join('');
  const li = $('strip').querySelector('[aria-selected=true]');
  if (li) $('strip').scrollLeft = li.offsetLeft - $('strip').clientWidth / 2 + li.offsetWidth / 2;
}
const DIVER = '<path d="M3 24c8-5 17-6 26-5l9-4c5-2 8 0 9 3l12 2 26 1 16-4 4 3-15 7-32 3-28 0c-9 1-17-1-27-6z"/>';
export function card() {
  const sp = BY[G.pick],
    ok = unlocked(sp),
    est = k => (sp.guess.includes(k) ? ' <small>est.</small>' : ''),
    head = G.me && G.me.sp === sp ? G.me : null;
  $('name').textContent = ok ? sp.name : 'Locked';
  $('latin').textContent = ok ? sp.latin + (sp.when ? `, ${sp.when}` : '') : BY[G.pick].when;
  const f = FOSSILS.find(q => q.id === sp.id);
  $('fact').textContent = ok
    ? sp.fact
    : `Its fossil lies ${f.floor.toLocaleString('en')} m down in the ${SEAS[f.sea].name === 'Coral island' ? 'sea off the coral island' : SEAS[f.sea].name === 'Kelp coast' ? 'canyon off the kelp coast' : 'Arctic'}. Dive to it and you will meet the living animal. ${reach(f)}`;
  const s = $('scale');
  s.className = ok ? '' : 'lock';
  const room = Math.min(($('card').clientWidth || 380) - 24, 380),
    px = Math.min(room / (Math.max(sp.len, 1.9) + 2.4), 60, 190 / sp.len),
    w = sp.len * px * 1.06,
    h = (w * 104) / 256;
  s.innerHTML = `<i style="width:${w}px;height:${h}px;left:0;bottom:0;${sprite(sp.id, w)}"></i><svg viewBox="0 0 104 36" style="left:${w + 10}px;width:${1.9 * px}px;bottom:${h * 0.38}px">${DIVER}</svg>`;
  s.style.height = Math.max(30, h) + 'px';
  const row = (t, v) => `<div><dt>${t}</dt><dd>${v}</dd></div>`;
  $('nums').innerHTML = ok
    ? row('Length', `${sp.len} m${est('size')}`) + (head ? row('Weight', kilos(head.mass) + est('size')) : '') + row('Top speed', kmh(sp.burst) + est('burst')) + row('Cruises at', kmh(sp.cruise) + est('cruise')) + (sp.deep ? row('Deepest record', `${sp.deep.toLocaleString('en')} m${est('deep')}`) : '') + (sp.breath ? row('Longest breath', `${sp.breath} min${est('breath')}`) : '')
    : '';
  $('how').textContent = ok ? `The species grows to about ${sp.grows} m. ${sp.id === 'epaulette' ? 'Swim along the bottom to walk.' : sp.whale ? 'Has to come up for air.' : sp.rest ? 'Can stop and rest on the bottom.' : 'Has to keep swimming to breathe.'}` : '';
  $('swim').textContent = ok ? 'Swim' : 'Locked';
  $('swim').disabled = !ok || !head;
  $('resume').hidden = !(G.playing && G.me && G.playing === G.me && G.swam);
  $('swim').textContent = ok ? (G.playing === G.me && G.swam && G.me ? 'Start again' : 'Swim') : 'Locked';
}
function reach(f) {
  const l = SPECIES.filter(s => s.kind !== 'extinct' && s.sea === f.sea && s.deep > f.floor)
    .sort((a, b) => b.cruise - a.cruise)
    .slice(0, 3)
    .map(s => s.name.toLowerCase().replace('cuvier', 'Cuvier').replace('greenland', 'Greenland'));
  return `Good divers for it: ${l.slice(0, -1).join(', ')} or ${l[l.length - 1]}.`;
}
export function choose(id) {
  if (!BY[id]) return;
  G.pick = id;
  if (BY[id].kind !== G.kind) {
    G.kind = BY[id].kind;
    tabs();
    strip();
  }
  for (const li of $('strip').children) {
    const on = li.dataset.id === id;
    li.setAttribute('aria-selected', on);
    if (on) $('strip').scrollTo({ left: li.offsetLeft - $('strip').clientWidth / 2 + li.offsetWidth / 2, behavior: 'smooth' });
  }
  card();
  if (!G.me || G.me.sp.id !== id) become(id);
  if (unlocked(BY[id])) keep();
}
export const step = d => {
  const l = SPECIES.filter(s => s.kind === G.kind);
  choose(l[(l.findIndex(s => s.id === G.pick) + d + l.length) % l.length].id);
};
