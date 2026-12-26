// The look of the water: one set of colours and one bit of shader code that every
// material shares, so light, haze and ripples always agree with each other.
import * as THREE from '../../vendor/three.module.min.js';
import { W, TAU, clamp, lerp, smooth, rng } from './util.js';
import { N, height, grass, mud, reef, ground } from './world.js';

THREE.ColorManagement.enabled = false; // colours are used exactly as written here

const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

// Shared by every material. Change a value here and the whole sea follows.
export const U = {
  uTime: { value: 0 },
  uCam: { value: v3() },
  uFwd: { value: v3(0, 0, -1) },
  uNear: { value: 0.5 },
  uWave: { value: v3() }, // the water's height and slope at the camera
  uSun: { value: v3(0.4, 0.8, 0.3) },
  uSunCol: { value: v3(1, 0.9, 0.7) },
  uLight: { value: v3(1, 1, 1) },
  uShade: { value: v3(0.5, 0.6, 0.7) },
  uSkyTop: { value: v3() },
  uSkyMid: { value: v3() },
  uSkyLow: { value: v3() },
  uWater: { value: [v3(), v3(), v3(), v3()] }, // at the surface, then deeper and deeper
  uFog: { value: 0.0165 },
  uNight: { value: 0 },
  uCaustic: { value: 1 },
  uHero: { value: new THREE.Vector4(0, 0, 0, 0) },
  uGlow: { value: v3(0.42, 0.95, 0.88) },
  uCaus: { value: null },
  uGround: { value: null },
};

// ---- waves: the same sum of sines in JavaScript and in the shaders ----
const WAVES = [
  // x, z, speed, height
  [0.19, 0.11, 1.0, 0.2],
  [-0.1, 0.33, 1.3, 0.13],
  [0.52, -0.28, 1.8, 0.07],
  [-0.6, -0.75, 2.3, 0.038],
  [1.4, 0.9, 3.1, 0.016],
];
export const calm = depth => lerp(0.2, 1, smooth(0.5, 11, depth)); // shallow water is flatter
export function waveAt(x, z, out) {
  const t = U.uTime.value,
    k = calm(-ground(x, z));
  let h = 0,
    dx = 0,
    dz = 0;
  for (const [a, b, w, s] of WAVES) {
    const f = x * a + z * b + t * w,
      c = s * Math.cos(f);
    h += s * Math.sin(f);
    dx += a * c;
    dz += b * c;
  }
  if (out) {
    out.x = h * k;
    out.y = dx * k;
    out.z = dz * k;
  }
  return h * k;
}

export const COMMON = /* glsl */ `
uniform float uTime, uNear, uFog, uNight, uCaustic;
uniform vec3 uCam, uFwd, uWave, uSun, uSunCol, uLight, uShade, uSkyTop, uSkyMid, uSkyLow, uGlow;
uniform vec4 uHero;
uniform vec3 uWater[4];
uniform sampler2D uCaus, uGround;

float ground(vec2 p){ return texture2D(uGround, p/${W.toFixed(1)} + ${(0.5 / N).toFixed(8)}).r; }
vec4 groundAll(vec2 p){ return texture2D(uGround, p/${W.toFixed(1)} + ${(0.5 / N).toFixed(8)}); }

vec3 waves(vec2 p){
  vec3 s = vec3(0.); float f, c;
  ${WAVES.map(([a, b, w, h]) => `f = p.x*${a.toFixed(3)} + p.y*(${b.toFixed(3)}) + uTime*${w.toFixed(3)}; c = cos(f)*${h.toFixed(4)}; s += vec3(sin(f)*${h.toFixed(4)}, c*(${a.toFixed(3)}), c*(${b.toFixed(3)}));`).join('\n  ')}
  return s;
}
float calmAt(float depth){ return mix(.2, 1., smoothstep(.5, 11., depth)); }

vec3 waterCol(float y){
  float d = max(-y, 0.);
  vec3 c = mix(uWater[0], uWater[1], smoothstep(0., 15., d));
  c = mix(c, uWater[2], smoothstep(9., 50., d));
  return mix(c, uWater[3], smoothstep(42., 98., d));
}
vec3 skyCol(vec3 d){
  float y = max(d.y, 0.);
  vec3 c = mix(uSkyLow, uSkyMid, smoothstep(0., .2, y));
  c = mix(c, uSkyTop, smoothstep(.12, .85, y));
  float s = max(dot(d, uSun), 0.);
  return c + uSunCol*(pow(s, 7.)*.16 + pow(s, 60.)*.3);
}
// How high above the water this pixel's view starts. Below 0 is a view from under water.
float eyeY(vec3 d){
  vec3 s = d*uNear/max(dot(d, uFwd), .25);
  return uCam.y + s.y - uWave.x - dot(uWave.yz, s.xz);
}
// The haze between the eye and a point: thick in water, thin in air.
vec3 haze(vec3 c, vec3 p, float keep){
  vec3 v = p - uCam; float L = length(v); vec3 d = v/L;
  float a = eyeY(d), b = p.y;
  float wet = a < 0. ? (b < 0. ? 1. : a/(a - b)) : (b < 0. ? b/(b - a) : 0.);
  float Lw = L*wet, La = L - Lw;
  float f = 1. - exp(-pow(Lw*uFog*(1. - keep*.4*exp(-Lw*.03)), 1.35));
  float veil = (1. - exp(-Lw*.12))*(1. - keep*.75); c *= mix(vec3(1.), vec3(.84, .95, 1.07), veil); f = 1. - (1. - f)*(1. - .13*veil);
  vec3 w = waterCol(min(a < 0. ? a + d.y*min(Lw, 32.) : max(b*.45, d.y*30. - 1.5), 0.));
  c = mix(c, w, f);
  return mix(c, mix(uSkyLow, uSkyMid, .35), 1. - exp(-pow(La*.0033, 1.7)));
}
float ripples(vec3 p){
  vec2 q = p.xz*.1 + uSun.xz*p.y*.025;
  float a = texture2D(uCaus, q + vec2(uTime*.017, uTime*.010)).r;
  float b = texture2D(uCaus, q*.81 + vec2(-uTime*.013, uTime*.019) + .37).r;
  return min(a, b);
}
// Light on a surface. keep = 0 takes on the water's tint, keep = 1 holds its own colour.
vec3 shade(vec3 c, vec3 n, vec3 p, float keep){
  float depth = max(-p.y, 0.);
  vec3 l = mix(uShade, uLight, smoothstep(.12, .92, dot(n, uSun)*.5 + .5));
  l = mix(l, vec3(dot(l, vec3(.4, .4, .2))), keep*.55);
  float under = smoothstep(0., 3., depth); l = mix(l, uLight*.86, under*.22);            // water scatters light into the shadows
  l *= mix(mix(1., .36, smoothstep(8., 92., depth)), 1., keep*.45)*mix(1., .92 + keep*.08, under);
  l += uSunCol*ripples(p)*uCaustic*(max(n.y, 0.)*.85 + .15)*smoothstep(0., .8, depth)*exp(-depth*.05)*(1. - keep*.45);
  float g = max(0., 1. - length(p - uHero.xyz)/15.);
  l += mix(uGlow, vec3(.62, .6, .55), smoothstep(.3, .6, keep))*uHero.w*g*g;
  return c*l*mix(vec3(1.), vec3(.6, .9, 1.), smoothstep(3., 46., depth)*(1. - keep));
}
`;

export function material(o) {
  const { uniforms = {}, vertex, fragment, ...rest } = o;
  return new THREE.ShaderMaterial({
    uniforms: { ...U, ...uniforms },
    vertexShader: COMMON + vertex,
    fragmentShader: COMMON + fragment,
    ...rest,
  });
}

// ---- textures the shaders read ----
function groundTexture() {
  // height, grass, mud and reef, so the graphics card knows the map too
  const d = new Uint16Array(N * N * 4),
    h = THREE.DataUtils.toHalfFloat;
  for (let i = 0; i < N * N; i++) {
    d[i * 4] = h(height[i]);
    d[i * 4 + 1] = h(grass[i]);
    d[i * 4 + 2] = h(mud[i]);
    d[i * 4 + 3] = h(reef[i]);
  }
  const t = new THREE.DataTexture(d, N, N, THREE.RGBAFormat, THREE.HalfFloatType);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}
function rippleTexture(S = 256, cells = 7) {
  // the net of light on the seabed: distance to the nearest edge between random cells
  const r = rng(4),
    px = [],
    pz = [],
    d = new Uint8Array(S * S * 4);
  for (let i = 0; i < cells * cells; i++) {
    px.push(r());
    pz.push(r());
  }
  for (let y = 0, k = 0; y < S; y++)
    for (let x = 0; x < S; x++, k += 4) {
      const wx = x + 5 * Math.sin((y / S) * TAU * 2),
        wy = y + 5 * Math.sin((x / S) * TAU * 2 + 1);
      const u = (wx / S) * cells,
        v = (wy / S) * cells,
        ui = Math.floor(u),
        vi = Math.floor(v);
      let a = 9,
        b = 9;
      for (let j = -1; j <= 1; j++)
        for (let i = -1; i <= 1; i++) {
          const c = ((vi + j + cells) % cells) * cells + ((ui + i + cells) % cells);
          const q = Math.hypot(ui + i + px[c] - u, vi + j + pz[c] - v);
          if (q < a) {
            b = a;
            a = q;
          } else if (q < b) b = q;
        }
      d[k] = d[k + 1] = d[k + 2] = 255 * Math.pow(clamp(1 - (b - a) * 1.9), 4);
      d[k + 3] = 255;
    }
  const t = new THREE.DataTexture(d, S, S, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}
export function fillTextures() {
  U.uGround.value = groundTexture();
  U.uCaus.value = rippleTexture();
}

// ---- time of day ----
const hex = s => {
  const n = parseInt(s, 16);
  return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};
const HOURS = [
  {
    name: 'Morning',
    sun: [0.62, 0.42, 0.5],
    sunCol: 'ffe0ad',
    light: [1.1, 1.02, 0.9],
    shade: [0.55, 0.62, 0.74],
    top: '58b4e6',
    mid: 'b9e3ea',
    low: 'ffe9c4',
    water: ['7fe3cf', '2cb7bd', '14699e', '071f4b'],
    night: 0,
    caustic: 0.62,
  },
  {
    name: 'Midday',
    sun: [0.34, 0.86, 0.3],
    sunCol: 'fff0c8',
    light: [1.1, 1.08, 1],
    shade: [0.52, 0.64, 0.76],
    top: '2a90dd',
    mid: '84d0f1',
    low: 'e6f7ee',
    water: ['63e0d2', '14abc0', '0a63a0', '051d4a'],
    night: 0,
    caustic: 0.85,
  },
  {
    name: 'Sunset',
    sun: [-0.74, 0.2, -0.45],
    sunCol: 'ffb06a',
    light: [1.18, 0.88, 0.7],
    shade: [0.5, 0.44, 0.66],
    top: '4c57b0',
    mid: 'f59a86',
    low: 'ffd28a',
    water: ['f0a99a', '8a74b8', '3b4490', '140f3e'],
    night: 0.25,
    caustic: 0.5,
  },
  {
    name: 'Night',
    sun: [0.3, 0.66, -0.5],
    sunCol: 'a9c4ff',
    light: [0.6, 0.72, 0.98],
    shade: [0.2, 0.26, 0.46],
    top: '0a1036',
    mid: '1c2f6b',
    low: '3a5b98',
    water: ['1f6a94', '124377', '0a2557', '040a24'],
    night: 1,
    caustic: 0.3,
  },
];
export const HOUR_NAMES = HOURS.map(h => h.name);
const mix3 = (out, a, b, t) => out.set(lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t));
for (const h of HOURS) {
  for (const k of ['sunCol', 'top', 'mid', 'low']) h[k] = hex(h[k]);
  h.water = h.water.map(hex);
}
// hour runs 0..4: 0 is morning, 1 midday, 2 sunset, 3 night, and round again.
export function setHour(hour) {
  hour = ((hour % 4) + 4) % 4;
  const a = HOURS[Math.floor(hour)],
    b = HOURS[(Math.floor(hour) + 1) % 4],
    t = smooth(0, 1, hour % 1);
  mix3(U.uSun.value, a.sun, b.sun, t).normalize();
  mix3(U.uSunCol.value, a.sunCol, b.sunCol, t);
  mix3(U.uLight.value, a.light, b.light, t);
  mix3(U.uShade.value, a.shade, b.shade, t);
  mix3(U.uSkyTop.value, a.top, b.top, t);
  mix3(U.uSkyMid.value, a.mid, b.mid, t);
  mix3(U.uSkyLow.value, a.low, b.low, t);
  for (let i = 0; i < 4; i++) mix3(U.uWater.value[i], a.water[i], b.water[i], t);
  U.uNight.value = lerp(a.night, b.night, t);
  U.uCaustic.value = lerp(a.caustic, b.caustic, t);
}
