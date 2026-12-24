// The sea floor on screen: square tiles worked out as you approach, fine ones close by and coarse ones further off.
import * as THREE from '../vendor/three.module.min.js';
import { material, U } from './water.js';
import { ground, theSea } from './world.js';

const N = 32,
  LEVELS = [
    { size: 32, reach: 2 }, // metres along one side, and how many tiles each way
    { size: 128, reach: 2 },
    { size: 640, reach: 2 },
  ];
const v3 = () => new THREE.Vector3();
const index = (() => {
  const a = [],
    W = N + 1;
  for (let j = 0; j < N; j++)
    for (let i = 0; i < N; i++) {
      const p = j * W + i;
      a.push(p, p + W, p + 1, p + 1, p + W, p + W + 1);
    }
  // a skirt round the edge hides the joins between tiles
  const ring = [];
  for (let i = 0; i < N; i++) ring.push(i);
  for (let j = 0; j < N; j++) ring.push(j * W + N);
  for (let i = N; i > 0; i--) ring.push(N * W + i);
  for (let j = N; j > 0; j--) ring.push(j * W);
  const b = W * W;
  ring.forEach((p, k) => {
    const q = ring[(k + 1) % ring.length],
      s = b + k,
      t = b + ((k + 1) % ring.length);
    a.push(p, q, s, q, t, s);
  });
  return { a: new Uint16Array(a), ring };
})();

export class Terrain {
  constructor(scene) {
    this.group = new THREE.Group();
    scene.add(this.group);
    this.tiles = LEVELS.map(() => new Map());
    this.fine = [{ value: new THREE.Vector3() }, { value: new THREE.Vector3() }, { value: new THREE.Vector3() }];
    this.look = { uSand: { value: v3() }, uRock: { value: v3() }, uGrow: { value: v3() }, uMud: { value: v3() }, uRocky: { value: v3() }, uShadow: { value: new THREE.Vector4() }, uOld: { value: 0 } };
    this.mats = LEVELS.map((_, l) =>
      material({
        side: THREE.DoubleSide,
        uniforms: { ...this.look, uFine: l ? this.fine[l - 1] : { value: new THREE.Vector3(0, 0, -1) }, uFar: { value: l } },
        vertex: `uniform vec3 uFine; varying vec3 vP, vN; void main(){ vec3 p = position; vec2 e = abs(p.xz - uFine.xy); if (max(e.x, e.y) < uFine.z) p.y -= ${l === 2 ? '60.' : '6.'}; vP = p; vN = normal; gl_Position = projectionMatrix*viewMatrix*vec4(p, 1.); }`,
        fragment: `varying vec3 vP, vN; uniform vec3 uSand, uRock, uGrow, uMud, uRocky; uniform vec4 uShadow; uniform float uFar, uOld;
        vec4 tri(vec3 p, vec3 w, float s){ return texture2D(uGrain, p.xz*s)*w.y + texture2D(uGrain, p.xy*s)*w.z + texture2D(uGrain, p.zy*s)*w.x; }
        void main(){ vec3 n = normalize(vN); float L = length(vP - uCam), dep = -vP.y, slope = 1. - n.y; vec2 q = vP.xz; vec3 w = pow(abs(n), vec3(4.)); w /= w.x + w.y + w.z;
          float near = smoothstep(46., 4., L); vec4 A = texture2D(uGrain, q*.0131), B = texture2D(uGrain, q*.057); vec4 R1 = tri(vP, w, .11), R2 = tri(vP, w, .47);
          float reef = smoothstep(uRocky.z*200., uRocky.z*60., dep)*smoothstep(1.2, 4., dep); float rock = smoothstep(uRocky.x, uRocky.y, slope + (B.r - .5)*.34 + (A.r - .5)*.42*reef + reef*.05);
          // sand and mud: ripples made by the swell, finer with depth, then smooth ooze
          float rip = 0.; vec2 rg = vec2(0.); float calm = smoothstep(90., 24., dep)*(1. - rock)*smoothstep(26., 5., L); if (calm > .01 && dep > .2) { vec2 dir = normalize(vec2(.83, .56)); float k = mix(17., 9., smoothstep(0., 14., dep)), f = dot(q, dir)*k + A.r*7. + B.r*3.5; rip = sin(f); rg = dir*cos(f)*.34*calm; }
          vec3 soft = mix(uSand, uMud, smoothstep(70., 420., dep + (A.r - .5)*160.)); soft *= .80 + .34*B.r; soft *= 1. + near*(texture2D(uGrain, q*1.9).g - .5)*.36; soft *= 1. + calm*rip*.10; float fine = smoothstep(13., 1.5, L); if (fine > 0.) { vec4 S = texture2D(uGrain, q*6.3), S2 = texture2D(uGrain, q*17.); soft *= 1. + fine*((S.g - .5)*.42 + (S2.g - .5)*.40); soft = mix(soft, vec3(.62, .58, .50), fine*smoothstep(.70, .78, S.a)*.55); soft = mix(soft, uRock*.8, fine*smoothstep(.30, .22, S2.a)*.45); } float peb = smoothstep(.80, .88, texture2D(uGrain, q*.83).g*.6 + B.a*.4)*near; soft = mix(soft, uRock*1.6, peb*.35);
          float cr = R2.b, lump = R1.r*.62 + R2.r*.38; float fr = smoothstep(16., 2., L); if (fr > 0.) lump += fr*(tri(vP, w, 2.7).r - .5)*.55; vec3 hard = uRock*(.55 + 1.05*lump)*(.86 + .14*smoothstep(0., .4, cr));
          float g1 = smoothstep(.44, .62, R1.a*.6 + B.a*.4), g2 = smoothstep(.55, .72, R2.a), light_ = exp(-max(dep, 0.)*.016); hard = mix(hard, uGrow*(.7 + .8*R2.r), g1*.72*light_); hard = mix(hard, mix(vec3(.34, .29, .10), vec3(.42, .22, .30), step(.5, B.a)), g2*.42*light_*(1. - uOld)); hard = mix(hard, uMud*.8, smoothstep(.25, .75, n.y)*smoothstep(120., 500., dep)*.75);
          vec3 a = mix(soft, hard, rock); if (dep < .5) a = mix(a, uSand*mix(1., .62, smoothstep(.35, -.25, vP.y)), smoothstep(-.6, -.1, vP.y)*(1. - rock));
          vec3 bump = vec3(rg.x, 0., rg.y)*-1.; if (L < 70.) { float e = .035; vec4 X = tri(vP + vec3(e*9., 0., 0.), w, .11), Z = tri(vP + vec3(0., 0., e*9.), w, .11), X2 = tri(vP + vec3(e*2., 0., 0.), w, .47), Z2 = tri(vP + vec3(0., 0., e*2.), w, .47); float k = rock*smoothstep(70., 20., L); bump += k*vec3(lump - (X.r*.62 + X2.r*.38), 0., lump - (Z.r*.62 + Z2.r*.38))*7.; }
          n = normalize(n + bump); vec3 l = light(n, vP, .15); vec2 s = q - uShadow.xy; float sh = uShadow.w*smoothstep(1., .2, length(s)/max(uShadow.z, .1)); l *= 1. - .55*sh*step(.01, uShadow.w); l *= mix(1., .55 + .45*smoothstep(.15, .5, lump), rock*.8);
          gl_FragColor = vec4(film(haze(a*l, vP)) + dither(gl_FragCoord.xy), 1.); }`,
      }),
    );
    this.queue = [];
    this.changed = 0;
  }
  // start again in another sea
  use() {
    for (const m of this.tiles) {
      for (const t of m.values()) {
        t.geometry.dispose();
        this.group.remove(t);
      }
      m.clear();
    }
    const s = theSea();
    this.look.uSand.value.set(...s.sand);
    this.look.uRock.value.set(...s.rock);
    this.look.uGrow.value.set(...s.grow);
    this.look.uMud.value.set(...s.mud);
    this.look.uRocky.value.set(...s.rocky);
    this.look.uOld.value = s.old ? 1 : 0;
    this.changed++;
  }
  build(l, i, j) {
    const { size } = LEVELS[l],
      c = size / N,
      W = N + 1,
      h = new Float32Array((N + 3) * (N + 3)),
      x0 = i * size,
      z0 = j * size;
    for (let b = -1; b <= N + 1; b++) for (let a = -1; a <= N + 1; a++) h[(b + 1) * (N + 3) + a + 1] = ground(x0 + a * c, z0 + b * c);
    const K = W * W + index.ring.length,
      p = new Float32Array(K * 3),
      n = new Float32Array(K * 3);
    let lo = 1e9,
      hi = -1e9;
    for (let b = 0; b < W; b++)
      for (let a = 0; a < W; a++) {
        const k = (b * W + a) * 3,
          q = (b + 1) * (N + 3) + a + 1,
          y = h[q],
          dx = (h[q + 1] - h[q - 1]) / (2 * c),
          dz = (h[q + N + 3] - h[q - N - 3]) / (2 * c),
          m = 1 / Math.hypot(dx, 1, dz);
        p[k] = x0 + a * c;
        p[k + 1] = y;
        p[k + 2] = z0 + b * c;
        n[k] = -dx * m;
        n[k + 1] = m;
        n[k + 2] = -dz * m;
        if (y < lo) lo = y;
        if (y > hi) hi = y;
      }
    index.ring.forEach((q, r) => {
      const k = (W * W + r) * 3;
      p[k] = p[q * 3];
      p[k + 1] = p[q * 3 + 1] - c * 2.5;
      p[k + 2] = p[q * 3 + 2];
      n.set([n[q * 3], n[q * 3 + 1], n[q * 3 + 2]], k);
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(n, 3));
    g.setIndex(new THREE.BufferAttribute(index.a, 1));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(x0 + size / 2, (lo + hi) / 2, z0 + size / 2), Math.hypot(size * 0.71, (hi - lo) / 2 + 8));
    const m = new THREE.Mesh(g, this.mats[l]);
    m.matrixAutoUpdate = false;
    m.userData = { i, j, lo, hi, x: x0, z: z0 };
    return m;
  }
  // make the tiles that are needed, at most `most` a frame
  update(at, most = 2) {
    let left = most;
    const dry = at.y > -12;
    for (let l = 0; l < LEVELS.length; l++) {
      const { size, reach } = LEVELS[l],
        ci = Math.floor(at.x / size),
        cj = Math.floor(at.z / size),
        far = l === 2 && !dry,
        T = this.tiles[l],
        want = [];
      const above = at.y - ground(at.x, at.z),
        skip = far || (l === 0 && above > 130) || (l === 1 && above > 420);
      if (!skip) for (let b = -reach; b <= reach; b++) for (let a = -reach; a <= reach; a++) want.push([ci + a, cj + b, Math.hypot(a, b)]);
      want.sort((a, b) => a[2] - b[2]);
      const keep = new Set();
      let all = !skip;
      for (const [i, j] of want) {
        const k = i + ',' + j;
        keep.add(k);
        if (T.has(k)) continue;
        if (left <= 0) {
          all = false;
          continue;
        }
        left--;
        const m = this.build(l, i, j);
        T.set(k, m);
        this.group.add(m);
        if (l === 0) this.changed++;
      }
      for (const [k, m] of T)
        if (!keep.has(k) && (skip || Math.max(Math.abs(m.userData.i - ci), Math.abs(m.userData.j - cj)) > reach + 1)) {
          m.geometry.dispose();
          this.group.remove(m);
          T.delete(k);
          if (l === 0) this.changed++;
        }
      const f = this.fine[l].value;
      if (all) f.set((ci + 0.5) * size, (cj + 0.5) * size, size * (reach + 0.5) - (l === 0 ? 4.5 : 21));
      else if (!f.z || Math.max(Math.abs(f.x - at.x), Math.abs(f.y - at.z)) > size * reach) f.z = 0;
    }
    return most - left;
  }
  near() {
    return this.tiles[0];
  }
}
export { U };
