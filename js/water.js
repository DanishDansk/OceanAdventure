// Seawater, as physics rather than as a colour. Light fades with depth at a different rate for red, green
// and blue. What you see through water is what is left of an object's own light plus what the water
// scatters into your view on the way. Waves run at the speed their length allows. The nets of light on
// the seabed are sunlight bent through those waves by Snell's law.
import * as THREE from '../vendor/three.module.min.js';
import { TAU, clamp, lerp, rng, smooth } from './util.js';

THREE.ColorManagement.enabled = false; // the shaders do their own light and film response
const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

// Kd: how fast daylight fades going down, per metre, for red, green and blue.
// C: how fast an object fades out of view, per metre. B: the colour water scatters back.
export const WATERS = {
  // clear tropical ocean on a very clear day, about 70 m visibility
  coral: { Kd: [0.3, 0.058, 0.025], C: [0.32, 0.055, 0.032], B: [0.004, 0.038, 0.09], sun: [0.34, 0.86, 0.36], sunCol: [1, 0.965, 0.89], sky: [0.2, 0.44, 0.78], low: [0.62, 0.76, 0.86], waves: 0.85, top: 28.5, deep: 2.2, mix: 110 },
  // cool, plankton-rich coast on a clear day
  kelp: { Kd: [0.31, 0.066, 0.058], C: [0.33, 0.06, 0.058], B: [0.008, 0.043, 0.058], sun: [0.5, 0.68, 0.3], sunCol: [1, 0.95, 0.86], sky: [0.26, 0.45, 0.7], low: [0.66, 0.75, 0.8], waves: 1.25, top: 14.5, deep: 2.0, mix: 45 },
  // under and around Arctic sea ice, low sun
  ice: { Kd: [0.32, 0.066, 0.042], C: [0.33, 0.058, 0.042], B: [0.004, 0.042, 0.07], sun: [0.62, 0.4, 0.45], sunCol: [1, 0.93, 0.83], sky: [0.34, 0.52, 0.74], low: [0.76, 0.81, 0.84], waves: 0.16, top: -1.5, deep: 0.4, mix: 60 },
  // warm, productive Miocene coast
  miocene: { Kd: [0.31, 0.066, 0.048], C: [0.33, 0.056, 0.044], B: [0.005, 0.042, 0.062], sun: [0.42, 0.78, 0.3], sunCol: [1, 0.94, 0.82], sky: [0.27, 0.47, 0.72], low: [0.74, 0.77, 0.76], waves: 1.0, top: 21, deep: 3.5, mix: 60 },
  // shallow Eocene Tethys Sea
  eocene: { Kd: [0.31, 0.064, 0.044], C: [0.33, 0.058, 0.045], B: [0.006, 0.062, 0.086], sun: [0.3, 0.88, 0.3], sunCol: [1, 0.95, 0.83], sky: [0.27, 0.5, 0.74], low: [0.8, 0.8, 0.74], waves: 0.6, top: 29, deep: 11, mix: 70 },
  // Permian shelf sea
  permian: { Kd: [0.33, 0.078, 0.075], C: [0.34, 0.066, 0.062], B: [0.007, 0.047, 0.055], sun: [0.45, 0.72, 0.32], sunCol: [1, 0.92, 0.78], sky: [0.34, 0.5, 0.66], low: [0.8, 0.77, 0.68], waves: 0.9, top: 19, deep: 7, mix: 50 },
};

export const TILE = 14; // metres of sea the ripple picture covers before it repeats
export const U = {
  uTime: { value: 0 },
  uCam: { value: v3() },
  uFwd: { value: v3(0, 0, -1) },
  uNear: { value: 0.2 },
  uWave: { value: v3() }, // height and slope of the water at the camera
  uSwell: { value: 1 },
  uSun: { value: v3(0.3, 0.9, 0.3) },
  uSunW: { value: v3(0.2, 0.95, 0.2) }, // the sun's direction once bent into the water
  uSunCol: { value: v3(1, 1, 1) }, // daylight at the surface, already scaled for how far the eye has opened
  uSky: { value: v3() },
  uLow: { value: v3() },
  uKd: { value: v3() },
  uC: { value: v3() },
  uB: { value: v3() },
  uExp: { value: 1 },
  uLampUp: { value: 1 }, // a stronger lamp for a bigger animal
  uClearer: { value: 1 }, // below 1 the camera sees further than real water allows, so the giants fit in view
  uDeep: { value: 0 },
  uBal: { value: v3(1, 1, 1) }, // white balance
  uDirect: { value: 1 }, // how much of the light still comes as a beam: clouds and ice take it away
  uLamp: { value: new THREE.Vector4(0, 0, 0, 0) },
  uPing: { value: new THREE.Vector4(0, 0, 0, 0) }, // a click spreading out from a dolphin or whale
  uPingR: { value: 0 },
  uBounce: { value: v3() }, // light coming back up off a pale seabed
  uCaus: { value: null },
  uGrain: { value: null },
  uIce: { value: 0 },
  uDisc: { value: 1 }, // how bright the sun or the moon is in the sky
  uNight: { value: 0 }, // 0 by day, 1 in the middle of the night
  uPix: { value: 800 },
};

// ---- waves ----
const G = 9.81,
  wind = 0.6;
export const WAVES = [
  [62, 0.2, 0.1],
  [43, 0.19, -0.22],
  [31, 0.15, 0.34],
  [22, 0.11, -0.48],
  [15, 0.075, 0.15],
  [10.5, 0.05, 0.62],
  [7.2, 0.034, -0.75],
  [5, 0.022, 0.42],
].map(([len, amp, dir], i) => {
  const k = TAU / len; // deep-water waves: speed is fixed by length
  return [Math.cos(wind + dir) * k, Math.sin(wind + dir) * k, Math.sqrt(G * k), amp, i * 2.4];
});
export function waveAt(x, z, out) {
  const t = U.uTime.value,
    s = U.uSwell.value;
  let h = 0,
    a = 0,
    b = 0,
    v = 0;
  for (const [kx, kz, w, amp, ph] of WAVES) {
    const f = x * kx + z * kz - t * w + ph,
      c = amp * Math.cos(f);
    h += amp * Math.sin(f);
    a += kx * c;
    b += kz * c;
    v -= w * c;
  }
  if (out) {
    out.x = h * s;
    out.y = a * s;
    out.z = b * s;
    out.w = v * s;
  }
  return h * s;
}

const f = x => x.toFixed(5);
export const COMMON = /* glsl */ `
uniform float uClearer, uDeep, uTime, uNear, uSwell, uExp, uDirect, uIce, uDisc;
uniform vec3 uBal, uCam, uFwd, uWave, uSun, uSunW, uSunCol, uSky, uLow, uKd, uC, uB, uBounce;
uniform vec4 uLamp, uPing; uniform float uPingR;
uniform sampler2D uCaus, uGrain;

vec3 waves(vec2 p){ vec3 s = vec3(0.); float f, c;
  ${WAVES.map(([a, b, w, h, ph]) => `f = p.x*(${f(a)}) + p.y*(${f(b)}) - uTime*${f(w)} + ${f(ph)}; c = cos(f)*${f(h)}; s += vec3(sin(f)*${f(h)}, c*(${f(a)}), c*(${f(b)}));`).join('\n  ')}
  return s*uSwell; }
// film response: how a camera turns light into a picture
// Bright things lose their colour the way they do on a camera sensor, so a white patch under water reads as
// pale blue-white and not as glowing turquoise.
vec3 film(vec3 c){ c *= uBal*2.15; c.g += c.b*uDeep*.2; c.r += c.b*uDeep*.05; float lum = dot(c, vec3(.3, .55, .15)); c = max(mix(vec3(lum), c, 1.06 - .62*smoothstep(.55, 2.4, lum)), 0.); c = (c*(2.51*c + .03))/(c*(2.43*c + .59) + .14); return pow(clamp(c, 0., 1.), vec3(1./2.2)); }
float dither(vec2 p){ return (fract(52.9829189*fract(dot(p, vec2(.06711056, .00583715)))) - .5)/255.; }
// daylight left at height y (0 is the surface)
vec3 day(float y){ return uSunCol*exp(uKd*min(y, 0.)); }
// what a view through Lw metres of water does to colour c; ya is the depth where the view enters it
vec3 through(vec3 c, float ya, vec3 d, float Lw){ Lw *= uClearer;
  vec3 k = max(uC - uKd*d.y, vec3(.003)); vec3 s = uB*day(ya)*uC*(1. - exp(-k*Lw))/k;
  s *= 1. + 1.5*pow(max(dot(d, uSunW), 0.), 6.)*exp(min(ya, 0.)*.035)*uDirect;
  return c*exp(-uC*Lw) + s; }
vec3 air(vec3 d){ float y = max(d.y, 0.); vec3 c = mix(uLow, uSky, 1. - exp(-y*3.6)); float s = max(dot(d, uSun), 0.); return (c + vec3(1., .9, .72)*(pow(s, 8.)*.16 + pow(s, 90.)*.35)*uDirect*uDisc)*uExp; }
// how far above the water this pixel's view starts; below zero is a view from under water
float eyeY(vec3 d){ vec3 s = d*uNear/max(dot(d, uFwd), .25); return uCam.y + s.y - uWave.x - dot(uWave.yz, s.xz); }
vec3 haze(vec3 c, vec3 p){
  vec3 v = p - uCam; float L = length(v); vec3 d = v/L; float a = eyeY(d), b = p.y; vec3 echo = vec3(0.);
  if (uPing.w > 0. && b < 0.) { float r = distance(p, uPing.xyz), w = (uPingR - r); echo = vec3(.25, .8, .95)*uPing.w*(exp(-w*w*.12) + step(0., w)*exp(-w*.035)*.3)*exp(-r*.012); }
  if (a < 0. && b < 0.) return through(c, min(uCam.y, 0.), d, L) + echo;
  if (a < 0.) { float w = b < 0. ? 1. : clamp(a/(a - b), 0., 1.); return through(c, min(uCam.y, 0.), d, L*w); }
  float w = b < 0. ? clamp(b/(b - a), 0., 1.) : 0., La = L*(1. - w); if (w > 0.) c = through(c, 0., d, L*w);
  return mix(c, uLow*uExp, 1. - exp(-pow(La*.00022, 1.2))); }
// ripple light: picture made by the pass below, read where the bent sunbeam through this point met the surface
vec3 ripples(vec3 p){ float dep = max(-p.y, 0.), b = clamp(log2(1. + dep*.22), 0., 5.); vec2 q = (p.xz + uSunW.xz/uSunW.y*dep)/${f(TILE)}; float e = .00022*min(dep, 9.);
  return vec3(textureLod(uCaus, q, b).r, textureLod(uCaus, q + e*.5, b).r, textureLod(uCaus, q + e, b).r)*5.; }
// light on a surface: beam, sky or water glow all round, light off the seabed, and the camera's own lamp down deep
vec3 light(vec3 n, vec3 p, float soft){
  float dep = max(-p.y, 0.), under = step(0., dep); vec3 E = day(p.y); float beam = .62*exp(-dep*.045)*uDirect;
  vec3 s = dep > .02 ? uSunW : uSun; float nl = dot(n, s); vec3 rip = dep > .05 && dep < 60. ? mix(vec3(1.), ripples(p), smoothstep(.05, 1.2, dep)*exp(-dep*.02)*(1. - uIce)) : vec3(1.);
  vec3 c = E*beam*rip*max(mix(nl, nl*.7 + .3, soft), 0.)*1.75;
  float u = n.y*.5 + .5; c += E*(1. - beam*.55)*mix(.13, .98, u*u*(1.5 - .5*u)); c += uBounce*E*max(-n.y, 0.)*.9 + uBounce*E*.12;
  if (uLamp.w > 0.) { vec3 l = uLamp.xyz - p; float r = length(l); l /= r; c += vec3(1., .97, .9)*uLamp.w*(max(dot(n, l), 0.)*.85 + .15)*exp(-uC*r*uClearer*.35)/(1. + r*r*.012); }
  return c; }
`;
export const material = ({ uniforms = {}, vertex, fragment, ...rest }) => new THREE.ShaderMaterial({ uniforms: { ...U, ...uniforms }, vertexShader: COMMON + vertex, fragmentShader: COMMON + fragment, ...rest });

// ---- a grain picture used by sand, rock and skin: four kinds of tileable noise ----
function grainTexture(S = 512) {
  const d = new Uint8Array(S * S * 4),
    r = rng(7),
    lat = {};
  const grid = (n, s) => (lat[n + '_' + s] ??= Float32Array.from({ length: n * n }, r));
  const val = (x, y, n, s) => {
    const g = grid(n, s),
      u = (x / S) * n,
      v = (y / S) * n,
      i = Math.floor(u),
      j = Math.floor(v);
    let a = u - i,
      b = v - j;
    a = a * a * (3 - 2 * a);
    b = b * b * (3 - 2 * b);
    const q = (p, o) => g[(((o % n) + n) % n) * n + (((p % n) + n) % n)];
    return (q(i, j) * (1 - a) + q(i + 1, j) * a) * (1 - b) + (q(i, j + 1) * (1 - a) + q(i + 1, j + 1) * a) * b;
  };
  const cells = 14,
    px = Float32Array.from({ length: cells * cells }, r),
    py = Float32Array.from({ length: cells * cells }, r);
  for (let y = 0, k = 0; y < S; y++)
    for (let x = 0; x < S; x++, k += 4) {
      let a = 0,
        w = 0.5;
      for (const n of [4, 8, 16, 32, 64, 128, 256]) {
        a += w * val(x, y, n, 0);
        w *= 0.55;
      }
      const u = (x / S) * cells,
        v = (y / S) * cells,
        i = Math.floor(u),
        j = Math.floor(v);
      let p = 9,
        q = 9;
      for (let jj = -1; jj < 2; jj++)
        for (let ii = -1; ii < 2; ii++) {
          const c = ((j + jj + cells) % cells) * cells + ((i + ii + cells) % cells),
            e = Math.hypot(i + ii + px[c] - u, j + jj + py[c] - v);
          if (e < p) {
            q = p;
            p = e;
          } else if (e < q) q = e;
        }
      d[k] = clamp((a - 0.18) * 1.15) * 255;
      d[k + 1] = (val(x, y, 256, 1) * 0.5 + val(x, y, 128, 2) * 0.5) * 255;
      d[k + 2] = clamp((q - p) * 1.6) * 255;
      d[k + 3] = clamp(val(x, y, 6, 3) * 0.55 + val(x, y, 12, 4) * 0.3 + val(x, y, 24, 5) * 0.15) * 255;
    }
  const t = new THREE.DataTexture(d, S, S, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

// ---- ripple light: a sheet of light rays bent by short waves, brighter where the sheet folds and bunches ----
class Ripples {
  constructor(renderer, small) {
    const S = small ? 256 : 512,
      n = small ? 90 : 140;
    this.r = renderer;
    this.rt = new THREE.WebGLRenderTarget(S, S, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, depthBuffer: false });
    U.uCaus.value = this.rt.texture;
    const g = new THREE.PlaneGeometry(1.5, 1.5, n, n),
      q = rng(11),
      w = [];
    for (let i = 0; i < 16; i++) {
      const m = 2.4 * Math.pow(1.17, i),
        a = (q() - 0.5) * 2.6 + wind,
        ix = Math.round(Math.cos(a) * m),
        iz = Math.round(Math.sin(a) * m),
        k = (TAU / TILE) * Math.max(Math.hypot(ix, iz), 1);
      w.push([(ix * TAU) / TILE, (iz * TAU) / TILE, Math.sqrt(G * k), (0.052 * Math.pow(0.95, i)) / k, q() * TAU]);
    }
    const mat = new THREE.ShaderMaterial({
      uniforms: { uTime: U.uTime, uSun: U.uSun },
      depthTest: false,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneFactor,
      vertexShader: `uniform float uTime; uniform vec3 uSun; varying vec2 vA, vB;
        void main(){ vec2 p = (position.xy + .5)*${f(TILE)}, g = vec2(0.); float c;
          ${w.map(([a, b, s, h, ph]) => `c = cos(p.x*(${f(a)}) + p.y*(${f(b)}) - uTime*${f(s)} + ${f(ph)})*${f(h)}; g += c*vec2(${f(a)}, ${f(b)});`).join('\n          ')}
          vec3 n = normalize(vec3(-g.x, 1., -g.y)), i = -uSun, r = refract(i, n, 1./1.333), o = refract(i, vec3(0., 1., 0.), 1./1.333); vA = p; vB = p + (r.xz/-r.y - o.xz/-o.y)*4.6;
          gl_Position = vec4(vB/${f(TILE)}*2. - 1., 0., 1.); }`,
      fragmentShader: `varying vec2 vA, vB; void main(){ float a = length(dFdx(vA))*length(dFdy(vA)), b = length(dFdx(vB))*length(dFdy(vB)); gl_FragColor = vec4(vec3(min(a/max(b, 1e-6), 9.)*.2), 1.); }`,
    });
    this.scene = new THREE.Scene();
    const m = new THREE.Mesh(g, mat);
    m.frustumCulled = false;
    this.scene.add(m);
    this.cam = new THREE.Camera();
  }
  draw() {
    const r = this.r,
      was = r.getRenderTarget();
    r.setRenderTarget(this.rt);
    r.setClearColor(0, 1);
    r.clear(true, false, false);
    r.render(this.scene, this.cam);
    r.setRenderTarget(was);
  }
}

// ---- the surface, seen from either side ----
function surface() {
  const rings = 92,
    spokes = 120,
    pos = [0, 0, 0],
    idx = [];
  for (let r = 0; r < rings; r++) {
    const d = 0.35 * Math.pow(1.098, r);
    for (let s = 0; s < spokes; s++) {
      const a = ((s + (r % 2) * 0.5) / spokes) * TAU;
      pos.push(Math.cos(a) * d, 0, Math.sin(a) * d);
    }
  }
  for (let s = 0; s < spokes; s++) idx.push(0, 1 + ((s + 1) % spokes), 1 + s);
  for (let r = 0; r < rings - 1; r++)
    for (let s = 0; s < spokes; s++) {
      const a = 1 + r * spokes + s,
        b = 1 + r * spokes + ((s + 1) % spokes);
      idx.push(a, b, a + spokes, b, b + spokes, a + spokes);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  const m = new THREE.Mesh(
    g,
    material({
      transparent: true,
      side: THREE.DoubleSide,
      vertex: `varying vec3 vP; void main(){ vec3 p = vec3(position.x + uCam.x, 0., position.z + uCam.z); float d = length(position.xz); p.y = waves(p.xz).x*(1. - smoothstep(220., 900., d)); vP = p; gl_Position = projectionMatrix*viewMatrix*vec4(p, 1.); }`,
      fragment: `varying vec3 vP;
      vec2 chop(vec2 q, float L){ vec2 e = vec2(.004, 0.); float a = 0.; vec2 s = vec2(0.); float t = uTime;
        vec2 u = q*.071 + t*vec2(.021, .013), v = q*.163 - t*vec2(.027, -.034), w = q*.41 + t*vec2(-.05, .062); float l = log2(1. + L*.05);
        s += vec2(textureLod(uGrain, u + e.xy, l).r - textureLod(uGrain, u - e.xy, l).r, textureLod(uGrain, u + e.yx, l).r - textureLod(uGrain, u - e.yx, l).r)*1.5;
        s += vec2(textureLod(uGrain, v + e.xy, l).r - textureLod(uGrain, v - e.xy, l).r, textureLod(uGrain, v + e.yx, l).r - textureLod(uGrain, v - e.yx, l).r)*1.1;
        s += vec2(textureLod(uGrain, w + e.xy, l).r - textureLod(uGrain, w - e.xy, l).r, textureLod(uGrain, w + e.yx, l).r - textureLod(uGrain, w - e.yx, l).r)*.7; return s; }
      void main(){
        vec3 v = vP - uCam; float L = length(v); vec3 d = v/L, w = waves(vP.xz); vec2 g = w.yz + chop(vP.xz, L)*min(.35 + uSwell*.5, .9); vec3 n = normalize(vec3(-g.x, 1., -g.y));
        n = normalize(mix(vec3(0., 1., 0.), n, 1./(1. + L*.004)));
        if (eyeY(d) >= 0.) {                                                                       // from the air: a mirror for the sky, clearer the steeper you look
          float c = max(dot(-d, n), 0.), F = .02 + .98*pow(1. - c, 5.); vec3 r = reflect(d, n); r.y = abs(r.y); vec3 s = air(r) + vec3(1., .93, .8)*uDirect*uExp*pow(max(dot(r, uSun), 0.), 420.)*22.;
          float crest = smoothstep(.55, 1.25, w.x/max(uSwell, .2)*1.35 + textureLod(uGrain, vP.xz*.09 + uTime*.01, 0.).r*.8 - .15)*smoothstep(.7, 1.1, uSwell), foam = crest*smoothstep(.45, .75, textureLod(uGrain, vP.xz*.35 - uTime*.02, 0.).r);
          vec3 col = s*F + vec3(.7)*uExp*foam*(1. - F); float a = clamp(F + foam*(1. - F), 0., 1.); vec3 glow = uB*vec3(1.1, 1.05, .8)*uExp*smoothstep(-.1, .9, w.x/max(uSwell, .2))*.55*(1. - F)*(1. - foam); col += glow;
          float far = 1. - exp(-pow(L*.00022, 1.2)); vec3 q = film(mix(col/max(a, .001), uLow*uExp, far)); gl_FragColor = vec4(q, max(a, far)); return; }
        vec3 m = -n; float c = dot(m, d); if (c < 0.) { m = -m; c = -c; m = normalize(m + d*.02); } float k = 1. - 1.777*(1. - c*c);             // from below: a round window onto the sky, a mirror outside it
        vec3 t = k > 0. ? normalize(1.333*d - (1.333*c + sqrt(k) - 2.*c*1.333)*m*-1.) : d; t = k > 0. ? refract(d, -m, 1.333) : d; t.y = abs(t.y);
        float F = k > 0. ? pow(1. - clamp(sqrt(k), 0., 1.), 4.) : 1.; vec3 sky = air(t) + vec3(1., .95, .85)*uDirect*uExp*(pow(max(dot(t, uSun), 0.), 700.)*60. + pow(max(dot(t, uSun), 0.), 60.)*1.6);
        vec3 r = reflect(d, m); r.y = -abs(r.y); vec3 mirror = through(vec3(0.), vP.y, r, 400.)*1.25; vec3 col = mix(sky*1.02, mirror, clamp(F, 0., 1.)); gl_FragColor = vec4(film(haze(col, vec3(vP.x, min(vP.y, -.001), vP.z))) + dither(gl_FragCoord.xy), 1.);
      }`,
    }),
  );
  m.frustumCulled = false;
  m.renderOrder = 5;
  return m;
}

// ---- everything behind everything: sky and cloud above, open water below ----
function backdrop() {
  const m = new THREE.Mesh(
    new THREE.SphereGeometry(10, 48, 32),
    material({
      side: THREE.BackSide,
      depthTest: false,
      depthWrite: false,
      vertex: `varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix*viewMatrix*vec4(position + uCam, 1.); }`,
      fragment: `varying vec3 vD;
      void main(){ vec3 d = normalize(vD); vec3 c;
        if (eyeY(d) < 0.) c = through(vec3(0.), min(uCam.y, 0.), d, d.y > .001 ? min(max(-uCam.y, 0.)/d.y, 4000.) : 4000.);
        else if (d.y < 0.) c = mix(through(vec3(0.), 0., d, 4000.), uLow*uExp, exp(d.y*60.));
        else { c = air(d); vec2 q = d.xz/(d.y + .12)*.16; float n = textureLod(uGrain, q*.5 + uTime*.0004, 0.).r*.62 + textureLod(uGrain, q*1.7 - uTime*.0007, 0.).r*.38, cl = smoothstep(.50, .74, n)*smoothstep(.02, .22, d.y); float s = max(dot(d, uSun), 0.);
          c = mix(c, (mix(vec3(.72, .77, .84), vec3(1., .98, .94), smoothstep(.5, .85, n)*.6 + .4) + vec3(1., .9, .7)*pow(s, 12.)*.6*uDirect)*uExp, cl*.8); c += vec3(1., .94, .8)*uDirect*uExp*smoothstep(.99985, .99996, s)*40.; }
        gl_FragColor = vec4(film(c) + dither(gl_FragCoord.xy), 1.); }`,
    }),
  );
  m.frustumCulled = false;
  m.renderOrder = -10;
  return m;
}

// ---- sunbeams: the same ripple light, caught by the water itself on its way down ----
function beams(steps) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const m = new THREE.Mesh(
    g,
    material({
      uniforms: { uInv: { value: new THREE.Matrix4() } },
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertex: `uniform mat4 uInv; varying vec3 vD; void main(){ vec4 a = uInv*vec4(position.xy, 1., 1.); vD = a.xyz/a.w - uCam; gl_Position = vec4(position.xy, 0., 1.); }`,
      fragment: `varying vec3 vD;
      void main(){ vec3 d = normalize(vD); if (eyeY(d) >= 0.) discard; float j = fract(52.9829189*fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))), s = 0., T = 34.; vec3 c = vec3(0.);
        for (int i = 0; i < ${steps}; i++) { float t = (float(i) + j)/${f(steps)}*T; vec3 p = uCam + d*t; if (p.y > -.1) break; float dep = -p.y; vec2 q = (p.xz + uSunW.xz/uSunW.y*dep)/${f(TILE)}; float r = textureLod(uCaus, q*.5, 3.2).r*5. - 1.; c += max(r, 0.)*exp(-uC*t*1.1)*day(p.y)*exp(-dep*.03); }
        float ph = .35 + 1.6*pow(max(dot(d, uSunW), 0.), 3.); gl_FragColor = vec4(pow(c/${f(steps)}*ph*vec3(.35, .8, .9)*uDirect*.55, vec3(.8)), 1.); }`,
    }),
  );
  m.frustumCulled = false;
  m.renderOrder = 7;
  return m;
}

// ---- marine snow: the drifting specks that show you are moving, and catch the lamp down deep ----
function snow(count) {
  const g = new THREE.BufferGeometry(),
    p = [],
    r = rng(3);
  for (let i = 0; i < count; i++) p.push(r() * 26, r() * 26, r() * 26);
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  const m = new THREE.Points(
    g,
    material({
      uniforms: { uPix: U.uPix },
      transparent: true,
      depthWrite: false,
      vertex: `uniform float uPix; varying vec4 vC; void main(){ vec3 q = position + vec3(uTime*.04, -uTime*.0015 + sin(uTime*.2 + position.x)*.1, uTime*.025), p = q + floor((uCam - q)/26. + .5)*26.; float d = length(p - uCam), z = fract(position.x*7.31);
        vec3 E = day(p.y)*.55; if (uLamp.w > 0.) { float a = length(uLamp.xyz - p); E += vec3(1., .97, .92)*uLamp.w*exp(-uC*a*uClearer)/(1. + a*a*.02)*.9; } E *= exp(-uC*d); float a = smoothstep(13., 6., d)*smoothstep(.35, 1.2, d)*step(p.y, -.05); vC = vec4(film(E*.8), a*(.25 + .5*z));
        gl_Position = projectionMatrix*viewMatrix*vec4(p, 1.); gl_PointSize = clamp(uPix*(.0022 + .0048*z*z*z)/max(gl_Position.w, .1), 1., 9.); }`,
      fragment: `varying vec4 vC; void main(){ float r = length(gl_PointCoord - .5)*2.; gl_FragColor = vec4(vC.rgb, vC.a*smoothstep(1., .2, r)); }`,
    }),
  );
  m.frustumCulled = false;
  m.renderOrder = 8;
  return m;
}

const GREY = new THREE.Vector3();
export class Water {
  constructor(renderer, scene, small) {
    U.uGrain.value = grainTexture();
    this.ripples = new Ripples(renderer, small);
    this.beams = beams(small ? 7 : 12);
    this.surface = surface();
    this.snow = snow(small ? 380 : 800);
    this.back = backdrop();
    scene.add(this.back, this.surface, this.beams, this.snow);
    this.look = WATERS.coral;
    this.inv = new THREE.Matrix4();
    this.tick = 0;
  }
  // change to another sea
  use(name) {
    const w = (this.look = WATERS[name]);
    this.name = name;
    U.uSun.value.set(...w.sun).normalize();
    const s = U.uSun.value,
      k = 1 / 1.333,
      h = Math.hypot(s.x, s.z) * k;
    U.uSunW.value.set(s.x * k, Math.sqrt(1 - h * h), s.z * k);
    U.uKd.value.set(...w.Kd);
    U.uC.value.set(...w.C);
    U.uB.value.set(...w.B);
    U.uSwell.value = w.waves;
    this.sky(this.hour ?? 0.5);
  }
  // The time of day, from 0 at midnight through 0.5 at noon. The sun climbs and sinks, its light warms near the
  // horizon, and at night the moon stands in for it at a tiny part of the strength.
  sky(hour) {
    this.hour = hour;
    const w = this.look,
      up = Math.sin((hour - 0.25) * TAU), // 1 at noon, -1 at midnight
      day = smooth(-0.14, 0.3, up),
      MOON = 2e-4; // far brighter than a real full moon, or the night would only be black
    this.light = MOON + (1 - MOON) * day * day;
    this.night = 1 - smooth(-0.2, 0.08, up);
    U.uNight.value = this.night;
    U.uDisc.value = this.light * lerp(1, 8, this.night);
    // the sun at noon is where this sea has it; it swings round and down from there, and the moon rides opposite
    const n = v3(...w.sun).normalize(),
      high = Math.asin(n.y) * Math.max(Math.abs(up), 0.16),
      az = Math.atan2(n.x, n.z) + (hour - 0.5) * 2.4 + (up < -0.14 ? Math.PI : 0);
    U.uSun.value.set(Math.sin(az) * Math.cos(high), Math.sin(high), Math.cos(az) * Math.cos(high));
    const s = U.uSun.value,
      k = 1 / 1.333,
      h = Math.hypot(s.x, s.z) * k;
    U.uSunW.value.set(s.x * k, Math.sqrt(1 - h * h), s.z * k);
    const warm = smooth(0.45, 0.02, Math.abs(up)) * (1 - this.night),
      L = this.light;
    this.tint = [lerp(lerp(w.sunCol[0], 1, warm), 0.72, this.night), lerp(lerp(w.sunCol[1], 0.66, warm), 0.84, this.night), lerp(lerp(w.sunCol[2], 0.38, warm), 1, this.night)];
    U.uSky.value.set(lerp(w.sky[0], 0.36, warm * 0.5), lerp(w.sky[1], 0.4, warm * 0.5), lerp(w.sky[2], 0.62, warm * 0.5)).multiplyScalar(L);
    U.uLow.value.set(lerp(w.low[0], 0.98, warm), lerp(w.low[1], 0.66, warm), lerp(w.low[2], 0.44, warm)).multiplyScalar(L);
    // a storm: cloud hides the sun and greys the sky, and lightning lights all of it for a moment
    const st = this.storm || 0,
      fl = this.flash || 0;
    if (st || fl) {
      const dim = (1 - 0.68 * st) * (1 + 5 * fl * st);
      this.light *= 1 - 0.68 * st;
      U.uDisc.value *= 1 - st;
      U.uSky.value.lerp(GREY.set(0.3, 0.33, 0.37).multiplyScalar(L), st).multiplyScalar(dim);
      U.uLow.value.lerp(GREY.set(0.42, 0.45, 0.48).multiplyScalar(L), st).multiplyScalar(dim);
    }
  }
  // share of surface light left at a depth, as the eye weighs it
  left(depth) {
    const [r, g, b] = this.look.Kd;
    return (0.15 * Math.exp(-r * depth) + 0.55 * Math.exp(-g * depth) + 0.3 * Math.exp(-b * depth)) * (this.light ?? 1);
  }
  // sea temperature at a depth: a mixed layer, then a steep drop, then cold all the way down
  temp(depth) {
    const w = this.look,
      t = clamp((depth - w.mix) / 900);
    return depth < w.mix ? w.top : w.deep + (w.top - w.deep) * Math.exp(-5.2 * t) * (1 - t * t * 0.9);
  }
  update(cam, floor, lampAt, shade, gain = 1) {
    const p = cam.position,
      w = waveAt(p.x, p.z, W4),
      e = cam.matrixWorld.elements,
      d = Math.max(-p.y, 0);
    U.uCam.value.copy(p);
    U.uFwd.value.set(-e[8], -e[9], -e[10]);
    U.uNear.value = cam.near;
    U.uWave.value.set(w, W4.y, W4.z);
    // the eye opens as the light goes, but it cannot keep up for ever
    const open = Math.min(Math.pow(Math.max(this.left(d) * (1 - shade * 0.8), 1e-30), -0.8), 1e12) * gain * (this.name === 'ice' ? 1 : 1 - 0.55 * clamp(1 - floor / 9) * clamp(1 - d / 40));
    U.uExp.value = open;
    const s = this.tint,
      k = this.look.Kd,
      // the lamp comes on when daylight has gone: far down, or anywhere at night
      lamp = Math.max(clamp((d - 210) / 420), p.y < w ? this.night * 0.85 : 0),
      // the camera's white balance: it wins back a little of the red and green that the water has taken
      // (set for the water the light really crossed: in the shallows that is little, and too much turns sand and skin orange)
      wb = [0, 1, 2].map(i => Math.exp(Math.min(k[i] * Math.min(d * 1.25 + 2.2, 17), 3.7) * 0.86));
    U.uBal.value.set(wb[0], wb[1], wb[2]).multiplyScalar(1 / (0.045 * wb[0] + 0.6 * wb[1] + 0.2 * wb[2]));
    U.uBal.value.lerp(LAMPLIT, Math.max(clamp((d - 210) / 420), lamp * 0.45));
    U.uDeep.value = clamp((d - 12) / 50) * (1 - lamp * 0.8);
    if (p.y > w) U.uBal.value.set(0.62, 0.62, 0.62);
    U.uSunCol.value.set(s[0], s[1], s[2]).multiplyScalar(open * this.light * (1 - shade * 0.86));
    U.uDirect.value = 1 - shade;
    const back = this.look.B,
      far = clamp(1 - floor / 26) * (this.name === 'ice' ? 0.12 : 0.34);
    U.uBounce.value.set(0.9 * far + back[0] * 0.4, 0.82 * far + back[1] * 0.4, 0.62 * far + back[2] * 0.4);
    U.uLamp.value.set(lampAt.x, lampAt.y, lampAt.z, lamp * 0.62 * U.uLampUp.value);
    this.lamp = lamp;
    this.inv.multiplyMatrices(cam.matrixWorld, cam.projectionMatrixInverse);
    this.beams.material.uniforms.uInv.value.copy(this.inv);
    this.beams.visible = !this.lite && p.y < w + 0.5 && d < 75 && shade < 0.6 && this.night < 0.5;
    this.surface.visible = d < 260;
    if (d < 75) this.ripples.draw();
  }
}
const LAMPLIT = v3(1.7, 0.86, 0.8);
const W4 = { x: 0, y: 0, z: 0, w: 0 };
