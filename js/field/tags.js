// Satellite tags: where on the animal the dart goes, and what the tag sends home afterwards.
import { clamp } from '../util.js';
import { BY } from '../species.js';
import { IDS, entry, label } from './id.js';
import { SITES } from './sites.js';
import { S, el } from './store.js';
import { tubes } from './parts.js';

export const RESERVE_KM = 10; // how far the marine reserve reaches from the station
// at, up: where the tag goes, in body lengths from the middle of the animal. step: kilometres in a day.
// turn: how much its heading wanders. home: how hard it is pulled back to where it was tagged.
// deep: the deepest dive of a day, as [share of days up to here, from, to] in metres.
export const TAGS = {
  whaleshark: {
    at: -0.05, up: 0.105, reach: 2.6, step: 26, turn: 0.55, home: 0, deep: [[0.68, 40, 200], [0.94, 200, 900], [1, 900, 1900]],
    spot: 'just below the first dorsal fin',
    how: 'Swim level with its back and place the dart in the thick skin just below the first dorsal fin. The tag trails behind on a short tether.',
    fact: 'Tagged whale sharks have crossed whole oceans, and one was logged at 1,928 m. A reserve around one island covers a few days of such a life.',
  },
  manta: {
    at: -0.08, up: 0.045, reach: 2.4, step: 9, turn: 1.3, home: 0.34, deep: [[0.6, 15, 80], [0.93, 80, 300], [1, 300, 670]],
    spot: 'on its back, behind the head and off to one side',
    how: 'Come in above and behind it and place the dart in the muscle of the back, to one side of the spine.',
    fact: 'Reef mantas keep to a home range a few tens of kilometres across and return to the same cleaning stations for decades, but at night some dive hundreds of metres down the reef wall to feed.',
  },
  greatwhite: {
    at: 0.07, up: 0.12, reach: 2.6, step: 78, turn: 0.16, home: 0, stay: [4, 9], deep: [[0.6, 20, 90], [0.9, 90, 500], [1, 500, 1200]],
    spot: 'at the base of the dorsal fin',
    how: 'Stay near the bottom, let it pass, and place the dart in the muscle at the base of the dorsal fin as it goes by. In real work this is nearly always done from the boat.',
    fact: 'White sharks tagged at seal colonies stay for weeks, then leave for the open ocean and dive past a thousand metres. Many come back to the same rocks the next autumn.',
  },
};
const rnd = seed => () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);

// the tag as it rides on the animal: a tether, a float and an aerial
export const float = () =>
  tubes([
    [[0, 0, 0], [0, 0.05, -0.42], 0.004, [0.1, 0.1, 0.1], 4],
    [[0, 0.05, -0.42], [0, 0.06, -0.62], 0.026, [0.92, 0.42, 0.06], 8],
    [[0, 0.06, -0.62], [0, 0.2, -0.74], 0.003, [0.1, 0.1, 0.1], 4],
  ]);

// the pole as you hold it: it reaches forward from your right hand, with the tag riding at the tip until it is placed
export const pole = loaded =>
  tubes([
    [[0.24, -0.3, -0.25], [0.03, -0.06, -2.5], 0.011, [0.5, 0.52, 0.54]],
    [[0.03, -0.06, -2.5], [0.02, -0.05, -2.6], 0.005, [0.75, 0.76, 0.78], 4],
    ...(loaded ? [[[0.04, -0.045, -2.32], [0.05, -0.035, -2.5], 0.022, [0.92, 0.42, 0.06], 8]] : []),
  ]);

export function fit(sp, k, site, photographed) {
  const T = TAGS[sp],
    seed = (Math.random() * 2 ** 31) | 0,
    r = rnd(seed),
    a = entry(sp, k);
  S.tags.push({ sp, k, known: a || photographed ? 1 : 0, day: S.day, site, seed, h: r() * 6.283, life: 9 + Math.floor(r() * 14), stay: T.stay ? T.stay[0] + Math.floor(r() * (T.stay[1] - T.stay[0] + 1)) : 0, pts: [[0, 0, 12]], off: 0 });
}
// a night has passed: every tag still on its animal reports in
export function advance() {
  for (const t of S.tags) {
    if (t.off) continue;
    const T = TAGS[t.sp],
      r = rnd(t.seed + t.pts.length * 7919),
      last = t.pts[t.pts.length - 1],
      near = t.pts.length <= t.stay;
    if (t.stay && t.pts.length === t.stay + 1) t.h = -1.57 + (r() - 0.5) * 0.7; // it leaves the coast for the open ocean
    t.h += (r() - 0.5) * 2 * (near ? 2.5 : T.turn);
    const km = near ? 2 + r() * 6 : T.step * (0.45 + r() * 1.1),
      pull = near ? 0.5 : T.home,
      x = (last[0] + Math.sin(t.h) * km) * (1 - pull),
      y = (last[1] + Math.cos(t.h) * km) * (1 - pull),
      q = near ? r() * 0.6 : r(),
      band = T.deep.find(b => q <= b[0]),
      deep = Math.min(Math.round(band[1] + r() * (band[2] - band[1])), BY[t.sp]?.deep || 9999);
    t.pts.push([+x.toFixed(1), +y.toFixed(1), deep]);
    if (t.pts.length > t.life) t.off = S.day;
  }
}
export const title = t => {
  const a = entry(t.sp, t.k);
  return a && t.known ? label(t.sp, a) : `${IDS[t.sp].name}, not in the catalogue`;
};
export function stats(t) {
  let km = 0,
    far = 0,
    deep = 0,
    inside = 0;
  t.pts.forEach((p, i) => {
    if (i) km += Math.hypot(p[0] - t.pts[i - 1][0], p[1] - t.pts[i - 1][1]);
    const d = Math.hypot(p[0], p[1]);
    far = Math.max(far, d);
    deep = Math.max(deep, p[2]);
    if (d <= RESERVE_KM) inside++;
  });
  return { days: t.pts.length - 1, km: Math.round(km), far: Math.round(far), deep, inside, share: inside / t.pts.length };
}
export function reading(t) {
  const s = stats(t),
    name = IDS[t.sp].name.toLowerCase();
  if (s.days < 3) return 'Too early to say anything. A track needs days.';
  if (s.share > 0.75) return `So far the reserve holds nearly all of this ${name}\u2019s days. For an animal that stays this close to home, a reserve this size does real work.`;
  if (s.share > 0.35) return `It spent ${s.inside} of ${t.pts.length} days inside the reserve and the rest outside, where nothing protects it. The reserve covers part of its range, not all of it.`;
  return `It was inside the reserve on ${s.inside} of ${t.pts.length} days and is now ${Math.round(Math.hypot(t.pts[t.pts.length - 1][0], t.pts[t.pts.length - 1][1]))} km away. An animal that travels like this cannot be protected by one reserve: it needs rules along its whole route.`;
}
// a chart of one track: the station in the middle, the reserve as a ring, a dot for each day
export function chart(t) {
  const c = el('canvas', 'chart'),
    W = (c.width = 640),
    H = (c.height = 360),
    g = c.getContext('2d'),
    s = stats(t),
    kelp = SITES[t.site].sea === 'kelp',
    span = Math.max(s.far * 1.15, RESERVE_KM * 1.6),
    k = Math.min(W, H) / 2 / span,
    X = x => W / 2 + x * k,
    Y = y => H / 2 - y * k;
  g.fillStyle = '#05283a';
  g.fillRect(0, 0, W, H);
  // land: an island in the coral sea, a coast to the east on the kelp coast
  g.fillStyle = '#2d4a3c';
  g.beginPath();
  if (kelp) {
    g.moveTo(X(4), 0);
    for (let y = 0; y <= H; y += 12) g.lineTo(X(4 + Math.sin(y * 0.021) * 1.5 + Math.sin(y * 0.007) * 3), y);
    g.lineTo(W, H);
    g.lineTo(W, 0);
  } else for (let a = 0; a < 6.3; a += 0.3) g.lineTo(X(Math.sin(a) * (2.6 + Math.sin(a * 3) * 0.7)), Y(Math.cos(a) * (2 + Math.cos(a * 2) * 0.5)));
  g.fill();
  g.strokeStyle = 'rgba(180,230,220,.6)';
  g.setLineDash([6, 6]);
  g.lineWidth = 1.5;
  g.beginPath();
  g.arc(X(0), Y(0), RESERVE_KM * k, 0, 6.3);
  g.stroke();
  g.setLineDash([]);
  g.font = '13px Archivo, sans-serif';
  g.fillStyle = 'rgba(180,230,220,.8)';
  if (RESERVE_KM * k > 40) g.fillText('Marine reserve', X(0) - 42, Y(RESERVE_KM) - 6);
  g.strokeStyle = '#ffb347';
  g.lineWidth = 2;
  g.lineJoin = 'round';
  g.beginPath();
  t.pts.forEach((p, i) => (i ? g.lineTo(X(p[0]), Y(p[1])) : g.moveTo(X(p[0]), Y(p[1]))));
  g.stroke();
  t.pts.forEach((p, i) => {
    const end = i === t.pts.length - 1;
    g.fillStyle = end ? '#fff' : '#ffb347';
    g.beginPath();
    g.arc(X(p[0]), Y(p[1]), end ? 5 : 2.6, 0, 6.3);
    g.fill();
  });
  const e = t.pts[t.pts.length - 1];
  g.fillStyle = '#fff';
  g.fillText(t.pts.length > 1 ? `Day ${t.day + t.pts.length - 1}` : 'Tagged here', clamp(X(e[0]) + 9, 4, W - 80), clamp(Y(e[1]) - 8, 14, H - 6));
  // a scale bar in round numbers
  const want = span / 3,
    unit = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000].reduce((a, b) => (Math.abs(b - want) < Math.abs(a - want) ? b : a));
  g.fillRect(16, H - 22, unit * k, 3);
  g.fillText(`${unit} km`, 16, H - 28);
  c.setAttribute('role', 'img');
  c.setAttribute('aria-label', `Track of ${title(t)}: ${s.km} km in ${s.days} days`);
  return c;
}
