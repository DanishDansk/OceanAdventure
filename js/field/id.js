// Photo identification: telling one animal from another by the marks it was born with or has picked up since.
// Each kind has one part of the body that researchers photograph, the same way every time.
import { TAU, clamp, lerp, rng } from '../util.js';
import { S } from './store.js';

// pop is how many of them use these waters. The game never tells you: you estimate it from your own sightings.
export const IDS = {
  whaleshark: { code: 'WS', sea: 'coral', pop: 34, name: 'Whale shark', part: 'Left flank, just behind the gills', side: 'left', at: 0.17, wide: 0.2, draw: 'spots', room: 3, how: 'Swim level with it on its left side and frame the spots behind the gill slits.', fact: 'The spots behind the gills are different on every whale shark. Researchers match them with software first written to match star fields.' },
  humpback: { code: 'HW', sea: 'coral', pop: 26, name: 'Humpback whale', part: 'Underside of the tail', side: 'tail', at: -0.46, wide: 0.3, draw: 'fluke', room: 10, how: 'Get behind and below the whale and frame the underside of its tail.', fact: 'The black and white pattern under a humpback\u2019s tail, and the scalloped edge, stay with it for life. Catalogues hold tens of thousands of tails.' },
  bottlenose: { code: 'BD', sea: 'coral', pop: 22, name: 'Bottlenose dolphin', part: 'Dorsal fin, from the side', side: 'either', at: 0.02, up: 0.16, wide: 0.15, draw: 'fin', room: 2, how: 'Frame the fin on its back from the side. The nicks in the rear edge are what you need.', fact: 'Dolphins nick and tear the thin rear edge of the dorsal fin in fights and play. The notches never grow back, so they work as a name tag.' },
  manta: { code: 'MR', sea: 'coral', pop: 24, name: 'Reef manta ray', traffic: true, part: 'Belly, between the gills', side: 'below', at: 0.05, wide: 0.3, draw: 'belly', room: 3, how: 'Stay low and let it pass over you, then photograph its belly from below.', fact: 'Every manta has its own pattern of dark spots on a white belly. Never swim above a manta at a cleaning station: it will leave.' },
  turtle: { code: 'GT', sea: 'coral', pop: 18, name: 'Green turtle', traffic: true, part: 'Side of the head', side: 'either', at: 0.42, wide: 0.16, draw: 'scales', room: 1.5, how: 'Come up slowly from the side and frame the scales behind its eye.', fact: 'The scales on each side of a sea turtle\u2019s face are arranged differently in every animal, and the two sides do not match.' },
  greatwhite: { code: 'GW', sea: 'kelp', pop: 24, name: 'Great white shark', part: 'Dorsal fin, from the side', side: 'either', at: 0.08, up: 0.2, wide: 0.16, draw: 'fin', room: 4, how: 'Stay still and let it pass. Frame the big fin on its back from the side.', fact: 'The notches in the rear edge of a white shark\u2019s dorsal fin have been used to follow the same sharks for more than twenty years.' },
  orca: { code: 'KW', sea: 'kelp', pop: 16, name: 'Orca', part: 'Dorsal fin and saddle patch, left side', side: 'left', at: -0.02, up: 0.2, wide: 0.24, draw: 'saddle', room: 6, how: 'Photograph its left side: the fin, and the grey saddle patch behind it.', fact: 'Every orca on the Pacific coast of North America is known by its fin and saddle patch. The census has run every year since the 1970s.' },
  sevengill: { code: 'SG', sea: 'kelp', pop: 28, name: 'Broadnose sevengill shark', part: 'Spots on the flank', side: 'either', at: 0.1, wide: 0.24, draw: 'dots', room: 2, how: 'Let it cruise past and frame the spotted flank from the side.', fact: 'The black and white freckles on a sevengill stay the same for years, so photographs can stand in for tags.' },
};
const SEED = { whaleshark: 11, humpback: 23, bottlenose: 37, manta: 41, turtle: 53, greatwhite: 67, orca: 79, sevengill: 83 };
// what is known of one animal without catching it
export function animal(sp, k) {
  const r = rng(SEED[sp] * 1000 + k * 7 + 1);
  return { male: r() < 0.5, size: 0.72 + r() * 0.28, scar: r() < 0.3 };
}
// which animal has just swum into view: any of them that is not here already
export function who(sp, here) {
  const n = IDS[sp].pop;
  for (let i = 0; i < 30; i++) {
    const k = Math.floor(Math.random() * n);
    if (!here.has(k)) return k;
  }
  return Math.floor(Math.random() * n);
}

// ---- drawing the part of the animal that names it ----
const PAINT = {
  // rows of pale spots between pale bars, on blue-grey skin
  spots(c, w, h, r) {
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#34485a');
    g.addColorStop(1, '#5f7b8c');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    c.strokeStyle = 'rgba(226,236,232,.75)';
    c.fillStyle = 'rgba(232,240,236,.92)';
    const cols = 6 + Math.floor(r() * 5),
      size = 0.8 + r() * 0.9,
      deep = 4 + Math.floor(r() * 3);
    for (let i = 0; i <= cols; i++) {
      const x = (i / cols) * w + (r() - 0.5) * 6,
        lean = (r() - 0.5) * 12;
      if (r() < 0.82) {
        c.lineWidth = 1.2 + r() * 1.6;
        c.beginPath();
        c.moveTo(x, r() * h * 0.2);
        c.quadraticCurveTo(x + lean, h * 0.5, x + (r() - 0.5) * 8, h * (0.8 + r() * 0.2));
        c.stroke();
      }
      const rows = deep + (r() < 0.25 ? 1 : 0);
      for (let j = 0; j < rows; j++) {
        if (r() < 0.2) continue;
        const px = x + w / cols / 2 + (r() - 0.5) * 7,
          py = ((j + 0.5) / rows) * h + (r() - 0.5) * 8,
          s = (1.6 + r() * 2.2) * size;
        c.beginPath();
        c.ellipse(px, py, s, s * (0.75 + r() * 0.4), 0, 0, TAU);
        c.fill();
        if (r() < 0.2) {
          c.beginPath();
          c.arc(px + s * 1.9, py + (r() - 0.5) * 5, s * 0.6, 0, TAU);
          c.fill();
        }
      }
    }
    // some carry the scar of a boat's propeller or a shark's bite
    if (r() < 0.3) {
      c.strokeStyle = 'rgba(20,30,38,.8)';
      c.lineWidth = 2.5;
      const x = w * (0.2 + r() * 0.6),
        y = h * (0.2 + r() * 0.5);
      for (let i = 0; i < 3; i++) {
        c.beginPath();
        c.moveTo(x + i * 9, y);
        c.lineTo(x + i * 9 + 12, y + 26);
        c.stroke();
      }
    }
  },
  // the underside of a humpback's tail: black, white, and the scars of a life at sea
  fluke(c, w, h, r) {
    c.fillStyle = '#2a5266';
    c.fillRect(0, 0, w, h);
    const edge = [];
    for (let i = 0; i <= 14; i++) edge.push((r() - 0.5) * 6 + (r() < 0.14 ? 7 + r() * 6 : 0));
    const shape = () => {
      c.beginPath();
      c.moveTo(w * 0.03, h * 0.3);
      c.quadraticCurveTo(w * 0.28, h * 0.18, w * 0.5, h * 0.52);
      c.quadraticCurveTo(w * 0.72, h * 0.18, w * 0.97, h * 0.3);
      for (let i = 0; i <= 7; i++) {
        const t = i / 7;
        c.lineTo(lerp(w * 0.95, w * 0.52, t), lerp(h * 0.42, h * 0.8, t ** 0.7) - edge[i]);
      }
      c.lineTo(w * 0.5, h * 0.66);
      for (let i = 0; i <= 7; i++) {
        const t = 1 - i / 7;
        c.lineTo(lerp(w * 0.05, w * 0.48, t), lerp(h * 0.42, h * 0.8, t ** 0.7) - edge[7 + i]);
      }
      c.closePath();
    };
    shape();
    c.fillStyle = '#14171b';
    c.fill();
    c.save();
    shape();
    c.clip();
    const white = r(); // from an all black tail to an all white one
    c.fillStyle = '#e9ecea';
    for (const side of [-1, 1]) {
      const n = Math.floor(white * 7 + r() * 2);
      for (let i = 0; i < n; i++) {
        const x = w * 0.5 + side * w * (0.06 + r() * 0.36 * (0.4 + white)),
          y = h * (0.4 + r() * 0.32);
        c.beginPath();
        c.ellipse(x, y, 8 + r() * 26 * (0.3 + white), 6 + r() * 14, r() * 3, 0, TAU);
        c.fill();
      }
    }
    c.fillStyle = '#14171b';
    for (let i = 0; i < 5 + r() * 8; i++) {
      c.beginPath();
      c.arc(r() * w, h * (0.3 + r() * 0.5), 1.5 + r() * 5, 0, TAU);
      c.fill();
    }
    // rake marks: the parallel tooth scars of an orca that once had hold of it
    c.strokeStyle = white > 0.5 ? 'rgba(20,23,27,.8)' : 'rgba(225,230,228,.8)';
    c.lineWidth = 1.2;
    for (let k = 0; k < Math.floor(r() * 3); k++) {
      const x = w * (0.12 + r() * 0.76),
        y = h * (0.38 + r() * 0.25),
        a = r() * 3;
      for (let i = 0; i < 3; i++) {
        c.beginPath();
        c.moveTo(x + i * 4 * Math.sin(a), y + i * 4 * Math.cos(a));
        c.lineTo(x + i * 4 * Math.sin(a) + 20 * Math.cos(a), y + i * 4 * Math.cos(a) - 20 * Math.sin(a));
        c.stroke();
      }
    }
    c.restore();
  },
  // a fin seen from the side: what matters is the rear edge
  fin(c, w, h, r, o) {
    c.fillStyle = o.sp === 'greatwhite' ? '#28505f' : '#2d5d78';
    c.fillRect(0, 0, w, h);
    const shark = o.sp === 'greatwhite',
      tip = [w * (0.6 + r() * 0.1), h * (0.1 + r() * 0.06)],
      front = [w * 0.16, h * 0.9],
      back = [w * (0.8 + r() * 0.06), h * 0.9],
      hook = shark ? 0.06 + r() * 0.06 : 0.16 + r() * 0.14,
      nicks = [];
    for (let i = 0, n = 1 + Math.floor(r() * 4); i < n; i++) nicks.push([0.12 + r() * 0.8, 4 + r() * 9, r() < 0.5]);
    nicks.sort((a, b) => a[0] - b[0]);
    const rear = t => [lerp(tip[0], back[0], t) - Math.sin(t * Math.PI) * w * hook + (shark && t > 0.86 ? (t - 0.86) * w * 0.5 : 0), lerp(tip[1], back[1], t)];
    c.beginPath();
    c.moveTo(...front);
    c.quadraticCurveTo(w * (0.3 + r() * 0.08), h * 0.3, tip[0], tip[1]);
    if (r() < 0.2) c.lineTo(tip[0] + 5, tip[1] + 7); // the tip itself is gone
    let t = 0;
    for (const [at, deep, sharp] of nicks) {
      for (; t < at - 0.03; t += 0.03) c.lineTo(...rear(t));
      const [x, y] = rear(at);
      if (sharp) c.lineTo(x - deep, y);
      else c.quadraticCurveTo(x - deep * 1.6, y - 2, x - deep * 0.6, y + 4);
      t = at + 0.035;
    }
    for (; t <= 1; t += 0.03) c.lineTo(...rear(t));
    c.lineTo(...back);
    c.closePath();
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, shark ? '#59646c' : '#7c8890');
    g.addColorStop(1, shark ? '#6d787e' : '#99a4aa');
    c.fillStyle = g;
    c.fill();
    c.save();
    c.clip();
    if (shark) {
      // pale blotches low on the fin
      c.fillStyle = 'rgba(214,220,220,.55)';
      for (let i = 0; i < r() * 5; i++) {
        c.beginPath();
        c.ellipse(w * (0.3 + r() * 0.45), h * (0.55 + r() * 0.35), 3 + r() * 9, 2 + r() * 5, r() * 3, 0, TAU);
        c.fill();
      }
    }
    c.strokeStyle = 'rgba(232,236,236,.6)';
    c.lineWidth = 1;
    for (let i = 0; i < r() * 5; i++) {
      const x = w * (0.3 + r() * 0.4),
        y = h * (0.3 + r() * 0.5);
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x + (r() - 0.5) * 34, y + (r() - 0.5) * 22);
      c.stroke();
    }
    c.restore();
    c.fillStyle = shark ? '#59646c' : '#7c8890';
    c.fillRect(0, h * 0.9, w, h * 0.1);
  },
  // an orca from the left: the fin, and the grey saddle behind it
  saddle(c, w, h, r) {
    c.fillStyle = '#39586a';
    c.fillRect(0, 0, w, h);
    const male = r() < 0.4,
      top = male ? h * 0.04 : h * 0.3,
      lean = male ? r() * 0.05 : 0.08 + r() * 0.1,
      x0 = w * 0.2,
      x1 = w * (male ? 0.46 : 0.5),
      nick = r() < 0.6 ? [0.2 + r() * 0.6, 3 + r() * 6] : null;
    c.fillStyle = '#0d0f12';
    c.fillRect(0, h * 0.62, w, h * 0.38);
    c.beginPath();
    c.moveTo(x0, h * 0.64);
    c.quadraticCurveTo(x0 + w * 0.06, h * 0.35, x1 - w * 0.02 + w * lean, top);
    for (let t = 0; t <= 1.001; t += 0.05) {
      let x = lerp(x1 + w * lean, x1 + w * 0.02, t) - Math.sin(t * Math.PI) * w * lean * 0.8;
      const y = lerp(top, h * 0.64, t);
      if (nick && Math.abs(t - nick[0]) < 0.035) x -= nick[1];
      c.lineTo(x, y);
    }
    c.closePath();
    c.fill();
    // the saddle patch: open ones have a finger of black reaching into the grey
    const sx = x1 + w * 0.03,
      long = w * (0.28 + r() * 0.12),
      open = r() < 0.45;
    c.fillStyle = '#8b959b';
    c.beginPath();
    c.moveTo(sx, h * 0.7);
    c.quadraticCurveTo(sx + long * 0.3, h * (0.6 + r() * 0.04), sx + long, h * (0.66 + r() * 0.05));
    c.quadraticCurveTo(sx + long * 0.6, h * (0.86 + r() * 0.08), sx - w * 0.05, h * (0.88 + r() * 0.06));
    c.quadraticCurveTo(sx - w * 0.02, h * 0.78, sx, h * 0.7);
    c.fill();
    c.fillStyle = '#0d0f12';
    if (open) {
      c.beginPath();
      c.ellipse(sx + long * (0.35 + r() * 0.3), h * 0.7, long * (0.16 + r() * 0.12), h * (0.025 + r() * 0.03), r() * 0.5 - 0.1, 0, TAU);
      c.fill();
    }
    c.strokeStyle = '#0d0f12';
    c.lineWidth = 1.3;
    for (let i = 0; i < r() * 4; i++) {
      const x = sx + r() * long * 0.8,
        y = h * (0.7 + r() * 0.12);
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x + (r() - 0.5) * 26, y + (r() - 0.5) * 14);
      c.stroke();
    }
  },
  // a manta from below: dark blotches on white, between the two rows of gill slits
  belly(c, w, h, r) {
    const g = c.createRadialGradient(w / 2, h / 2, 10, w / 2, h / 2, w * 0.7);
    g.addColorStop(0, '#eef0ee');
    g.addColorStop(1, '#b9c3c6');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    c.strokeStyle = '#3c4448';
    c.lineWidth = 2;
    for (const s of [-1, 1])
      for (let i = 0; i < 5; i++) {
        const x = w / 2 + s * w * (0.2 - i * 0.012),
          y = h * (0.14 + i * 0.11);
        c.beginPath();
        c.moveTo(x - s * 3, y);
        c.quadraticCurveTo(x + s * 9, y + 4, x + s * 20, y - 1);
        c.stroke();
      }
    c.fillStyle = '#23282c';
    for (let i = 0, n = 3 + Math.floor(r() * 9); i < n; i++) {
      const x = w / 2 + (r() - 0.5) * w * (r() < 0.6 ? 0.3 : 0.8),
        y = h * (0.2 + r() * 0.72),
        s = 2.5 + r() * r() * 15;
      c.beginPath();
      c.ellipse(x, y, s, s * (0.5 + r() * 0.7), r() * 3, 0, TAU);
      c.fill();
    }
    if (r() < 0.4) {
      c.fillStyle = 'rgba(40,46,50,.8)';
      c.beginPath();
      c.ellipse(w * (r() < 0.5 ? 0.08 : 0.92), h * 0.75, w * 0.14, h * 0.3, 0, 0, TAU);
      c.fill();
    }
  },
  // the side of a turtle's head: the plates behind the eye
  scales(c, w, h, r) {
    c.fillStyle = '#c9bd84';
    c.fillRect(0, 0, w, h);
    const cols = 3 + Math.floor(r() * 2),
      plate = pts => {
        c.beginPath();
        pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
        c.closePath();
        c.fill();
      };
    let x = w * 0.3;
    for (let i = 0; i < cols; i++) {
      const wide = (w * 0.68) / cols + (r() - 0.5) * 12,
        rows = 2 + Math.floor(r() * 3);
      let y = h * 0.06;
      for (let j = 0; j < rows; j++) {
        const tall = (h * 0.88) / rows + (r() - 0.5) * 10,
          q = () => (r() - 0.5) * 7;
        c.fillStyle = `rgb(${70 + r() * 30},${52 + r() * 22},${30 + r() * 14})`;
        plate([[x + 3 + q(), y + 3 + q()], [x + wide / 2, y + 2 + q()], [x + wide - 3 + q(), y + 3 + q()], [x + wide - 2 + q(), y + tall / 2], [x + wide - 3 + q(), y + tall - 3 + q()], [x + wide / 2, y + tall - 2 + q()], [x + 3 + q(), y + tall - 3 + q()], [x + 2 + q(), y + tall / 2]]);
        y += tall;
      }
      x += wide;
    }
    // the eye, and the plates around it
    c.fillStyle = '#5d4a2b';
    plate([[w * 0.03, h * 0.2], [w * 0.27, h * 0.14], [w * 0.28, h * 0.84], [w * 0.04, h * 0.8]]);
    c.fillStyle = '#0e0c09';
    c.beginPath();
    c.ellipse(w * 0.15, h * 0.48, w * 0.07, h * 0.12, 0, 0, TAU);
    c.fill();
    c.fillStyle = 'rgba(255,255,255,.5)';
    c.beginPath();
    c.arc(w * 0.165, h * 0.43, 2.2, 0, TAU);
    c.fill();
  },
  // freckles on a sevengill's flank
  dots(c, w, h, r) {
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#5b5a50');
    g.addColorStop(1, '#96958a');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    for (let i = 0, n = 14 + Math.floor(r() * 26); i < n; i++) {
      c.fillStyle = r() < 0.72 ? '#16150f' : '#e4e3da';
      c.beginPath();
      c.arc(r() * w, r() * h, 1.3 + r() * r() * 5, 0, TAU);
      c.fill();
    }
  },
};
// Draw the naming part of one animal on a canvas. q is how good the photograph was: a poor one is soft,
// dark and a little off-centre, as real ones are. q = 1 is the clean reference picture.
export function portrait(canvas, sp, k, q = 1, shot = 0) {
  const w = canvas.width,
    h = canvas.height,
    c = canvas.getContext('2d'),
    soft = document.createElement('canvas'),
    s = clamp(lerp(0.16, 1, q ** 1.4), 0.12, 1);
  soft.width = Math.max(24, Math.round(240 * s));
  soft.height = Math.max(15, Math.round(150 * s));
  const d = soft.getContext('2d');
  d.scale(soft.width / 240, soft.height / 150);
  PAINT[IDS[sp].draw](d, 240, 150, rng(SEED[sp] * 7919 + k * 104729), { sp });
  c.save();
  c.fillStyle = '#0a2029';
  c.fillRect(0, 0, w, h);
  if (shot) {
    // no two photographs of the same animal are framed alike
    const r = rng(shot),
      z = 1.04 + r() * 0.2;
    c.translate(w / 2 + (r() - 0.5) * w * 0.12, h / 2 + (r() - 0.5) * h * 0.12);
    c.rotate((r() - 0.5) * 0.16);
    c.scale(z, z);
    c.translate(-w / 2, -h / 2);
  }
  c.imageSmoothingQuality = 'high';
  c.drawImage(soft, 0, 0, w, h);
  c.restore();
  if (q < 1) {
    // murky water: the picture loses contrast and goes blue-green
    c.fillStyle = `rgba(30,78,92,${clamp(0.62 - q * 0.6, 0, 0.6)})`;
    c.fillRect(0, 0, w, h);
  }
  return canvas;
}

// ---- the catalogue ----
export const known = sp => S.cat[sp] || [];
export const entry = (sp, k) => known(sp).find(a => a.k === k);
export const label = (sp, a) => `${IDS[sp].code}-${String(a.n).padStart(3, '0')}`;
// write one good photograph into the catalogue. Returns the entry and whether the animal is new.
export function record(sp, k, day, site, q, img) {
  const list = (S.cat[sp] ||= []);
  let a = list.find(e => e.k === k);
  const fresh = !a;
  if (!a) list.push((a = { k, n: list.length + 1, days: [], q: 0, img: '', first: day, site }));
  const again = !fresh && !a.days.includes(day);
  if (!a.days.includes(day)) a.days.push(day);
  if (q > a.q) {
    a.q = q;
    if (img) a.img = img;
  }
  return { a, fresh, again };
}
// Mark and recapture without ever touching the animal: a photograph is the mark, and a second photograph on a
// later day is the recapture. This is the Schnabel method, with Chapman's correction for small samples.
export function estimate(sp) {
  const list = known(sp),
    days = [...new Set(list.flatMap(a => a.days))].sort((a, b) => a - b);
  let cm = 0,
    again = 0;
  const marked = new Set(),
    curve = [];
  for (const d of days) {
    const today = list.filter(a => a.days.includes(d)),
      back = today.filter(a => marked.has(a.k)).length;
    cm += today.length * marked.size;
    again += back;
    for (const a of today) marked.add(a.k);
    curve.push(marked.size);
  }
  const out = { known: list.length, days: days.length, again, curve, est: 0, lo: 0, hi: 0 };
  if (days.length < 2 || !cm) return out;
  // the range comes from how much luck there is in a small count of resightings
  const up = (again + 1) * (1 - 1 / (9 * (again + 1)) + 1.96 / (3 * Math.sqrt(again + 1))) ** 3,
    down = again ? again * (1 - 1 / (9 * again) - 1.96 / (3 * Math.sqrt(again))) ** 3 : 0;
  out.est = Math.max(Math.round(cm / (again + 1)), list.length);
  out.lo = Math.max(Math.round(cm / up), list.length);
  out.hi = down > 0 ? Math.round(cm / down) : Infinity;
  return out;
}
