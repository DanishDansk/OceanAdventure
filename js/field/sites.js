// The places the boat can anchor, and what is tied to the boat when it gets there.
import * as THREE from '../../vendor/three.module.min.js';
import { TAU } from '../util.js';
import { material, waveAt } from '../water.js';
import { SEAS as WORLD, spot } from '../world.js';

// floor: depth of water under the boat. zone: inside the marine reserve, or open to fishing.
// blue: open water with no bottom in reach, where the big animals pass.
export const SITES = {
  lagoon: { sea: 'coral', name: 'Turtle Lagoon', floor: 8, side: 0.9, zone: 'reserve', text: 'Sand and coral heads in the shelter of the island. Green turtles rest here and dolphins come in to play.' },
  gardens: { sea: 'coral', name: 'Coral Gardens', floor: 14, side: -0.55, zone: 'reserve', text: 'The best reef inside the marine reserve. Nobody has fished here for ten years.' },
  fishers: { sea: 'coral', name: 'Fishers\u2019 Reef', floor: 14, side: 2.4, zone: 'fished', text: 'The same kind of reef on the far side of the island, open to the village line fishery.' },
  bommie: { sea: 'coral', name: 'Manta Bommie', floor: 17, side: 0.35, zone: 'reserve', off: 12, text: 'A lone coral head where cleaner wrasse set up shop. Mantas queue above it to be picked clean.' },
  dropoff: { sea: 'coral', name: 'The Drop-off', floor: 27, side: -1.5, zone: 'reserve', text: 'Where the reef turns down into the deep. More sharks, less time: watch your no-stop limit.' },
  alley: { sea: 'coral', name: 'Whale Shark Alley', floor: 260, side: 1.5, blue: true, text: 'Open water off the outer slope, where plankton gathers. You dive in the top fifteen metres with nothing below you.' },
  forest: { sea: 'kelp', name: 'Cathedral Kelp', floor: 13, side: 0.12, zone: 'reserve', text: 'A tall kelp forest inside the reserve. Cold water: you breathe your tank down faster.' },
  flats: { sea: 'kelp', name: 'Harbour Reef', floor: 13, side: -0.45, zone: 'fished', text: 'Rocky reef near the harbour mouth, fished for a century.' },
  rocks: { sea: 'kelp', name: 'Seal Rocks', floor: 24, side: 0.5, zone: 'reserve', text: 'Deep rock off the sea lion colony. White sharks patrol here in autumn. Stay near the bottom and keep still.' },
  bank: { sea: 'kelp', name: 'Orca Bank', floor: 95, side: 0.3, blue: true, text: 'An offshore bank where salmon gather and the orca pods come to hunt them.' },
};
export const SEAS = { coral: 'Coral island', kelp: 'Kelp coast' };
const found = {};
export function where(id) {
  if (found[id]) return found[id];
  const s = SITES[id];
  let [x, z] = spot(s.sea, s.floor, s.side);
  if (s.off) x += s.off;
  return (found[id] = { x, z, floor: -WORLD[s.sea].height(x, z) });
}
// the line from the boat: down to a weight on the bottom, or hanging free in open water.
// The float at five metres marks the safety stop.
export function line(scene, at, blue) {
  const top = waveAt(at.x, at.z),
    deep = blue ? 15 : at.floor - 0.3,
    p = [],
    c = [],
    ix = [],
    tube = (y0, y1, r, col, n = 6) => {
      const b = p.length / 3;
      for (let k = 0; k < n; k++) {
        const a = (k / n) * TAU;
        for (const y of [y0, y1]) {
          p.push(Math.cos(a) * r, y, Math.sin(a) * r);
          c.push(...col);
        }
      }
      for (let k = 0; k < n; k++) {
        const a = b + k * 2,
          d = b + ((k + 1) % n) * 2;
        ix.push(a, d, a + 1, a + 1, d, d + 1);
      }
    };
  for (let y = 0; y < deep; y += 1) tube(-y, -Math.min(y + 1, deep), 0.014, Math.floor(y) % 5 === 4 ? [0.9, 0.3, 0.1] : [0.82, 0.82, 0.76]);
  tube(-deep, -deep - 0.3, 0.13, [0.3, 0.31, 0.32], 8);
  tube(-4.9, -5.2, 0.1, [0.95, 0.5, 0.08], 8);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('aCol', new THREE.Float32BufferAttribute(c, 3));
  g.setIndex(ix);
  const m = new THREE.Mesh(g, material({ side: THREE.DoubleSide, vertex: `attribute vec3 aCol; varying vec3 vP, vK, vN; void main(){ vec4 q = modelMatrix*vec4(position, 1.); vP = q.xyz; vK = aCol; vN = normalize(vec3(position.x, 0., position.z)); gl_Position = projectionMatrix*viewMatrix*q; }`, fragment: `varying vec3 vP, vK, vN; void main(){ vec3 c = vK*light(normalize(vN), vP, .5); gl_FragColor = vec4(film(haze(c, vP)) + dither(gl_FragCoord.xy), 1.); }` }));
  m.position.set(at.x + 1.6, top, at.z);
  m.frustumCulled = false;
  scene.add(m);
  return m;
}
