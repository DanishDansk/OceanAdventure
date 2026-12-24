// All sound is made here, none of it is recorded: the hush of the sea, breath, tail beats, clicks and calls.
// Sharks make no sound, so they get none.
import { clamp } from './util.js';
export class Sound {
  constructor() { this.on = true; }
  start() {
    if (this.c) return this.c.resume();
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return;
    const c = (this.c = new C()), n = c.sampleRate * 4, b = (this.noise = c.createBuffer(1, n, c.sampleRate)), d = b.getChannelData(0);
    let q = 0;
    for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1; q = 0.985 * q + 0.15 * w; d[i] = q * 0.8; }
    for (let i = 0; i < 4000; i++) { const t = i / 4000; d[i] = d[i] * t + d[n - 4000 + i] * (1 - t); }
    const w = (this.white = c.createBuffer(1, c.sampleRate, c.sampleRate)), e = w.getChannelData(0);
    for (let i = 0; i < e.length; i++) e[i] = Math.random() * 2 - 1;
    this.out = c.createGain();
    this.out.gain.value = this.on ? 0.8 : 0;
    const lim = c.createDynamicsCompressor();
    lim.threshold.value = -10; lim.ratio.value = 12;
    this.out.connect(lim).connect(c.destination);
    // a soft echo for calls, as if from far walls of water
    this.far = c.createGain(); this.far.gain.value = 0.5;
    const dl = c.createDelay(2), fb = c.createGain(), lp = c.createBiquadFilter();
    dl.delayTime.value = 0.43; fb.gain.value = 0.42; lp.type = 'lowpass'; lp.frequency.value = 900;
    this.far.connect(dl).connect(lp).connect(fb).connect(dl); lp.connect(this.out);
    this.sea = this.loop(420, 0.22); this.rush = this.loop(700, 0, 'bandpass'); this.wind = this.loop(1500, 0, 'bandpass'); this.rumble = this.loop(70, 0.2);
    // ship engines: a low drone with a slow throb
    this.engine = this.loop(150, 0); this.engine.k.Q.value = 1.2; this.throb = this.loop(52, 0);
  }
  loop(f, g, type = 'lowpass') { const s = this.c.createBufferSource(), k = this.c.createBiquadFilter(), v = this.c.createGain(); s.buffer = this.noise; s.loop = true; k.type = type; k.frequency.value = f; k.Q.value = 0.5; v.gain.value = g; s.connect(k).connect(v).connect(this.out); s.start(0, Math.random() * 3); return { k, v }; }
  mute(v) { this.on = !v; if (this.c) this.out.gain.setTargetAtTime(v ? 0 : 0.8, this.c.currentTime, 0.08); }
  tick(o) {
    if (!this.c) return;
    const t = this.c.currentTime, s = (p, v) => p.setTargetAtTime(v, t, 0.25), e = (o.engine || 0) * (o.above ? 0.35 : 1);
    s(this.engine.v.gain, e * 0.7); s(this.throb.v.gain, e * (1.1 + 0.6 * Math.sin(t * 13)));
    s(this.sea.v.gain, o.above ? 0.12 : 0.2 / (1 + o.depth / 160)); s(this.sea.k.frequency, o.above ? 1400 : 420 / (1 + o.depth / 300) + 60);
    s(this.wind.v.gain, o.above ? 0.32 : 0); s(this.rumble.v.gain, 0.16 + clamp(o.depth / 900) * 0.35);
    s(this.rush.v.gain, clamp((o.speed - 0.6) / 9) * 0.55 + o.stroke * 0.05); s(this.rush.k.frequency, 260 + o.speed * 90);
  }
  burst(f0, f1, len, vol, q = 0.8, when = 0, to = this.out) { if (!this.c) return; const t = this.c.currentTime + when, s = this.c.createBufferSource(), k = this.c.createBiquadFilter(), v = this.c.createGain(); s.buffer = this.white; s.loop = true; k.type = 'bandpass'; k.Q.value = q; k.frequency.setValueAtTime(f0, t); k.frequency.exponentialRampToValueAtTime(f1, t + len); v.gain.setValueAtTime(0.0001, t); v.gain.linearRampToValueAtTime(vol, t + len * 0.08); v.gain.exponentialRampToValueAtTime(0.0008, t + len); s.connect(k).connect(v).connect(to); s.start(t); s.stop(t + len + 0.05); }
  tone(f, len, vol, type = 'sine', when = 0) { if (!this.c) return; const t = this.c.currentTime + when, o = this.c.createOscillator(), v = this.c.createGain(); o.type = type; o.frequency.setValueAtTime(f[0], t); f.slice(1).forEach((x, i) => o.frequency.exponentialRampToValueAtTime(x, t + (len * (i + 1)) / (f.length - 1))); v.gain.setValueAtTime(0.0001, t); v.gain.linearRampToValueAtTime(vol, t + Math.min(0.12, len * 0.2)); v.gain.setValueAtTime(vol, t + len * 0.7); v.gain.exponentialRampToValueAtTime(0.0008, t + len); o.connect(v); v.connect(this.out); v.connect(this.far); o.start(t); o.stop(t + len + 0.05); }
  blow(L, vol = 1) { const l = 0.35 + L * 0.07, f = 1900 / (1 + L * 0.09); this.burst(f, f * 0.5, l, 0.5 * vol, 0.6); this.burst(f * 0.5, f * 0.9, l * 0.6, 0.16 * vol, 0.7, l * 1.1); }
  splash(k) { const v = clamp(k / 8, 0.1, 1); this.burst(1400, 260, 0.5 + v, 0.55 * v, 0.5); this.burst(160, 60, 0.35 + v * 0.5, 0.8 * v, 0.7); }
  // clicks, and the echo after the time sound really takes to get there and back
  click(sp, dist) { const big = sp.click === 2, n = big ? 1 : 7, gap = 0.05, back = (2 * dist) / 1500; for (let i = 0; i < n; i++) { this.burst(big ? 2600 : 5200, big ? 900 : 4200, big ? 0.03 : 0.008, big ? 0.9 : 0.5, 1.2, i * gap); if (dist < 700) this.burst(big ? 1600 : 3600, big ? 700 : 3000, big ? 0.05 : 0.014, (big ? 0.3 : 0.16) / (1 + dist / 60), 1.2, i * gap + back); } }
  // whistles for dolphins, and for the great whales songs and moans raised to where we can hear them
  call(sp, vol = 1) {
    const v = 0.2 * vol, r = Math.random;
    if (sp.kind === 'dolphin' && sp.id !== 'pilot') { const b = sp.id === 'orca' ? 1100 : sp.id === 'beluga' ? 1900 : 5200; this.tone([b, b * (1.4 + r()), b * (0.9 + r() * 0.5), b * 1.5], 0.35 + r() * 0.5, v * 0.55, sp.id === 'orca' ? 'sawtooth' : 'sine'); }
    else if (sp.id === 'humpback') { const p = [[[180, 420, 380], 1.6], [[620, 240], 0.9], [[110, 130, 95], 1.4], [[300, 760, 700], 1.1]][Math.floor(r() * 4)]; this.tone(p[0], p[1], v, 'triangle'); this.tone(p[0].map(f => f * 2.01), p[1], v * 0.25, 'sine'); }
    else if (sp.id === 'bluewhale' || sp.id === 'fin') this.tone([68, 62, 54], 3.4, v * 2.2, 'triangle');
    else if (sp.whale) this.tone([90, 170 + r() * 60, 120], 1.3, v * 1.3, 'triangle');
  }
  found() { [392, 523, 784].forEach((f, i) => this.tone([f, f], 0.5, 0.07, 'sine', i * 0.13)); }
  deep() { this.tone([55, 41, 36], 3.5, 0.5, 'triangle'); this.burst(300, 40, 2.6, 0.5, 0.4); }
}
