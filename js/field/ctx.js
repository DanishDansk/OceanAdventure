// What the parts of the field game share: the diver, the reef, and where the boat is.
import * as THREE from '../../vendor/three.module.min.js';
import { scene, traffic } from '../stage.js';
import { Diver } from './diver.js';
import { Reef } from './reef.js';
import { SITES, line, where } from './sites.js';

export const me = new Diver(),
  reef = new Reef(scene),
  look = new THREE.Vector3(0, 0, 1), // the way you are looking
  F = { mode: 'base', paused: false, at: null, site: '', boat: null, rope: null, spin: 0 };
const putBoat = () => (F.boat = traffic.put('dinghy', undefined, F.at.x, 0, F.at.z, 0.6, { still: true }));
// anchor the boat at a site, with its line down
export function moor(id) {
  F.site = id;
  F.at = where(id);
  F.rope?.removeFromParent();
  F.rope?.geometry.dispose();
  F.rope = line(scene, F.at, SITES[id].blue);
  putBoat();
}
// the sea tidies away anything far from the diver, so the boat is put back when you come home
export function boatHere() {
  if (F.at && !traffic.all.includes(F.boat) && Math.hypot(me.pos.x - F.at.x, me.pos.z - F.at.z) < 135) putBoat();
}
