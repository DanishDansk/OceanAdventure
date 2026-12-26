// Puddle at Sea. This file runs the clock: every frame, and carrying a swim across when the page is updated.
import * as THREE from '../../vendor/three.module.min.js';
import { clamp } from './util.js';
import { ground } from './world.js';
import { waveAt } from './water.js';
import { BUBBLE, SPRAY, SAND, GLOW } from './fx.js';
import { G, $, keep, save, small, sound } from './state.js';
import { chase, fx, life, me, puddle, rings } from './stage.js';
import { done } from './places.js';
import { say } from './crew.js';
import { SAID } from './neighbours.js';

// ---- things that happen ----
export const V = new THREE.Vector3(),
  Z = new THREE.Vector3();
export function splash(p, size, into) {
  rings.add(p.x, p.z, 0.7 + size * 2.2);
  if (size > 0.35) rings.add(p.x, p.z, 0.4 + size * 1.5, 0.16);
  const n = Math.round(6 + size * 26);
  V.set(me.vel.x * 0.25, 1.5 + size * 4, me.vel.z * 0.25);
  Z.set(p.x, waveAt(p.x, p.z) + 0.05, p.z);
  fx.burst(SPRAY, Z, n, 0.2 + size * 0.3, 2 + size * 4, 0.1 + size * 0.09, 0.9 + size * 0.5, V);
  if (into) {
    Z.y -= 0.5;
    V.set(0, -1.5 - size * 2.5, 0);
    fx.burst(BUBBLE, Z, Math.round(n * 0.7), 0.3 + size * 0.3, 1.4 + size * 1.6, 0.12 + size * 0.05, 1.7, V);
  }
}
export let sandWait = 0;
export function happened(what, a, b) {
  const p = me.pos;
  if (what === 'puff') sound.puffStart();
  else if (what === 'jet') {
    sound.jet(a);
    puddle.bump(1.6 + a * 2.6);
    done('jet');
    chase.shake = Math.max(chase.shake, a * 0.5);
    me.aim();
    V.set(Math.sin(me.yaw) * -Math.cos(me.pitch), -Math.sin(me.pitch), Math.cos(me.yaw) * -Math.cos(me.pitch));
    Z.copy(p).addScaledVector(V, 0.7);
    V.multiplyScalar(3 + 5 * a);
    fx.burst(me.mode === 'air' ? SPRAY : BUBBLE, Z, Math.round(10 + a * 24), 0.16, 1.3 + a * 1.4, 0.13 + a * 0.06, 1.6, V);
  } else if (what === 'out') {
    splash(p, clamp(a / 20, 0.15, 1.1), false);
    sound.splash(clamp(a / 18, 0.15, 1.2), false);
    if (a > 7) done('leap');
  } else if (what === 'in') {
    splash(p, clamp(a / 17, 0.12, 1.2), true);
    sound.splash(clamp(a / 15, 0.12, 1.3), true);
    puddle.bump(-clamp(a / 7, 0, 2));
    chase.shake = Math.max(chase.shake, clamp(a / 26, 0, 0.7));
  } else if (what === 'skip') {
    splash(p, 0.45, false);
    sound.skip(a);
    puddle.bump(-2.2);
    const s = $('skips');
    s.textContent = a === 1 ? '1 skip' : `${a} skips`;
    s.classList.remove('pop');
    void s.offsetWidth;
    s.classList.add('on', 'pop');
    G.skipTimer = 1.6;
    done('skip');
  } else if (what === 'skipped') {
    if (a > save.skips) {
      save.skips = a;
      keep();
      if (a > 2) {
        $('skips').textContent = `${a} skips. Your best yet`;
        G.skipTimer = 2.6;
      }
    }
  } else if (what === 'boing') {
    sound.boing(a);
    puddle.bump(-clamp(a / 5, 0.6, 2.6));
  } else if (what === 'hop') {
    sound.hop();
    puddle.bump(1.5);
    me.hop = 1;
    if (ground(p.x, p.z) > 0.1) fx.burst(SAND, p, 3, 0.2, 0.8, 0.22, 0.5);
  } else if (what === 'land') {
    sound.sand();
    puddle.bump(-clamp(a / 5, 0.4, 2));
    fx.burst(SAND, p, 7, 0.25, 1.6, 0.3, 0.7);
  } else if (what === 'sand') {
    sound.sand();
    puddle.bump(-1.4);
    fx.burst(SAND, p, 9, 0.3, 1.8, 0.4, 1.1);
  } else if (what === 'jelly') {
    sound.jelly(a);
    puddle.bump(2.4);
    fx.burst(GLOW, b ? Z.set(b.X, b.Y + b.r * 0.7, b.Z) : p, 14, 0.6, 2.6, 0.16, 1.1);
  }
}
export const hooks = {
  splash(f, size, into, v) {
    const p = f.pos,
      near = clamp(1 - Math.hypot(p.x - me.pos.x, p.z - me.pos.z) / (size > 3 ? 190 : 40));
    if (near <= 0) return;
    if (size > 3) {
      for (let i = 0; i < 6; i++) {
        Z.set(
          p.x + Math.sin(f.yaw) * (i - 2.5) * 2.6 + (Math.random() - 0.5) * 4,
          0,
          p.z + Math.cos(f.yaw) * (i - 2.5) * 2.6 + (Math.random() - 0.5) * 4,
        );
        splash(Z, 1.5, into);
        rings.add(Z.x, Z.z, 5 + i, i * 0.08);
        V.set(0, 9, 0);
        fx.burst(SPRAY, Z, small ? 14 : 26, 1.8, 7, 0.55, 1.9, V);
      }
      sound.splash(5 * near, true);
      if (near > 0.6) chase.shake = 1;
    } else {
      splash(p, clamp(size * 0.5 + v * 0.02, 0.15, 1), into);
      sound.splash(size * 0.55 * near, into);
    }
  },
};

// the smaller neighbours: bubbles and a noise for what they just did, and a word the first time
export function neighbours() {
  for (const n of life.near.news) {
    Z.set(n.x, n.y, n.z);
    if (n.say) {
      if (G.mode === 'play' && !save.tips['n-' + n.kind] && G.cardTimer <= 0) {
        save.tips['n-' + n.kind] = 1;
        keep();
        say(SAID[n.kind], 7);
      }
    } else if (n.kind === 'puffer') {
      sound.boing(9);
      fx.burst(BUBBLE, Z, 9, 0.4, 1.6, 0.12, 1.4);
    } else if (n.kind === 'clam') {
      sound.click();
      fx.burst(BUBBLE, Z, 7, 0.3, 1.4, 0.1, 1.6);
    } else if (n.kind === 'crab') fx.burst(SAND, Z, 4, 0.2, 0.9, 0.2, 0.6);
  }
  life.near.news.length = 0;
}
