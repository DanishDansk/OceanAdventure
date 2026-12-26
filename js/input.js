// Mouse, keys, touch and gamepad, all turned into the same few things:
//   look   how far you turned your head since last asked, in radians (see take)
//   turn   a steady turn to one side, -1..1          climb  the same, up and down
//   swim   how hard to swim, 0..1, or -1 to slow down
//   puff   sprint, true while held
// You look where you want to go and the animal swims there. Nothing springs back when you let go.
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
const MOUSE = 0.0024, // radians of looking for each pixel the mouse moves
  FINGER = 0.0058; // and for each pixel a finger drags: a thumb across a phone turns you about halfway round

export class Input {
  constructor(canvas, stick, button) {
    Object.assign(this, {
      turn: 0,
      climb: 0,
      swim: 0,
      puff: false,
      on: false,
      flip: false, // drag down to look up
      touch: matchMedia('(pointer: coarse)').matches,
      keys: {},
      mouse: null, // the left button is down
      right: false,
      thumb: null, // the finger on the stick
      eye: null, // the finger that looks around
      press: false,
      at: [innerWidth / 2, innerHeight / 2],
      lx: 0,
      ly: 0,
      kx: 0,
      ky: 0,
      go: 0,
      onKey: null,
    });
    this.canvas = canvas;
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
        // keep the pointer in the game, so looking around never runs into the edge of the screen
        if (!this.locked) {
          try {
            canvas.requestPointerLock?.()?.catch?.(() => {});
          } catch {
            /* not allowed here: dragging still works */
          }
        }
      } else {
        this.setTouch(true);
        // the left side of the screen swims, the rest looks around
        if (!this.thumb && e.clientX < innerWidth * 0.42) {
          this.thumb = { id: e.pointerId, ox: e.clientX, oy: e.clientY, x: 0, y: 0 };
          stick.style.transform = `translate(${e.clientX}px, ${e.clientY}px)`;
          this.nub.style.transform = '';
          stick.classList.add('on');
        } else if (!this.eye) this.eye = { id: e.pointerId, x: e.clientX, y: e.clientY };
      }
      try {
        if (!this.locked) canvas.setPointerCapture(e.pointerId);
      } catch {
        /* the pointer has already gone */
      }
      e.preventDefault();
    };
    const move = e => {
      if (e.pointerType === 'mouse') {
        this.at = [e.clientX, e.clientY];
        if (this.on && (this.locked || this.mouse)) {
          this.lx += (e.movementX || 0) * MOUSE;
          this.ly -= (e.movementY || 0) * MOUSE;
        }
        return;
      }
      const s = this.eye;
      if (s && s.id === e.pointerId) {
        this.lx += (e.clientX - s.x) * FINGER;
        this.ly -= (e.clientY - s.y) * FINGER;
        s.x = e.clientX;
        s.y = e.clientY;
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
      if (this.eye?.id === e.pointerId) this.eye = null;
    };
    canvas.addEventListener('pointerdown', down);
    addEventListener('pointermove', move);
    addEventListener('pointerup', up);
    addEventListener('pointercancel', up);
    canvas.addEventListener('contextmenu', e => e.preventDefault());
    document.addEventListener('pointerlockchange', () => this.onLock?.(this.locked));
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
  get locked() {
    return document.pointerLockElement === this.canvas;
  }
  // give the mouse pointer back, for the buttons and the menu
  free() {
    if (this.locked) document.exitPointerLock?.();
  }
  setTouch(v) {
    if (this.touch !== v) {
      this.touch = v;
      this.onTouch?.(v);
    }
  }
  release() {
    this.keys = {};
    this.kx = this.ky = this.turn = this.climb = this.go = this.lx = this.ly = 0;
    this.mouse = null;
    this.right = false;
    this.thumb = this.eye = null;
    this.press = false;
    this.button.classList.remove('held');
    this.stick.classList.remove('on');
  }
  // how far you have looked round and up since the last time this was asked
  take() {
    const a = this.lx,
      b = this.ly * (this.flip ? -1 : 1);
    this.lx = this.ly = 0;
    return [a, b];
  }
  // Everything else ends up as smooth numbers: turn, climb and how hard to swim (0 to 1).
  // A small push of the stick is a slow, gentle swim. Only a full push is fast.
  read(dt) {
    const k = this.keys,
      puff = !!k.puff || this.right || this.press;
    let x = 0,
      y = 0,
      go = 0,
      stop = false,
      pad = false;
    // keys are all or nothing, so they ease in over about a third of a second
    this.kx = damp(this.kx, (k.right ? 1 : 0) - (k.left ? 1 : 0), 4.2, dt);
    this.ky = damp(this.ky, (k.up ? 1 : 0) - (k.down ? 1 : 0), 4.2, dt);
    x += this.kx * 0.8;
    y += this.ky * 0.8;
    if (k.go || this.mouse) go = 0.8;
    if (k.back) stop = true;
    // dead zone, then a curve, so the middle of a stick is calm
    const curve = (v, dead) => {
      const t = clamp((Math.abs(v) - dead) / (1 - dead));
      return Math.sign(v) * t * (0.38 + 0.62 * t * t);
    };
    if (this.thumb) {
      // the stick: up to swim, sideways to turn, down to slow
      x += curve(this.thumb.x, 0.2) * 0.85;
      const f = this.thumb.y,
        m = Math.hypot(this.thumb.x, f);
      if (f < -0.55 && Math.abs(this.thumb.x) < 0.5) stop = true;
      else go = Math.max(go, clamp((m - 0.12) / 0.88) * (f > -0.3 ? 1 : 0.5));
    }
    if (this.mouse && !this.locked) {
      // without a held pointer the mouse stops at the edge of the window, so the edge keeps turning you
      const ex = this.at[0] / innerWidth,
        ey = this.at[1] / innerHeight;
      x += ex > 0.94 ? 0.6 : ex < 0.06 ? -0.6 : 0;
      y += ey < 0.06 ? 0.5 : ey > 0.94 ? -0.5 : 0;
    }
    try {
      for (const g of navigator.getGamepads?.() || []) {
        if (!g || !g.connected || g.axes.length < 2) continue;
        x += curve(g.axes[0], 0.18) * 0.85;
        if (g.axes[1] > 0.6) stop = true;
        else go = Math.max(go, clamp((Math.hypot(g.axes[0], g.axes[1]) - 0.15) / 0.85), g.buttons[7]?.value || 0);
        if (g.axes.length >= 4) {
          // the right stick looks around
          this.lx += curve(g.axes[2], 0.15) * 2.1 * dt;
          this.ly -= curve(g.axes[3], 0.15) * 1.5 * dt;
        }
        if (g.buttons[0]?.pressed || g.buttons[5]?.pressed) pad = true;
      }
    } catch {
      /* gamepads can be blocked */
    }
    if (!this.on) x = y = go = this.lx = this.ly = 0;
    // a light smoothing takes the shake out of a thumb
    this.turn = damp(this.turn, clamp(x, -1, 1), 11, dt);
    this.climb = damp(this.climb, clamp(y, -1, 1), 11, dt);
    this.go = damp(this.go, stop ? 0 : go, go > this.go ? 3.2 : 5, dt);
    if (this.go < 0.02 && !go) this.go = 0;
    this.swim = stop && this.on ? -1 : this.go;
    this.puff = this.on && (puff || pad);
    return this;
  }
}
