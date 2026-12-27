// Water: an instrument lowered on a cable that reads the sea on its way down, and a bottle of water
// with enough loose DNA in it to say who has swum past.
import { clamp, smooth } from '../util.js';
import { BY } from '../species.js';
import { water } from '../stage.js';
import { WATERS } from '../water.js';
import { IDS, known } from './id.js';
import { WHERE } from './jobs.js';
import { FISH } from './reef.js';
import { SITES, where } from './sites.js';
import { $, S, el } from './store.js';
import { BAIT } from './bait.js';

export const lab = { fast: false };
// animals nobody in this game sees with their own eyes, but whose DNA turns up in the water
export const EXTRA = {
  coral: {
    cots: ['Crown-of-thorns starfish', 'Acanthaster cf. solaris', 'A coral eater. Its DNA in the water warns of an outbreak before divers start seeing starfish.'],
    moray: ['Giant moray', 'Gymnothorax javanicus', 'Spends the day deep in the reef, so divers undercount it.'],
    hawksbill: ['Hawksbill turtle', 'Eretmochelys imbricata', 'Critically endangered and shy. One passing through leaves its trace for a day or two.'],
    octopus: ['Day octopus', 'Octopus cyanea', 'Changes colour to match the reef: easy to swim past, hard to hide from a filter.'],
  },
  kelp: {
    urchin: ['Purple sea urchin', 'Strongylocentrotus purpuratus', 'Grazes kelp. Where the fish and otters that eat it are gone, urchins mow a forest down to bare rock.'],
    abalone: ['White abalone', 'Haliotis sorenseni', 'Close to extinct in the wild. Water samples are one way the last ones are being searched for.'],
    gpo: ['Giant Pacific octopus', 'Enteroctopus dofleini', 'Lives in a den and hunts at night. Divers rarely meet it.'],
    porpoise: ['Harbour porpoise', 'Phocoena phocoena', 'Small, quiet and wary of boats. Usually heard or sampled, seldom seen.'],
  },
};
const LATIN = { manta: 'Mobula alfredi', turtle: 'Chelonia mydas' },
  ALL = { ...EXTRA.coral, ...EXTRA.kelp },
  sat = T => 11.3 * Math.exp(-0.0205 * T), // oxygen that sea water holds at a temperature, mg per litre (est.)
  jit = (z, k) => (Math.sin(z * 12.9898 + k * 78.233) * 43758.5453) % 1;
// what the instrument reads at a depth: temperature, oxygen, chlorophyll
function read(sea, z) {
  const w = WATERS[sea],
    kelp = sea === 'kelp',
    peak = kelp ? 24 : w.mix - 14,
    bump = Math.exp(-(((z - peak) / (kelp ? 11 : 17)) ** 2));
  return [water.temp(z) + jit(z, 1) * 0.04, sat(w.top) * (1 + 0.05 * bump - (kelp ? 0.5 : 0.28) * smooth(w.mix, w.mix + 160, z)) + jit(z, 2) * 0.05, Math.max((kelp ? 1.1 : 0.07) * Math.exp(-z / (kelp ? 60 : 400)) + (kelp ? 3.4 : 0.42) * bump + jit(z, 3) * 0.015, 0)];
}
// whose DNA a two litre sample holds. It finds what is there, not how many, and it misses things.
export function sample(site, zone) {
  const s = SITES[site],
    out = [],
    hit = p => Math.random() < p;
  if (!s.blue) for (const [id, f] of Object.entries(FISH)) if (f.sea === s.sea && hit((zone === 'low' ? 0.85 : zone === 'mid' ? 0.6 : 0.45) * (f.take && s.zone === 'fished' ? 0.6 : 1) * (f.rare ? 0.6 : 1))) out.push('f:' + id);
  for (const [sp, sites] of Object.entries(WHERE)) if (sites.includes(site) && hit(zone === 'low' ? 0.35 : 0.6)) out.push('a:' + sp);
  if (!s.blue) for (const [sp, b] of Object.entries(BAIT[s.sea])) if (hit((s.zone === 'reserve' ? 0.5 : 0.12) * Math.min(b[1], 1))) out.push('s:' + sp);
  for (const id of Object.keys(EXTRA[s.sea])) if (hit(s.blue ? 0.08 : 0.35)) out.push('x:' + id);
  return out;
}
export const named = key => {
  const [t, id] = key.split(':');
  return t === 'f' ? [FISH[id].name, FISH[id].latin] : t === 'a' ? [IDS[id].name, BY[id]?.latin || LATIN[id]] : t === 's' ? [BY[id].name, BY[id].latin] : ALL[id];
};
export const seen = key => {
  const [t, id] = key.split(':');
  return t === 'f' ? S.counts.some(c => c.rows[id]) : t === 'a' ? known(id).length > 0 : t === 's' ? S.drops.some(d => d.maxn[id]) : false;
};

// Run one cast in the bench window. Resolves with what was read and where the bottle was fired, or null.
export function cast(site) {
  const s = SITES[site],
    w = WATERS[s.sea],
    Z = Math.min(Math.floor(where(site).floor) - 1, 200),
    body = $('wbody'),
    row = $('wrow'),
    cv = el('canvas', 'sono'),
    g = cv.getContext('2d'),
    say = el('p'),
    W = (cv.width = 720),
    H = (cv.height = 380),
    T = 30,
    B = H - 14,
    Y = z => T + ((B - T) * z) / Z,
    data = [];
  for (let z = 0; z <= Z; z += Z > 60 ? 1 : 0.25) data.push([z, ...read(s.sea, z)]);
  const cols = [['Temperature', '\u00b0C', '#ffb347', 1], ['Oxygen', 'mg/l', '#7fd4ff', 1], ['Chlorophyll', 'mg/m\u00b3', '#8be28b', 2]].map(([name, unit, col, dec], i) => {
      const v = data.map(d => d[i + 1]),
        lo = Math.min(...v),
        hi = Math.max(...v),
        pad = Math.max((hi - lo) * 0.15, i === 0 ? 1 : i === 1 ? 0.4 : 0.05);
      return { name, unit, col, dec, lo: Math.max(lo - pad, i === 2 ? 0 : -9), hi: hi + pad, x: 58 + i * 222 };
    }),
    peak = data.reduce((a, d) => (d[3] > a[3] ? d : a))[0],
    mix = w.mix < Z - 3 ? w.mix : 0;
  let deep = 0,
    line = -1,
    alive = true;
  const paint = () => {
    g.fillStyle = '#05283a';
    g.fillRect(0, 0, W, H);
    g.font = '12px Archivo, sans-serif';
    g.textBaseline = 'middle';
    for (let k = 0; k <= 4; k++) {
      const z = (Z * k) / 4;
      g.fillStyle = 'rgba(200,230,235,.75)';
      g.fillText(`${Math.round(z)} m`, 8, Y(z));
      g.fillStyle = 'rgba(200,230,235,.12)';
      g.fillRect(52, Y(z), W - 60, 1);
    }
    for (const [i, c] of cols.entries()) {
      const X = v => c.x + ((v - c.lo) / (c.hi - c.lo)) * 200;
      g.fillStyle = c.col;
      g.font = '600 13px Archivo, sans-serif';
      g.fillText(`${c.name}, ${c.unit}`, c.x, 10);
      g.font = '11px Archivo, sans-serif';
      g.fillStyle = 'rgba(200,230,235,.7)';
      g.fillText(c.lo.toFixed(c.dec), c.x, T - 8);
      g.fillText(c.hi.toFixed(c.dec), c.x + 200 - 22, T - 8);
      g.strokeStyle = c.col;
      g.lineWidth = 2;
      g.beginPath();
      let on = false;
      for (const d of data) {
        if (d[0] > deep) break;
        if (on) g.lineTo(X(d[i + 1]), Y(d[0]));
        else g.moveTo(X(d[i + 1]), Y(d[0]));
        on = true;
      }
      g.stroke();
    }
    if (deep < Z) {
      g.fillStyle = '#fff';
      g.fillRect(52, Y(deep), W - 60, 1.5);
    }
    if (line >= 0) {
      g.fillStyle = '#fff';
      g.fillRect(52, Y(line) - 1, W - 60, 2);
      g.font = '600 13px Archivo, sans-serif';
      g.fillText(`${Math.round(line)} m`, W - 52, Y(line) - 10);
    }
  };
  return new Promise(done => {
    const end = r => {
        alive = false;
        $('bench').close();
        done(r);
      },
      button = (t, f, cls = '') => {
        const b = el('button', cls, t);
        b.onclick = f;
        row.append(b);
        return b;
      },
      out = { site, Z, top: +water.temp(2).toFixed(1), mix, peak: peak > 3 && peak < Z - 2 ? Math.round(peak) : 0, right: 0 },
      bottle = () => {
        row.textContent = '';
        line = -1;
        paint();
        say.textContent += ' Now fire one sample bottle. Two litres of sea water go through a filter, and the lab reads the DNA left on it. Animals shed DNA all the time, and it lasts a day or two before it breaks down.';
        const fire = (zone, z) => () => end({ ...out, zone, depth: Math.round(z), found: sample(site, zone) });
        button('At the surface, 2 m', fire('top', 2));
        if (out.peak) button(`Where the green peaks, ${out.peak} m`, fire('mid', out.peak));
        button(s.blue ? `As deep as the cable goes, ${Z} m` : `Near the bottom, ${Z} m`, fire('low', Z));
      },
      judge = said => {
        out.right = mix ? (said > 0 && Math.abs(said - mix) <= Z * 0.07 + 2 ? 1 : 0) : said ? 0 : 1;
        cv.onclick = null;
        cv.style.cursor = '';
        say.textContent = mix
          ? `${out.right ? 'Yes.' : said ? `Not quite: you marked ${Math.round(said)} m.` : 'There is a break.'} The warm layer the wind stirs ends at about ${mix} m. Below it the water cools fast and the two layers hardly mix, which is why the green of the plankton peaks ${out.peak ? `near ${out.peak} m` : 'near there'}: light from above, food from below.`
          : `${out.right ? 'Yes.' : 'No break here.'} This water is only ${Z} m deep, and wind and tide stir it from top to bottom. The same temperature all the way down is the sign.`;
        bottle();
      },
      ask = () => {
        row.textContent = '';
        say.textContent = 'The cast is in. Where does the warm top layer end? Tap the chart at that depth, or say the water is the same all the way down.';
        const set = button('Mark it here', () => judge(line));
        set.disabled = true;
        button('Mixed to the bottom', () => judge(0), 'soft');
        button('Pack up', () => end(null), 'soft');
        cv.style.cursor = 'crosshair';
        cv.onclick = ev => {
          const r = cv.getBoundingClientRect();
          line = clamp(((((ev.clientY - r.top) * H) / r.height - T) / (B - T)) * Z, 0, Z);
          set.disabled = false;
          set.textContent = `Mark it at ${Math.round(line)} m`;
          paint();
        };
      },
      lower = () => {
        row.textContent = '';
        button('Pack up', () => end(null), 'soft');
        const t0 = performance.now();
        const step = () => {
          if (!alive) return;
          deep = lab.fast ? Z : Math.min(((performance.now() - t0) / 7000) * Z, Z);
          const d = data[Math.min(data.length - 1, Math.floor((deep / Z) * (data.length - 1)))];
          say.textContent = `${deep.toFixed(0)} m\u2003${d[1].toFixed(1)} \u00b0C\u2003${d[2].toFixed(1)} mg/l oxygen\u2003${d[3].toFixed(2)} mg/m\u00b3 chlorophyll`;
          paint();
          if (deep < Z) requestAnimationFrame(step);
          else ask();
        };
        step();
      };
    $('wname').textContent = `Water at ${s.name}`;
    body.textContent = '';
    row.textContent = '';
    say.textContent = `The CTD is a cage of sensors on a cable. On the way down it reads temperature, oxygen and the green glow of plankton several times a second. ${s.blue ? `The cable is ${Z} m long.` : `The bottom here is at ${Z + 1} m.`}`;
    body.append(cv, say);
    paint();
    button('Lower the CTD', lower);
    button('Not now', () => end(null), 'soft');
    $('bench').showModal();
  });
}
