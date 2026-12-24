// Mouse, keys, touch and gamepad, all turned into the same four things:
// x (turn, -1..1), y (up and down, -1..1), swim (0..1, or -1 to slow down) and puff (sprint, true while held).
import { clamp, ease as damp } from './util.js';

const KEYS = {
  KeyA: 'left',
  ArrowLeft: 'left',
  KeyD: 'right',
  ArrowRight: 'right',
  KeyW: 'go',
  ArrowUp: 'go',
  KeyS: 'back',
  ArrowDown: 'back',
  KeyE: 'up',
  KeyQ: 'down',
  Space: 'puff',
  ShiftLeft: 'puff',
  ShiftRight: 'puff',
};

export class Input {
  constructor(canvas, stick, button) {
    Object.assign(this, {
      x: 0,
      y: 0,
      swim: 0,
      puff: false,
      on: false,
      flip: false,
      touch: matchMedia('(pointer: coarse)').matches,
      used: 0,
      keys: {},
      mouse: null,
      right: false,
      thumb: null,
      second: null,
      press: false,
      at: [innerWidth / 2, innerHeight / 2],
      grab: null,
      kx: 0,
      ky: 0,
      go: 0,
      onKey: null,
    });
    this.stick = stick;
    this.nub = stick.firstElementChild;
    this.button = button;
    const down = e => {
      if (!this.on) return;
      if (e.pointerType === 'mouse') {
        this.setTouch(false);
        if (e.button === 2) this.right = true;
        else if (e.button === 0) this.mouse = true;
        this.at = [e.clientX, e.clientY];
      } else {
        this.setTouch(true);
        if (!this.thumb) {
          this.thumb = { id: e.pointerId, ox: e.clientX, oy: e.clientY, x: 0, y: 0 };
          stick.style.transform = `translate(${e.clientX}px, ${e.clientY}px)`;
          this.nub.style.transform = '';
          stick.classList.add('on');
        } else if (!this.second) this.second = e.pointerId;
      }
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {
        /* the pointer has already gone */
      }
      e.preventDefault();
    };
    const move = e => {
      if (e.pointerType === 'mouse') {
        this.at = [e.clientX, e.clientY];
        return;
      }
      const t = this.thumb;
      if (!t || t.id !== e.pointerId) return;
      let dx = e.clientX - t.ox,
        dy = e.clientY - t.oy;
      const l = Math.hypot(dx, dy),
        max = 74;
      if (l > max * 1.5) {
        const k = 1 - (max * 1.5) / l;
        t.ox += dx * k;
        t.oy += dy * k;
        stick.style.transform = `translate(${t.ox}px, ${t.oy}px)`;
        dx = e.clientX - t.ox;
        dy = e.clientY - t.oy;
      } // the stick follows a thumb that wanders off
      const m = Math.hypot(dx, dy),
        k = m > max ? max / m : 1;
      t.x = (dx * k) / max;
      t.y = (-dy * k) / max;
      this.nub.style.transform = `translate(${dx * k * 0.64}px, ${dy * k * 0.64}px)`;
    };
    const up = e => {
      if (e.pointerType === 'mouse') {
        if (e.button === 2) this.right = false;
        else this.mouse = null;
        if (e.type === 'pointercancel') this.right = false;
        return;
      }
      if (this.thumb?.id === e.pointerId) {
        this.thumb = null;
        stick.classList.remove('on');
      }
      if (this.second === e.pointerId) this.second = null;
    };
    canvas.addEventListener('pointerdown', down);
    addEventListener('pointermove', move);
    addEventListener('pointerup', up);
    addEventListener('pointercancel', up);
    canvas.addEventListener('contextmenu', e => e.preventDefault());
    const hold = v => e => {
      if (!this.on && v) return;
      this.press = v;
      button.classList.toggle('held', v);
      if (v) {
        this.setTouch(e.pointerType !== 'mouse');
        try {
          button.setPointerCapture(e.pointerId);
        } catch {
          /* gone */
        }
      }
      e.preventDefault();
    };
    button.addEventListener('pointerdown', hold(true));
    for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) button.addEventListener(n, hold(false));
    button.addEventListener('contextmenu', e => e.preventDefault());
    addEventListener('keydown', e => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const k = KEYS[e.code];
      if (this.on && k) {
        if (!e.repeat && k === 'go') this.grab = [...this.at];
        this.keys[k] = true;
        if (!e.repeat) this.setTouch(false);
        e.preventDefault();
      } else if (!e.repeat) this.onKey?.(e);
    });
    addEventListener('keyup', e => {
      const k = KEYS[e.code];
      if (k) this.keys[k] = false;
    });
    addEventListener('blur', () => this.release());
    document.addEventListener('visibilitychange', () => document.hidden && this.release());
  }
  setTouch(v) {
    if (this.touch !== v) {
      this.touch = v;
      this.onTouch?.(v);
    }
  }
  release() {
    this.keys = {};
    this.kx = this.ky = this.x = this.y = this.go = 0;
    this.mouse = null;
    this.right = false;
    this.thumb = this.second = null;
    this.press = false;
    this.button.classList.remove('held');
    this.stick.classList.remove('on');
  }
  // Everything ends up as three smooth numbers: turn, climb and how hard to swim (0 to 1).
  // A small push of the stick is a slow, gentle swim. Only a full push is fast.
  read(dt) {
    const k = this.keys,
      w = innerWidth,
      h = innerHeight,
      r = Math.min(w, h),
      puff = !!k.puff || this.right || this.press || this.second !== null;
    let x = 0,
      y = 0,
      go = 0,
      stop = false,
      pad = false;
    // keys are all or nothing, so they ease in over about a third of a second
    this.kx = damp(this.kx, (k.right ? 1 : 0) - (k.left ? 1 : 0), 4.2, dt);
    this.ky = damp(this.ky, (k.up ? 1 : 0) - (k.down ? 1 : 0), 4.2, dt);
    x += this.kx * 0.72;
    y += this.ky * 0.72;
    if (k.go) go = 0.8;
    if (k.back) stop = true;
    if (!go && (k.up || k.down)) go = 0.55;
    const stick = (a, b, dead) => {
      // dead zone and curve on the length, so the direction is never bent
      const m = Math.hypot(a, b),
        t = clamp((m - dead) / (1 - dead)),
        c = m > 1e-4 ? (t * (0.38 + 0.62 * t * t)) / m : 0;
      return [a * c, b * c, t];
    };
    if (this.mouse || (k.go && this.grab && !this.touch)) {
      const from = this.mouse ? [w / 2, h / 2] : this.grab,
        [a, b, t] = stick(clamp((this.at[0] - from[0]) / (r * 0.48), -1, 1), clamp(-(this.at[1] - from[1]) / (r * 0.48), -1, 1), 0.07);
      x += a;
      y += b;
      if (this.mouse) go = Math.max(go, 0.5 + 0.5 * t * t);
    }
    if (this.thumb) {
      const [a, b, t] = stick(this.thumb.x, this.thumb.y, 0.12);
      x += a;
      y += b;
      go = Math.max(go, t);
    }
    try {
      for (const g of navigator.getGamepads?.() || []) {
        if (!g || !g.connected || g.axes.length < 2) continue;
        const [a, b, t] = stick(g.axes[0], -g.axes[1], 0.15);
        x += a;
        y += b;
        go = Math.max(go, t, g.buttons[7]?.value || 0);
        if (g.buttons[0]?.pressed) pad = true;
      }
    } catch {
      /* gamepads can be blocked */
    }
    if (!this.on) x = y = go = 0;
    // a light smoothing takes the shake out of a thumb
    this.x = damp(this.x, clamp(x, -1, 1), 11, dt);
    this.y = damp(this.y, clamp(y, -1, 1) * (this.flip ? -1 : 1), 11, dt);
    this.go = damp(this.go, go, go > this.go ? 3.2 : 5, dt);
    if (this.go < 0.02 && !go) this.go = 0;
    this.swim = stop && this.on ? -1 : this.go;
    this.puff = this.on && (puff || pad);
    return this;
  }
  get busy() {
    return this.swim !== 0 || this.puff || Math.abs(this.kx) > 0.1;
  }
}
