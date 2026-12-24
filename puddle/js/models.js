// The animals Puddle meets, all built from the shapes in shapes.js. Noses point along +z.
import { TAU, clamp, lerp, smooth, rng } from './util.js';
import { Shape, skin, round, spot, creature, hex, mix } from './shapes.js';

const BLACK = hex('1a1420'),
  WHITE = [1, 1, 1],
  g3 = v => [v, v, v];
function eye(s, x, y, z, r, { ring = null, look = [0, 0] } = {}) {
  // a shiny bead on each side of the head
  for (const k of [-1, 1]) {
    if (ring) {
      s.ball(k * x, y, z, r * 1.5, { color: hex(ring), seg: 12, rows: 8 });
      s.ball(k * (x + r * 0.78), y + look[1], z + r * 0.5 + look[0], r * 0.98, { color: BLACK, seg: 12, rows: 8 });
      s.ball(k * (x + r * 1.45), y + r * 0.5, z + r * 1.05, r * 0.3, { color: WHITE, seg: 6, rows: 4 });
    } else {
      s.ball(k * x, y, z, r, { color: BLACK, seg: 12, rows: 8 });
      s.ball(k * (x + r * 0.62), y + r * 0.5, z + r * 0.5, r * 0.32, { color: WHITE, seg: 6, rows: 4 });
    }
  }
}
const both = fn => {
  for (const k of [-1, 1]) fn(k);
};
const bar = (u, n) => 0.5 + 0.5 * Math.cos(u * TAU * n);

function dugong() {
  const s = new Shape(),
    bend = z => Math.pow(clamp((1.1 - z) / 3.7), 1.7),
    C = hex('a8918f'),
    D = hex('8b7579');
  const f = (u, v, p) => [bend(p[2]), 0, 0, 0];
  s.loft(
    [
      [2.3, -0.34, 0, 0, 0],
      [2.26, -0.32, 0.3, 0.2, 0.22],
      [2.06, -0.24, 0.43, 0.33, 0.4],
      [1.72, -0.09, 0.5, 0.42, 0.46],
      [1.15, 0.02, 0.7, 0.62, 0.62],
      [0.4, 0.05, 0.9, 0.8, 0.78],
      [-0.45, 0.04, 0.8, 0.7, 0.68],
      [-1.25, 0.02, 0.47, 0.44, 0.42],
      [-1.85, 0, 0.22, 0.22, 0.2],
      [-2.2, 0, 0.13, 0.12, 0.11],
      [-2.42, 0, 0, 0, 0],
    ],
    { seg: 24, rows: 34, flex: f },
  );
  both(k => {
    s.ribbon(
      [
        [k * 0.02, 0, -2.1, 0.3],
        [k * 0.5, 0.01, -2.28, 0.33],
        [k * 0.95, 0.01, -2.62, 0.2],
        [k * 1.2, 0, -2.95, 0.01],
      ],
      { side: u => [k * 0.55 * u, 0, 1 - 0.35 * u], rows: 10, cols: 5, color: (u, v) => mix(C, D, 0.3 + u * 0.6), flex: f },
    );
    s.ribbon(
      [
        [k * 0.55, -0.36, 1.0, 0.2],
        [k * 0.95, -0.6, 0.82, 0.23],
        [k * 1.2, -0.8, 0.5, 0.17],
        [k * 1.3, -0.88, 0.22, 0.02],
      ],
      {
        side: u => [k * 0.5 * u, 0, 1 - 0.3 * u],
        rows: 9,
        cols: 5,
        color: (u, v) => mix(C, D, u),
        flex: u => [0, u * 0.5, 0, 0],
      },
    );
    s.ball(k * 0.14, 0.02, 2.12, 0.045, { color: hex('5b464c'), seg: 8, rows: 5 });
  });
  s.tube(
    [
      [-0.33, -0.27, 2.06, 0.02],
      [-0.2, -0.42, 2.2, 0.026],
      [0, -0.47, 2.245, 0.026],
      [0.2, -0.42, 2.2, 0.026],
      [0.33, -0.27, 2.06, 0.02],
    ],
    { seg: 5, rows: 18, color: hex('6a4f56') },
  );
  eye(s, 0.44, 0.14, 1.72, 0.085);
  const map = skin(256, 256, (g, w, h) => {
    round(g, w, h, [
      [0, '#b39c99'],
      [0.25, '#97807f'],
      [0.5, '#b39c99'],
      [0.75, '#e2cdc2'],
      [1, '#b39c99'],
    ]);
    const r = rng(5);
    for (let i = 0; i < 26; i++) spot(g, w, h, r(), r(), 0.02 + r() * 0.03, 0.012 + r() * 0.02, '#8b7577', 0.8);
    for (const x of [0.01, 0.49]) spot(g, w, h, x, 0.17, 0.06, 0.05, '#e58f93', 0.85);
    g.strokeStyle = 'rgba(240,224,214,.55)';
    g.lineWidth = 1.5;
    for (let i = 0; i < 9; i++) {
      const x = (0.08 + r() * 0.34) * w,
        y = (0.3 + r() * 0.5) * h;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + 8 - r() * 16, y + 10 + r() * 10);
      g.stroke();
    }
  });
  return {
    geo: s.geo(),
    mat: creature({ map, keep: 0.5 }),
    wave: [0, 1.15, 0.3, 8],
    move: sp => [0, 0.16 + sp * 0.02, 0.25, 0],
    beat: sp => 1.7 + sp * 0.3,
  };
}

function turtle() {
  const s = new Shape(),
    G = hex('7fa05a'),
    L = hex('c9d98a');
  s.loft(
    [
      [1.02, 0.02, 0, 0, 0],
      [0.95, 0.03, 0.34, 0.13, 0.08],
      [0.62, 0.06, 0.72, 0.36, 0.15],
      [0.1, 0.08, 0.88, 0.48, 0.18],
      [-0.42, 0.07, 0.79, 0.41, 0.17],
      [-0.88, 0.03, 0.43, 0.2, 0.1],
      [-1.16, 0, 0, 0, 0],
    ],
    { seg: 32, rows: 26 },
  );
  const scales = (u, v) => mix(L, G, smooth(0.25, 0.6, Math.abs(Math.sin(u * 17) * Math.cos(v * TAU * 4))));
  s.loft(
    [
      [1.86, 0.05, 0, 0, 0],
      [1.82, 0.05, 0.13, 0.1, 0.1],
      [1.62, 0.08, 0.25, 0.22, 0.19],
      [1.36, 0.08, 0.25, 0.22, 0.19],
      [1.08, 0.05, 0.18, 0.16, 0.14],
      [0.72, 0.03, 0.16, 0.12, 0.12],
    ],
    { seg: 16, rows: 16, skin: false, color: scales },
  );
  s.tube(
    [
      [-0.19, 0.02, 1.66, 0.012],
      [-0.1, -0.04, 1.8, 0.016],
      [0, -0.05, 1.84, 0.016],
      [0.1, -0.04, 1.8, 0.016],
      [0.19, 0.02, 1.66, 0.012],
    ],
    { seg: 5, rows: 14, color: hex('4d5a34') },
  );
  eye(s, 0.215, 0.14, 1.62, 0.062);
  both(k => {
    s.ribbon(
      [
        [k * 0.5, 0, 0.62, 0.17],
        [k * 0.98, 0.02, 0.7, 0.22],
        [k * 1.48, 0.02, 0.42, 0.19],
        [k * 1.88, 0, -0.1, 0.1],
        [k * 2.05, -0.02, -0.42, 0.01],
      ],
      { side: u => [k * 0.85 * u, 0, 1 - 0.5 * u], rows: 16, cols: 5, color: scales, flex: u => [0, u * u * 0.85, 0, -u * 0.9] },
    );
    s.ribbon(
      [
        [k * 0.4, 0, -0.72, 0.12],
        [k * 0.74, 0, -1.0, 0.16],
        [k * 1.0, 0, -1.36, 0.07],
        [k * 1.06, 0, -1.5, 0.01],
      ],
      { side: u => [k * 0.7, 0, 0.7], rows: 9, cols: 4, color: scales, flex: u => [0, u * 0.18, 0, 2] },
    );
  });
  s.tube(
    [
      [0, 0, -1.05, 0.07],
      [0, 0, -1.3, 0.01],
    ],
    { seg: 6, rows: 3, color: L },
  );
  const map = skin(512, 512, (g, w, h) => {
    g.fillStyle = '#f3e2a8';
    g.fillRect(0, 0, w, h * 1.1);
    const plate = pts => {
      g.beginPath();
      pts.forEach(([x, y], i) => (i ? g.lineTo(x * w, y * h) : g.moveTo(x * w, y * h)));
      g.closePath();
      const cx = (pts.reduce((a, p) => a + p[0], 0) / pts.length) * w,
        cy = (pts.reduce((a, p) => a + p[1], 0) / pts.length) * h,
        q = g.createRadialGradient(cx, cy, 2, cx, cy, 62);
      q.addColorStop(0, '#c98f4a');
      q.addColorStop(0.65, '#93683a');
      q.addColorStop(1, '#6f5230');
      g.fillStyle = q;
      g.fill();
    };
    for (let i = 0; i < 5; i++) {
      const y = 0.1 + i * 0.165,
        a = 0.052,
        b = 0.078,
        e = 0.008;
      plate([
        [0.25 - a, y + e],
        [0.25 + a, y + e],
        [0.25 + b, y + 0.0825],
        [0.25 + a, y + 0.165 - e],
        [0.25 - a, y + 0.165 - e],
        [0.25 - b, y + 0.0825],
      ]);
    }
    for (const k of [-1, 1])
      for (let i = 0; i < 4; i++) {
        const y = 0.18 + i * 0.165,
          X = d => 0.25 + k * d;
        plate([
          [X(0.092), y + 0.0],
          [X(0.066), y + 0.072],
          [X(0.066), y + 0.092],
          [X(0.092), y + 0.16],
          [X(0.17), y + 0.152],
          [X(0.178), y + 0.008],
        ]);
      }
    for (const k of [-1, 1])
      for (let i = 0; i < 10; i++) {
        const y = 0.05 + i * 0.09,
          X = d => 0.25 + k * d;
        plate([
          [X(0.188), y + 0.006],
          [X(0.186), y + 0.08],
          [X(0.232), y + 0.084],
          [X(0.234), y + 0.002],
        ]);
      }
  });
  return {
    geo: s.geo(),
    mat: creature({ map, keep: 0.5 }),
    wave: [0, 0, 0.45, 8],
    move: sp => [0, 0, 0.55 + sp * 0.02, 0],
    beat: sp => 1.8 + sp * 0.22,
  };
}

function manta() {
  const s = new Shape(),
    half = 2.7;
  const at = up => (u, v) => {
    const X = u * 2 - 1,
      a = Math.abs(X),
      zl = 1.05 - 1.85 * Math.pow(a, 1.35),
      zt = -0.95 + 0.6 * Math.sin(Math.PI * Math.pow(a, 0.85)),
      th = (0.34 * Math.pow(1 - a, 1.5) + 0.012) * Math.pow(4 * v * (1 - v) + 0.0001, 0.55);
    return [X * half, up * th * (up > 0 ? 1 : 0.8) + 0.22 * a * a, lerp(zl, zt, v)];
  };
  const fx = u => {
    const a = Math.abs(u * 2 - 1);
    return [0, Math.pow(a, 1.7) * 1.15, 0, -a * 1.2];
  };
  s.grid(40, 12, at(1), { uv: (u, v) => [u, 0.01 + v * 0.43], flex: fx });
  s.grid(40, 12, at(-1), { uv: (u, v) => [u, 0.47 + v * 0.42], flex: fx, flip: true });
  const ink = hex('27324f');
  both(k => {
    s.ribbon(
      [
        [k * 0.4, 0.02, 0.96, 0.13],
        [k * 0.5, 0, 1.28, 0.13],
        [k * 0.44, -0.05, 1.58, 0.09],
        [k * 0.33, -0.1, 1.74, 0.02],
      ],
      {
        side: [0.35, -0.93, 0],
        rows: 8,
        cols: 3,
        color: u => mix(ink, hex('e8eef7'), smooth(0.7, 1, u)),
        flex: u => [0, 0, u * 0.4, k],
      },
    );
    s.ball(k * 0.56, 0.02, 0.93, 0.075, { color: BLACK });
    s.ball(k * 0.605, 0.06, 0.97, 0.024, { color: WHITE, seg: 6, rows: 4 });
  });
  s.tube(
    [
      [0, 0.06, -0.8, 0.06],
      [0, 0.05, -1.6, 0.035],
      [0, 0.02, -2.8, 0.012],
    ],
    { seg: 6, rows: 10, color: ink, flex: u => [u * 0.8, 0, 0, 0] },
  );
  s.fan({ a: [0, 0.12, -0.72], b: [0, 0.08, -0.95], da: [0, 1, -0.4], db: [0, 0.5, -1], len: 0.2, cols: 6, rows: 2, color: ink });
  const map = skin(512, 512, (g, w, h) => {
    g.fillStyle = '#27324f';
    g.fillRect(0, 0, w, h * 0.505);
    const q = g.createLinearGradient(0, 0, 0, h * 0.5);
    q.addColorStop(0, '#34436a');
    q.addColorStop(1, '#1e2742');
    g.fillStyle = q;
    g.fillRect(0, 0, w, h * 0.505);
    for (const k of [-1, 1]) {
      g.fillStyle = '#dfe8f5';
      g.beginPath();
      const X = d => (0.5 + k * d) * w;
      g.moveTo(X(0.07), h * 0.1);
      g.quadraticCurveTo(X(0.16), h * 0.07, X(0.27), h * 0.2);
      g.quadraticCurveTo(X(0.2), h * 0.2, X(0.15), h * 0.27);
      g.quadraticCurveTo(X(0.12), h * 0.17, X(0.07), h * 0.1);
      g.fill();
      spot(g, w, h, 0.5 + k * 0.47, 0.27, 0.02, 0.1, '#aebbd4', 0.7);
    }
    g.fillStyle = '#f7f8fb';
    g.fillRect(0, h * 0.505, w, h * 0.6);
    const e = g.createLinearGradient(0, 0, w, 0);
    e.addColorStop(0, '#5c6885');
    e.addColorStop(0.16, '#f7f8fb');
    e.addColorStop(0.84, '#f7f8fb');
    e.addColorStop(1, '#5c6885');
    g.fillStyle = e;
    g.fillRect(0, h * 0.505, w, h * 0.6);
    const r = rng(17);
    for (let i = 0; i < 26; i++)
      spot(g, w, h, 0.5 + (r() - 0.5) * 0.34, 0.66 + r() * 0.28, 0.008 + r() * 0.012, 0.009 + r() * 0.014, '#2b3450', 0.2);
    g.strokeStyle = '#a5aec4';
    g.lineWidth = 3;
    for (const k of [-1, 1])
      for (let i = 0; i < 5; i++) {
        const y = (0.63 + i * 0.035) * h;
        g.beginPath();
        g.moveTo((0.5 + k * 0.035) * w, y);
        g.lineTo((0.5 + k * (0.1 - i * 0.008)) * w, y - 5);
        g.stroke();
      }
  });
  return {
    geo: s.geo(),
    mat: creature({ map, keep: 0.5 }),
    wave: [1.6, 0, 0.22, 5],
    move: sp => [0.1, 0, 0.72, 0.25],
    beat: sp => 1.5 + sp * 0.2,
  };
}

function boxfish() {
  const s = new Shape(),
    Y = hex('ffcf2e'),
    O = hex('ffae2b');
  s.loft(
    [
      [0.56, -0.03, 0, 0, 0],
      [0.53, -0.03, 0.13, 0.11, 0.12],
      [0.42, -0.01, 0.3, 0.27, 0.28],
      [0.22, 0, 0.39, 0.39, 0.37],
      [-0.12, 0, 0.4, 0.41, 0.38],
      [-0.36, 0, 0.34, 0.34, 0.31],
      [-0.48, 0, 0.15, 0.14, 0.13],
      [-0.64, 0, 0.09, 0.1, 0.09],
      [-0.7, 0, 0, 0, 0],
    ],
    { round: 0.5, seg: 32, rows: 28, flex: (u, v, p) => [smooth(-0.35, -0.75, p[2]), 0, 0, 0] },
  );
  s.ring(0, -0.04, 0.55, 0.052, 0.03, { color: hex('ff9d8a') });
  const fin = (u, v) => mix(O, hex('fff2b0'), v * 0.8 + bar(u, 5) * 0.15);
  s.fan({
    a: [0, 0.08, -0.62],
    b: [0, -0.08, -0.62],
    da: [0, 0.45, -0.9],
    db: [0, -0.45, -0.9],
    len: 0.34,
    cols: 16,
    rows: 3,
    color: fin,
    flex: (u, v) => [1 + v, 0, 0, 0],
  });
  s.fan({
    a: [0, 0.38, -0.2],
    b: [0, 0.3, -0.4],
    da: [0, 0.8, -0.6],
    db: [0, 0.3, -0.95],
    len: 0.26,
    cols: 10,
    rows: 3,
    color: fin,
    flex: (u, v) => [v * 1.4, 0, 0, 0],
  });
  s.fan({
    a: [0, -0.34, -0.24],
    b: [0, -0.28, -0.42],
    da: [0, -0.8, -0.6],
    db: [0, -0.3, -0.95],
    len: 0.22,
    cols: 10,
    rows: 3,
    color: fin,
    flex: (u, v) => [v * 1.4, 0, 0, 0],
  });
  both(k =>
    s.fan({
      a: [k * 0.4, -0.05, 0.1],
      b: [k * 0.4, -0.17, 0.08],
      da: [k * 0.8, 0.45, -0.4],
      db: [k * 0.8, -0.45, -0.4],
      len: 0.25,
      cols: 10,
      rows: 3,
      color: fin,
      flex: (u, v) => [0, 0, v * 1.4, k + u],
    }),
  );
  eye(s, 0.34, 0.13, 0.26, 0.085, { ring: 'fff6da' });
  const map = skin(256, 256, (g, w, h) => {
    round(g, w, h, [
      [0, '#ffd23a'],
      [0.25, '#ffc21f'],
      [0.5, '#ffd23a'],
      [0.75, '#fff0a6'],
      [1, '#ffd23a'],
    ]);
    const r = rng(4),
      pts = [];
    for (let i = 0; i < 500 && pts.length < 62; i++) {
      const x = r(),
        y = 0.16 + r() * 0.7;
      if (pts.some(p => Math.hypot(Math.min(Math.abs(p[0] - x), 1 - Math.abs(p[0] - x)) * 1.3, p[1] - y) < 0.092)) continue;
      pts.push([x, y]);
      spot(g, w, h, x, y, 0.017, 0.024, '#2a2338');
    }
  });
  return {
    geo: s.geo(),
    mat: creature({ map, keep: 0.6 }),
    wave: [3, 0, 0.3, 15],
    move: () => [0.12, 0, 0, 0.13],
    beat: sp => 9 + sp,
  };
}

function seahorse() {
  const s = new Shape(),
    P = hex('f0609e'),
    D = hex('c23f86'),
    Y = hex('ffd36a');
  const path = [
    [0.56, 0.66, 0, 0, 0],
    [0.55, 0.66, 0.05, 0.05, 0.05],
    [0.42, 0.67, 0.048, 0.048, 0.048],
    [0.27, 0.69, 0.065, 0.07, 0.07],
    [0.12, 0.74, 0.14, 0.15, 0.14],
    [-0.05, 0.7, 0.15, 0.15, 0.15],
    [-0.15, 0.53, 0.12, 0.12, 0.12],
    [-0.09, 0.3, 0.17, 0.16, 0.18],
    [0, 0.06, 0.21, 0.19, 0.23],
    [0, -0.18, 0.17, 0.16, 0.18],
    [-0.07, -0.42, 0.1, 0.1, 0.1],
    [-0.11, -0.65, 0.075, 0.075, 0.075],
    [-0.04, -0.87, 0.06, 0.06, 0.06],
    [0.1, -0.95, 0.05, 0.05, 0.05],
    [0.21, -0.85, 0.04, 0.04, 0.04],
    [0.18, -0.72, 0.03, 0.03, 0.03],
    [0.09, -0.73, 0.02, 0.02, 0.02],
    [0.09, -0.79, 0, 0, 0],
  ];
  s.loft(path, {
    seg: 14,
    rows: 96,
    skin: false,
    bulge: u => (u > 0.28 ? 1 + 0.055 * Math.sin(u * 150) : 1),
    color: (u, v) =>
      mix(
        mix(P, D, u > 0.28 ? 0.5 + 0.5 * Math.sin(u * 150) : 0),
        Y,
        smooth(0.35, 0.8, -Math.sin(v * TAU)) * 0.85 * smooth(0.2, 0.35, u),
      ),
    flex: u => [0, smooth(0.55, 1, u) * 0.06, 0, u * 6],
  });
  for (let i = 0; i < 5; i++) {
    const a = (i - 2) * 0.5;
    s.tube(
      [
        [Math.sin(a) * 0.05, 0.85, 0.02 - Math.abs(i - 2) * 0.03, 0.035],
        [Math.sin(a) * 0.13, 1.0 + (i === 2 ? 0.05 : 0), 0 - Math.abs(i - 2) * 0.02, 0.008],
      ],
      { seg: 5, rows: 2, color: Y },
    );
  }
  const fin = (u, v) => mix(Y, [1, 1, 0.9], v * 0.6 + bar(u, 6) * 0.2);
  s.fan({
    a: [0, 0.16, -0.19],
    b: [0, -0.2, -0.16],
    da: [0, 0.35, -1],
    db: [0, -0.35, -1],
    len: u => 0.15 + 0.14 * Math.sin(u * Math.PI),
    cols: 18,
    rows: 3,
    color: fin,
    flex: (u, v) => [0, 0, v * 0.8, u * 3],
  });
  both(k =>
    s.fan({
      a: [k * 0.13, 0.7, -0.1],
      b: [k * 0.13, 0.62, -0.12],
      da: [k * 0.6, 0.5, -0.7],
      db: [k * 0.6, -0.4, -0.7],
      len: 0.13,
      cols: 8,
      rows: 2,
      color: fin,
      flex: (u, v) => [0, 0, v * 0.7, k + u],
    }),
  );
  eye(s, 0.125, 0.78, 0.13, 0.05, { ring: 'fff0c8' });
  return {
    geo: s.geo(),
    mat: creature({ keep: 0.6 }),
    wave: [0, 0, 0, 26],
    move: () => [0, 0, 1, 0.09],
    beat: () => 2,
    upright: true,
  };
}

function cuttlefish() {
  const s = new Shape(),
    A = hex('f0a37a');
  s.loft(
    [
      [0.98, -0.04, 0, 0, 0],
      [0.94, -0.04, 0.12, 0.1, 0.1],
      [0.72, -0.01, 0.25, 0.2, 0.18],
      [0.5, 0, 0.28, 0.23, 0.2],
      [0.36, 0, 0.25, 0.21, 0.18],
      [0.24, 0.01, 0.34, 0.27, 0.2],
      [-0.15, 0.02, 0.42, 0.3, 0.21],
      [-0.6, 0.01, 0.35, 0.23, 0.17],
      [-0.95, 0, 0.17, 0.12, 0.09],
      [-1.08, 0, 0, 0, 0],
    ],
    { seg: 24, rows: 36 },
  );
  for (let i = 0; i < 8; i++) {
    const a = (i - 3.5) / 3.5,
      x = a * 0.13,
      dn = -0.05 - Math.abs(a) * 0.03;
    s.tube(
      [
        [x, dn + 0.02, 0.84, 0.05],
        [x * 1.7, dn - 0.01, 1.1, 0.045],
        [x * 2.1, dn - 0.1, 1.32, 0.03],
        [x * 2, dn - 0.2, 1.44, 0.008],
      ],
      { seg: 6, rows: 7, color: u => mix(A, hex('ffd9b8'), u), flex: u => [0, 0, u * 0.5, i * 0.8] },
    );
  }
  // the skirt that ripples all the way round
  const rim = t => {
    const a = lerp(-2.78, 2.78, t) + Math.PI;
    return [Math.sin(a) * -0.4, 0.0, -0.35 + Math.cos(a) * 0.72];
  };
  s.grid(
    60,
    3,
    (u, v) => {
      const p = rim(u),
        c = [p[0], p[2] + 0.35],
        l = Math.hypot(c[0] / 0.4, c[1] / 0.72),
        k = 0.02 + v * 0.19;
      return [p[0] + (c[0] / 0.4 / l) * k, 0.005 - v * 0.02, p[2] + (c[1] / 0.72 / l) * k];
    },
    { color: (u, v) => mix(A, hex('d8fff4'), v), flex: (u, v) => [0, 0, v * 0.75, u * 11] },
  );
  both(k => {
    s.ball(k * 0.255, 0.07, 0.56, 0.105, { color: hex('fff0cf'), seg: 14, rows: 10 });
    s.tube(
      [
        [k * 0.345, 0.1, 0.5, 0.02],
        [k * 0.357, 0.055, 0.535, 0.024],
        [k * 0.36, 0.085, 0.565, 0.022],
        [k * 0.353, 0.05, 0.6, 0.024],
        [k * 0.335, 0.095, 0.63, 0.02],
      ],
      { seg: 6, rows: 16, color: BLACK },
    );
  });
  const map = skin(256, 256, (g, w, h) => {
    round(g, w, h, [
      [0, '#f0a37a'],
      [0.25, '#d9825f'],
      [0.5, '#f0a37a'],
      [0.75, '#fff0de'],
      [1, '#f0a37a'],
    ]);
    const r = rng(9);
    for (let i = 0; i < 60; i++)
      spot(g, w, h, r() * 0.5, 0.25 + r() * 0.7, 0.012 + r() * 0.016, 0.008 + r() * 0.01, '#fff0d6', 0.3);
  });
  return {
    geo: s.geo(),
    wave: [0, 0, 0, 7],
    move: () => [0, 0, 0, 0.09],
    beat: () => 1,
    back: true,
    uniforms: ['uShow'],
    mat: creature({
      map,
      keep: 0.6,
      uniforms: { uShow: { value: 0 } },
      extra: '',
      paint: `if (vT.y < .92) { float w = vO.z*7. + 2.2*sin(vO.x*6. + uTime*.7) + uTime*2.6; float a = smoothstep(-.2, .5, sin(w)), t = uTime*.35 + vO.z*.4; vec3 x = .55 + .45*cos(6.283*(t + vec3(0., .33, .67))), y = .5 + .4*cos(6.283*(t + .45 + vec3(0., .33, .67))); c = mix(c, mix(y, x, a)*(.75 + .35*max(vN.y, 0.)), .5 + .4*uPuff); }`,
    }),
  };
}

function walkingShark() {
  // an epaulette shark: small, spotted, and it really does walk
  const s = new Shape(),
    S = hex('e3bd84'),
    D = hex('8a5a38'),
    wag = z => Math.pow(clamp((0.9 - z) / 2.9), 1.4),
    f = (u, v, p) => [wag(p[2]), 0, 0, 0];
  s.loft(
    [
      [1.42, -0.03, 0, 0, 0],
      [1.38, -0.03, 0.1, 0.06, 0.06],
      [1.24, -0.01, 0.19, 0.12, 0.1],
      [0.98, 0.02, 0.235, 0.18, 0.13],
      [0.6, 0.03, 0.245, 0.22, 0.15],
      [0.05, 0.03, 0.22, 0.21, 0.15],
      [-0.5, 0.02, 0.165, 0.17, 0.12],
      [-1.05, 0.01, 0.1, 0.12, 0.08],
      [-1.6, 0, 0.055, 0.075, 0.055],
      [-2.0, 0, 0.025, 0.04, 0.03],
      [-2.06, 0, 0, 0, 0],
    ],
    { seg: 20, rows: 48, flex: f },
  );
  const fin = (u, v) => mix(mix(S, D, bar(u * 1.3 + v * 0.7, 3) * 0.55), hex('f6e2bd'), v * 0.3);
  const top = (z, y, L) =>
    s.fan({
      a: [0, y, z],
      b: [0, y - 0.03, z - 0.3],
      da: [0, 1, -0.25],
      db: [0, 0.55, -0.9],
      len: u => L * (0.75 + 0.3 * Math.sin(u * Math.PI)),
      cols: 12,
      rows: 3,
      color: fin,
      flex: f,
    });
  top(-0.18, 0.2, 0.3);
  top(-0.72, 0.14, 0.27);
  s.fan({
    a: [0, 0.03, -1.25],
    b: [0, 0.02, -2.02],
    da: [0, 0.5, -0.6],
    db: [0, 0.3, -1],
    len: 0.12,
    cols: 12,
    rows: 2,
    color: fin,
    flex: f,
  });
  s.fan({
    a: [0, -0.05, -1.3],
    b: [0, -0.02, -2.02],
    da: [0, -1, -0.3],
    db: [0, -0.5, -1],
    len: u => 0.1 + 0.16 * Math.sin(u * Math.PI * 0.8),
    cols: 12,
    rows: 3,
    color: fin,
    flex: f,
  });
  const paddle = (z, x, L, ph) =>
    both(k =>
      s.fan({
        a: [k * x, -0.08, z + 0.11],
        b: [k * x, -0.09, z - 0.1],
        da: [k * 0.9, -0.28, 0.4],
        db: [k * 0.55, -0.3, -0.8],
        len: u => L * (0.8 + 0.25 * Math.sin(u * Math.PI)),
        cols: 14,
        rows: 4,
        color: fin,
        flex: (u, v) => [0, 0, v * 1.1, ph + (k > 0 ? 0 : 1.05)],
      }),
    );
  paddle(0.72, 0.2, 0.42, 0);
  paddle(-0.02, 0.17, 0.32, 1.05);
  both(k => {
    s.tube(
      [
        [k * 0.07, -0.06, 1.38, 0.014],
        [k * 0.1, -0.13, 1.43, 0.004],
      ],
      { seg: 4, rows: 2, color: S },
    );
  });
  eye(s, 0.165, 0.115, 1.12, 0.042);
  const map = skin(512, 512, (g, w, h) => {
    round(g, w, h, [
      [0, '#ecca93'],
      [0.25, '#dcb178'],
      [0.5, '#ecca93'],
      [0.62, '#fff3db'],
      [0.88, '#fff3db'],
      [1, '#ecca93'],
    ]);
    const r = rng(33),
      pts = [];
    for (let i = 0; i < 900 && pts.length < 110; i++) {
      const x = r() < 0.5 ? r() * 0.56 : 1 - r() * 0.06,
        y = 0.1 + r() * 0.86;
      if (Math.abs(y - 0.315) < 0.05 && (x < 0.09 || (x > 0.41 && x < 0.56) || x > 0.95)) continue;
      if (pts.some(p => Math.hypot((p[0] - x) * 1.2, (p[1] - y) * 1.5) < 0.043)) continue;
      pts.push([x, y]);
      spot(g, w, h, x, y, 0.013 + r() * 0.011, 0.008 + r() * 0.007, '#84532f', 0.15);
    }
    for (const x of [0.03, 0.47]) {
      spot(g, w, h, x, 0.315, 0.052, 0.031, '#fff6e2', 0.1);
      spot(g, w, h, x, 0.315, 0.042, 0.025, '#231820', 0.08);
    }
  });
  return {
    geo: s.geo(),
    mat: creature({ map, keep: 0.5 }),
    wave: [2.3, 0, 0, 5],
    move: sp => [0.2 + sp * 0.012, 0, 0, sp < 4 ? 0.13 : 0.03],
    beat: sp => 2.6 + sp * 0.7,
  };
}

function sunfish() {
  const s = new Shape(),
    C = hex('a9bccd'),
    D = hex('6f8299'),
    sway = (u, v, p) => [Math.pow(clamp((Math.abs(p[1]) - 0.75) / 1.3), 1.2), 0, 0, 0];
  s.loft(
    [
      [1.12, 0.02, 0, 0, 0],
      [1.08, 0.02, 0.09, 0.13, 0.13],
      [0.92, 0.03, 0.19, 0.4, 0.36],
      [0.5, 0.03, 0.29, 0.8, 0.76],
      [0, 0.02, 0.32, 0.95, 0.92],
      [-0.45, 0, 0.25, 0.93, 0.92],
      [-0.8, 0, 0.12, 0.84, 0.84],
      [-0.98, 0, 0.03, 0.76, 0.76],
      [-1.0, 0, 0, 0.74, 0.74],
    ],
    { seg: 32, rows: 28 },
  );
  const fin = (u, v) => mix(mix(C, D, 0.35 + v * 0.55), hex('dfe9f0'), bar(u, 4) * 0.12);
  for (const k of [1, -1])
    s.grid(
      12,
      6,
      (u, v) => {
        const z0 = lerp(-0.12, -0.86, v),
          y = k * (lerp(0.86, 0.78, v) + u * 1.28),
          w = 1 - 0.5 * u - 0.5 * u * u * u * 0.7;
        return [0, y, lerp(-0.72, z0, w) - u * 0.34];
      },
      { color: (u, v) => fin(v, u), flex: (u, v, p) => sway(u, v, p) },
    );
  s.fan({
    a: [0, 0.76, -0.94],
    b: [0, -0.76, -0.94],
    da: [0, 0.25, -1],
    db: [0, -0.25, -1],
    len: u => 0.2 + 0.05 * Math.cos(u * TAU * 5),
    cols: 40,
    rows: 3,
    color: fin,
    flex: (u, v) => [v * 0.3, 0, 0, 0],
  });
  both(k =>
    s.fan({
      a: [k * 0.28, 0.08, 0.2],
      b: [k * 0.28, -0.12, 0.18],
      da: [k * 0.5, 0.6, -0.6],
      db: [k * 0.5, -0.2, -0.85],
      len: 0.24,
      cols: 8,
      rows: 2,
      color: fin,
      flex: (u, v) => [0, 0, v * 0.8, k],
    }),
  );
  s.ring(0, 0.02, 1.1, 0.06, 0.035, { color: hex('cfdbe6') });
  s.ball(0, 0.02, 1.09, 0.055, { color: hex('3a2b3a'), seg: 8, rows: 6 });
  eye(s, 0.2, 0.16, 0.76, 0.075, { ring: 'f4f8fb' });
  const map = skin(256, 256, (g, w, h) => {
    round(g, w, h, [
      [0, '#b7c8d6'],
      [0.25, '#7d92a8'],
      [0.5, '#b7c8d6'],
      [0.75, '#e9f1f5'],
      [1, '#b7c8d6'],
    ]);
    const r = rng(12);
    for (let i = 0; i < 46; i++)
      spot(g, w, h, r(), 0.15 + r() * 0.85, 0.02 + r() * 0.04, 0.016 + r() * 0.03, r() < 0.6 ? '#e6eef3' : '#8094aa', 0.6);
    for (const x of [0.0, 0.5]) spot(g, w, h, x === 0 ? 0.985 : 0.515, 0.23, 0.03, 0.05, '#f2a3ab', 0.85);
  });
  return {
    geo: s.geo(),
    mat: creature({ map, keep: 0.5 }),
    wave: [0, 0, 0, 6],
    move: sp => [0.55, 0, 0, 0.1],
    beat: sp => 1.9 + sp * 0.28,
  };
}

function whale() {
  const s = new Shape(),
    bend = z => Math.pow(clamp((4 - z) / 17), 1.8) * 3.2,
    f = (u, v, p) => [bend(p[2]), 0, 0, 0],
    B = hex('3d5477'),
    L = hex('e9eff4');
  s.loft(
    [
      [13, -0.6, 0, 0, 0],
      [12.8, -0.6, 0.8, 0.45, 0.5],
      [11.5, -0.4, 1.7, 0.95, 1.4],
      [9, -0.1, 2.35, 1.5, 2.3],
      [5.5, 0.1, 2.7, 2.05, 2.75],
      [1.5, 0.15, 2.65, 2.15, 2.5],
      [-3, 0.1, 2, 1.75, 1.75],
      [-7, 0, 1.1, 1.05, 1],
      [-10, 0, 0.52, 0.6, 0.55],
      [-12, 0, 0.28, 0.4, 0.35],
      [-12.6, 0, 0, 0, 0],
    ],
    { seg: 32, rows: 48, flex: f },
  );
  both(k => {
    s.ribbon(
      [
        [k * 0.1, 0, -11.8, 0.8],
        [k * 1.9, 0.05, -12.3, 1.05],
        [k * 3.5, 0.1, -13.5, 0.75],
        [k * 4.5, 0.1, -14.8, 0.02],
      ],
      { side: u => [k * 0.5 * u, 0, 1 - 0.3 * u], rows: 14, cols: 6, color: u => mix(B, hex('2b3c5a'), u), flex: f },
    );
    s.ribbon(
      [
        [k * 2.2, -1.3, 6.2, 0.75],
        [k * 4, -2.2, 5.6, 0.8],
        [k * 6, -3.1, 3.9, 0.62],
        [k * 7.4, -3.7, 1.9, 0.35],
        [k * 7.9, -3.9, 1, 0.02],
      ],
      {
        side: u => [k * 0.5 * u, 0, 1 - 0.3 * u],
        rows: 20,
        cols: 6,
        color: (u, v) => mix(L, B, 0.25 + 0.5 * bar(u, 4) * v),
        flex: u => [0, u * u * 2.2, 0, 0],
      },
    );
    for (let i = 0; i < 5; i++)
      s.ball(k * (0.35 + i * 0.22), 0.3 - i * 0.05 + (12 - 12) * 0, 12 - i * 0.62, 0.09, {
        color: hex('d9e2ea'),
        seg: 6,
        rows: 4,
      });
    s.tube(
      [
        [k * 0.5, -0.72, 12.65, 0.06],
        [k * 1.55, -0.62, 11.2, 0.07],
        [k * 2.2, -0.55, 9.2, 0.07],
        [k * 2.42, -0.95, 7.9, 0.05],
      ],
      { seg: 5, rows: 16, color: hex('22314c') },
    );
  });
  s.fan({
    a: [0, 1.5, -3.6],
    b: [0, 1.1, -5.4],
    da: [0, 1, -0.5],
    db: [0, 0.4, -1],
    len: u => 1.05 - 0.4 * u,
    cols: 10,
    rows: 3,
    color: B,
    flex: f,
  });
  eye(s, 2.42, -0.5, 7.6, 0.2);
  const map = skin(512, 512, (g, w, h) => {
    round(g, w, h, [
      [0, '#4a648a'],
      [0.25, '#34496b'],
      [0.5, '#4a648a'],
      [0.6, '#6d86a6'],
      [0.66, '#eef3f6'],
      [0.84, '#eef3f6'],
      [0.9, '#6d86a6'],
      [1, '#4a648a'],
    ]);
    g.strokeStyle = 'rgba(120,142,170,.75)';
    g.lineWidth = 2.4;
    for (let i = 0; i <= 17; i++) {
      const x = (0.625 + i * 0.0147) * w;
      g.beginPath();
      g.moveTo(x, h * 0.06);
      g.lineTo((0.75 + (x / w - 0.75) * 0.75) * w, h * 0.54);
      g.stroke();
    }
    const r = rng(8);
    for (let i = 0; i < 44; i++)
      spot(
        g,
        w,
        h,
        r() * 0.55 + (r() < 0.2 ? 0.45 : 0),
        0.05 + r() * 0.9,
        0.006 + r() * 0.01,
        0.004 + r() * 0.009,
        '#c9d6e2',
        0.4,
      );
  });
  return {
    geo: s.geo(),
    mat: creature({ map, keep: 0.35 }),
    wave: [0, 0.24, 0.1, 3],
    move: () => [0, 0.42, 0.5, 0],
    beat: () => 0.95,
  };
}

export const MODELS = { dugong, turtle, manta, boxfish, seahorse, cuttlefish, walkingShark, sunfish, whale };
