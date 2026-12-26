// The stage: the renderer, the camera, the sea and everything in it, each made once and shared.
import * as THREE from '../vendor/three.module.min.js';
import { U, Water } from './water.js';
import { seaName, setSea, theSea } from './world.js';
import { Terrain } from './terrain.js';
import { Ice, Scenery } from './scenery.js';
import { Life } from './life.js';
import { Fx } from './fx.js';
import { Traffic } from './traffic.js';
import { Encounters } from './encounters.js';
import { Input } from './input.js';
import { Sound } from './sound.js';
import { $, G, met, phone } from './state.js';

const canvas = $('sea');
export const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
renderer.autoClear = false;
export const scene = new THREE.Scene(),
  cam = new THREE.PerspectiveCamera(55, 1, 0.12, 4000),
  water = new Water(renderer, scene, phone),
  terrain = new Terrain(scene),
  scenery = new Scenery(scene, phone),
  ice = new Ice(scene),
  life = new Life(scene, phone),
  fx = new Fx(scene, phone),
  traffic = new Traffic(scene, fx, phone),
  encounters = new Encounters(scene, life, traffic, fx, phone, met, () => G.wild),
  sound = new Sound(),
  input = new Input(canvas, $('stick'), $('dash'));
sound.on = !G.mute;
input.flip = G.flip;

// ---- how sharp the picture is ----
const DPR = devicePixelRatio || 1;
let scale = Math.min(DPR, 2),
  best = scale,
  lite = 0; // 0 is everything on; 1 and 2 leave out effects before the picture is allowed to get softer
export function resize() {
  const w = innerWidth,
    h = innerHeight;
  renderer.setPixelRatio(scale);
  renderer.setSize(w, h, false);
  cam.aspect = w / h;
  cam.fov = w < h ? 68 : 55;
  cam.updateProjectionMatrix();
  U.uPix.value = (h * scale) / (2 * Math.tan((cam.fov * Math.PI) / 360));
}
addEventListener('resize', resize);
resize();

function setLite(v) {
  lite = v;
  water.lite = v > 0;
  scenery.lite(v);
}
// The player can fix the picture at low, medium or high. On auto the game looks after it by itself (see pace).
const FIXED = { low: [1, 2], medium: [1.5, 1], high: [2, 0] };
export function setQuality(q) {
  G.quality = q;
  const [most, less] = FIXED[q] || [2, 0];
  scale = best = Math.min(DPR, most);
  setLite(less);
  resize();
}
// When a device cannot keep up, drop the sunbeams and far scenery first, and only then draw fewer pixels,
// never so few that the picture turns blurry. raw is how long the last frame took, in seconds.
let slow = 0,
  quick = 0;
export function pace(raw) {
  if (G.quality !== 'auto') return;
  if (raw > 0.034 && raw < 0.4) slow += raw;
  else slow = Math.max(0, slow - raw * 0.7);
  quick = raw < 0.0185 ? quick + raw : 0;
  const least = Math.min(DPR, phone ? 1.15 : 0.8);
  if (slow > 1.6) {
    slow = 0;
    if (lite < 2) setLite(lite + 1);
    else if (scale > least) {
      scale = Math.max(least, scale * 0.86);
      resize();
    }
  } else if (quick > 12) {
    quick = 0;
    if (scale < best) {
      scale = Math.min(best, scale * 1.12);
      resize();
    }
  }
}

// ---- moving between seas ----
export function goTo(sea) {
  if (seaName() === sea && terrain.ready) return;
  setSea(sea);
  water.use(sea);
  terrain.use();
  terrain.ready = true;
  scenery.use(theSea());
  life.use();
  traffic.use();
  encounters.use();
}
export const dark = on => {
  $('dark').classList.toggle('on', on);
  return new Promise(r => setTimeout(r, on ? 380 : 0));
};
if (G.quality !== 'auto') setQuality(G.quality);
