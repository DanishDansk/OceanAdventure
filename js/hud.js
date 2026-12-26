// What is written on the screen while you swim: messages, tips, and the readout a tag on the animal would record.
import { kmh } from './util.js';
import { seaName } from './world.js';
import { $, G } from './state.js';
import { input, water } from './stage.js';

// ---- messages ----
let noteT = 0,
  tipT = 0;
export function note(head, text = '', secs = 5) {
  const n = $('note');
  n.textContent = '';
  const s = document.createElement('strong');
  s.textContent = head;
  n.append(s, text);
  n.classList.add('on');
  noteT = secs;
}
export function tip(text, secs = 6) {
  $('tip').textContent = text;
  $('tip').classList.add('on');
  tipT = secs;
}
// ---- the first tips of a swim ----
let tips = [],
  tipWait = 0;
export function startTips(fresh) {
  tips = fresh ? guide() : [];
  tipWait = 1.2;
}
// nothing is being said, so there is room for news
export const quiet = () => !tips.length && tipT <= 0;
export function nextTip(dt) {
  if (tips.length && (tipWait -= dt) < 0) {
    tip(tips.shift(), 6);
    tipWait = 8.5;
  }
}
export function fade(dt) {
  if (noteT > 0 && (noteT -= dt) <= 0) $('note').classList.remove('on');
  if (tipT > 0 && (tipT -= dt) <= 0) $('tip').classList.remove('on');
}
function guide() {
  const sp = G.me.sp,
    t = input.touch,
    g = [t ? 'Left thumb swims. Drag with your right thumb to look around: the animal goes where you look.' : 'Click the sea, then move the mouse to look. Hold the left button or W to swim where you look.'];
  g.push(t ? 'Hold Sprint for a burst. Muscles tire quickly.' : 'Hold Space for a sprint. Muscles tire quickly.');
  if (sp.walk) g.push('Stay close to the bottom to walk on your fins.');
  else if (sp.breath) g.push('You breathe air. Come up when it runs low, and sprint straight up to leap.');
  else if (sp.rest) g.push('Let go to sink and rest on the bottom.');
  else if (sp.burst > 4.5) g.push('Sprint straight up from below to leap out of the water.');
  if (sp.click) g.push(t ? 'Tap Click to see by sound in the dark.' : 'Press C to click and see by sound. It helps most in the dark.');
  g.push(t ? 'Fast-forward speeds up long dives.' : 'Press F to fast-forward long dives, V to change the view, Esc twice for the main menu.');
  return g;
}
export const setFast = v => {
  G.fast = v;
  $('fast').setAttribute('aria-pressed', v);
  $('fast').textContent = v ? 'Time × 10' : 'Fast-forward';
};

// ---- the readout: what a tag on the animal's back would record ----
const trace = [],
  tc = $('trace').getContext('2d');
let traceT = 0,
  hudT = 0;
export function readout(dt) {
  const d = Math.max(-G.me.pos.y, 0);
  traceT -= dt;
  if (traceT < 0) {
    traceT = 1;
    trace.push(d);
    if (trace.length > 240) trace.splice(0, trace.length - 240);
  }
  hudT -= dt;
  if (hudT > 0) return;
  hudT = 0.12;
  $('depth').firstElementChild.textContent = d < 10 ? d.toFixed(1) : Math.round(d).toLocaleString('en');
  const l = 100 * water.left(d) * (seaName() === 'ice' ? 1 - G.shade * 0.8 : 1);
  $('read').textContent = `${G.ride ? 'In the submersible' : `${kmh(G.me.speed)}, ${G.me.beat.toFixed(G.me.beat < 1 ? 2 : 1)} beats/s`}\n${water.temp(d).toFixed(1)} °C, ${(1 + d / 10.06).toFixed(d < 90 ? 1 : 0)} atm\nDaylight ${l > 1 ? Math.round(l) + '%' : l > 0.01 ? l.toFixed(2) + '%' : 'none'}`;
  $('air').querySelector('b').style.transform = `scaleX(${G.me.air})`;
  $('air').classList.toggle('low', G.me.air < 0.25);
  $('kick').querySelector('b').style.transform = `scaleX(${G.me.kick})`;
  $('kick').classList.toggle('low', G.me.kick < 0.2);
  const w = 400,
    h = 120,
    mx = Math.max(12, ...trace) * 1.12;
  tc.clearRect(0, 0, w, h);
  tc.fillStyle = 'rgba(120,200,215,.28)';
  tc.beginPath();
  tc.moveTo(0, 4);
  const n = Math.max(trace.length - 1, 40);
  trace.forEach((v, i) => tc.lineTo((i / n) * w, 4 + (v / mx) * (h - 10)));
  tc.lineTo(((trace.length - 1) / n) * w, 4);
  tc.fill();
  tc.strokeStyle = '#f1f8f7';
  tc.lineWidth = 4;
  tc.lineJoin = 'round';
  tc.beginPath();
  trace.forEach((v, i) => tc[i ? 'lineTo' : 'moveTo']((i / n) * w, 4 + (v / mx) * (h - 10)));
  tc.stroke();
}
let warned = 0;
export function warnings(dt) {
  warned -= dt;
  const sp = G.me.sp;
  if (warned > 0) return;
  if (sp.breath && G.me.air < 0.07 && !G.me.atAir) {
    tip('Out of air. Heading for the surface.', 4);
    warned = 12;
  } else if (sp.breath && G.me.air < 0.25 && !G.me.atAir) {
    tip('Running low on air. Head up.', 4);
    warned = 20;
  } else if (!G.ride && sp.deep && -G.me.pos.y > sp.deep - 1) {
    tip(`${sp.deep.toLocaleString('en')} m. No ${sp.name.toLowerCase()} has been recorded any deeper, so it stops here.`, 6);
    warned = 30;
  }
}
export const clearTrace = () => (trace.length = 0);
