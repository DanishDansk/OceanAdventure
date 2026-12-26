// Puddle at Sea. This file runs the clock: every frame, and carrying a swim across when the page is updated.
import * as THREE from '../../vendor/three.module.min.js';
import { clamp, smooth, wrap, turn } from './util.js';
import { PLACES, ground, placeAt } from './world.js';
import { U, setHour, waveAt } from './water.js';
import { BUBBLE, SAND, GLOW, SPARK } from './fx.js';
import { $, G, TEST, body, save, small, sound } from './state.js';
import { boot, cam, chase, drift, friends, fx, input, life, me, others, puddle, renderer, resize, rings, scene, scenery, sea } from './stage.js';
import { begin, front, wetTitle } from './title.js';
import { happened, hooks, neighbours } from './happen.js';
import { meet, say } from './crew.js';
import { done, showPlace, tips } from './places.js';
import { setDrift } from './panels.js';
import './postcard.js';

// ---- every frame ----
export const LOOK = new THREE.Vector3();
export let songWait = 9,
  glowWait = 0;
export function tick(dt) {
  G.clock += dt;
  U.uTime.value = G.clock;
  if (G.hourTo !== null) {
    G.hour += dt * 0.42;
    if (G.hour >= G.hourTo) {
      G.hour = G.hourTo;
      G.hourTo = null;
    }
  } else if (G.mode === 'play') G.hour += dt / 210;
  if (G.hour >= 4 && (G.hourTo === null || G.hourTo >= 4)) {
    G.hour -= 4;
    if (G.hourTo !== null) G.hourTo -= 4;
  }
  setHour(G.hour);
  body.dataset.hour = Math.floor((G.hour + 0.5) % 4);
  let want = input.read(dt),
    face = 0;
  if (G.mode === 'title') front(dt);
  else {
    if (G.launch > 0) {
      G.launch -= dt;
      want = { x: 0, y: -0.12, swim: 1, puff: G.launch > 0.35 };
    } else if (G.drifting) {
      if (input.busy) setDrift(false);
      else want = drift.read(me, dt);
    }
    me.step(want, dt, life, happened);
    if (want.swim > 0 && G.launch <= 0 && !G.drifting) {
      G.moved += dt;
      if (G.moved > 2) done('move');
    }
    face = !G.drifting && me.idle > 9 ? smooth(9, 14, me.idle) : 0;
    chase.update(me, dt, face);
  }
  const p = me.pos;
  U.uHero.value.set(p.x, p.y, p.z, clamp(Math.max(U.uNight.value * 0.75, smooth(-26, -62, p.y))));
  // who are his eyes on?
  let near = null,
    best = 1e9;
  if (G.mode === 'play')
    for (const f of friends) {
      if (save.met[f.def.id]) continue;
      const d = Math.hypot(wrap(f.pos.x - p.x), f.pos.y - p.y, wrap(f.pos.z - p.z));
      if (d < best) {
        best = d;
        near = f;
      }
      if (d < (f.def.size > 5 ? 17 : 3.4 + f.def.size * 1.7) && G.mode === 'play' && G.launch <= 0) {
        meet(f);
        near = null;
        best = 1e9;
        break;
      }
    }
  const look =
    G.mode === 'title' || face > 0.4
      ? cam.position
      : near
        ? LOOK.set(p.x + wrap(near.pos.x - p.x), near.pos.y + 1, p.z + wrap(near.pos.z - p.z))
        : null;
  puddle.update(
    {
      pos: p,
      yaw: me.yaw,
      pitch: me.pitch,
      roll: me.roll,
      speed: me.speed,
      puff: me.puff,
      mode: me.mode,
      look,
      hop: me.hop,
      jet: clamp(me.jet * 3),
    },
    dt,
  );
  puddle.model.rotation.x = me.flipRoll ? 0 : -me.flip;
  puddle.model.rotation.z = me.flipRoll ? me.flip : 0;
  let i = 0;
  for (const f of friends) f.update(dt, G.clock, me, f.state === 'with' ? i++ : 0, hooks);
  life.update(dt, G.clock, me);
  neighbours();
  others.update(dt, me, cam.position);

  // soft shadows on the sand below him and whoever is close
  const S = U.uShadow.value,
    sizes = [[p, 0.75 + me.puff * 0.3]];
  for (const f of friends)
    if (sizes.length < 6 && f.mesh.visible && Math.hypot(f.pos.x - p.x, f.pos.z - p.z) < 26)
      sizes.push([f.pos, Math.min(f.def.size, 4.5) * 1.05]);
  for (let k = 0; k < 6; k++) {
    const q = sizes[k];
    if (q) S[k].set(q[0].x, q[0].y, q[0].z, q[1]);
    else S[k].w = 0;
  }
  // marks in the sand, bubbles, and light in the water at night
  if (sea.marks.update(p, G.mode === 'play' ? me.near || 0 : 0, dt) && Math.random() < 0.5)
    fx.add(
      SAND,
      p.x,
      me.bed + 0.15,
      p.z,
      (Math.random() - 0.5) * 1.4,
      0.5 + Math.random() * 0.6,
      (Math.random() - 0.5) * 1.4,
      0.28,
      1,
    );
  glowWait -= dt;
  if (me.mode === 'water' && G.mode === 'play' && glowWait < 0) {
    const dark = Math.max(U.uNight.value, smooth(-40, -75, p.y));
    glowWait = 0.028;
    if (dark > 0.3 && me.speed > 2)
      for (let k = 0; k < (small ? 1 : 2); k++)
        fx.add(
          GLOW,
          p.x + (Math.random() - 0.5) * 0.7,
          p.y + (Math.random() - 0.5) * 0.5,
          p.z + (Math.random() - 0.5) * 0.7,
          (Math.random() - 0.5) * 0.8,
          (Math.random() - 0.5) * 0.8,
          (Math.random() - 0.5) * 0.8,
          0.1 + Math.random() * 0.1,
          1.2 + Math.random(),
        );
    if ((me.jet > 0 || me.speed > 15) && Math.random() < 0.55)
      fx.add(
        BUBBLE,
        p.x + (Math.random() - 0.5) * 0.4,
        p.y + (Math.random() - 0.5) * 0.4,
        p.z + (Math.random() - 0.5) * 0.4,
        0,
        0,
        0,
        0.1 + Math.random() * 0.1,
        1.4,
      );
    else if (Math.random() < 0.018)
      fx.add(BUBBLE, p.x + Math.sin(me.yaw) * 0.7, p.y + 0.05, p.z + Math.cos(me.yaw) * 0.7, 0, 0.3, 0, 0.09, 2);
    if (p.y > me.wave - 0.7 && me.speed > 6 && Math.random() < 0.3) rings.add(p.x, p.z, 0.5);
  }
  fx.flush();
  if (G.mode === 'play') {
    const at = placeAt(p.x, p.z);
    if (at !== G.here) {
      G.here = at;
      if (at) showPlace(at);
    }
    scenery.arches.forEach((a, n) => {
      const dx = wrap(p.x - a.x),
        dz = wrap(p.z - a.z),
        d = dx * a.nx + dz * a.nz,
        s = Math.sign(d) || 1,
        was = a.was;
      a.was = s;
      if (was && was !== s && Math.hypot(dx * a.nz - dz * a.nx, p.y - a.y) < a.R && Math.abs(d) < 2) {
        G.archRun = G.clock - G.archAt < 9 ? G.archRun + 1 : 0;
        G.archAt = G.clock;
        sound.chime(Math.min(G.archRun, 5));
        fx.burst(SPARK, p, 14, 0.6, 2.4, 0.24, 1.2);
        puddle.happy = 1;
      }
    });
    const q = scenery.shell,
      inside = Math.hypot(wrap(p.x - q.x), p.y - q.y, wrap(p.z - q.z)) < 3.4;
    G.inShell = inside ? G.inShell + dt : G.inShell > 900 ? 1000 : 0;
    if (inside && G.inShell > 0.7 && G.inShell < 900) {
      say('If you hold still in G.here, you can hear the ocean.', 6);
      G.inShell = 1000;
    } else if (!inside && G.inShell >= 1000 && Math.hypot(wrap(p.x - q.x), wrap(p.z - q.z)) > 30) G.inShell = 0;
    tips(dt);
    G.placeTimer -= dt;
    if (G.placeTimer < 0) $('place').classList.remove('on');
    G.skipTimer -= dt;
    if (G.skipTimer < 0) $('skips').classList.remove('on');
    G.cardTimer -= dt;
    if (G.cardTimer < 0) $('card').classList.remove('on');
    songWait -= dt;
    if (songWait < 0) {
      const f = friends.find(q => q.def.id === 'lownote'),
        d = Math.hypot(wrap(f.pos.x - p.x), wrap(f.pos.z - p.z));
      if (d < 210) sound.whale(clamp(1.05 - d / 210) * (cam.position.y < U.uWave.value.x ? 1 : 0.25));
      songWait = 13 + Math.random() * 9;
    }
  }
  if (G.fades > 0) {
    G.fades -= dt * 2.4;
    if (G.halfway && G.fades <= 0.5) {
      const fn = G.halfway;
      G.halfway = null;
      fn();
    }
    $('sea').style.transition = 'none';
    $('sea').style.opacity = clamp(Math.abs(G.fades - 0.5) * 2);
    if (G.fades <= 0) {
      $('sea').style.opacity = '';
      $('sea').style.transition = '';
    }
  }
  // the camera's own place in the water
  cam.updateMatrixWorld();
  const e = cam.matrixWorld.elements,
    k = Math.tan((cam.fov * Math.PI) / 360),
    a = cam.aspect;
  U.uCam.value.copy(cam.position);
  U.uFwd.value.set(-e[8], -e[9], -e[10]);
  U.uNear.value = cam.near;
  waveAt(cam.position.x, cam.position.z, U.uWave.value);
  U.uRay.value.set(e[0] * k * a, e[4] * k, -e[8], e[1] * k * a, e[5] * k, -e[9], e[2] * k * a, e[6] * k, -e[10]);
  sea.update(cam);
  scenery.update(cam, dt);
  if (G.mode === 'title') wetTitle();
  sound.update({
    under: cam.position.y < U.uWave.value.x,
    deep: smooth(-12, -70, p.y),
    night: U.uNight.value,
    speed: G.mode === 'play' && me.mode !== 'land' ? me.speed : 0,
    wild: life.riding || 0,
    lift: life.lifting || 0,
    dt,
  });
}
export const draw = () => renderer.render(scene, cam);

export let slow = 0,
  seen = 0;
export function frame(now) {
  if (!TEST) requestAnimationFrame(frame);
  const raw = (now - G.last) / 1000,
    dt = clamp(raw, 0.001, 0.05);
  G.last = now;
  tick(dt);
  draw();
  // if the machine is struggling, draw a little less sharply and not so far
  if (raw < 0.4 && document.visibilityState === 'visible') {
    slow += (raw - slow) * 0.04;
    if (++seen > 100) {
      if (slow > 1 / 42 && (G.sharp > 0.55 || scenery.dist > 46)) {
        G.sharp = Math.max(0.55, G.sharp * 0.84);
        scenery.dist = Math.max(44, scenery.dist * 0.86);
        scenery.last = null;
        resize();
        seen = 0;
      } else if (slow < 1 / 57 && G.sharp < 1 && seen > 900) {
        G.sharp = Math.min(1, G.sharp * 1.12);
        resize();
        seen = 0;
      }
    }
  }
}
document.addEventListener('visibilitychange', () => sound.sleep(document.hidden));

// Pages G.here can be swapped for a newer version while open: carry the swim across.
export const hot = window.claude?.hot;
hot?.snapshot?.(() => ({
  playing: G.mode === 'play',
  x: me ? wrap(me.pos.x) : 0,
  y: me?.pos.y ?? 0,
  z: me ? wrap(me.pos.z) : 0,
  yaw: me ? turn(me.yaw) : 0,
  hour: G.hour,
}));
export const go = kept =>
  boot(kept).catch(e => {
    console.error(e);
    $('start').textContent = 'Something broke';
    $('about').textContent = 'The sea didn’t load properly. Reloading the page usually sorts it out.';
    body.classList.remove('loading');
  });
if (parent !== window) parent.postMessage('ready', '*');
if (hot?.ready) hot.ready(go);
else go(hot?.data ?? {});

if (TEST)
  window.game = {
    get me() {
      return me;
    },
    get cam() {
      return cam;
    },
    get friends() {
      return friends;
    },
    get life() {
      return life;
    },
    get scenery() {
      return scenery;
    },
    get input() {
      return input;
    },
    get renderer() {
      return renderer;
    },
    get chase() {
      return chase;
    },
    get others() {
      return others;
    },
    get mode() {
      return G.mode;
    },
    sound,
    save,
    U,
    PLACES,
    begin,
    tick,
    draw,
    meet,
    say,
    setDrift,
    ground,
    set hour(v) {
      G.hour = v;
      G.hourTo = null;
    },
    get hour() {
      return G.hour;
    },
    run(n, dt = 1 / 30, fn) {
      for (let i = 0; i < n; i++) {
        fn?.(i);
        tick(dt);
      }
    },
    THREE,
    ready: () => !$('start').disabled,
  };
