// Mouse, keys, touch and gamepad, all turned into the same four things:
// x (turn, -1..1), y (up and down, -1..1), swim (-1..1) and puff (true while held).
import { clamp, damp } from './util.js';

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
  KeyR: 'up',
  KeyQ: 'down',
  KeyF: 'down',
  Space: 'puff',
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
        max = 62;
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
      this.nub.style.transform = `translate(${dx * k * 0.62}px, ${dy * k * 0.62}px)`;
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
    this.mouse = null;
    this.right = false;
    this.thumb = this.second = null;
    this.press = false;
    this.button.classList.remove('held');
    this.stick.classList.remove('on');
  }
  read(dt) {
    const k = this.keys,
      w = innerWidth,
      h = innerHeight,
      r = Math.min(w, h);
    let x = 0,
      y = 0,
      swim = 0,
      puff = !!k.puff || this.right || this.press || this.second !== null;
    this.kx = damp(this.kx, (k.right ? 1 : 0) - (k.left ? 1 : 0), 5.5, dt);
    this.ky = damp(this.ky, (k.up ? 1 : 0) - (k.down ? 1 : 0), 5.5, dt);
    x += this.kx * 0.85;
    y += this.ky * 0.85;
    if (k.go) swim = 1;
    if (k.back) swim = -1;
    if (!swim && (k.up || k.down)) swim = 0.7;
    const soft = v => {
      const a = Math.abs(v);
      return a < 0.05 ? 0 : Math.sign(v) * Math.min(1, (a - 0.05) / 0.95);
    };
    if (this.mouse) {
      swim = 1;
      x += soft((this.at[0] - w / 2) / (r * 0.46));
      y += soft(-(this.at[1] - h * 0.5) / (r * 0.42));
    } // hold the mouse: swim towards it
    else if (k.go && this.grab && !this.touch) {
      x += soft(clamp((this.at[0] - this.grab[0]) / (r * 0.34), -1, 1));
      y += soft(clamp(-(this.at[1] - this.grab[1]) / (r * 0.34), -1, 1));
    } // W and moving the mouse
    if (this.thumb) {
      // a small push is a slow, gentle swim; only a full push is full speed
      const m = Math.hypot(this.thumb.x, this.thumb.y),
        t = clamp((m - 0.1) / 0.9, 0, 1),
        c = m > 1e-4 ? (t * (0.45 + 0.55 * t * t)) / m : 0;
      swim = t ? 0.3 + 0.7 * t : 0;
      x += this.thumb.x * c;
      y += this.thumb.y * c;
    }
    try {
      for (const g of navigator.getGamepads?.() || []) {
        if (!g || !g.connected || g.axes.length < 2) continue;
        const a = Math.abs(g.axes[0]) > 0.16 ? g.axes[0] : 0,
          b = Math.abs(g.axes[1]) > 0.16 ? -g.axes[1] : 0;
        if (a || b || g.buttons[7]?.pressed) swim = Math.max(swim, 1);
        x += a;
        y += b;
        if (g.buttons[0]?.pressed) puff = true;
      }
    } catch {
      /* gamepads can be blocked */
    }
    this.x = damp(this.x, clamp(x, -1, 1), 12, dt);
    this.y = damp(this.y, clamp(y, -1, 1) * (this.flip ? -1 : 1), 12, dt);
    this.swim = swim;
    this.puff = this.on && puff;
    if (!this.on) {
      this.x = this.y = this.swim = 0;
    }
    return this;
  }
  get busy() {
    return this.swim !== 0 || this.puff || Math.abs(this.kx) > 0.1;
  }
}
