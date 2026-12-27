// The fish that live on one patch of reef or kelp forest, and the tape a diver lays to count them.
// A belt transect is the standard way to count reef fish: swim along a 50 m tape and tally every fish
// within 2.5 m either side of it and 5 m above it. That is 250 square metres of reef.
import * as THREE from '../../vendor/three.module.min.js';
import { TAU, clamp, lerp, rng } from '../util.js';
import { material } from '../water.js';
import { ground } from '../world.js';

export const TAPE = 50,
  HALF = 2.5,
  HIGH = 5;
// near: how many live in one belt inside the reserve and on the fished reef. a and b turn a length in
// centimetres into a weight in grams (weight = a x length^b); the values are typical ones for each family (est.).
export const FISH = {
  butterfly: { sea: 'coral', name: 'Threadfin butterflyfish', latin: 'Chaetodon auriga', len: 0.17, shape: 'disc', pat: 4, n: 1, A: [0.72, 0.72, 0.68], B: [0.9, 0.62, 0.05], F: [0.9, 0.62, 0.05], near: [8, 7], group: [2, 2], high: [0.4, 1.8], shy: [1.1, 1.3], a: 0.025, b: 3.0, fact: 'Butterflyfish live in pairs and many eat coral polyps, so their numbers fall when a reef is in trouble. Surveys count them as an early warning.' },
  parrot: { sea: 'coral', name: 'Bullethead parrotfish', latin: 'Chlorurus sordidus', len: 0.32, shape: 'robust', pat: 0, n: 1, A: [0.06, 0.36, 0.34], B: [0.2, 0.5, 0.36], F: [0.1, 0.26, 0.44], near: [9, 5], group: [1, 4], high: [0.3, 1.5], shy: [1.4, 2.6], take: 1, a: 0.018, b: 3.05, fact: 'Parrotfish scrape algae off the rock with a beak of fused teeth, and what comes out the other end is white sand. One big parrotfish can make hundreds of kilos of it a year.' },
  surgeon: { sea: 'coral', name: 'Striated surgeonfish', latin: 'Ctenochaetus striatus', len: 0.2, shape: 'oval', pat: 0, n: 1, A: [0.2, 0.15, 0.1], B: [0.28, 0.2, 0.14], F: [0.14, 0.1, 0.08], near: [16, 14], group: [3, 8], high: [0.3, 1.2], shy: [1.1, 1.6], a: 0.023, b: 3.0, fact: 'Surgeonfish graze the turf of algae that would otherwise smother young coral. The name comes from the blade on each side of the tail.' },
  snapper: { sea: 'coral', name: 'Bluestripe snapper', latin: 'Lutjanus kasmira', len: 0.26, shape: 'perch', pat: 2, n: 5, A: [0.95, 0.78, 0.1], B: [0.3, 0.55, 0.9], F: [0.95, 0.8, 0.15], near: [22, 6], group: [6, 14], high: [0.6, 2.4], shy: [1.3, 3], take: 1, a: 0.015, b: 3.0, fact: 'Snappers hang in schools over the reef by day and spread out to hunt at night. They are among the first fish a line fishery takes.' },
  sweetlips: { sea: 'coral', name: 'Oriental sweetlips', latin: 'Plectorhinchus vittatus', len: 0.45, shape: 'perch', pat: 2, n: 6, A: [0.7, 0.7, 0.64], B: [0.06, 0.06, 0.06], F: [0.92, 0.8, 0.2], near: [4, 1], group: [1, 3], high: [0.3, 1.2], shy: [1.5, 4], take: 1, a: 0.017, b: 3.0, fact: 'Sweetlips rest under ledges by day, often with a cleaner wrasse working inside their open mouths.' },
  grouper: { sea: 'coral', name: 'Leopard coral grouper', latin: 'Plectropomus leopardus', len: 0.58, shape: 'robust', pat: 3, n: 7, A: [0.62, 0.2, 0.12], B: [0.1, 0.3, 0.7], F: [0.5, 0.16, 0.1], near: [5, 1], group: [1, 1], high: [0.3, 1.4], shy: [1.6, 5.5], take: 1, a: 0.012, b: 3.06, fact: 'Groupers are the fish a reserve is judged by. They grow slowly, change sex from female to male with age, and are the first to vanish where fishing is heavy.' },
  napoleon: { sea: 'coral', name: 'Humphead wrasse', latin: 'Cheilinus undulatus', len: 1.15, shape: 'robust', pat: 0, n: 1, A: [0.08, 0.3, 0.26], B: [0.14, 0.36, 0.26], F: [0.07, 0.24, 0.26], near: [0.4, 0.03], group: [1, 1], high: [1, 3], shy: [2.5, 9], take: 1, rare: 1, a: 0.011, b: 3.1, fact: 'The humphead wrasse can pass 1.8 m and live for thirty years. It is endangered, and it eats crown-of-thorns starfish, which eat coral.' },
  garibaldi: { sea: 'kelp', name: 'Garibaldi', latin: 'Hypsypops rubicundus', len: 0.28, shape: 'oval', pat: 0, n: 1, A: [0.95, 0.28, 0.02], B: [0.95, 0.33, 0.03], F: [0.9, 0.24, 0.02], near: [6, 6], group: [1, 1], high: [0.3, 1.6], shy: [0.6, 0.7], a: 0.025, b: 3.0, fact: 'The male garibaldi farms a patch of red algae as a nest and guards it for years. He will charge a diver who comes too close.' },
  kelpbass: { sea: 'kelp', name: 'Kelp bass', latin: 'Paralabrax clathratus', len: 0.4, shape: 'perch', pat: 3, n: 5, A: [0.3, 0.3, 0.16], B: [0.5, 0.48, 0.3], F: [0.36, 0.34, 0.14], near: [9, 3], group: [1, 3], high: [0.8, 4], shy: [1.3, 3.5], take: 1, a: 0.012, b: 3.05, fact: 'Kelp bass hang among the fronds and ambush smaller fish. They grow slowly: a 30 cm bass is already about five years old.' },
  sheephead: { sea: 'kelp', name: 'California sheephead', latin: 'Semicossyphus pulcher', len: 0.55, shape: 'robust', pat: 1, n: 1.5, A: [0.07, 0.06, 0.07], B: [0.75, 0.12, 0.1], F: [0.07, 0.06, 0.07], near: [7, 1.5], group: [1, 2], high: [0.3, 1.6], shy: [1.4, 4.5], take: 1, a: 0.014, b: 3.05, fact: 'Every sheephead starts life female and the biggest turn male. They crack sea urchins with their teeth. Where sheephead are fished out, urchins can graze a kelp forest down to bare rock.' },
  senorita: { sea: 'kelp', name: 'Se\u00f1orita', latin: 'Oxyjulis californica', len: 0.17, shape: 'slim', pat: 0, n: 1, A: [0.75, 0.5, 0.16], B: [0.7, 0.6, 0.36], F: [0.6, 0.4, 0.12], near: [18, 20], group: [3, 9], high: [0.5, 3], shy: [0.8, 1], a: 0.008, b: 3.0, fact: 'The se\u00f1orita is a cleaner: other fish line up to have parasites picked off. At night it buries itself in the sand to sleep.' },
  rockfish: { sea: 'kelp', name: 'Blue rockfish', latin: 'Sebastes mystinus', len: 0.3, shape: 'perch', pat: 0, n: 1, A: [0.07, 0.11, 0.2], B: [0.2, 0.25, 0.34], F: [0.12, 0.16, 0.26], near: [14, 5], group: [4, 10], high: [1, 5], shy: [1.2, 3], take: 1, a: 0.015, b: 3.0, fact: 'Rockfish give birth to live young and some kinds live past a hundred. A fished-out rockfish reef can take decades to recover.' },
  giantbass: { sea: 'kelp', name: 'Giant sea bass', latin: 'Stereolepis gigas', len: 1.7, shape: 'robust', pat: 3, n: 4, A: [0.2, 0.2, 0.2], B: [0.06, 0.06, 0.06], F: [0.16, 0.16, 0.16], near: [0.3, 0.02], group: [1, 1], high: [0.8, 3], shy: [2.5, 9], take: 1, rare: 1, a: 0.014, b: 3.05, fact: 'Giant sea bass reach 2 m and can live past seventy. They were fished almost to nothing by the 1970s, and are slowly coming back since they were protected.' },
};
// height and width of the body along its length, for each build of fish
const BUILD = {
  disc: { h: [[0, 0.02], [0.07, 0.2], [0.2, 0.4], [0.42, 0.46], [0.62, 0.4], [0.78, 0.2], [0.86, 0.07], [0.9, 0.06]], thin: 0.2, tail: 0.17, fin: 0.1 },
  oval: { h: [[0, 0.02], [0.07, 0.15], [0.2, 0.26], [0.42, 0.3], [0.62, 0.25], [0.78, 0.13], [0.86, 0.05], [0.9, 0.045]], thin: 0.3, tail: 0.2, fin: 0.07 },
  perch: { h: [[0, 0.02], [0.07, 0.1], [0.2, 0.165], [0.38, 0.185], [0.58, 0.16], [0.74, 0.1], [0.86, 0.05], [0.9, 0.045]], thin: 0.5, tail: 0.17, fin: 0.09 },
  robust: { h: [[0, 0.03], [0.06, 0.13], [0.17, 0.2], [0.38, 0.225], [0.58, 0.195], [0.74, 0.125], [0.86, 0.068], [0.9, 0.062]], thin: 0.6, tail: 0.16, fin: 0.07 },
  slim: { h: [[0, 0.015], [0.1, 0.06], [0.3, 0.085], [0.55, 0.08], [0.75, 0.055], [0.86, 0.03], [0.9, 0.028]], thin: 0.7, tail: 0.09, fin: 0.03 },
};
function shape(kind) {
  const B = BUILD[kind],
    p = [],
    n = [],
    c = [],
    ix = [],
    S = 10,
    R = B.h.length;
  B.h.forEach(([s, h]) => {
    for (let k = 0; k < S; k++) {
      const a = (k / S) * TAU,
        w = h * B.thin;
      p.push(Math.sin(a) * w, Math.cos(a) * h, 0.45 - s);
      n.push(Math.sin(a) / w, Math.cos(a) / h, 0);
      c.push(Math.cos(a), s, 0);
    }
  });
  for (let r = 0; r < R - 1; r++)
    for (let k = 0; k < S; k++) {
      const a = r * S + k,
        b = r * S + ((k + 1) % S);
      ix.push(a, a + S, b, b, a + S, b + S);
    }
  // a fin is a flat fan of points in the middle of the body: [along, up]
  const fin = pts => {
    const b = p.length / 3;
    for (const [s, y] of pts) {
      p.push(0, y, 0.45 - s);
      n.push(1, 0.2, 0);
      c.push(0, s, 1);
    }
    for (let k = 1; k < pts.length - 1; k++) ix.push(b, b + k, b + k + 1);
  };
  const at = s => {
    for (let i = 1; i < R; i++) if (s <= B.h[i][0]) return lerp(B.h[i - 1][1], B.h[i][1], (s - B.h[i - 1][0]) / (B.h[i][0] - B.h[i - 1][0]));
    return B.h[R - 1][1];
  };
  fin([[0.86, 0], [0.9, 0.04], [1.02, B.tail], [0.97, 0], [1.02, -B.tail], [0.9, -0.04]]); // tail
  fin([[0.24, at(0.24) * 0.9], [0.34, at(0.34) + B.fin], [0.6, at(0.6) + B.fin * 0.9], [0.78, at(0.78) * 0.9]]); // back
  fin([[0.56, -at(0.56) * 0.9], [0.62, -at(0.62) - B.fin * 0.8], [0.74, -at(0.74) - B.fin * 0.5], [0.8, -at(0.8) * 0.9]]); // behind the belly
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
  g.setAttribute('aC', new THREE.Float32BufferAttribute(c, 3));
  g.setIndex(ix);
  return g;
}
const VERT = `attribute vec3 aC, aV; attribute vec4 aP; varying vec3 vP, vN, vC; void main(){ float L = length(aV); vec3 f = aV/L, r = normalize(cross(vec3(0., 1., 0.), f)), u = cross(f, r); vec3 p = position*L; float s = aC.y; p.x += L*(.008 + .07*s*s)*sin(aP.w - s*5.); vP = aP.xyz + r*p.x + u*p.y + f*p.z; vec3 n = normalize(normal); vN = r*n.x + u*n.y + f*n.z; vC = aC; gl_Position = projectionMatrix*viewMatrix*vec4(vP, 1.); }`,
  FRAG = `varying vec3 vP, vN, vC; uniform vec3 uCa, uCb, uCf; uniform float uPat, uCn; void main(){ vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n; float d = vC.x, s = vC.y; vec3 a = uCa;
    if (uPat < .5) a = mix(uCa, uCb, smoothstep(.1, -.7, d));
    else if (uPat < 1.5) a = mix(uCa, uCb, smoothstep(.3, .36, s)*smoothstep(.62, .56, s));
    else if (uPat < 2.5) a = mix(uCa, uCb, smoothstep(.5, .7, abs(fract(d*uCn*.5 + .25) - .5)*2.));
    else if (uPat < 3.5) { vec2 g = vec2(s*uCn*2.4, d*uCn*.9); vec2 q = fract(g) - .5; float h = fract(sin(dot(floor(g), vec2(12.9898, 78.233)))*43758.5453); a = mix(uCa, uCb, smoothstep(.26, .16, length(q + (h - .5)*.4))*step(.2, h)); }
    else { a = mix(uCa, uCb, smoothstep(.5, .66, s + d*.12)); a = mix(a, vec3(.03), smoothstep(.035, .02, abs(s - .1))); }
    if (vC.z > .5) a = uCf;
    a = mix(a, vec3(.01), smoothstep(.03, .018, length(vec2(s - .085, (d - .3)*.06)))*(1. - vC.z));
    vec3 c = a*light(n, vP, .5)*.64;
    gl_FragColor = vec4(film(haze(c, vP)) + dither(gl_FragCoord.xy), 1.); }`;
const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z),
  A = v3(),
  B3 = v3();

export class Reef {
  constructor(scene) {
    this.scene = scene;
    this.kinds = {};
    this.fish = [];
    this.tape = null;
    this.line = null;
    this.marks = [];
  }
  kind(id) {
    if (this.kinds[id]) return this.kinds[id];
    const k = FISH[id],
      N = 110,
      g = shape(k.shape),
      ap = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4),
      av = new THREE.InstancedBufferAttribute(new Float32Array(N * 3).fill(1), 3);
    g.setAttribute('aP', ap);
    g.setAttribute('aV', av);
    g.instanceCount = 0;
    const mesh = new THREE.Mesh(g, material({ side: THREE.DoubleSide, vertex: VERT, fragment: FRAG, uniforms: { uCa: { value: v3(...k.A) }, uCb: { value: v3(...k.B) }, uCf: { value: v3(...k.F) }, uPat: { value: k.pat }, uCn: { value: k.n } } }));
    mesh.frustumCulled = false;
    this.scene.add(mesh);
    return (this.kinds[id] = { g, ap, av, mesh, n: 0, N });
  }
  clear() {
    for (const k of Object.values(this.kinds)) {
      k.g.instanceCount = k.n = 0;
      k.mesh.visible = false;
    }
    this.fish = [];
    this.tape = null;
    for (const m of this.marks) {
      m.removeFromParent();
      m.geometry.dispose();
    }
    this.marks = [];
  }
  // Lay the tape from a point, along the slope so that it stays at one depth.
  lay(x, z) {
    const pts = [[x, z]];
    let dir = null;
    for (let i = 0; i < TAPE / 2.5; i++) {
      const [px, pz] = pts[pts.length - 1],
        gx = ground(px + 6, pz) - ground(px - 6, pz),
        gz = ground(px, pz + 6) - ground(px, pz - 6),
        m = Math.hypot(gx, gz) || 1;
      let dx = -gz / m,
        dz = gx / m;
      if (m < 0.05) [dx, dz] = dir || [1, 0];
      if (dir) {
        // a tape is pulled tight, so it bends only gently as the reef curves
        if (dx * dir[0] + dz * dir[1] < 0) [dx, dz] = [-dx, -dz];
        const a = Math.atan2(dir[0], dir[1]),
          t = clamp(Math.atan2(Math.sin(Math.atan2(dx, dz) - a), Math.cos(Math.atan2(dx, dz) - a)), -0.07, 0.07);
        dx = Math.sin(a + t);
        dz = Math.cos(a + t);
      }
      dir = [dx, dz];
      pts.push([px + dx * 2.5, pz + dz * 2.5]);
    }
    this.tape = pts;
    // the tape itself, lying on the bottom, with a mark at every metre and a weighted pole at each end
    const p = [],
      c = [],
      ix = [];
    // It hangs taut a hand above the reef, as a real tape does between coral heads. Two thin strips,
    // one flat and one on edge, so that it can be seen from above and from the side.
    pts.forEach(([px, pz], i) => {
      const [qx, qz] = pts[Math.min(i + 1, pts.length - 1)],
        [ox, oz] = pts[Math.max(i - 1, 0)],
        m = Math.hypot(qx - ox, qz - oz) || 1,
        sx = (-(qz - oz) / m) * 0.035,
        sz = ((qx - ox) / m) * 0.035,
        y = Math.max(ground(px, pz), ground(px + sx * 20, pz + sz * 20), ground(px - sx * 20, pz - sz * 20)) + 0.28,
        col = i % 2 ? [0.6, 0.52, 0.06] : [0.52, 0.52, 0.48];
      p.push(px + sx, y, pz + sz, px - sx, y, pz - sz, px, y + 0.035, pz, px, y - 0.035, pz);
      for (let k = 0; k < 4; k++) c.push(...col);
      if (i) for (const o of [0, 2]) ix.push(i * 4 - 4 + o, i * 4 - 3 + o, i * 4 + o, i * 4 + o, i * 4 - 3 + o, i * 4 + 1 + o);
    });
    const pole = (px, pz, col) => {
      const b = p.length / 3,
        y = ground(px, pz);
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * TAU;
        for (const [h, r] of [[0, 0.09], [0.14, 0.09], [0.14, 0.014], [1.1, 0.014]]) {
          p.push(px + Math.cos(a) * r, y + h, pz + Math.sin(a) * r);
          c.push(...(h > 0.5 ? col : [0.35, 0.36, 0.36]));
        }
      }
      for (let k = 0; k < 6; k++)
        for (let j = 0; j < 3; j++) {
          const a = b + k * 4 + j,
            d = b + ((k + 1) % 6) * 4 + j;
          ix.push(a, d, a + 1, a + 1, d, d + 1);
        }
    };
    pole(...pts[0], [0.95, 0.4, 0.1]);
    pole(...pts[pts.length - 1], [0.95, 0.9, 0.2]);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.setAttribute('aCol', new THREE.Float32BufferAttribute(c, 3));
    g.setIndex(ix);
    const mesh = new THREE.Mesh(g, material({ side: THREE.DoubleSide, vertex: `attribute vec3 aCol; varying vec3 vP, vK; void main(){ vP = position; vK = aCol; gl_Position = projectionMatrix*viewMatrix*vec4(position, 1.); }`, fragment: `varying vec3 vP, vK; void main(){ vec3 c = vK*light(vec3(0., 1., 0.), vP, .5); gl_FragColor = vec4(film(haze(c, vP)) + dither(gl_FragCoord.xy), 1.); }` }));
    mesh.frustumCulled = false;
    this.scene.add(mesh);
    this.marks.push(mesh);
    return pts;
  }
  // where a point is against the tape: metres along it, metres to the side, and height off the bottom
  along(x, y, z) {
    const t = this.tape;
    let best = [0, 1e9];
    for (let i = 0; i < t.length - 1; i++) {
      const [ax, az] = t[i],
        [bx, bz] = t[i + 1],
        dx = bx - ax,
        dz = bz - az,
        u = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)),
        d = Math.hypot(x - ax - dx * u, z - az - dz * u);
      if (d < best[1]) best = [(i + u) * 2.5, d];
    }
    return [best[0], best[1], y - ground(x, z)];
  }
  inside(x, y, z) {
    if (!this.tape) return false;
    const [s, d, h] = this.along(x, y, z);
    return s > 0.01 && s < TAPE - 0.01 && d <= HALF && h <= HIGH;
  }
  // Put this place's fish in the water: along the tape if there is one, around a point if not.
  fill(sea, zone, seed, x, z) {
    const r = rng(seed),
      fished = zone === 'fished' ? 1 : 0,
      t = this.tape,
      place = () => {
        if (!t) {
          const a = r() * TAU,
            d = 4 + r() * 26;
          return [x + Math.cos(a) * d, z + Math.sin(a) * d];
        }
        const s = lerp(-0.12, 1.12, r()) * (t.length - 1),
          i = clamp(Math.floor(s), 0, t.length - 2),
          [ax, az] = t[i],
          [bx, bz] = t[i + 1],
          u = s - i,
          m = Math.hypot(bx - ax, bz - az),
          side = (r() - 0.5) * 17;
        return [lerp(ax, bx, u) - ((bz - az) / m) * side, lerp(az, bz, u) + ((bx - ax) / m) * side];
      },
      area = t ? (TAPE * 1.24 * 17) / (TAPE * HALF * 2) : 10; // how many belts' worth of reef is stocked
    for (const [id, k] of Object.entries(FISH)) {
      if (k.sea !== sea) continue;
      const K = this.kind(id),
        mean = k.near[fished] * area;
      let left = Math.floor(mean) + (r() < mean % 1 ? 1 : 0);
      // a count is never the same twice: some days there are more fish about than others
      left = Math.round(left * (0.75 + r() * 0.5));
      if (k.rare && r() > mean) left = 0;
      while (left > 0 && K.n < K.N) {
        const [hx, hz] = place(),
          n = Math.min(left, k.group[0] + Math.floor(r() * (k.group[1] - k.group[0] + 1)), K.N - K.n),
          floor = ground(hx, hz);
        if (floor > -3) {
          left -= n;
          continue;
        }
        const hy = Math.min(floor + lerp(k.high[0], k.high[1], r()), -1.5),
          big = (fished && k.take ? 0.72 : 1) * (0.8 + r() * 0.35);
        for (let i = 0; i < n; i++) {
          const f = { id, k, i: K.n++, hx: hx + (r() - 0.5) * n * 0.25, hy: hy + (r() - 0.5) * 0.5, hz: hz + (r() - 0.5) * n * 0.25, len: k.len * big * (0.9 + r() * 0.2), a: r() * TAU, w: (0.25 + r() * 0.35) * (r() < 0.5 ? -1 : 1), r: 0.5 + r() * 1.4 + k.len * 2, ph: r() * 9, shy: k.shy[fished] * (0.8 + r() * 0.4), fear: 0, counted: false, gone: false };
          f.x = f.hx;
          f.y = f.hy;
          f.z = f.hz;
          f.dx = Math.cos(f.a);
          f.dz = Math.sin(f.a);
          f.dy = 0;
          f.belt = this.inside(f.hx, f.hy, f.hz);
          this.fish.push(f);
        }
        left -= n;
      }
      K.g.instanceCount = K.n;
      K.mesh.visible = K.n > 0;
    }
  }
  update(me, dt) {
    for (const f of this.fish) {
      const k = f.k,
        far = Math.hypot(me.pos.x - f.x, me.pos.y - f.y, me.pos.z - f.z);
      // How close a fish lets you come is its flight distance. It is longer where fish are hunted,
      // and a diver who rushes sets them off from further away.
      if (far < f.shy * (1 + me.speed * 1.6)) {
        f.fear = 2.5;
        if (f.shy > 2.2 && !f.gone && far < f.shy) {
          // a wary fish does not come back while you are near: it is lost to the count
          f.gone = true;
          f.hx += ((f.x - me.pos.x) / far) * 9;
          f.hz += ((f.z - me.pos.z) / far) * 9;
        }
      }
      f.fear = Math.max(f.fear - dt, 0);
      f.a += f.w * dt;
      let tx = f.hx + Math.cos(f.a) * f.r - f.x,
        ty = f.hy + Math.sin(f.a * 0.7) * 0.35 - f.y,
        tz = f.hz + Math.sin(f.a) * f.r - f.z,
        v = k.len * 1.1 + 0.1;
      if (f.fear > 0 && far < f.shy * 3) {
        tx = f.x - me.pos.x;
        ty = (f.y - me.pos.y) * 0.3 - 0.2;
        tz = f.z - me.pos.z;
        v = k.len * 3 + 1.2;
      }
      const m = Math.hypot(tx, ty, tz) || 1,
        e = 1 - Math.exp(-dt * (f.fear > 0 ? 5 : 1.6));
      v *= Math.min(m / 0.6, 1);
      f.dx += (tx / m - f.dx) * e;
      f.dy += ((ty / m) * 0.6 - f.dy) * e;
      f.dz += (tz / m - f.dz) * e;
      const q = Math.hypot(f.dx, f.dy, f.dz) || 1;
      f.x += (f.dx / q) * v * dt;
      f.y += (f.dy / q) * v * dt;
      f.z += (f.dz / q) * v * dt;
      f.y = clamp(f.y, ground(f.x, f.z) + k.len * 0.5 + 0.15, -1);
      f.ph += dt * (3 + v * 7);
      const K = this.kinds[f.id];
      K.ap.array.set([f.x, f.y, f.z, f.ph], f.i * 4);
      K.av.array.set([(f.dx / q) * f.len, (f.dy / q) * f.len, (f.dz / q) * f.len], f.i * 3);
    }
    for (const K of Object.values(this.kinds))
      if (K.n) {
        K.ap.needsUpdate = true;
        K.av.needsUpdate = true;
      }
  }
  // the fish you are looking at, if there is one close enough to make out
  aim(from, dir, reach = 9) {
    let best = null,
      off = 0.07;
    for (const f of this.fish) {
      A.set(f.x - from.x, f.y - from.y, f.z - from.z);
      const d = A.length();
      if (d > reach || d < 0.2) continue;
      const a = Math.acos(clamp(A.dot(dir) / d, -1, 1)) - Math.atan(f.len * 0.5 / d);
      if (a < off) {
        off = a;
        best = f;
      }
    }
    if (best) best.far = B3.set(best.x - from.x, best.y - from.y, best.z - from.z).length();
    return best;
  }
  // Tally a fish and the others of its kind swimming with it. Sizes are judged by eye, so they are
  // a little off, and more so from further away. Returns how many were added.
  tally(f, sheet) {
    let n = 0;
    for (const o of this.fish) {
      if (o.id !== f.id || o.counted || Math.hypot(o.x - f.x, o.y - f.y, o.z - f.z) > 1.3) continue;
      o.counted = true;
      const ok = this.inside(o.x, o.y, o.z),
        cm = Math.max(5, Math.round((o.len * 100 * (1 + (Math.random() - 0.5) * 0.06 * (f.far || 3))) / 5) * 5),
        row = (sheet[o.id] ||= { n: 0, g: 0, out: 0, sizes: [] });
      if (!ok) {
        row.out++;
        continue;
      }
      row.n++;
      row.sizes.push(cm);
      row.g += o.k.a * cm ** o.k.b;
      n++;
    }
    return n;
  }
  // how many of each kind really were in the belt when the count began
  truth() {
    const t = {};
    for (const f of this.fish) if (f.belt) t[f.id] = (t[f.id] || 0) + 1;
    return t;
  }
}
