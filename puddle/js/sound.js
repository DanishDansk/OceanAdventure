// All the sound is made here, note by note. Every friend who joins adds an instrument to the tune.
import { clamp, lerp, rng } from './util.js';

const STEP = 60 / 78 / 4; // one sixteenth note
const SCALE = [0, 2, 4, 7, 9]; // five notes that always sound fine together
const hz = n => 440 * Math.pow(2, (n - 69) / 12); // from note number to pitch
const penta = i => 62 + 12 * Math.floor(i / 5) + SCALE[((i % 5) + 5) % 5]; // i counts up the scale from the D above middle C
const CHORDS = [
  [38, 54, 57, 61, 64],
  [35, 50, 54, 57, 66],
  [43, 55, 59, 62, 66],
  [33, 52, 57, 62, 64],
]; // the first note is the bass

export class Sound {
  constructor() {
    this.ctx = null;
    this.on = true;
    this.tunes = true;
    this.crew = new Set();
    this.under = 1;
    this.deep = 0;
    this.night = 0;
    this.step = 0;
    this.next = 0;
    this.puffing = null;
  }

  start(ctx) {
    // has to be called from a tap or a key
    if (this.ctx) {
      this.ctx.resume?.();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!ctx && !AC) return;
    const c = (this.ctx = ctx || new AC({ latencyHint: 'interactive' })),
      g = v => {
        const n = c.createGain();
        n.gain.value = v;
        return n;
      };
    this.out = g(this.on ? 1.5 : 0);
    const squeeze = c.createDynamicsCompressor();
    squeeze.threshold.value = -15;
    squeeze.ratio.value = 7;
    squeeze.attack.value = 0.004;
    squeeze.release.value = 0.22;
    const lid = c.createDynamicsCompressor();
    lid.threshold.value = -9;
    lid.knee.value = 3;
    lid.ratio.value = 20;
    lid.attack.value = 0.001;
    lid.release.value = 0.12;
    const last = g(0.72);
    this.out.connect(squeeze).connect(lid).connect(last).connect(c.destination);
    const len = c.sampleRate * 2;
    this.hiss = c.createBuffer(1, len, c.sampleRate);
    const r = rng(77),
      d = this.hiss.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = r() * 2 - 1;
    const room = c.createConvolver(),
      rl = Math.floor(c.sampleRate * 2.8),
      ir = c.createBuffer(2, rl, c.sampleRate);
    for (let k = 0; k < 2; k++) {
      const q = ir.getChannelData(k);
      let low = 0;
      for (let i = 0; i < rl; i++) {
        const t = i / rl;
        low += (r() * 2 - 1 - low) * lerp(0.55, 0.08, t);
        q[i] = low * Math.pow(1 - t, 2.6) * 0.55;
      }
    }
    room.buffer = ir;
    this.wetness = g(0.55);
    this.wetness.connect(room).connect(this.out);
    this.music = g(this.tunes ? 0.78 : 0);
    this.music.connect(this.out);
    this.music.connect(this.wetness);
    this.muffle = c.createBiquadFilter();
    this.muffle.type = 'lowpass';
    this.muffle.frequency.value = 1500;
    this.muffle.Q.value = 0.4;
    this.sfx = g(0.9);
    this.sfx.connect(this.muffle).connect(this.out);
    const send = g(0.25);
    this.muffle.connect(send).connect(this.wetness);
    // the sea around you: a low rumble below, lapping waves above
    const loop = (type, f, q, v) => {
      const s = c.createBufferSource();
      s.buffer = this.hiss;
      s.loop = true;
      const b = c.createBiquadFilter();
      b.type = type;
      b.frequency.value = f;
      b.Q.value = q;
      const a = g(v);
      s.connect(b).connect(a).connect(this.out);
      s.start(0, r());
      return a.gain;
    };
    this.rumble = loop('lowpass', 210, 0.5, 0);
    this.surf = loop('bandpass', 760, 0.45, 0);
    this.rush = loop('bandpass', 420, 0.8, 0);
    this.fizz = loop('bandpass', 2100, 1.2, 0);
    const lfo = c.createOscillator(),
      depth = g(0.018);
    lfo.frequency.value = 0.16;
    lfo.connect(depth);
    depth.connect(this.surf);
    lfo.start();
    this.next = c.currentTime + 0.15;
  }
  setOn(v) {
    this.on = v;
    if (this.ctx) this.out.gain.setTargetAtTime(v ? 1.5 : 0, this.ctx.currentTime, 0.05);
  }
  setTunes(v) {
    this.tunes = v;
    if (this.ctx) this.music.gain.setTargetAtTime(v ? 0.78 : 0, this.ctx.currentTime, 0.2);
  }
  sleep(v) {
    if (!this.ctx) return;
    if (v) this.ctx.suspend?.();
    else {
      this.ctx.resume?.();
      this.next = Math.max(this.next, this.ctx.currentTime + 0.1);
    }
  }

  // ---- building blocks ----
  tone(
    f,
    t,
    { type = 'sine', a = 0.005, d = 0.4, v = 0.2, to = 0, bend = 0, out = this.sfx, cut = 0, hold = 0, wob = 0, wobHz = 5 } = {},
  ) {
    const c = this.ctx,
      o = c.createOscillator(),
      g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(Math.max(f, 10), t);
    if (to) o.frequency.exponentialRampToValueAtTime(Math.max(to, 10), t + (bend || a + hold + d));
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(v, t + a);
    if (hold) g.gain.setValueAtTime(v, t + a + hold);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + hold + d);
    g.gain.linearRampToValueAtTime(0, t + a + hold + d + 0.01);
    if (wob) {
      const l = c.createOscillator(),
        k = c.createGain();
      l.frequency.value = wobHz;
      k.gain.value = wob;
      l.connect(k).connect(o.frequency);
      l.start(t);
      l.stop(t + a + hold + d + 0.02);
    }
    let n = o;
    if (cut) {
      const b = c.createBiquadFilter();
      b.type = 'lowpass';
      b.frequency.value = cut;
      o.connect(b);
      n = b;
    }
    n.connect(g).connect(out);
    o.start(t);
    o.stop(t + a + hold + d + 0.03);
    return o;
  }
  noise(t, { type = 'bandpass', f = 1000, to = 0, q = 1, a = 0.005, d = 0.3, v = 0.3, out = this.sfx } = {}) {
    const c = this.ctx,
      s = c.createBufferSource(),
      b = c.createBiquadFilter(),
      g = c.createGain();
    s.buffer = this.hiss;
    s.loop = true;
    b.type = type;
    b.Q.value = q;
    b.frequency.setValueAtTime(f, t);
    if (to) b.frequency.exponentialRampToValueAtTime(to, t + a + d);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(v, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
    s.connect(b).connect(g).connect(out);
    s.start(t, Math.random() * 1.6);
    s.stop(t + a + d + 0.03);
  }
  pluck(n, t, v = 0.12, out = this.music) {
    const f = hz(n);
    this.tone(f, t, { v, d: 1.1, a: 0.004, out });
    this.tone(f * 2.01, t, { v: v * 0.35, d: 0.4, a: 0.002, out });
    this.tone(f * 5.4, t, { v: v * 0.1, d: 0.07, a: 0.001, out });
  }

  // ---- what happens in the game ----
  puffStart() {
    if (!this.ctx || !this.on) return;
    const c = this.ctx,
      t = c.currentTime,
      o = c.createOscillator(),
      b = c.createBiquadFilter(),
      g = c.createGain();
    o.type = 'triangle';
    o.frequency.setValueAtTime(150, t);
    o.frequency.exponentialRampToValueAtTime(430, t + 1.05);
    b.type = 'lowpass';
    b.frequency.value = 900;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.12, t + 0.05);
    g.gain.setTargetAtTime(0.035, t + 0.9, 0.3);
    o.connect(b).connect(g).connect(this.sfx);
    o.start(t);
    this.noise(t, { f: 500, to: 1500, d: 0.9, v: 0.07, a: 0.1 });
    this.puffing = { o, g };
  }
  puffStop() {
    const p = this.puffing;
    if (!p) return;
    const t = this.ctx.currentTime;
    p.g.gain.cancelScheduledValues(t);
    p.g.gain.setTargetAtTime(0, t, 0.015);
    p.o.stop(t + 0.12);
    this.puffing = null;
  }
  jet(k) {
    // the whoosh, with a bit of a raspberry in it
    this.puffStop();
    if (!this.ctx || !this.on) return;
    const c = this.ctx,
      t = c.currentTime,
      d = 0.22 + 0.5 * k,
      o = c.createOscillator(),
      b = c.createBiquadFilter(),
      g = c.createGain(),
      l = c.createOscillator(),
      lg = c.createGain();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(125 + 30 * k, t);
    o.frequency.exponentialRampToValueAtTime(58, t + d);
    b.type = 'bandpass';
    b.frequency.setValueAtTime(700, t);
    b.frequency.exponentialRampToValueAtTime(330, t + d);
    b.Q.value = 1.3;
    l.type = 'square';
    l.frequency.setValueAtTime(31, t);
    l.frequency.linearRampToValueAtTime(19, t + d);
    lg.gain.value = 0.13;
    l.connect(lg).connect(g.gain);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.2, t + 0.012);
    g.gain.setTargetAtTime(0, t + d * 0.6, d * 0.18);
    lg.gain.setTargetAtTime(0, t + d * 0.6, d * 0.16);
    o.connect(b).connect(g).connect(this.sfx);
    o.start(t);
    l.start(t);
    o.stop(t + d + 0.35);
    l.stop(t + d + 0.35);
    this.noise(t, { f: 1500, to: 380, d: d + 0.25, v: 0.3 * (0.4 + k), q: 0.7 });
  }
  splash(size, into) {
    if (!this.ctx || !this.on) return;
    const t = this.ctx.currentTime,
      v = clamp(0.1 + size * 0.16, 0, 0.75);
    this.noise(t, {
      type: 'lowpass',
      f: into ? 3800 : 5200,
      to: into ? 260 : 900,
      q: 0.3,
      d: 0.32 + size * 0.22,
      v,
      out: this.out,
    });
    this.noise(t + 0.03, { f: 420, to: 130, q: 0.8, d: 0.3 + size * 0.2, v: v * 0.9, out: this.out });
    if (into)
      for (let i = 0; i < 4; i++)
        this.tone(260 + Math.random() * 500, t + 0.1 + i * 0.06 + Math.random() * 0.05, {
          to: 700 + Math.random() * 700,
          d: 0.07,
          v: 0.05,
        });
  }
  skip(n) {
    if (!this.ctx || !this.on) return;
    const t = this.ctx.currentTime;
    this.pluck(penta(n + 3), t, 0.22, this.out);
    this.noise(t, { type: 'highpass', f: 1800, d: 0.12, v: 0.22, out: this.out });
  }
  boing(v) {
    if (!this.ctx || !this.on) return;
    const t = this.ctx.currentTime,
      k = clamp(v / 14, 0.25, 1);
    this.tone(150, t, { type: 'triangle', to: 330, bend: 0.09, d: 0.28, v: 0.26 * k, wob: 26, wobHz: 17 });
  }
  jelly(n) {
    if (!this.ctx || !this.on) return;
    const t = this.ctx.currentTime,
      f = hz(penta(n + 2));
    this.tone(f * 0.7, t, { to: f, bend: 0.06, d: 0.9, v: 0.26, out: this.out });
    this.tone(f * 2, t, { d: 0.5, v: 0.08, out: this.wetness });
    this.tone(f * 1.5, t + 0.07, { d: 0.6, v: 0.07, out: this.wetness });
  }
  hop() {
    if (!this.ctx || !this.on) return;
    const t = this.ctx.currentTime;
    this.tone(190, t, { to: 90, d: 0.09, v: 0.2 });
    this.noise(t, { f: 900, d: 0.06, v: 0.1 });
  }
  sand() {
    if (!this.ctx || !this.on) return;
    this.noise(this.ctx.currentTime, { type: 'lowpass', f: 700, to: 200, d: 0.28, v: 0.22 });
  }
  blip() {
    if (!this.ctx || !this.on) return;
    const f = 300 + Math.random() * 700;
    this.tone(f, this.ctx.currentTime, { to: f * 2.1, d: 0.06, v: 0.035 });
  }
  chime(n) {
    if (!this.ctx || !this.on) return;
    const t = this.ctx.currentTime;
    [0, 2, 4].forEach((k, i) => this.pluck(penta(5 + n * 2 + k), t + i * 0.07, 0.16, this.out));
  }
  meet(all) {
    if (!this.ctx || !this.on) return;
    const t = this.ctx.currentTime;
    (all ? [0, 2, 4, 5, 7, 9, 10] : [0, 2, 4, 7]).forEach((k, i) => {
      this.pluck(penta(k + 5), t + i * 0.11, 0.2, this.out);
      this.pluck(penta(k), t + i * 0.11, 0.1, this.wetness);
    });
  }
  whale(near) {
    // near: 0..1
    if (!this.ctx || !this.on || near < 0.02) return;
    const t = this.ctx.currentTime,
      v = 0.3 * near,
      parts = [
        [98, 165, 2.4],
        [165, 123, 1.6],
        [220, 330, 1.1],
        [130, 87, 2.8],
        [196, 247, 1.5],
      ];
    let at = t + 0.05;
    const first = Math.floor(Math.random() * 5);
    for (let i = 0; i < 3; i++) {
      const [a, b, d] = parts[(first + i * 2) % 5];
      this.tone(a, at, {
        to: b,
        bend: d * 0.8,
        a: 0.35,
        hold: d * 0.4,
        d: d * 0.6,
        v: v * 0.5,
        wob: 2.4,
        wobHz: 4.2,
        out: this.wetness,
      });
      this.tone(a * 2, at, { to: b * 2.01, bend: d * 0.8, a: 0.4, hold: d * 0.3, d: d * 0.5, v: v * 0.14, out: this.wetness });
      at += d * 0.95 + 0.3;
    }
  }
  click() {
    if (!this.ctx || !this.on) return;
    const t = this.ctx.currentTime;
    this.tone(520, t, { to: 780, d: 0.06, v: 0.1, out: this.out });
  }

  // ---- called every frame ----
  update({ under, deep, night, speed, wild, lift, dt }) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime,
      set = (p, v, k = 0.12) => p.setTargetAtTime(v, t, k);
    this.under = under;
    this.deep = deep;
    this.night = night;
    set(this.muffle.frequency, under ? lerp(1700, 700, deep) : 16000, 0.06);
    set(this.rumble, under ? 0.07 + 0.07 * deep : 0.008);
    set(this.surf, under ? 0.003 : 0.034);
    set(this.rush, clamp((speed - 6) / 28) * (under ? 0.2 : 0.08), 0.15);
    set(this.fizz, clamp(wild) * 0.03 + lift * 0.06, 0.2);
    if (this.on && under && Math.random() < dt * (1.1 + speed * 0.12)) this.blip();
    while (this.next < t + 0.18) {
      if (this.next < t - 0.3) this.next = t + 0.05;
      if (this.on && this.tunes) this.play(this.step, this.next);
      this.step++;
      this.next += STEP * (this.step % 2 ? 1.08 : 0.92);
    }
  }

  // ---- the tune: sixteen steps to a bar, two bars to a chord ----
  play(n, t) {
    const s = n % 16,
      bar = Math.floor(n / 16),
      ch = CHORDS[Math.floor(bar / 2) % 4],
      has = k => this.crew.has(k),
      m = this.music,
      r = rng((bar % 16) * 131 + 7),
      soft = 1 - 0.3 * this.night;
    if (s === 0 && bar % 2 === 0)
      for (const k of ch.slice(1)) {
        const f = hz(k);
        this.tone(f, t, { type: 'triangle', a: 1.5, hold: 2, d: 3.2, v: 0.034, cut: lerp(1100, 420, this.deep), out: m });
        this.tone(f * 1.004, t, { a: 1.8, hold: 1.6, d: 3.4, v: 0.03, out: m });
      }
    // Puddle's own part: a wandering kalimba
    const pat = [r(), r(), r(), r(), r(), r(), r(), r()];
    if (s % 2 === 0 && pat[s / 2] < (s === 0 ? 0.85 : lerp(0.42, 0.22, this.deep))) {
      const i = Math.floor(pat[(s / 2 + 3) % 8] * 8) - (this.night > 0.5 ? 2 : 0);
      this.pluck(penta(i), t, 0.105 * soft * (s % 8 === 0 ? 1.2 : 1));
    }
    if (has('moo') && s === 0 && bar % 2 === 0) {
      const f = hz(ch[0] + 12);
      this.tone(f, t + 0.05, { type: 'triangle', a: 0.3, hold: 1.1, d: 0.9, v: 0.085, cut: 420, wob: 1.6, wobHz: 5, out: m });
    }
    if (has('compass') && [0, 6, 10].includes(s)) {
      const k = s === 10 ? ch[0] + 7 : ch[0];
      this.tone(hz(k + (k < 36 ? 12 : 0)), t, { a: 0.01, d: 0.55, v: 0.16, out: m });
      this.tone(hz(k + 12 + (k < 36 ? 12 : 0)), t, { type: 'triangle', a: 0.01, d: 0.18, v: 0.03, out: m });
    }
    if (has('parcel') && [3, 6, 11, 14].includes(s) && (s !== 14 || bar % 2)) {
      this.tone(s === 11 ? 1250 : 930, t, { a: 0.001, d: 0.055, v: 0.075, out: m });
      this.noise(t, { f: 2300, q: 3, a: 0.001, d: 0.02, v: 0.04, out: m });
    }
    if (has('sneakers') && s % 2 === 0)
      this.noise(t, {
        type: 'highpass',
        f: s % 4 === 0 ? 5200 : 7400,
        a: 0.012,
        d: s % 4 === 0 ? 0.075 : 0.04,
        v: s % 8 === 4 ? 0.035 : 0.018,
        out: m,
      });
    if (has('comma') && [0, 4, 7, 12].includes(s) && bar % 2) {
      const i = [10, 12, 14, 11][[0, 4, 7, 12].indexOf(s)] + (bar % 4 === 3 ? 1 : 0);
      this.tone(hz(penta(i)), t, { a: 0.002, d: 0.9, v: 0.035, out: m });
      this.tone(hz(penta(i)) * 2.76, t, { a: 0.001, d: 0.25, v: 0.01, out: m });
    }
    if (has('telly') && [0, 3, 6, 8, 11, 14].includes(s) && bar % 4 > 0) {
      const k = ch[1 + ((s + bar) % 4)] + 12;
      this.tone(hz(k), t, { type: 'square', a: 0.004, d: 0.14, v: 0.022, cut: 1300 + 700 * Math.sin(n * 0.11), out: m });
    }
    if (has('kite') && s === 8 && bar % 2 === 0)
      for (const k of [ch[2] + 12, ch[4] + 12])
        this.tone(hz(k), t, { a: 1.4, hold: 0.5, d: 2.4, v: 0.026, wob: 1.5, wobHz: 4.4, out: this.wetness });
    if (has('pancake') && [4, 12].includes(s)) {
      const f = hz(ch[0] + (ch[0] < 36 ? 24 : 12));
      this.tone(f * 1.06, t, { type: 'triangle', to: f, bend: 0.05, a: 0.015, d: 0.2, v: 0.085, cut: 700, out: m });
    }
  }
}
