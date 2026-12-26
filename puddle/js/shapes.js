// Tools for modelling: everything in the game is built from these few shapes, no model files.
import * as THREE from '../../vendor/three.module.min.js';
import { TAU, clamp, lerp, rng } from './util.js';
import { material } from './water.js';

export const hex = s => {
  const n = parseInt(s, 16);
  return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};
export const mix = (a, b, t) => {
  t = clamp(t);
  return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
};
const WHITE = [1, 1, 1],
  STILL = [0, 0, 0, 0],
  PLAIN = [0.5, 0.97]; // PLAIN: a corner of every skin that is left white
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = a => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
const pick = (v, ...a) => (typeof v === 'function' ? v(...a) : v);

// Smooth values along a list of rows, u from 0 to 1.
export function along(rows, u) {
  const n = rows.length - 1,
    x = clamp(u) * n,
    i = Math.min(Math.floor(x), n - 1),
    t = x - i;
  const a = rows[Math.max(i - 1, 0)],
    b = rows[i],
    c = rows[i + 1],
    d = rows[Math.min(i + 2, n)],
    out = [];
  for (let k = 0; k < b.length; k++)
    out.push(
      0.5 *
        (2 * b[k] +
          (c[k] - a[k]) * t +
          (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t +
          (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t),
    );
  return out;
}

export class Shape {
  constructor() {
    this.p = [];
    this.n = [];
    this.t = [];
    this.c = [];
    this.f = [];
    this.i = [];
  }

  // Any curved sheet: at(u, v) gives a point, u across the rows and v along them.
  grid(rows, cols, at, { closed = false, color = WHITE, uv = PLAIN, flex = STILL, flip = false } = {}) {
    const base = this.p.length / 3,
      P = [];
    for (let r = 0; r <= rows; r++) {
      const row = [];
      for (let c = 0; c <= cols; c++) row.push(at(r / rows, c / cols));
      P.push(row);
    }
    const get = (r, c) => P[clamp(r, 0, rows)][closed ? (c + cols) % cols : clamp(c, 0, cols)];
    for (let r = 0; r <= rows; r++)
      for (let c = 0; c <= cols; c++) {
        const p = P[r][c];
        let n = cross(sub(get(r + 1, c), get(r - 1, c)), sub(get(r, c + 1), get(r, c - 1)));
        if (Math.hypot(...n) < 1e-9) {
          const q = r === 0 ? P[Math.min(2, rows)] : P[Math.max(rows - 2, 0)],
            m = [0, 0, 0];
          for (let k = 0; k < cols; k++) for (let j = 0; j < 3; j++) m[j] += q[k][j] / cols;
          n = sub(p, m);
          if (flip) n = n.map(x => -x);
        }
        n = unit(n);
        if (flip) n = n.map(x => -x);
        const u = r / rows,
          v = c / cols;
        this.p.push(...p);
        this.n.push(...n);
        this.t.push(...pick(uv, u, v));
        this.c.push(...pick(color, u, v, p));
        this.f.push(...pick(flex, u, v, p));
      }
    const w = cols + 1;
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < cols; c++) {
        const a = base + r * w + c,
          b = a + w;
        if (flip) this.i.push(a, a + 1, b, b, a + 1, b + 1);
        else this.i.push(a, b, a + 1, b, b + 1, a + 1);
      }
    return this;
  }

  // A body pulled along a spine. Each station is [z, y, half width, height above, height below], nose first.
  loft(st, { seg = 16, rows = 30, round = 1, x = 0, color = WHITE, skin = true, flex, bulge } = {}) {
    const s = (a, k) => Math.sign(a) * Math.pow(Math.abs(a), k);
    const at = (u, v) => {
      const q = along(st, u),
        a = along(st, Math.max(u - 0.01, 0)),
        b = along(st, Math.min(u + 0.01, 1));
      let ty = b[1] - a[1],
        tz = b[0] - a[0];
      const l = Math.hypot(ty, tz) || 1;
      ty /= l;
      tz /= l;
      const an = v * TAU,
        k = bulge ? bulge(u, v) : 1,
        h = s(Math.sin(an), round) * k;
      const d = h * Math.max(h > 0 ? q[3] : q[4], 0.001);
      return [x + s(Math.cos(an), round) * Math.max(q[2], 0.001) * k, q[1] - tz * d, q[0] + ty * d];
    };
    return this.grid(rows, seg, at, { closed: true, color, uv: skin ? (u, v) => [v, u * 0.9] : PLAIN, flex: flex || STILL });
  }

  // A fin: rays from a root line a-b, turning from direction da to db, `len` long.
  fan({ a, b, da, db, len, cols = 12, rows = 4, color = WHITE, flex = STILL, bow = null }) {
    return this.grid(
      rows,
      cols,
      (v, u) => {
        const d = unit([0, 1, 2].map(k => lerp(da[k], db[k], u))),
          L = pick(len, u) * v,
          w = bow ? bow(u, v) : null;
        return [0, 1, 2].map(k => lerp(a[k], b[k], u) + d[k] * L + (w ? w[k] : 0));
      },
      { color: (v, u, p) => pick(color, u, v, p), flex: (v, u, p) => pick(flex, u, v, p) },
    );
  }

  // A flat strip that follows [x, y, z, half width] points; `side` is the direction its width runs.
  ribbon(line, { side = [0, 0, 1], cols = 4, rows = 12, color = WHITE, flex = STILL } = {}) {
    return this.grid(
      rows,
      cols,
      (u, v) => {
        const q = along(line, u),
          w = (v * 2 - 1) * Math.max(q[3], 0),
          s = pick(side, u);
        return [q[0] + s[0] * w, q[1] + s[1] * w, q[2] + s[2] * w];
      },
      { color, flex },
    );
  }

  // A pipe through [x, y, z, radius] points.
  tube(line, { seg = 6, rows = 10, color = WHITE, flex = STILL, skin = null } = {}) {
    const frame = u => {
      const a = along(line, Math.max(u - 0.02, 0)),
        b = along(line, Math.min(u + 0.02, 1)),
        t = unit(sub(b, a));
      const s = unit(cross(t, Math.abs(t[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]));
      return [s, cross(s, t)];
    };
    return this.grid(
      rows,
      seg,
      (u, v) => {
        const q = along(line, u),
          [s, w] = frame(u),
          a = v * TAU,
          r = Math.max(q[3], 0.001),
          c = Math.cos(a) * r,
          d = Math.sin(a) * r;
        return [0, 1, 2].map(k => q[k] + s[k] * c - w[k] * d);
      },
      { closed: true, color, flex, uv: skin || PLAIN, flip: true },
    );
  }

  ball(x, y, z, r, { color = WHITE, sx = 1, sy = 1, sz = 1, seg = 12, rows = 8, flex = STILL, lump } = {}) {
    return this.grid(
      rows,
      seg,
      (u, v) => {
        const a = u * Math.PI,
          b = v * TAU,
          n = [Math.sin(a) * Math.cos(b), Math.cos(a), -Math.sin(a) * Math.sin(b)],
          k = r * (lump ? lump(...n) : 1);
        return [x + n[0] * k * sx, y + n[1] * k * sy, z + n[2] * k * sz];
      },
      { closed: true, color: (u, v, p) => pick(color, ...p), flex },
    );
  }

  ring(x, y, z, R, r, { color = WHITE, flex = STILL } = {}) {
    return this.grid(
      20,
      8,
      (u, v) => {
        const a = u * TAU,
          b = v * TAU,
          k = R + Math.cos(b) * r;
        return [x + Math.cos(a) * k, y + Math.sin(a) * k, z + Math.sin(b) * r];
      },
      { closed: true, color, flex },
    );
  }

  move(fn) {
    for (let i = 0; i < this.p.length; i += 3) {
      const q = fn(this.p[i], this.p[i + 1], this.p[i + 2]);
      this.p[i] = q[0];
      this.p[i + 1] = q[1];
      this.p[i + 2] = q[2];
    }
    return this;
  }
  add(o, m) {
    // drop another shape in, moved by a matrix
    const base = this.p.length / 3,
      v = new THREE.Vector3(),
      nm = m ? new THREE.Matrix3().getNormalMatrix(m) : null;
    for (let i = 0; i < o.p.length; i += 3) {
      v.set(o.p[i], o.p[i + 1], o.p[i + 2]);
      if (m) v.applyMatrix4(m);
      this.p.push(v.x, v.y, v.z);
      v.set(o.n[i], o.n[i + 1], o.n[i + 2]);
      if (m) v.applyMatrix3(nm).normalize();
      this.n.push(v.x, v.y, v.z);
    }
    for (const k of ['t', 'c', 'f']) for (const x of o[k]) this[k].push(x);
    for (const x of o.i) this.i.push(x + base);
    return this;
  }
  geo() {
    const g = new THREE.BufferGeometry(),
      A = (n, d, s) => g.setAttribute(n, new THREE.Float32BufferAttribute(d, s));
    A('position', this.p, 3);
    A('normal', this.n, 3);
    A('uv', this.t, 2);
    A('color', this.c, 3);
    A('aFlex', this.f, 4);
    g.setIndex(this.i);
    g.computeBoundingSphere();
    return g;
  }
}

// Paint a skin. x runs round the body (0 right side, .25 back, .5 left side, .75 belly), y runs nose to tail.
export function skin(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  g.fillStyle = '#fff';
  g.fillRect(0, 0, w, h);
  g.save();
  g.beginPath();
  g.rect(0, 0, w, h * 0.93);
  g.clip();
  draw(g, w, h * 0.9);
  g.restore();
  const t = new THREE.CanvasTexture(c);
  t.flipY = false;
  t.wrapS = THREE.RepeatWrapping;
  t.anisotropy = 4;
  t.colorSpace = THREE.NoColorSpace;
  return t;
}
// Colours round the body, from [position, colour] stops.
export function round(g, w, h, stops) {
  const q = g.createLinearGradient(0, 0, w, 0);
  for (const [x, c] of stops) q.addColorStop(x, c);
  g.fillStyle = q;
  g.fillRect(0, 0, w, h * 1.1);
}
// A soft or hard spot, repeated over the seam so it never gets cut in half.
export function spot(g, w, h, x, y, rx, ry, color, soft = 0) {
  for (const o of [-1, 0, 1]) {
    const cx = (x + o) * w,
      cy = y * h;
    if (cx < -rx * w || cx > w + rx * w) continue;
    g.save();
    g.translate(cx, cy);
    g.scale(rx * w, ry * h);
    if (soft) {
      const q = g.createRadialGradient(0, 0, 0, 0, 0, 1);
      q.addColorStop(1 - soft, color);
      q.addColorStop(1, color + '00');
      g.fillStyle = q;
    } else g.fillStyle = color;
    g.beginPath();
    g.arc(0, 0, 1, 0, TAU);
    g.fill();
    g.restore();
  }
}

// One material for every animal. uMove is how far the body sways sideways, bends up and down, flaps and flutters.
export function creature({
  map = null,
  keep = 0.55,
  defines = {},
  extra = '',
  paint = '',
  uniforms = {},
  side = THREE.DoubleSide,
  ...rest
} = {}) {
  const own = {
    uMove: { value: new THREE.Vector4() },
    uWaveK: { value: new THREE.Vector4(2, 1, 0.4, 8) },
    uPhase: { value: 0 },
    uKeep: { value: keep },
    map: { value: map },
    uPuff: { value: 0 },
    uBright: { value: 0 },
    ...uniforms,
  };
  if (map) defines.MAP = 1;
  const m = material({
    uniforms: own,
    defines,
    side,
    ...rest,
    vertex: `attribute vec3 color; attribute vec4 aFlex; uniform vec4 uMove, uWaveK; uniform float uPhase, uPuff; varying vec3 vP, vN, vC, vO; varying vec2 vT;
      void main(){
        vec3 p = position, n = normal; vO = p; vC = color; float a;
        { ${extra} }
        a = uPhase + p.z*uWaveK.x; p.x += sin(a)*aFlex.x*uMove.x; n.z -= n.x*cos(a)*aFlex.x*uMove.x*uWaveK.x;
        a = uPhase + p.z*uWaveK.y; p.y += sin(a)*aFlex.x*uMove.y; n.z -= n.y*cos(a)*aFlex.x*uMove.y*uWaveK.y;
        a = uPhase + aFlex.w; p.y += sin(a)*aFlex.y*uMove.z; p.z += cos(a)*aFlex.y*uMove.z*uWaveK.z;
        a = uTime*uWaveK.w + aFlex.w*3.; p.y += sin(a)*aFlex.z*uMove.w; p.z += cos(a)*aFlex.z*uMove.w*.6;
        #ifdef USE_INSTANCING
          mat4 M = modelMatrix*instanceMatrix;
        #else
          mat4 M = modelMatrix;
        #endif
        vec4 w = M*vec4(p, 1.); vP = w.xyz; vN = mat3(M)*n; vT = uv; gl_Position = projectionMatrix*viewMatrix*w;
      }`,
    fragment: `uniform float uKeep, uPuff, uBright; uniform sampler2D map; varying vec3 vP, vN, vC, vO; varying vec2 vT;
      void main(){
        vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n; vec3 d = normalize(vP - uCam), c = vC;
        #ifdef MAP
          c *= texture2D(map, vT).rgb;
        #endif
        { ${paint} }
        vec3 l = shade(c, n, vP, uKeep);
        float rim = pow(1. - max(dot(n, -d), 0.), 2.6); l += rim*mix(waterCol(vP.y)*1.1, uSkyMid, step(0., vP.y))*(.18 + .3*max(n.y, 0.));
        float lamp = smoothstep(.2, .5, min(c.g, c.b) - c.r)*max(uNight, smoothstep(25., 70., -vP.y)); l += c*lamp*.75;   // anything turquoise glows in the dark
        gl_FragColor = vec4(mix(haze(l, vP, uKeep), c, uBright), 1.);
      }`,
  });
  return m;
}
export const scatter = (seed, n, fn) => {
  const r = rng(seed);
  for (let i = 0; i < n; i++) fn(r, i);
};
