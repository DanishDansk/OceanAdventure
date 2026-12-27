// The station: the job board, the catalogue, the data, and what happens when you are back on the boat.
import { BY } from '../species.js';
import { dark, goTo, life, traffic, encounters, water } from '../stage.js';
import { Tissues, deepest, pressure } from './deco.js';
import { RESERVE } from './diver.js';
import { begin } from './dive.js';
import { IDS, animal, entry, estimate, known, label, portrait, record } from './id.js';
import { BOAT, PAIRS, allowed, deal, depthOf, milestones } from './jobs.js';
import { TAGS, advance, chart, fit, reading, stats, title } from './tags.js';
import { KINDS, SEA_KINDS, listen } from './listen.js';
import { cast, named, seen } from './cast.js';
import { BAIT, drop } from './bait.js';
import { DEEP, kinds, launch } from './rov.js';
import { FISH } from './reef.js';
import { SEAS, SITES } from './sites.js';
import { $, PARTS, S, el, keep, money } from './store.js';
import { F, me, moor, reef } from './ctx.js';

const TABS = ['Jobs', 'Catalogue', 'Data', 'Kit', 'Dive log', 'Notebook'],
  KIT = {
    nitrox: ['Nitrox course and fills', 350, 'Gas with 32% oxygen instead of 21%. Less nitrogen means much longer no-stop times, but oxygen turns toxic under pressure, so this gas has a hard floor at 33 m.'],
    big: ['15 litre tank', 280, 'A quarter more gas than the standard 12 litre tank. Heavier on the boat, the same under water.'],
    pole: ['Tagging pole', 300, 'A two and a half metre pole that sets a small dart under the skin. The lab supplies the satellite tags, one for each tagging job on the board.'],
    phone: ['Hydrophone and recorder', 400, 'An underwater microphone on a cable. Listening jobs appear on the board: you say what made each noise in a recording.'],
    bruv: ['Baited camera', 550, 'A camera on a weighted frame with a bag of bait on an arm in front of it. It sits on the bottom for an hour while you wait on the boat. Sharks come to the smell and you count them on the tape.'],
    ctd: ['CTD and sample bottles', 500, 'A cage of sensors that reads temperature, oxygen and plankton on the way down, with bottles you can close at any depth. The water goes to the lab, which reads the DNA in it.'],
    laser: ['Laser scale', 420, 'Two parallel laser pointers on the camera, 25 cm apart. Their dots land on the animal and give a scale in every photograph, so lengths go into the catalogue.'],
  };
let tab = 'Jobs',
  kind = '', // the animal the catalogue page is showing
  gas = 0.21;
const sea = () => SITES[S.site].sea,
  h2 = t => el('h2', '', t),
  p = (t, c = '') => el('p', c, t),
  button = (t, f, c = '') => {
    const b = el('button', c, t);
    b.onclick = f;
    return b;
  };

function head() {
  const w = $('when');
  w.textContent = '';
  w.append(el('b', '', `Day ${S.day}`), `, ${PARTS[Math.min(S.part, 2)]}\u2003`, el('b', '', money(S.funds)), `\u2003Cleared to ${S.cert} m`);
  const t = $('tabs');
  t.textContent = '';
  for (const n of TABS) {
    const b = button(n, () => {
      tab = n;
      show();
    });
    b.setAttribute('aria-pressed', n === tab);
    t.append(b);
  }
}
export function show() {
  head();
  const page = $('page');
  page.textContent = '';
  PAGES[tab](page);
  page.scrollTop = 0;
}

// ---- pages ----
const PAGES = {
  Jobs(page) {
    if (!S.jobs.length) deal();
    page.append(h2(SEAS[sea()]));
    const over = S.part > 2;
    if (S.inbox.length) {
      const box = el('div', 'post');
      box.append(el('h3', '', 'In overnight'));
      for (const t of S.inbox) box.append(p(t));
      page.append(box);
    }
    if (over) page.append(p('The light is going and the tanks are empty. Nothing more can be done today.'));
    for (const j of S.jobs) {
      const s = SITES[j.site],
        c = el('div', 'job' + (j.done ? ' done' : '')),
        boat = BOAT[j.type],
        ok = boat || allowed(j.site);
      c.append(el('h3', '', j.title), el('div', 'pay', j.done ? 'Done' : money(j.pay)), el('div', 'at', j.type === 'rov' ? `From the research ship, ${j.deep.toLocaleString('en-US')} m down` : `${boat ? 'From the boat. ' : ''}${s.name}, ${depthOf(j.site)} m${s.zone ? `, ${s.zone === 'reserve' ? 'inside the reserve' : 'open to fishing'}` : ', open water'}${j.need ? `. ${j.got} of ${j.need} so far` : ''}`), p(j.text));
      const b = button(j.type === 'rov' ? 'Launch the ROV' : boat ? 'Take the boat out' : ok ? 'Plan the dive' : `Needs ${depthOf(j.site) > 30 ? 40 : 30} m clearance`, () => (boat ? work(j) : brief(j)));
      b.disabled = !ok || over || !!j.done;
      if (!j.done) c.append(b);
      page.append(c);
    }
    if (S.told.checkout) {
      page.append(h2('Dive anywhere'), p('No job, no pay, just a look around. Photographs still go into the catalogue.', 'dim'));
      const row = el('div', 'chips');
      for (const [id, s] of Object.entries(SITES)) {
        if (s.sea !== sea()) continue;
        const b = button(`${s.name}, ${depthOf(id)} m`, () => brief({ type: 'free', site: id, pay: 0, title: `A dive at ${s.name}`, text: '' }));
        b.disabled = !allowed(id) || over;
        row.append(b);
      }
      page.append(row);
    }
    const row = el('div', 'row');
    row.append(button(over ? 'Next day' : 'Rest until tomorrow', nextDay));
    if (S.told.kelp) row.append(button(`Sail to the ${SEAS[sea() === 'coral' ? 'kelp' : 'coral']}`, sail));
    page.append(row);
  },
  Catalogue(page) {
    const all = Object.keys(IDS).filter(sp => IDS[sp].sea === sea() || known(sp).length);
    if (!all.includes(kind)) kind = S.jobs.find(j => j.sp && all.includes(j.sp))?.sp || all[0];
    const chips = el('div', 'chips');
    for (const sp of all) {
      const b = button(`${IDS[sp].name} ${known(sp).length || ''}`, () => {
        kind = sp;
        show();
      });
      b.setAttribute('aria-pressed', sp === kind);
      chips.append(b);
    }
    const I = IDS[kind],
      list = known(kind),
      e = estimate(kind);
    page.append(chips, h2(I.name), p(`${I.part}. ${I.fact}`));
    const st = el('dl', 'stat'),
      cell = (k, v, small) => {
        const d = el('div');
        const dd = el('dd', '', v);
        if (small) dd.append(' ', el('small', '', small));
        d.append(el('dt', '', k), dd);
        st.append(d);
      };
    cell('In the catalogue', list.length);
    cell('Days with photographs', e.days);
    cell('Seen again', e.again);
    if (e.est) cell('Estimated population', `About ${e.est}`, `95% range ${e.lo} to ${e.hi === Infinity ? 'no upper limit yet' : e.hi}`);
    page.append(st);
    if (!list.length) return page.append(p(`Nobody has photographed one yet. ${I.how}`, 'dim'));
    if (!e.est) page.append(p('An estimate needs photographs from at least two days. It sharpens every time you see a known animal again.', 'dim'));
    else if (e.curve.length > 1) {
      page.append(p('New animals found, day by day. When the line flattens out you have met most of them.', 'dim'), curve(e.curve));
    }
    const grid = el('div', 'grid');
    for (const a of [...list].sort((x, y) => x.n - y.n)) {
      const c = el('div', 'ani'),
        cv = document.createElement('canvas'),
        t = el('div');
      cv.width = 240;
      cv.height = 150;
      portrait(cv, kind, a.k, 1);
      const days = [...a.days].sort((x, y) => x - y);
      t.append(el('b', '', label(kind, a)), `Seen on day ${days.join(', ')}`);
      if (S.kit.laser && a.len) t.append(el('br'), `${a.len.toFixed(1)} m long`);
      c.append(cv);
      if (a.img) {
        const im = el('img');
        im.src = a.img;
        im.alt = 'Your photograph';
        im.hidden = true;
        c.append(im);
        c.onclick = () => {
          im.hidden = !im.hidden;
          cv.hidden = !cv.hidden;
        };
        c.style.cursor = 'pointer';
        c.title = 'Swap between the identity sheet and your photograph';
      }
      c.append(t);
      grid.append(c);
    }
    page.append(grid);
  },
  Data(page) {
    const [a, b] = PAIRS[sea()],
      inn = S.counts.filter(c => c.site === a),
      out = S.counts.filter(c => c.site === b);
    page.append(h2('Fish counts'));
    if (!inn.length && !out.length) page.append(p(`No counts yet on the ${SEAS[sea()].toLowerCase()}. Each count covers one belt: 50 m of tape, 5 m wide, 250 square metres.`, 'dim'));
    else {
      page.append(p(`${SITES[a].name} is inside the marine reserve. ${SITES[b].name} is open to fishing. Numbers are the average for one belt of 250 square metres.`));
      const mean = (list, id, k) => (list.length ? list.reduce((s, c) => s + (c.rows[id]?.[k] || 0), 0) / list.length : null),
        t = el('table'),
        ids = Object.keys(FISH).filter(id => FISH[id].sea === sea()),
        f = (v, d = 1) => (v == null ? '\u2013' : v.toFixed(d)),
        hr = el('tr');
      for (const h of ['', 'Reserve, fish', 'Fished, fish', 'Reserve, kg', 'Fished, kg']) hr.append(el('th', '', h));
      t.append(hr);
      let rin = 0,
        rout = 0;
      for (const id of ids) {
        const r = el('tr'),
          k = FISH[id],
          vals = [mean(inn, id, 0), mean(out, id, 0), mean(inn, id, 1), mean(out, id, 1)];
        if (!vals.some(v => v)) continue;
        const td = el('td', '', k.name);
        if (k.take) td.append(' ', el('i', '', 'fished'));
        r.append(td);
        vals.forEach((v, i) => r.append(el('td', '', f(i > 1 && v != null ? v / 1000 : v))));
        t.append(r);
        if (k.take) {
          rin += vals[2] || 0;
          rout += vals[3] || 0;
        }
      }
      page.append(t);
      if (inn.length && out.length) {
        const x = rout > 0 ? rin / rout : 0;
        page.append(p(`${inn.length} count${inn.length > 1 ? 's' : ''} inside and ${out.length} outside. ${x > 1.3 ? `The fish people catch for food weigh ${x.toFixed(1)} times more per belt inside the reserve than outside it. The fish nobody catches are about as common on both reefs.` : x > 0 ? 'So far the two reefs look much alike. More counts will show whether that holds.' : ''} ${inn.length + out.length < 4 ? 'One count is one swim on one day: the park will want at least two from each reef.' : ''}`));
        page.append(bars(ids.filter(id => FISH[id].take).map(id => [FISH[id].name, (mean(inn, id, 1) || 0) / 1000, (mean(out, id, 1) || 0) / 1000])));
      } else page.append(p(`A count from ${inn.length ? SITES[b].name : SITES[a].name} is needed before the two can be compared.`, 'dim'));
      const t2 = el('table'),
        h2r = el('tr');
      for (const h of ['Count', 'Site', 'Fish tallied', 'Of those in the belt']) h2r.append(el('th', '', h));
      t2.append(h2r);
      for (const c of S.counts.filter(c => SITES[c.site].sea === sea()).slice(-8).reverse()) {
        const r = el('tr');
        for (const v of [`Day ${c.day}`, SITES[c.site].name, c.n, `${Math.round(c.acc * 100)}%`]) r.append(el('td', '', v));
        t2.append(r);
      }
      page.append(t2);
    }
    page.append(h2('Populations'));
    const t = el('table'),
      hr = el('tr');
    for (const h of ['', 'Known', 'Seen again', 'Estimate', '95% range']) hr.append(el('th', '', h));
    t.append(hr);
    for (const sp of Object.keys(IDS)) {
      const e = estimate(sp);
      if (!e.known) continue;
      const r = el('tr');
      for (const v of [IDS[sp].name, e.known, e.again, e.est || '\u2013', e.est ? `${e.lo} to ${e.hi === Infinity ? '?' : e.hi}` : '\u2013']) r.append(el('td', '', v));
      t.append(r);
    }
    page.append(t.children.length > 1 ? t : p('No animals in the catalogue yet.', 'dim'));
    if (S.reads) page.append(p(`Photo matching: the second reader agreed with ${S.right} of your ${S.reads} calls.`, 'dim'));
    const here = id => SITES[id].sea === sea(),
      avg = (list, f) => (list.length ? list.reduce((a, x) => a + f(x), 0) / list.length : null),
      table = (heads, rows) => {
        const t = el('table'),
          hr = el('tr');
        for (const h of heads) hr.append(el('th', '', h));
        t.append(hr);
        for (const row of rows) {
          const tr = el('tr');
          for (const v of row) tr.append(el('td', '', v == null ? '\u2013' : v));
          t.append(tr);
        }
        return t;
      };
    // tracks from satellite tags
    if (S.tags.length || S.kit.pole) page.append(h2('Tracks'));
    if (S.kit.pole && !S.tags.length) page.append(p('No tags out yet. A tagged animal reports its position every night.', 'dim'));
    for (const t of [...S.tags].reverse()) {
      const st = stats(t),
        d = el('dl', 'stat');
      for (const [k, v] of [['Days tracked', st.days], ['Distance', `${st.km.toLocaleString('en-US')} km`], ['Furthest from the station', `${st.far.toLocaleString('en-US')} km`], ['Deepest dive', `${st.deep.toLocaleString('en-US')} m`], ['Days inside the reserve', `${st.inside} of ${t.pts.length}`]]) {
        const c = el('div');
        c.append(el('dt', '', k), el('dd', '', v));
        d.append(c);
      }
      page.append(el('h3', '', `${title(t)}, tagged on day ${t.day} at ${SITES[t.site].name}`), chart(t), d, p(reading(t)), p(t.off ? `The tag came off on day ${t.off}. ${TAGS[t.sp].fact}` : 'The tag is still sending. Positions are good to a kilometre or two.', 'dim'));
    }
    // baited cameras
    const drops = S.drops.filter(d => here(d.site));
    if (drops.length || S.kit.bruv) page.append(h2('Baited cameras'));
    if (S.kit.bruv && !drops.length) page.append(p('No drops yet on this coast.', 'dim'));
    if (drops.length) {
      const din = drops.filter(d => d.site === a),
        dout = drops.filter(d => d.site === b),
        all = d => Object.values(d.maxn).reduce((x, y) => x + y, 0),
        f = v => (v == null ? null : v.toFixed(1));
      page.append(
        p(`Average MaxN for one hour on the bottom: the most of each kind in view at one moment. ${din.length} drop${din.length === 1 ? '' : 's'} inside the reserve, ${dout.length} outside.`),
        table(['', 'Reserve', 'Fished'], [...Object.keys(BAIT[sea()]).filter(sp => drops.some(d => d.maxn[sp])).map(sp => [BY[sp].name, f(avg(din, d => d.maxn[sp] || 0)), f(avg(dout, d => d.maxn[sp] || 0))]), ['All sharks', f(avg(din, all)), f(avg(dout, all))]]),
      );
      if (din.length && dout.length) {
        const x = avg(din, all),
          y = avg(dout, all);
        page.append(p(x > y * 1.5 ? `The camera sees ${y ? `${(x / y).toFixed(1)} times more sharks` : 'sharks'} inside the reserve${y ? '' : ' and none outside it'}. Sharks grow slowly and breed late, so they are the first thing a fished reef loses and the last to come back.` : 'So far the two reefs look alike on camera. More drops will show whether that holds.'));
      }
      page.append(table(['Drop', 'Site', 'Sharks', 'First arrival'], drops.slice(-6).reverse().map(d => [`Day ${d.day}`, SITES[d.site].name, all(d), Object.keys(d.first).length ? `${Math.min(...Object.values(d.first))} min` : null])));
    }
    // sounds
    const heard = S.heard.filter(h => here(h.site));
    if (heard.length || S.kit.phone) page.append(h2('Sounds'));
    if (S.kit.phone && !heard.length) page.append(p('No recordings yet on this coast.', 'dim'));
    if (heard.length) {
      const ks = SEA_KINDS[sea()],
        sites = [...new Set(heard.map(h => h.site))];
      page.append(
        p('How often each noise turned up, on average, in one recording of 36 seconds.'),
        table(['', ...ks.map(k => KINDS[k].name), 'Shrimp snaps a minute'], sites.map(id => {
          const list = heard.filter(h => h.site === id);
          return [`${SITES[id].name} (${list.length})`, ...ks.map(k => avg(list, h => h.kinds[k] || 0).toFixed(1)), Math.round(avg(list, h => h.snaps))];
        })),
      );
      const right = heard.reduce((x, h) => x + h.right, 0),
        n = heard.reduce((x, h) => x + h.n, 0);
      page.append(p(`You have named ${right} of ${n} noises correctly.`, 'dim'));
    }
    // the deep
    const deep = S.rov.filter(r => r.sea === sea());
    if (deep.length) {
      const temps = deep.filter(r => r.temp).map(r => r.temp),
        seenAll = [...new Set(deep.flatMap(r => r.seen))];
      page.append(h2('The deep'), table(['ROV dive', 'Where', 'Tasks done', 'Vent smoke'], deep.slice(-6).reverse().map(r => [`Day ${r.day}`, DEEP[r.what].name.slice(4), `${r.n} of 3`, r.temp ? `${r.temp} \u00b0C` : null])));
      if (seenAll.length) page.append(p(`On film below the reach of daylight: ${seenAll.map(kinds).join(', ')}.`));
      if (temps.length) page.append(p(`Hottest reading in the vent smoke: ${Math.max(...temps)} \u00b0C. The sea around it is at about 2 \u00b0C.`, 'dim'));
    }
    if (S.saved) page.append(h2('Rescues'), p(`${S.saved} turtle${S.saved === 1 ? '' : 's'} cut out of ghost nets, and the nets brought ashore.`));
    // water and DNA
    const casts = S.casts.filter(c => here(c.site));
    if (casts.length || S.kit.ctd) page.append(h2('Water and DNA'));
    if (S.kit.ctd && !casts.length) page.append(p('No casts yet on this coast.', 'dim'));
    if (casts.length) {
      page.append(table(['Cast', 'Site', 'Depth', 'Surface', 'Warm layer ends', 'Green peaks'], casts.slice(-6).reverse().map(c => [`Day ${c.day}`, SITES[c.site].name, `${c.Z} m`, `${c.top} \u00b0C`, c.mix ? `${c.mix} m` : 'mixed to the bottom', c.peak ? `${c.peak} m` : null])));
      for (const c of casts.slice(-3).reverse()) {
        page.append(el('h3', '', `DNA from ${c.depth} m at ${SITES[c.site].name}, day ${c.day}`));
        if (c.ready > S.day) {
          page.append(p('The filter is at the sequencing lab. Results tomorrow.', 'dim'));
          continue;
        }
        const chips = el('div', 'dna'),
          mine = c.found.filter(seen).length;
        for (const key of c.found) {
          const [name, latin] = named(key),
            d = el('span', seen(key) ? '' : 'only');
          d.append(name, ' ', el('i', '', latin));
          chips.append(d);
        }
        page.append(chips, p(c.found.length ? `${c.found.length} kinds of animal left DNA in two litres of water. You have seen ${mine} of them yourself. The ${c.found.length - mine} outlined ones are known here only from this bottle.` : 'Nothing came through clearly. Open water holds very little DNA.'));
        for (const key of c.found) if (key[0] === 'x') page.append(p(`${named(key)[0]}. ${named(key)[2]}`, 'dim'));
      }
      page.append(p('DNA in the water says an animal was near in the last day or two. It does not say how many there were, and an animal missing from one bottle may still be there.', 'dim'));
    }
  },
  Kit(page) {
    page.append(h2('Kit'), p(`The grant stands at ${money(S.funds)}. Every dive costs $35 in boat fuel and a tank fill.`));
    for (const [id, [name, cost, text]] of Object.entries(KIT)) {
      const c = el('div', 'kit'),
        b = button(S.kit[id] ? 'Owned' : money(cost), () => {
          S.funds -= cost;
          S.kit[id] = 1;
          keep();
          show();
        });
      b.disabled = !!S.kit[id] || S.funds < cost;
      c.append(el('b', '', name), b, p(text));
      page.append(c);
    }
    page.append(p('Each instrument adds its own kind of job to the board the next morning.', 'dim'));
  },
  'Dive log'(page) {
    page.append(h2('Dive log'));
    if (!S.log.length) return page.append(p('No dives logged yet.', 'dim'));
    page.append(p(`${S.dives} dive${S.dives > 1 ? 's' : ''} this season. ${S.cert < 40 ? `${S.clean} clean in a row: ${S.cert === 18 ? 4 : 5} earn clearance to ${S.cert === 18 ? 30 : 40} m.` : ''}`));
    const t = el('table'),
      hr = el('tr');
    for (const h of ['Day', 'Site', 'Deepest', 'Time', 'Back with', 'Notes']) hr.append(el('th', '', h));
    t.append(hr);
    for (const d of S.log) {
      const r = el('tr');
      for (const v of [d.day, SITES[d.site].name, `${d.max.toFixed(1)} m`, `${Math.round(d.time)} min`, `${Math.round(d.bar)} bar`, d.bad.length ? d.bad.join('. ') : 'Clean']) r.append(el('td', '', v));
      t.append(r);
    }
    page.append(t);
  },
  Notebook(page) {
    page.append(h2('Animals you have put a name to'));
    const got = Object.keys(IDS).filter(sp => known(sp).length);
    if (!got.length) page.append(p('Nothing yet. Notes appear here as you photograph and count.', 'dim'));
    for (const sp of got) {
      const d = el('div', 'fact');
      d.append(el('b', '', IDS[sp].name), el('i', '', BY[sp]?.latin || { manta: 'Mobula alfredi', turtle: 'Chelonia mydas' }[sp] || ''), el('br'), IDS[sp].fact);
      page.append(d);
    }
    const cams = Object.keys(S.told).filter(k => k.startsWith('cam-')),
      snds = Object.keys(S.told).filter(k => k.startsWith('snd-'));
    if (cams.length) page.append(h2('Sharks on the baited camera'));
    for (const k of cams) {
      const sp = BY[k.slice(4)],
        d = el('div', 'fact');
      d.append(el('b', '', sp.name), el('i', '', sp.latin), el('br'), `${(BAIT.coral[sp.id] || BAIT.kelp[sp.id])[2]} ${sp.fact}`);
      page.append(d);
    }
    if (snds.length) page.append(h2('Sounds you have learned'));
    for (const k of snds) {
      const d = el('div', 'fact');
      d.append(el('b', '', KINDS[k.slice(4)].name), el('br'), `${KINDS[k.slice(4)].tell} ${KINDS[k.slice(4)].fact}`);
      page.append(d);
    }
    const deeps = Object.keys(S.told).filter(k => k.startsWith('rov-'));
    if (deeps.length) page.append(h2('From the deep'));
    for (const k of deeps) {
      const [, what, id] = k.split('-'),
        d = el('div', 'fact');
      d.append(el('b', '', DEEP[what].tasks[id]), el('br'), DEEP[what].fact[id]);
      page.append(d);
    }
    const counted = new Set(S.counts.flatMap(c => Object.keys(c.rows)));
    if (counted.size) page.append(h2('Fish you have counted'));
    for (const id of counted) {
      const d = el('div', 'fact');
      d.append(el('b', '', FISH[id].name), el('i', '', FISH[id].latin), el('br'), FISH[id].fact);
      page.append(d);
    }
  },
};
// two small charts, drawn by hand
function canvas(w, h) {
  const c = el('canvas', 'chart');
  c.width = w * 2;
  c.height = h * 2;
  const g = c.getContext('2d');
  g.scale(2, 2);
  g.font = '12px Archivo, system-ui, sans-serif';
  return [c, g];
}
function curve(pts) {
  const [c, g] = canvas(520, 150),
    top = Math.max(...pts, 4);
  g.strokeStyle = 'rgba(180,208,211,.3)';
  g.fillStyle = '#b4d0d3';
  g.beginPath();
  g.moveTo(34, 12);
  g.lineTo(34, 126);
  g.lineTo(508, 126);
  g.stroke();
  g.fillText(String(top), 12, 18);
  g.fillText('0', 20, 130);
  g.fillText('Days with photographs', 200, 144);
  g.strokeStyle = '#f1f8f7';
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(34, 126);
  pts.forEach((v, i) => g.lineTo(34 + ((i + 1) / pts.length) * 462, 126 - (v / top) * 108));
  g.stroke();
  g.fillStyle = '#f1f8f7';
  pts.forEach((v, i) => g.fillRect(34 + ((i + 1) / pts.length) * 462 - 2.5, 126 - (v / top) * 108 - 2.5, 5, 5));
  return c;
}
function bars(rows) {
  rows = rows.filter(r => r[1] || r[2]);
  const [c, g] = canvas(520, 30 + rows.length * 38),
    top = Math.max(...rows.flatMap(r => [r[1], r[2]]), 0.1);
  g.fillStyle = '#b4d0d3';
  g.fillText('Weight per belt, kg', 8, 16);
  g.fillStyle = '#f1f8f7';
  g.fillRect(330, 8, 10, 10);
  g.fillText('Reserve', 345, 17);
  g.fillStyle = '#ff6b4a';
  g.fillRect(410, 8, 10, 10);
  g.fillStyle = '#f1f8f7';
  g.fillText('Fished', 425, 17);
  rows.forEach(([name, a, b], i) => {
    const y = 30 + i * 38;
    g.fillStyle = '#b4d0d3';
    g.fillText(name, 8, y + 18);
    g.fillStyle = '#f1f8f7';
    g.fillRect(160, y + 2, (a / top) * 300, 12);
    g.fillText(a.toFixed(1), 166 + (a / top) * 300, y + 12);
    g.fillStyle = '#ff6b4a';
    g.fillRect(160, y + 17, (b / top) * 300, 12);
    g.fillStyle = '#f1f8f7';
    g.fillText(b.toFixed(1), 166 + (b / top) * 300, y + 27);
  });
  return c;
}

// ---- days and places ----
// what comes in overnight: tags report, the DNA lab sends results
function dawn() {
  advance();
  S.inbox = [];
  for (const t of S.tags) {
    const e = t.pts[t.pts.length - 1];
    if (t.off === S.day) S.inbox.push(`${title(t)}: the tag has come off after ${t.pts.length - 1} days. Its whole track is on the Data page.`);
    else if (!t.off) S.inbox.push(`${title(t)} reported in: ${Math.round(Math.hypot(e[0], e[1]))} km from where you tagged it, deepest dive of the day ${e[2].toLocaleString('en-US')} m.`);
  }
  for (const c of S.casts) if (c.ready === S.day) S.inbox.push(`DNA results are back for ${SITES[c.site].name}: ${c.found.length} kinds of animal in two litres of water. They are on the Data page.`);
  for (const [k, v] of milestones()) S.inbox.push(`${k}. ${v}`);
}
function nextDay() {
  S.day++;
  S.part = 0;
  S.tis = null;
  dawn();
  deal();
  keep();
  tab = 'Jobs';
  show();
}
async function sail() {
  await dark(true);
  S.site = sea() === 'coral' ? 'forest' : 'lagoon';
  S.day++;
  S.part = 0;
  S.tis = null;
  S.jobs = [];
  dawn();
  home();
  deal();
  keep();
  show();
  dark(false);
}
// put the boat and the view at the site the season has reached
export function home() {
  const s = SITES[S.site];
  goTo(s.sea);
  life.use();
  traffic.use();
  encounters.use();
  encounters.next = 1e9;
  reef.clear();
  moor(S.site);
  me.begin(F.at.x + 2.8, F.at.z - 1.6, 2.2);
  if (!s.blue) reef.fill(s.sea, s.zone, S.day * 7 + 3, F.at.x, F.at.z);
}

// ---- before a dive ----
function plan(j) {
  const d = depthOf(j.site),
    t = new Tissues();
  if (S.tis) t.p = S.tis.slice();
  const nd = t.noStop(d, gas),
    tank = S.kit.big ? 15 : 12,
    mins = (tank * (200 - RESERVE)) / (20 * pressure(d)),
    dl = $('bplan');
  dl.textContent = '';
  for (const [k, v] of [['Depth', `${d} m`], ['No-stop time', nd > 99 ? 'No limit' : `${Math.floor(nd)} min`], ['Gas lasts about', `${Math.round(mins)} min`], ['Water', `${Math.round(water.temp(d))} \u00b0C`]]) {
    const c = el('div');
    c.append(el('dt', '', k), el('dd', '', v));
    dl.append(c);
  }
  const w = [];
  if (gas > 0.21 && d > deepest(gas)) w.push(`Nitrox 32 must not be breathed below ${Math.floor(deepest(gas))} m. Take air for this one.`);
  if (S.tis && nd < 99) w.push('Nitrogen from your earlier dives today is still in your body, so the no-stop time is shorter.');
  if (nd < mins) w.push('Nitrogen, not gas, is what limits this dive. Watch the no-stop time.');
  $('bwarn').textContent = w.join(' ');
}
function brief(j) {
  const s = SITES[j.site];
  $('bname').textContent = j.title;
  $('btext').textContent = `${s.text} ${j.text}`;
  const g = $('bgas');
  g.textContent = '';
  if (S.kit.nitrox) {
    const row = el('div', 'chips');
    for (const [o2, name] of [[0.21, 'Air'], [0.32, 'Nitrox 32']]) {
      const b = button(name, () => {
        gas = o2;
        brief(j);
      });
      b.setAttribute('aria-pressed', gas === o2);
      row.append(b);
    }
    g.append(row);
  } else gas = 0.21;
  plan(j);
  $('bgo').onclick = () => {
    $('brief').close();
    S.site = j.site;
    begin(j, gas);
  };
  if (!$('brief').open) $('brief').showModal();
}

// ---- work from the boat ----
async function work(j) {
  if (j.type === 'rov') return launch(j);
  S.site = j.site;
  if (j.type === 'bait') return drop(j);
  await dark(true);
  home();
  show();
  dark(false);
  const pay = [];
  if (j.type === 'listen') {
    const r = await listen(j.site);
    if (!r) return;
    const n = r.ev.length,
      right = r.ev.filter(e => e.said === e.kind).length,
      kinds = {},
      snaps = Math.round(r.snaps * 60);
    for (const e of r.ev) kinds[e.kind] = (kinds[e.kind] || 0) + 1;
    S.heard.push({ day: S.day, site: j.site, n, right, kinds, snaps });
    if (right / n >= 0.6) {
      j.done = 1;
      pay.push([`${j.title}: ${right} of ${n} named right`, Math.round((j.pay * (0.4 + (0.6 * right) / n)) / 10) * 10]);
    } else pay.push([`Only ${right} of ${n} named right: the lab cannot use this one`, 0]);
    return wrap(pay, b => {
      const ol = el('ol', 'heard');
      for (const e of r.ev) {
        const li = el('li', e.said === e.kind ? '' : 'miss');
        li.append(el('b', '', KINDS[e.kind].name), e.said === e.kind ? '' : ` You said ${KINDS[e.said].name.toLowerCase()}. `, el('br'), KINDS[e.kind].tell);
        ol.append(li);
      }
      b.append(el('h3', '', 'What was on the recording'), ol);
      for (const k of Object.keys(kinds)) {
        if (S.told['snd-' + k]) continue;
        S.told['snd-' + k] = 1;
        b.append(p(`${KINDS[k].name}. ${KINDS[k].fact}`));
      }
      b.append(p(SITES[j.site].blue ? 'Almost no shrimp crackle out here: there is no reef under the boat.' : `Under it all, snapping shrimp: about ${snaps} snaps a minute. A living reef crackles all day. A worn-down one goes quiet, and young fish looking for a home swim toward the noise.`, 'dim'));
    });
  }
  const r = await cast(j.site);
  if (!r) return;
  S.casts.push({ day: S.day, site: j.site, Z: r.Z, top: r.top, mix: r.mix, peak: r.peak, right: r.right, zone: r.zone, depth: r.depth, found: r.found, ready: S.day + 1 });
  j.done = 1;
  pay.push([r.right ? j.title : `${j.title}: the layers were read wrong`, r.right ? j.pay : Math.round(j.pay * 0.6)]);
  wrap(pay, b => b.append(p(`The bottle closed at ${r.depth} m. Two litres went through the filter, and the filter is on ice. It goes to the sequencing lab tonight: results tomorrow, on the Data page.`)));
}
// the baited camera is back on deck
export function landed(r) {
  const j = r.job,
    list = BAIT[r.sea],
    pay = [],
    any = Object.keys(r.truth).length;
  if (r.whole) {
    S.drops.push({ day: S.day, site: r.site, maxn: r.truth, first: r.first, acc: r.acc });
    if (r.acc >= 0.5) {
      j.done = 1;
      pay.push([`${j.title}: tape read`, Math.round((j.pay * (0.5 + 0.5 * r.acc)) / 10) * 10]);
    } else pay.push(['Your numbers were too far from the tape for pay. The drop is on file with the right ones.', 0]);
  } else pay.push(['The tape was stopped early, so the drop does not count.', 0]);
  wrap(pay, b => {
    b.append(el('h3', '', 'What the tape holds'));
    const t = el('table'),
      hr = el('tr');
    for (const h of ['', 'Your MaxN', 'On the tape', 'First seen']) hr.append(el('th', '', h));
    t.append(hr);
    for (const sp of Object.keys(list)) {
      if (!r.truth[sp] && !r.mine[sp]) continue;
      const tr = el('tr');
      for (const v of [BY[sp].name, r.mine[sp] || 0, r.truth[sp] || 0, r.first[sp] ? `${r.first[sp]} min` : '\u2013']) tr.append(el('td', '', v));
      t.append(tr);
    }
    if (t.children.length > 1) b.append(t);
    b.append(p(any ? 'MaxN is the most of one kind in view at the same moment. It cannot count the same shark twice, which is why every baited camera study in the world reports it.' : 'No sharks came in the whole hour. An empty tape is a result: the zero goes into the data like any other number.'));
    for (const sp of Object.keys(r.truth)) {
      if (S.told['cam-' + sp]) continue;
      S.told['cam-' + sp] = 1;
      b.append(p(`${BY[sp].name}. ${BY[sp].fact}`, 'dim'));
    }
  });
}
// the ROV is back on deck
export function surfaced(r) {
  const j = r.job,
    D = DEEP[r.what],
    all = Object.keys(D.tasks),
    n = all.filter(id => r.done[id]).length,
    fresh = Object.keys(r.seen).filter(id => !S.told['deep-' + id]),
    pay = [];
  for (const id of fresh) S.told['deep-' + id] = 1;
  for (const id of Object.keys(r.done)) S.told[`rov-${r.what}-${id}`] = 1;
  S.rov.push({ day: S.day, sea: j.sea, what: r.what, n, temp: r.peak, seen: Object.keys(r.seen) });
  if (n === all.length) j.done = 1;
  pay.push([`${j.title}: ${n} of ${all.length} tasks`, Math.round((j.pay * n) / all.length / 10) * 10]);
  if (fresh.length) pay.push([`New on film: ${fresh.map(kinds).join(', ')}`, fresh.length * 40]);
  wrap(pay, b => {
    const g = el('div', 'grid');
    for (const sh of r.shots) {
      if (!sh.img) continue;
      const c = el('div', 'ani'),
        im = el('img');
      im.src = sh.img;
      im.alt = D.tasks[sh.id];
      c.append(im, el('div', '', D.tasks[sh.id]));
      g.append(c);
    }
    b.append(el('h3', '', `Back from ${r.deep.toLocaleString('en-US')} m`));
    if (g.children.length) b.append(g);
    for (const id of all) b.append(p(r.done[id] ? D.fact[id] : `Not done: ${D.tasks[id].toLowerCase()}.`, r.done[id] ? '' : 'dim'));
    if (r.what === 'vent' && r.done.temp) b.append(p(`The probe read ${r.peak} \u00b0C in the smoke, and about 2 \u00b0C a body length away.`));
  });
}
// boat work is done: pay, the day moves on, back to the station
async function wrap(pay, build) {
  document.body.classList.add('menu');
  S.funds -= 20;
  S.part++;
  for (const [, v] of pay) S.funds += v;
  const news = milestones();
  keep();
  show();
  await ask(
    'Results',
    b => {
      build(b);
      const t = el('table');
      for (const [k, v] of [...pay, ['Boat fuel', -20]]) {
        const tr = el('tr');
        tr.append(el('td', '', k), el('td', '', v ? money(v) : ''));
        t.append(tr);
      }
      b.append(el('h3', '', 'The books'), t);
      for (const [k, v] of news) b.append(el('h3', '', k), p(v));
    },
    'Back to the station',
  );
  await dark(true);
  home();
  tab = 'Jobs';
  show();
  dark(false);
}

// ---- after a dive ----
const HOW = { boat: 'Back on the boat', air: 'Out of gas', ox: 'Oxygen hit', abort: 'Dive called off' };
function ask(title, build, next = 'Carry on') {
  return new Promise(done => {
    $('aname').textContent = title;
    const b = $('abody');
    b.textContent = '';
    build(b);
    $('anext').textContent = next;
    $('anext').onclick = () => {
      $('after').close();
      done();
    };
    $('after').showModal();
    $('after').scrollTop = 0;
  });
}
const dl = rows => {
  const d = el('dl');
  for (const [k, v] of rows) {
    const c = el('div');
    c.append(el('dt', '', k), el('dd', '', v));
    d.append(c);
  }
  return d;
};
// which catalogued animals to put beside a new photograph
function line(sp, k) {
  const list = known(sp).filter(a => a.k !== k),
    pick = [];
  while (pick.length < 7 && list.length) pick.push(list.splice(Math.floor(Math.random() * list.length), 1)[0]);
  const mine = entry(sp, k);
  if (mine) pick.splice(Math.floor(Math.random() * (pick.length + 1)), 0, mine);
  return pick;
}
function match(ph, i, n) {
  return new Promise(done => {
    const I = IDS[ph.sp],
      list = line(ph.sp, ph.k),
      mine = entry(ph.sp, ph.k);
    $('mname').textContent = `Whose ${I.draw === 'fluke' ? 'tail' : I.draw === 'fin' || I.draw === 'saddle' ? 'fin' : 'pattern'} is it?`;
    $('mtext').textContent = `${I.name}, photograph ${i} of ${n}. ${list.length ? 'Compare it with the animals already in the catalogue. Pick the one it matches, or call it new.' : 'The catalogue is empty for this kind, so this one is new.'}`;
    const m = $('mine');
    m.textContent = '';
    const f1 = el('figure'),
      cv = document.createElement('canvas');
    cv.width = 240;
    cv.height = 150;
    portrait(cv, ph.sp, ph.k, ph.q, ph.shot);
    f1.append(cv, `Cropped to the ${I.part.toLowerCase()}`);
    m.append(f1);
    if (ph.img) {
      const f2 = el('figure'),
        im = el('img');
      im.src = ph.img;
      im.alt = '';
      f2.append(im, 'As you took it');
      m.append(f2);
    }
    const c = $('cands'),
      say = $('msay');
    c.textContent = '';
    say.textContent = '';
    $('mnext').hidden = true;
    $('mnew').hidden = false;
    let answered = false;
    const answer = pick => {
      if (answered) return;
      answered = true;
      const right = pick === (mine ? mine.k : -1);
      if (list.length) {
        S.reads++;
        if (right) S.right++;
      }
      for (const b of c.children) b.classList.add(+b.dataset.k === ph.k ? 'yes' : 'no');
      const r = record(ph.sp, ph.k, S.day, S.site, ph.q, ph.img);
      if (S.kit.laser && BY[ph.sp]) r.a.len = BY[ph.sp].len * animal(ph.sp, ph.k).size;
      ph.fresh = r.fresh;
      ph.again = r.again;
      const name = label(ph.sp, r.a);
      say.textContent = !list.length ? `First of its kind in the catalogue: ${name}.` : right ? (mine ? `A match, and the second reader agrees: ${name}, ${r.again ? `seen again after day ${r.a.days.slice(0, -1).join(', ')}` : 'already photographed today'}.` : `New to the catalogue, and the second reader agrees: ${name}.`) : mine ? `The second reader disagrees: the marks match ${name}. Look at the two again.` : `The second reader disagrees: it matches none of them. Entered as ${name}.`;
      $('mnew').hidden = true;
      $('mnext').hidden = false;
      $('mnext').focus();
    };
    for (const a of list) {
      const b = el('button'),
        k = document.createElement('canvas');
      k.width = 240;
      k.height = 150;
      portrait(k, ph.sp, a.k, 1);
      b.dataset.k = a.k;
      b.append(k, el('span', '', label(ph.sp, a)));
      b.onclick = () => answer(a.k);
      c.append(b);
    }
    $('mnew').onclick = () => answer(-1);
    $('mnext').onclick = () => {
      $('match').close();
      done();
    };
    $('match').showModal();
    $('match').scrollTop = 0;
    if (!list.length) answer(-1);
  });
}
export async function debrief(r) {
  document.body.classList.add('menu');
  const s = SITES[r.site],
    j = r.job,
    aborted = r.how === 'abort',
    grave = r.how === 'air' || r.how === 'ox' || r.bad.some(b => /decompression/.test(b));
  S.dives++;
  S.funds -= 35 + (r.o2 > 0.21 ? 12 : 0);
  S.log.unshift({ day: S.day, site: r.site, max: r.max, time: r.time, bar: r.bar, bad: r.bad });
  S.log.length = Math.min(S.log.length, 30);
  if (!aborted) {
    if (r.bad.length) S.clean = 0;
    else if (r.max >= 5) S.clean++;
  }
  // an hour and a half on the boat before the next dive: some of the nitrogen leaves, not all
  const t = new Tissues();
  t.p = r.tis;
  t.soak(0, 90);
  S.tis = t.p;
  S.part = grave ? 3 : S.part + 1;
  keep();
  show();
  await ask(`${HOW[r.how]}: ${s.name}`, b => {
    if (r.how === 'air') b.append(p(`Your tank ran dry at ${Math.round(r.max > 3 ? r.mean : r.max)} m. Your buddy passed you their spare regulator and the two of you came up on one tank. That is the dive nobody wants in their log.`));
    if (r.how === 'ox') b.append(p('You breathed oxygen-rich gas deeper than it is safe. Your buddy saw you twitch, took hold of you and brought you up. You were lucky.'));
    if (aborted) b.append(p('You called the dive and came up the line with your buddy. Nothing from this dive is kept.'));
    b.append(dl([['Deepest', `${r.max.toFixed(1)} m`], ['Dive time', `${Math.round(r.time)} min`], ['Gas left', `${Math.round(r.bar)} bar`], ['Breathing rate', r.sac ? `${Math.round(r.sac)} l/min` : '\u2013']]));
    if (r.bad.length) {
      const ul = el('ul', 'bad');
      for (const x of r.bad) ul.append(el('li', '', x));
      b.append(el('h3', '', 'In the log'), ul);
      if (grave) b.append(p('The dive officer has stood you down for the rest of the day.'));
    } else if (!aborted && r.max >= 5) b.append(p(`A clean dive. ${S.cert < 40 ? `That makes ${S.clean} in a row.` : ''}`));
    if (r.spooked) b.append(p(`${r.spooked === 1 ? 'One animal' : `${r.spooked} animals`} left because you came too close.`, 'dim'));
  });
  const pay = [];
  if (!aborted) {
    // photographs first: each one is matched against the catalogue by eye
    const good = r.photos.filter(ph => ph.q >= 0.4),
      poor = r.photos.length - good.length;
    for (let i = 0; i < good.length; i++) await match(good[i], i + 1, good.length);
    const fresh = good.filter(ph => ph.fresh).length,
      again = good.filter(ph => ph.again).length;
    if (fresh) pay.push([`${fresh} new animal${fresh > 1 ? 's' : ''} in the catalogue`, fresh * 40]);
    if (again) pay.push([`${again} animal${again > 1 ? 's' : ''} seen again`, again * 70]);
    if (poor) pay.push([`${poor} photograph${poor > 1 ? 's' : ''} too poor to use`, 0]);
    if (j.type === 'photo') {
      j.got += good.filter(ph => ph.sp === j.sp).length;
      if (j.got >= j.need) {
        j.done = 1;
        pay.push([j.title, j.pay]);
      }
    }
    if (r.tagged) {
      const a = entry(r.tagged.sp, r.tagged.k);
      fit(r.tagged.sp, r.tagged.k, r.site, !!a);
      if (j.type === 'tag') {
        j.done = 1;
        pay.push([a ? `${j.title}: the tag is on ${label(r.tagged.sp, a)}` : `${j.title}: tagged, but nobody knows which animal carries it`, a ? j.pay : Math.round(j.pay * 0.6)]);
      }
    } else if (j.type === 'tag') pay.push(['The tag is still in its box. It will keep for another day.', 0]);
    if (r.rescue) {
      if (r.rescue.freed) {
        j.done = 1;
        S.saved++;
        pay.push(['Turtle cut free, and the net is out of the sea', j.pay]);
      } else if (r.rescue.lost) {
        j.done = 1;
        pay.push([`The turtle went to the vet still tangled, with ${r.rescue.left} strand${r.rescue.left === 1 ? '' : 's'} uncut`, Math.round(j.pay * 0.4)]);
      } else pay.push(['The turtle is still in the net. Go back for it.', 0]);
    }
    if (j.type === 'check') {
      if (!r.bad.length && r.max >= 11) {
        j.done = S.told.checkout = 1;
        pay.push(['Check-out dive passed', j.pay]);
      } else pay.push([r.max < 11 ? 'Check-out not passed: you did not reach the bottom' : 'Check-out not passed: the dive officer wants a clean dive', 0]);
    }
    if (r.truth) {
      let hit = 0,
        all = 0,
        n = 0;
      const rows = {};
      for (const [id, tr] of Object.entries(r.truth)) {
        all += tr;
        hit += Math.min(r.sheet[id]?.n || 0, tr);
      }
      for (const [id, row] of Object.entries(r.sheet)) {
        if (!row.n) continue;
        n += row.n;
        rows[id] = [row.n, Math.round(row.g)];
      }
      const acc = all ? hit / all : 0;
      r.count = { n, all, acc, rows };
      if (r.taped) {
        S.counts.push({ day: S.day, site: r.site, n, acc, rows });
        if (j.type === 'count') {
          if (acc >= 0.5) {
            j.done = 1;
            pay.push([`${j.title}: ${Math.round(acc * 100)}% of the fish in the belt`, Math.round((j.pay * (0.5 + 0.5 * acc)) / 10) * 10]);
          } else pay.push(['The count missed too many fish to be used for pay, but it is on file', 0]);
        }
      } else pay.push(['The count does not stand: the whole tape has to be swum', 0]);
    }
  }
  for (const [, v] of pay) S.funds += v;
  const news = milestones();
  keep();
  show();
  if (pay.length || news.length || r.count)
    await ask('Results', b => {
      if (r.count) {
        b.append(el('h3', '', `Fish count: ${r.count.n} tallied`), p(`The belt held ${r.count.all} when you started. Fish come and go, and wary ones bolt, so no two counts agree.`, 'dim'));
        const t = el('table'),
          hr = el('tr');
        for (const h of ['', 'Tallied', 'In the belt', 'Average length', 'Weight']) hr.append(el('th', '', h));
        t.append(hr);
        for (const id of Object.keys({ ...r.truth, ...r.count.rows })) {
          const row = r.sheet[id],
            tr = el('tr');
          for (const v of [FISH[id].name, row?.n || 0, r.truth[id] || 0, row?.n ? `${Math.round(row.sizes.reduce((a, c) => a + c, 0) / row.n)} cm` : '\u2013', row?.n ? `${(row.g / 1000).toFixed(1)} kg` : '\u2013']) tr.append(el('td', '', v));
          t.append(tr);
        }
        b.append(t);
      }
      if (pay.length) {
        const t = el('table');
        for (const [k, v] of pay) {
          const tr = el('tr');
          tr.append(el('td', '', k), el('td', '', v ? money(v) : ''));
          t.append(tr);
        }
        const tr = el('tr');
        tr.append(el('td', '', 'Boat fuel and tank fill'), el('td', '', money(-(35 + (r.o2 > 0.21 ? 12 : 0)))));
        t.append(tr);
        b.append(el('h3', '', 'The books'), t);
      }
      for (const [k, v] of news) b.append(el('h3', '', k), p(v));
    }, 'Back to the station');
  await dark(true);
  home();
  tab = 'Jobs';
  show();
  dark(false);
}
