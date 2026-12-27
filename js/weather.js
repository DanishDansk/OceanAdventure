// What the sea itself does: a current that runs along the edge of the land, and storms that come and go.
// Both can be switched off in Settings, for anyone who wants the water to hold still.
import * as THREE from '../vendor/three.module.min.js';
import { ease, kmh, smooth } from './util.js';
import { STREAMS, ground, seaName, spot, theSea } from './world.js';
import { U, waveAt } from './water.js';
import { G, keep, met } from './state.js';
import { fx, sound, water } from './stage.js';
import { note, tip } from './hud.js';
import { PLACES } from './encounters.js';

const F = new THREE.Vector3(),
  rand = (a, b) => a + Math.random() * (b - a),
  SPEED = 1.1; // m/s in the middle of the stream. Real boundary currents run at 1 to 2 m/s
let at = null, // the middle of this sea's stream
  told = 0,
  storm = 0, // 0 calm, 1 the height of the storm
  wait = rand(240, 420),
  left = 0,
  flash = 0,
  bolt = 0,
  drawn = -1;

// how the water moves at a place, in metres a second
export function flow(pos, out) {
  out.set(0, 0, 0);
  const s = STREAMS[seaName()];
  if (!s || !G.wild || theSea().old) return out;
  if (at?.sea !== seaName()) {
    const [x, z] = spot(seaName(), s.floor, s.side);
    at = { sea: seaName(), x, z };
  }
  const d = Math.hypot(pos.x - at.x, pos.z - at.z);
  if (d > 420) return out;
  // it keeps to water of one depth, so it follows the shape of the land
  const g = ground(pos.x, pos.z),
    band = smooth(22, 45, -g) * smooth(115, 75, -g) * smooth(420, 250, d) * smooth(0.5, 6, pos.y - g);
  if (band < 0.01) return out;
  const gx = ground(pos.x + 4, pos.z) - ground(pos.x - 4, pos.z),
    gz = ground(pos.x, pos.z + 4) - ground(pos.x, pos.z - 4),
    m = Math.hypot(gx, gz);
  if (m < 1e-3) return out;
  return out.set(-gz / m, 0, gx / m).multiplyScalar(SPEED * band * s.way);
}
// called for every step of the body: the water carries it
export function drift(me, dt) {
  flow(me.pos, F);
  if (storm > 0.05) {
    // waves push the top of the sea back and forth, and fade quickly with depth
    const k = storm * 0.7 * Math.exp(Math.min(me.pos.y, 0) / 7),
      t = U.uTime.value;
    F.x += Math.sin(t * 0.9) * k;
    F.z += Math.sin(t * 0.63 + 1.7) * k * 0.7;
  }
  if (F.lengthSq() > 1e-6) me.pos.addScaledVector(F, dt);
}
// called once a frame
export function weather(dt, steps) {
  const T = dt * steps,
    play = G.mode === 'play',
    can = play && G.wild && seaName() !== 'ice' && !G.ride;
  // the current: tell them once when they are in it, and show the water moving
  told -= T;
  if (play && !G.ride && flow(G.me.pos, F).length() > 0.45) {
    if (told < 0) tip(`You are in a current. It is carrying you along at ${kmh(F.length())}.`, 6);
    told = 90;
    for (let i = 0; i < 2; i++) fx.put(1, G.me.pos.x + rand(-14, 14) - F.x * 6, G.me.pos.y + rand(-6, 6), G.me.pos.z + rand(-14, 14) - F.z * 6, F.x * 1.6, 0, F.z * 1.6, 0.05, 3);
  }
  // storms
  if (!can) left = 0;
  else if (left > 0) left -= T;
  else if ((wait -= T) < 0) {
    left = rand(130, 190);
    wait = rand(480, 840);
    tip('A storm is coming in. It is calmer deeper down.', 7);
  }
  const want = left > 0 ? 1 : 0;
  storm = Math.abs(storm - want) < 0.004 ? want : ease(storm, want, play ? 0.09 : 3, T);
  U.uSwell.value = water.look.waves * (1 + 1.6 * storm);
  flash = Math.max(0, flash - dt * 4);
  if (storm > 0.6 && (bolt -= T) < 0) {
    bolt = rand(5, 14);
    flash = 1;
    // thunder, later and duller the deeper you are
    const deep = Math.max(-G.me.pos.y, 0);
    sound.burst(110 / (1 + deep / 30), 28, 2.4, 0.55 / (1 + deep / 40), 0.5, rand(0.3, 1.6));
  }
  const now = storm + flash * 2;
  if (now !== drawn) {
    drawn = now;
    water.storm = storm;
    water.flash = flash;
    water.sky(water.hour ?? 0.5);
  }
  if (storm > 0.3 && play && G.me.pos.y > -10) {
    // rain on the water
    for (let i = 0; i < Math.round(storm * 5); i++) {
      const x = G.me.pos.x + rand(-16, 16),
        z = G.me.pos.z + rand(-16, 16);
      fx.put(0, x, waveAt(x, z) + 0.04, z, 0, 1.1, 0, 0.05, 0.3);
    }
  }
  if (storm > 0.95 && play && !G.field && !met.has('!storm')) {
    met.add('!storm');
    keep();
    sound.found();
    note(PLACES.storm[0], PLACES.storm[1], 12);
  }
}
// for the tests
export const sea = { storm: () => storm, start: () => { wait = 0; }, stop: () => { left = 0; } };
