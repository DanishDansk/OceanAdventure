// The hydrophone: half a minute of the sea recorded from under the boat, drawn as a picture of sound.
// You put a name to each noise in it. The picture and the sound are made from the same notes, so they agree.
import { clamp } from '../util.js';
import { sound } from '../stage.js';
import { SITES } from './sites.js';
import { $, S, el } from './store.js';

const LO = 10,
  HI = 24000,
  SEC = 36,
  W = 720,
  H = 250,
  PX = W / SEC,
  SPAN = Math.log(HI / LO),
  rand = (a, b) => a + Math.random() * (b - a),
  yy = (f, h) => h * (1 - Math.log(clamp(f, LO, HI) / LO) / SPAN),
  // a call is a list of pitches evenly spaced in time, joined the way a slide whistle joins them
  at = (f, u) => {
    const n = f.length - 1,
      i = Math.min(Math.floor(u * n), n - 1);
    return f[i] * (f[i + 1] / f[i]) ** (u * n - i);
  };
export const lab = { fast: false, rec: null }; // for the test scripts

// tones: [start, length, pitches, loudness, overtones]. clicks: [start, low, high]. thumps and haze: [start, length, low, high].
export const KINDS = {
  humpback: {
    name: 'Humpback song',
    tell: 'Long moans, cries and chirps one after another, from deep rumbles up to squeals.',
    fact: 'Only the males sing, mostly on the breeding grounds. Every male in an ocean sings the same song, and it changes from year to year.',
    make() {
      const units = [[[140, 110, 96], 1.5, 5], [[320, 760, 690], 1.0, 4], [[1400, 2300, 1900], 0.45, 2], [[90, 180, 120], 1.2, 6], [[230, 900], 0.6, 3]],
        tones = [];
      let t = 0;
      for (const i of [0, 1, 1, 2, 3, 4].slice(0, 5 + (Math.random() < 0.5))) {
        const [f, l, h] = units[i];
        tones.push([t, l, f.map(x => x * rand(0.94, 1.06)), 0.16, h]);
        t += l + rand(0.2, 0.45);
      }
      return { len: t, tones };
    },
  },
  whistle: {
    name: 'Dolphin whistles',
    tell: 'Thin lines that swoop up and down high in the picture. The same shape comes two or three times.',
    fact: 'Each bottlenose dolphin invents its own whistle as a calf and keeps it for life. Others copy it to call that dolphin, much as we use a name.',
    make() {
      const f = [rand(5, 9), rand(10, 17), rand(6, 12), rand(11, 18), rand(7, 10)].map(x => x * 1000),
        l = rand(0.6, 0.9),
        tones = [];
      let t = 0;
      for (let i = 0; i < 3; i++) {
        tones.push([t, l, f, 0.05, 1]);
        t += l + 0.3;
      }
      return { len: t - 0.3, tones };
    },
  },
  clicks: {
    name: 'Dolphin clicks',
    tell: 'A row of thin upright lines at the top of the picture that crowd together into a buzz.',
    fact: 'Echolocation. The clicks speed up as the dolphin closes on a fish. Most of the sound is pitched far above human hearing.',
    make() {
      const clicks = [];
      let t = 0;
      for (let gap = 0.17; gap > 0.012; gap *= 0.9) {
        clicks.push([t, 7000, HI]);
        t += gap;
      }
      for (let i = 0; i < 14; i++) {
        clicks.push([t, 7000, HI]);
        t += 0.012;
      }
      return { len: t, clicks };
    },
  },
  knocks: {
    name: 'Fish knocks',
    tell: 'Short dull thumps low in the picture, in an uneven row.',
    fact: 'Many reef fish drum on their swim bladders with special muscles: to court, to warn, to keep a group together. A healthy reef at dusk is loud with them.',
    make() {
      const thumps = [];
      let t = 0;
      for (let i = 0, n = 5 + Math.floor(Math.random() * 4); i < n; i++) {
        thumps.push([t, 0.07, 130, 520]);
        t += rand(0.25, 0.55);
      }
      return { len: t, thumps };
    },
  },
  boat: {
    name: 'Boat engine',
    tell: 'Straight level lines stacked low in the picture for many seconds, with a grey smear above them.',
    fact: 'Engine noise sits in the same low band that whales and fish call in, and it carries for kilometres. Animals near busy water call louder, or stop calling.',
    make() {
      const f = rand(52, 95),
        len = rand(6.5, 8.5);
      return { len, tones: [[0, len, [f * 1.03, f, f * 0.97], 0.09, 7]], haze: [[0.5, len - 1, 300, 2600]] };
    },
  },
  orca: {
    name: 'Orca calls',
    tell: 'A ladder of many close lines that bends upward, often with a second thin voice above it.',
    fact: 'Each family of orcas has its own set of calls, handed down from mother to calf. A trained ear can tell which pod is passing without seeing a fin.',
    make() {
      const b = rand(520, 700),
        l = rand(0.9, 1.2),
        tones = [];
      let t = 0;
      for (let i = 0; i < 2; i++) {
        tones.push([t, l, [b, b * 1.9, b * 1.6, b * 2.2], 0.09, 8], [t + 0.1, l - 0.2, [6200, 7600, 7000], 0.03, 1]);
        t += l + 0.5;
      }
      return { len: t - 0.5, tones };
    },
  },
  sealion: {
    name: 'Sea lion barks',
    tell: 'A quick row of short stacked dashes in the middle of the picture.',
    fact: 'California sea lions bark under water as well as on the rocks. Males do it to hold a patch of sea in front of the colony.',
    make() {
      const tones = [];
      let t = 0;
      for (let i = 0, n = 6 + Math.floor(Math.random() * 3); i < n; i++) {
        tones.push([t, 0.17, [430, 310], 0.11, 5]);
        t += rand(0.3, 0.4);
      }
      return { len: t, tones };
    },
  },
  fin: {
    name: 'Fin whale pulses',
    tell: 'Short bars at the very bottom of the picture, near 20 Hz, many seconds apart like a slow clock.',
    fact: 'Among the loudest sounds any animal makes, and too low for small speakers: you will see it here but probably not hear it. It carries for hundreds of kilometres.',
    make: () => ({ len: 8.2, tones: [[0, 1, [24, 18], 0.3, 1], [7.2, 1, [24, 18], 0.3, 1]] }),
  },
  hum: {
    name: 'Midshipman hum',
    tell: 'One steady line near 100 Hz with fainter copies above it, droning on without a break.',
    fact: 'The plainfin midshipman is a fish that hums to attract a mate, for up to an hour at a time. People on houseboats have blamed the noise on pumps and submarines.',
    make() {
      const f = rand(92, 104),
        len = rand(5, 6.5);
      return { len, tones: [[0, len, [f, f], 0.09, 4]] };
    },
  },
};
lab.KINDS = KINDS;
export const SEA_KINDS = { coral: ['humpback', 'whistle', 'clicks', 'knocks', 'boat'], kelp: ['orca', 'sealion', 'fin', 'hum', 'boat'] };
// what you are likely to hear where
const HEARD = {
  lagoon: { whistle: 3, clicks: 3, knocks: 2, boat: 1 },
  gardens: { knocks: 3, whistle: 2, clicks: 2, boat: 0.5, humpback: 0.6 },
  fishers: { boat: 4, knocks: 1, whistle: 1, clicks: 1 },
  bommie: { knocks: 3, clicks: 1.5, whistle: 1.5, humpback: 1 },
  dropoff: { humpback: 3, knocks: 2, clicks: 1, boat: 1 },
  alley: { humpback: 4, whistle: 2, clicks: 2, boat: 1 },
  forest: { sealion: 3, hum: 3, boat: 1 },
  flats: { boat: 4, sealion: 2, hum: 1.5 },
  rocks: { sealion: 4, orca: 1.5, hum: 1.5, boat: 0.5 },
  bank: { orca: 4, fin: 3, boat: 1.2, sealion: 0.5 },
};
function record(site) {
  const s = SITES[site],
    w = HEARD[site],
    keys = Object.keys(w),
    sum = keys.reduce((a, k) => a + w[k], 0),
    ev = [];
  let t = rand(1, 2.5);
  for (let tries = 0; tries < 40 && ev.length < 7; tries++) {
    let q = Math.random() * sum,
      kind = keys[0];
    for (const k of keys)
      if ((q -= w[k]) < 0) {
        kind = k;
        break;
      }
    if (ev.filter(e => e.kind === kind).length >= 2) continue;
    const e = KINDS[kind].make();
    if (t + e.len > SEC - 0.6) {
      if (ev.length >= 4) break;
      continue;
    }
    ev.push({ kind, t, said: '', ...e });
    t += e.len + rand(0.9, 2.4);
  }
  // snapping shrimp crackle all day on a living reef, and less where the reef is worn down
  const snaps = s.blue ? 0.3 : (s.zone === 'reserve' ? 11 : 4) * (s.sea === 'kelp' ? 0.5 : 1) * rand(0.85, 1.15);
  return { site, ev, snaps };
}
function draw(g, e, x0, k, h) {
  g.save();
  g.lineCap = 'round';
  g.shadowColor = '#ff9a3c';
  g.shadowBlur = 5;
  g.strokeStyle = g.fillStyle = '#ffe9a8';
  for (const [t, len, f, vol, harm] of e.tones || [])
    for (let m = 1; m <= harm && Math.max(...f) * m < HI; m++) {
      g.globalAlpha = clamp(vol * 7, 0.4, 1) / m ** 0.6;
      g.lineWidth = m === 1 ? 2.2 : 1.4;
      g.beginPath();
      for (let i = 0, n = Math.max(2, Math.ceil((len * k) / 2)); i <= n; i++) {
        const u = i / n,
          x = x0 + (t + u * len) * k,
          y = yy(at(f, u) * m, h);
        if (i) g.lineTo(x, y);
        else g.moveTo(x, y);
      }
      g.stroke();
    }
  g.globalAlpha = 0.9;
  for (const [t, lo, hi] of e.clicks || []) g.fillRect(x0 + t * k, yy(hi, h), 1.2, yy(lo, h) - yy(hi, h));
  for (const [t, len, lo, hi] of e.thumps || []) g.fillRect(x0 + t * k, yy(hi, h), Math.max(len * k, 2.5), yy(lo, h) - yy(hi, h));
  g.shadowBlur = 0;
  g.globalAlpha = 0.17;
  g.fillStyle = '#cfe6ea';
  for (const [t, len, lo, hi] of e.haze || []) g.fillRect(x0 + t * k, yy(hi, h), len * k, yy(lo, h) - yy(hi, h));
  g.restore();
}
// the whole recording as one long picture
function strip(rec) {
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d'),
    bg = g.createLinearGradient(0, 0, 0, H);
  // the sea itself is never silent, and its rumble is loudest at the bottom of the picture
  bg.addColorStop(0, '#04101c');
  bg.addColorStop(0.55, '#07223a');
  bg.addColorStop(1, '#10506b');
  g.fillStyle = bg;
  g.fillRect(0, 0, W, H);
  for (let i = 0; i < 5200; i++) {
    g.fillStyle = `rgba(130,205,225,${Math.random() * 0.11})`;
    g.fillRect(Math.random() * W, H * Math.sqrt(Math.random()), 2, 1.5);
  }
  g.fillStyle = 'rgba(255,225,150,.42)';
  for (let i = 0, n = rec.snaps * SEC; i < n; i++) {
    const top = yy(rand(9000, HI), H);
    g.fillRect(Math.random() * W, top, 1, yy(rand(1800, 3500), H) - top);
  }
  for (const e of rec.ev) draw(g, e, e.t * PX, PX, H);
  return c;
}
// the box a detector would draw round a noise
function box(e) {
  let lo = HI,
    hi = LO;
  for (const [, , f, , harm] of e.tones || []) {
    lo = Math.min(lo, ...f);
    hi = Math.max(hi, Math.min(Math.max(...f) * harm, HI));
  }
  for (const r of [...(e.clicks || []).map(c => [c[1], c[2]]), ...(e.thumps || []).map(c => [c[2], c[3]]), ...(e.haze || []).map(c => [c[2], c[3]])]) {
    lo = Math.min(lo, r[0]);
    hi = Math.max(hi, r[1]);
  }
  const y0 = Math.max(yy(hi, H) - 6, 1),
    y1 = Math.min(yy(lo, H) + 6, H - 1);
  return [e.t * PX - 4, y0, e.len * PX + 8, y1 - y0];
}

// ---- the sound itself ----
function play(e, when, bus) {
  const c = sound.c;
  if (!c || !bus) return;
  const t0 = c.currentTime + when,
    noise = (t, len, lo, hi, vol) => {
      const s = c.createBufferSource(),
        k = c.createBiquadFilter(),
        v = c.createGain(),
        mid = Math.sqrt(lo * hi);
      s.buffer = sound.white;
      s.loop = true;
      k.type = 'bandpass';
      k.frequency.value = mid;
      k.Q.value = mid / (hi - lo);
      v.gain.setValueAtTime(0.0001, t0 + t);
      v.gain.linearRampToValueAtTime(vol, t0 + t + Math.min(0.004 + len * 0.25, 0.8));
      v.gain.exponentialRampToValueAtTime(0.0008, t0 + t + len);
      s.connect(k).connect(v).connect(bus);
      s.start(t0 + t);
      s.stop(t0 + t + len + 0.05);
    };
  for (const [t, len, f, vol, harm] of e.tones || []) {
    const o = c.createOscillator(),
      v = c.createGain(),
      a = t0 + t,
      rich = harm >= 4;
    o.type = rich ? 'sawtooth' : harm >= 2 ? 'triangle' : 'sine';
    o.frequency.setValueAtTime(f[0], a);
    f.slice(1).forEach((x, i) => o.frequency.exponentialRampToValueAtTime(x, a + (len * (i + 1)) / (f.length - 1)));
    v.gain.setValueAtTime(0.0001, a);
    v.gain.linearRampToValueAtTime(vol * (rich ? 0.6 : 1), a + Math.min(0.08, len * 0.2));
    v.gain.setValueAtTime(vol * (rich ? 0.6 : 1), a + len * 0.75);
    v.gain.exponentialRampToValueAtTime(0.0008, a + len);
    if (rich) {
      const lp = c.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = Math.max(...f) * harm;
      o.connect(lp).connect(v);
    } else o.connect(v);
    v.connect(bus);
    o.start(a);
    o.stop(a + len + 0.05);
  }
  for (const [t] of e.clicks || []) noise(t, 0.008, 6000, 16000, 0.22);
  for (const [t, len, lo, hi] of e.thumps || []) noise(t, len + 0.06, lo, hi, 0.5);
  for (const [t, len, lo, hi] of e.haze || []) noise(t, len, lo, hi, 0.05);
}
function crackle(rate, bus) {
  const c = sound.c;
  if (!c || !bus || rate < 1) return;
  const n = c.sampleRate * 3,
    b = c.createBuffer(1, n, c.sampleRate),
    d = b.getChannelData(0);
  for (let i = 0; i < rate * 3; i++) {
    const p = Math.floor(Math.random() * (n - 60)),
      a = rand(0.2, 0.7);
    for (let j = 0; j < 50; j++) d[p + j] += (Math.random() * 2 - 1) * a * Math.exp(-j / 9);
  }
  const s = c.createBufferSource(),
    k = c.createBiquadFilter(),
    v = c.createGain();
  s.buffer = b;
  s.loop = true;
  k.type = 'highpass';
  k.frequency.value = 2200;
  v.gain.value = 0.12;
  s.connect(k).connect(v).connect(bus);
  s.start();
}
// a small picture of what a kind of noise looks like, for the buttons
function icon(kind) {
  const c = el('canvas');
  c.width = 120;
  c.height = 54;
  const g = c.getContext('2d'),
    e = KINDS[kind].make();
  g.fillStyle = '#07223a';
  g.fillRect(0, 0, 120, 54);
  draw(g, e, 5, 110 / Math.max(e.len, 2.5), 54);
  return c;
}

// Run one session in the bench window. Resolves with the marked recording, or null if you pack up first.
export function listen(site) {
  const s = SITES[site],
    body = $('wbody'),
    row = $('wrow'),
    rec = (lab.rec = record(site)),
    pic = strip(rec),
    cv = el('canvas', 'sono'),
    g = cv.getContext('2d'),
    say = el('p', 'dim'),
    kinds = SEA_KINDS[s.sea],
    c = sound.c || (!S.mute && (sound.start(), sound.c));
  let bus = null,
    pick = -1,
    head = 0,
    alive = true;
  cv.width = W;
  cv.height = H + 22;
  if (c && !S.mute) {
    bus = c.createGain();
    bus.gain.value = 0.9;
    bus.connect(sound.out);
  }
  const hush = () => {
      bus?.disconnect();
      bus = null;
    },
    paint = () => {
      g.fillStyle = '#04101c';
      g.fillRect(0, 0, W, H + 22);
      const w = Math.min(head * PX, W);
      if (w > 0) g.drawImage(pic, 0, 0, w, H, 0, 0, w, H);
      g.font = '12px Archivo, sans-serif';
      g.fillStyle = 'rgba(200,230,235,.75)';
      for (const [f, t] of [[20, '20 Hz'], [100, '100 Hz'], [1000, '1 kHz'], [10000, '10 kHz']]) {
        g.fillRect(0, yy(f, H), 7, 1);
        g.fillText(t, 10, yy(f, H) + 4);
      }
      for (let t = 0; t <= SEC; t += 6) g.fillText(`${t} s`, clamp(t * PX - 8, 2, W - 30), H + 16);
      if (head < SEC) {
        g.fillStyle = '#fff';
        g.fillRect(w, 0, 1.5, H);
        return;
      }
      rec.ev.forEach((e, i) => {
        const [x, y, bw, bh] = box(e);
        g.lineWidth = i === pick ? 2.5 : 1.5;
        g.strokeStyle = i === pick ? '#fff' : e.said ? '#6fe0c8' : '#ff9a3c';
        g.setLineDash(e.said || i === pick ? [] : [5, 4]);
        g.strokeRect(x, y, bw, bh);
        g.setLineDash([]);
        g.fillStyle = g.strokeStyle;
        g.font = '600 13px Archivo, sans-serif';
        g.fillText(e.said ? KINDS[e.said].name : `${i + 1}`, clamp(x, 2, W - 110), y > 16 ? y - 5 : y + bh + 14, Math.max(bw, 56));
      });
    };
  return new Promise(done => {
    const end = result => {
        alive = false;
        hush();
        $('bench').close();
        done(result);
      },
      button = (t, f, cls = '') => {
        const b = el('button', cls, t);
        b.onclick = f;
        row.append(b);
        return b;
      },
      mark = () => {
        // the recording is in: boxes round every noise, and a button for each thing it could be
        body.textContent = '';
        row.textContent = '';
        say.textContent = 'The recorder has drawn a box round every noise that stood out. Tap a box, then say what made it.';
        const grid = el('div', 'sounds'),
          send = button('Send to the lab', () => end(rec)),
          again = button('Play it again', () => pick >= 0 && play(rec.ev[pick], 0.05, bus), 'soft');
        button('Pack up', () => end(null), 'soft');
        again.hidden = !bus;
        const fresh = () => {
          send.disabled = rec.ev.some(e => !e.said);
          paint();
        };
        for (const k of kinds) {
          const b = el('button');
          b.append(icon(k), el('b', '', KINDS[k].name), el('small', '', KINDS[k].tell));
          b.onclick = () => {
            if (pick < 0) return;
            rec.ev[pick].said = k;
            const next = rec.ev.findIndex(e => !e.said);
            if (next >= 0) select(next);
            else fresh();
          };
          grid.append(b);
        }
        const select = i => {
          pick = i;
          play(rec.ev[i], 0.05, bus);
          fresh();
        };
        cv.onclick = ev => {
          const r = cv.getBoundingClientRect(),
            x = ((ev.clientX - r.left) * W) / r.width,
            y = ((ev.clientY - r.top) * (H + 22)) / r.height;
          let best = -1,
            gap = 18;
          rec.ev.forEach((e, i) => {
            const [bx, by, bw, bh] = box(e),
              d = Math.max(bx - x, x - bx - bw, by - y, y - by - bh, 0);
            if (d < gap) {
              gap = d;
              best = i;
            }
          });
          if (best >= 0) select(best);
        };
        cv.style.cursor = 'pointer';
        body.append(cv, say, grid);
        pick = 0;
        fresh();
      },
      roll = () => {
        body.textContent = '';
        row.textContent = '';
        say.textContent = 'Recording. Up is higher pitch, right is later, brighter is louder.' + (bus ? '' : ' The sound is switched off, so read the picture.');
        body.append(cv, say);
        button('Pack up', () => end(null), 'soft');
        crackle(rec.snaps, bus);
        for (const e of rec.ev) play(e, 0.1 + e.t, bus);
        const t0 = performance.now();
        const step = () => {
          if (!alive) return;
          head = lab.fast ? SEC : (performance.now() - t0) / 1000;
          paint();
          if (head < SEC) return requestAnimationFrame(step);
          hush();
          if (c && !S.mute) {
            bus = c.createGain();
            bus.gain.value = 0.9;
            bus.connect(sound.out);
          }
          mark();
        };
        step();
      };
    $('wname').textContent = `Listening at ${s.name}`;
    body.textContent = '';
    row.textContent = '';
    body.append(el('p', '', 'The engine is off and the hydrophone hangs ten metres under the boat. It will record for 36 seconds. Water carries sound almost five times faster than air and far further, so you hear animals you would never see.'));
    button('Start recording', roll);
    button('Not now', () => end(null), 'soft');
    $('bench').showModal();
  });
}
