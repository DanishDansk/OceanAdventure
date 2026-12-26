// Who else is out there: ships passing overhead, divers at work, a submarine, a pirate ship, and the
// turtles, rays and jellyfish in between. One or two of them are always somewhere near you.
import * as THREE from '../vendor/three.module.min.js';
import { TAU, clamp, ease, lerp, smooth, turn } from './util.js';
import { waveAt } from './water.js';
import { ground, seaName, spot, theSea } from './world.js';
import { craft } from './craft.js';

// the animals among them, the ones that swim like animals, how near the surface each stays, and how big you must be to scare one
const WILD = new Set(['turtle', 'manta', 'jelly', 'gull', 'atolla', 'squid', 'seal', 'walrus', 'bear', 'sealion']),
  SWIMS = new Set(['turtle', 'manta', 'squid', 'seal', 'walrus', 'bear', 'sealion']),
  TOP = { manta: -2, bear: -0.42 },
  BIG = { walrus: 5, bear: 99, sealion: 2.6 };
export const KNOWN = {
  trawler: ['Fishing trawler', 'It drags a funnel of net behind it. Keep clear: sharks and dolphins get caught in nets like this by accident.'],
  research: ['Research ship', 'Scientists on board lower instruments on a winch to measure the sea all the way down.'],
  yacht: ['Sailing yacht', 'The heavy keel underneath keeps it upright when the wind leans on the sails.'],
  dinghy: ['Dive boat', 'The white and blue flag means divers are down and other boats must keep clear.'],
  cargo: ['Container ship', 'Listen to it from below. Ship noise carries a long way and can drown out the calls of whales.'],
  brig: ['Pirate ship', 'A two-masted brig under the black flag, the kind of ship that raided the Caribbean around 1720.'],
  submarine: ['Patrol submarine', 'It runs slowly and quietly and listens, a bit like a whale does.'],
  submersible: ['Research submersible', 'The crew sit inside a thick clear dome that keeps the pressure of the deep out.'],
  diver: ['Research divers', 'They count animals and take pictures. Come close and they will film you.'],
  wreck: ['Pirate wreck', 'Shipworms ate most of the wood. The gold still shines, because gold never rusts.'],
  turtle: ['Green turtle', 'It breathes air like you would, but can rest under water for hours on one breath.'],
  manta: ['Reef manta ray', 'The spots on its belly are different on every manta, so scientists use them as a name tag.'],
  snailfish: ['Hadal snailfish', 'Soft, pale and without scales. A chemical in its body keeps the pressure from crushing it, but that trick runs out at about 8,200 m. That may be why no fish lives any deeper.'],
  walrus: ['Walrus', 'It feeds on the sea floor, feeling for clams with about 450 stiff whiskers and sucking the meat out of the shell. Males and females both have tusks.'],
  bear: ['Polar bear', 'Its scientific name means sea bear. It paddles with its front paws and steers with the hind legs. One tagged female swam 687 km in nine days without a rest.'],
  sealion: ['California sea lion', 'Unlike a true seal it has ear flaps and swims with its long front flippers, as if flying. It is curious and will often come and circle a swimmer.'],
  squid: ['Giant squid', 'Its eyes are as big as dinner plates, the largest of any animal. They are probably for spotting a sperm whale coming, by the glow it stirs up in the dark.'],
  seal: ['Ringed seal', 'It keeps its breathing holes open all winter by scraping at the ice with its claws. It is the main food of the polar bear.'],
  atolla: ['Atolla jellyfish', 'Red looks black down here, so it is as good as invisible. When something grabs it, it sets off rings of blue light that can be seen from far away, maybe to call in something bigger.'],
  gull: ['Seabirds', 'Birds circling over one spot often mean that hunters below are pushing a school of fish up to the surface.'],
  jelly: ['Jellyfish', 'No brain, no heart and no bones. Jellyfish were here long before the dinosaurs.'],
};
// which ships turn up where, and how deep the sea has to be under them
const SHIPS = {
  dive: { sea: ['coral', 'kelp'], floor: [7, 42] },
  brig: { sea: ['coral'], floor: [9, 9999], v: 2.6 },
  yacht: { sea: ['coral', 'kelp'], floor: [6, 9999], v: 3 },
  trawler: { sea: ['kelp', 'ice'], floor: [30, 9999], v: 1.9 },
  research: { sea: ['kelp', 'ice', 'coral'], floor: [24, 9999], v: 1.6 },
  cargo: { sea: ['coral', 'kelp'], floor: [90, 9999], v: 6.5 },
  submarine: { sea: ['coral', 'kelp', 'ice'], floor: [130, 9999], v: 3.2 },
  submersible: { sea: ['coral', 'kelp', 'ice'], floor: [160, 9999], v: 0.5 },
};
const NEWS = {
  dive: 'There are divers in the water up ahead.',
  brig: 'A sailing ship is heading your way. Look up.',
  yacht: 'A yacht is sailing your way. Look up.',
  trawler: 'Engine noise. A trawler is heading your way.',
  research: 'Engine noise. A research ship is heading your way.',
  cargo: 'A deep drone fills the water. A very big ship is coming.',
  submarine: 'Something huge is moving through the water up ahead.',
  submersible: 'There are lights in the dark up ahead.',
};
const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z),
  D = v3(),
  Q = v3(),
  R = new THREE.Euler();
const rand = (a, b) => a + Math.random() * (b - a);

export class Traffic {
  constructor(scene, fx, small) {
    this.scene = scene;
    this.fx = fx;
    this.small = small;
    this.all = [];
    this.wait = 3;
    this.calm = 2;
    this.last = [];
  }
  use() {
    for (const o of this.all) o.mesh.removeFromParent();
    this.all = [];
    this.wait = 3;
    this.calm = 1.5;
    const sea = seaName();
    // one old wreck lies where a reef diver can find it
    if (sea === 'coral') {
      let best = null;
      for (const f of [19, 24, 29, 34]) for (let s = -0.5; s <= 0.5; s += 0.04) {
        const [x, z] = spot('coral', f, s);
        for (let q = 0; q < 6; q++) {
          // how rough the ground is under a ship lying this way
          const a = (q / 6) * Math.PI, c = Math.cos(a), n = Math.sin(a), g = ground(x, z);
          let rough = 0;
          for (const [u, w] of [[-13, 0], [13, 0], [0, -4], [0, 4], [-8, 3], [8, -3]]) rough = Math.max(rough, Math.abs(ground(x + n * u + c * w, z + c * u - n * w) - g));
          if (!best || rough < best[0]) best = [rough, x, z, a];
        }
      }
      const [, x, z, a] = best,
        g = u => ground(x + Math.sin(a) * u, z + Math.cos(a) * u),
        low = (g(-11) + g(11) + g(0)) / 3;
      this.wreck = this.put('brig', 1, x, low + 2.35, z, a, { id: 'wreck', still: true, tilt: [Math.atan2(g(11) - g(-11), 22), -0.24] });
    }
  }
  put(kind, k, x, y, z, yaw, o = {}) {
    const mesh = craft(kind, k),
      s = mesh.userData;
    this.scene.add(mesh);
    const n = { kind, id: kind, mesh, L: s.L, B: s.B, D: s.D, under: !!s.under, pos: mesh.position, yaw, pitch: 0, roll: 0, v: 0, age: 0, spin: 0, anim: Math.random() * 40, t: Math.random() * 3, foam: 0, ...o };
    n.pos.set(x, y, z);
    this.all.push(n);
    return n;
  }
  // choose something that has not been seen for a while and that fits the water here
  ship(me) {
    const sea = seaName(),
      deep = -me.pos.y;
    const fits = Object.entries(SHIPS).filter(([k, s]) => {
      if (!s.sea.includes(sea) || this.last.slice(-3).includes(k)) return false;
      if (sea === 'ice' && !['submarine', 'submersible'].includes(k)) return false;
      const f = me.floor + deep;
      if (f < s.floor[0] || (k === 'dive' ? f > s.floor[1] + 30 : f > s.floor[1])) return false;
      if (k === 'submersible') return deep > 110;
      if (k === 'submarine') return deep > 25 && deep < 420;
      return deep < 110;
    });
    if (!fits.length) return false;
    // whatever has waited longest goes first; if the water ahead does not suit it, try the next one
    fits.sort((a, b) => this.last.lastIndexOf(a[0]) - this.last.lastIndexOf(b[0]) || Math.random() - 0.5);
    for (const [k, s] of fits)
      for (let go = 0; go < 7; go++)
        if (this.launch(me, k, s, me.yaw + rand(-0.5, 0.5) * (1 + go * 0.8))) {
          this.last.push(k);
          this.news = NEWS[k];
          return true;
        }
    return false;
  }
  launch(me, k, s, ahead) {
    const at = r => [me.pos.x + Math.sin(ahead) * r, me.pos.z + Math.cos(ahead) * r];
    if (k === 'dive') {
      for (let r = 38; r < 130; r += 7) {
        const [x, z] = at(r),
          f = -ground(x, z);
        if (f < 7 || f > 42) continue;
        this.put('dinghy', undefined, x, 0, z, rand(0, TAU), { still: true });
        const y = -Math.min(f - 1.8, 24);
        for (let i = 0; i < 3; i++) this.put('diver', i, x + rand(-5, 5), y + i * 0.9, z + rand(-5, 5), rand(0, TAU), { home: v3(x, y, z), v: 0.35, air: rand(0, 3) });
        return true;
      }
      return false;
    }
    if (k === 'submersible') {
      const [x, z] = at(34);
      this.put(k, undefined, x, Math.max(me.pos.y + rand(-6, 4), ground(x, z) + 3.2), z, ahead + rand(1.2, 2.4), { v: s.v });
      return true;
    }
    // set a course that passes close by where you are heading
    const far = k === 'submarine' ? 95 : k === 'cargo' ? 230 : 115,
      [x, z] = at(far),
      side = (Math.random() < 0.5 ? -1 : 1) * (k === 'cargo' ? 34 : k === 'submarine' ? 17 : 13),
      yaw = Math.atan2(me.pos.x - x, me.pos.z - z) + Math.atan2(side, far);
    for (const u of [0, 0.5, 1.2, 1.7]) if (-ground(x + Math.sin(yaw) * far * u, z + Math.cos(yaw) * far * u) < s.floor[0] * 0.75) return false;
    const f = -ground(x, z);
    this.put(k, undefined, x, k === 'submarine' ? -clamp(-me.pos.y + rand(-4, 10), 32, Math.max(f - 25, 32)) : 0, z, yaw, { v: s.v, speed: s.v });
    return true;
  }
  creature(me) {
    const sea = seaName(),
      old = theSea().old,
      deep = -me.pos.y,
      a = me.yaw + rand(-0.8, 0.8),
      r = rand(24, 40),
      x = me.pos.x + Math.sin(a) * r,
      z = me.pos.z + Math.cos(a) * r,
      f = -ground(x, z),
      can = [];
    if (f < 2.5) return;
    if (sea === 'coral' && deep < 45) can.push('turtle', 'turtle', 'manta');
    if (sea === 'kelp' && deep < 30) can.push('turtle');
    const count = k => this.all.filter(o => o.kind === k).length;
    if (deep < 260 && f > 6 && count('jelly') < (this.small ? 10 : 18)) can.push('jelly');
    if (deep > 450 && f - deep > 5 && count('atolla') < 9) can.push('atolla');
    if (deep > 400 && deep < 1300 && f - deep > 10 && !old && !this.all.some(o => o.kind === 'squid')) can.push('squid');
    if (sea === 'ice' && deep < 80) can.push('seal', 'seal', 'walrus');
    if (sea === 'ice' && deep < 30 && !this.all.some(o => o.kind === 'bear')) can.push('bear');
    if (sea === 'kelp' && deep < 45 && !old && this.all.filter(o => o.kind === 'sealion').length < 3) can.push('sealion', 'sealion');
    if (deep < 60 && !old && sea !== 'ice' && !this.all.some(o => o.kind === 'gull')) can.push('gull');
    // the rarer animals get a fair chance before the common ones fill the sea
    const rare = ['squid', 'sealion', 'walrus', 'bear'].filter(k => can.includes(k) && !count(k)),
      k = rare.length && Math.random() < 0.4 ? rare[Math.floor(Math.random() * rare.length)] : can[Math.floor(Math.random() * can.length)];
    if (!k) return;
    const y = -clamp(deep + rand(-4, 4), 1.4, f - 1);
    if (k === 'atolla') for (let i = 0; i < 3; i++) this.put(k, undefined, x + rand(-9, 9), y + rand(-5, 5), z + rand(-9, 9), rand(0, TAU), { v: 0.04, lit: 0 });
    else if (k === 'jelly') for (let i = 0; i < (this.small ? 5 : 9); i++) this.put(k, undefined, x + rand(-7, 7), Math.min(y + rand(-4, 4), -0.8), z + rand(-7, 7), rand(0, TAU), { v: 0.06 });
    else if (k === 'gull') for (let i = 0; i < 5; i++) this.put(k, undefined, x + rand(-20, 20), rand(6, 16), z + rand(-20, 20), rand(0, TAU), { v: rand(7, 10), circle: rand(0.12, 0.28) * (i % 2 ? 1 : -1) });
    else for (let i = 0; i < ({ manta: 2, seal: 2, walrus: 2, sealion: 3 }[k] || 1); i++) this.put(k, undefined, x + i * 4, k === 'bear' ? TOP.bear : Math.max(Math.min(y, k === 'manta' ? -3 : -1.2), -f + 1), z + i * 3, a + Math.PI + rand(-0.9, 0.9), { v: { manta: 1.1, seal: 1.4, squid: 0.35, walrus: 1.1, bear: 1.2, sealion: 2.4 }[k] || 0.7 });
  }
  update(me, cam, dt, steps) {
    const T = dt * steps,
      old = theSea().old;
    if ((this.wait -= dt * Math.min(steps, 4)) < 0) {
      const big = this.all.filter(o => o.id !== 'wreck' && (SHIPS[o.kind] || o.kind === 'dinghy')).length;
      this.wait = 4;
      if (!old && big < 1 && me.pos.y > -1300 && this.ship(me)) this.wait = 26;
    }
    if ((this.calm -= dt * Math.min(steps, 4)) < 0) {
      this.calm = rand(7, 13);
      if (this.all.filter(o => WILD.has(o.kind)).length < 24 && (me.pos.y > -260 || me.pos.y < -450)) this.creature(me);
    }
    let noise = 0;
    for (let i = this.all.length - 1; i >= 0; i--) {
      const o = this.all[i],
        d = Math.hypot(o.pos.x - me.pos.x, o.pos.z - me.pos.z),
        reach = o.id === 'wreck' ? 1e9 : o.kind === 'cargo' ? 420 : o.post ? 160 : WILD.has(o.kind) && o.kind !== 'gull' ? 75 : o.still || o.home ? 150 : 240;
      o.age += dt;
      if (d > reach || (o.under && o.id !== 'wreck' && Math.abs(o.pos.y - me.pos.y) > 170)) {
        o.mesh.removeFromParent();
        this.all.splice(i, 1);
        continue;
      }
      if (o.id === 'wreck') {
        o.mesh.visible = d < 150 && Math.abs(o.pos.y - me.pos.y) < 130;
        if (o.mesh.visible) this.pose(o);
        continue;
      }
      this.move(o, me, T, dt, d);
      this.pose(o);
      const u = o.mesh.material.uniforms;
      u.uAnim.value = o.anim;
      u.uSpin.value = o.spin;
      if (o.speed) noise = Math.max(noise, (o.kind === 'cargo' ? 1.5 : o.kind === 'yacht' || o.kind === 'brig' ? 0 : 0.8) * clamp(1.15 - Math.hypot(d, o.pos.y - me.pos.y) / (o.kind === 'cargo' ? 330 : 130)));
    }
    this.noise = noise;
  }
  move(o, me, T, dt, d) {
    const k = o.kind;
    if (k === 'diver') return this.dive(o, me, dt);
    if (k === 'atolla') {
      // dark until you brush past it, then its lights run round and round for a few seconds
      if (Math.hypot(d, o.pos.y - me.pos.y) < 2.5 + me.L * 0.5) o.lit = 6;
      o.lit = Math.max(o.lit - dt, 0);
      o.mesh.material.uniforms.uGlow.value = o.lit > 0 ? Math.min(o.lit, 1) * (0.55 + 0.45 * Math.sin(o.anim * 14)) : 0.02;
    }
    if (k === 'jelly' || k === 'atolla') {
      o.anim += dt;
      o.pos.y = Math.min(o.pos.y + Math.max(Math.sin(o.anim * 2.1), -0.25) * dt * 0.09 - dt * 0.012, -0.6);
      o.pos.x += Math.sin(o.anim * 0.2) * dt * 0.05;
      o.pitch = 0.25 * Math.sin(o.anim * 0.31);
      o.roll = 0.25 * Math.cos(o.anim * 0.27);
      return;
    }
    if (k === 'gull') {
      o.yaw += o.circle * dt;
      o.roll = ease(o.roll, -o.circle * 2.4, 2, dt);
      o.pos.addScaledVector(D.set(Math.sin(o.yaw), 0, Math.cos(o.yaw)), o.v * dt);
      o.pos.y += Math.sin(o.anim * 0.3) * dt * 0.6;
      o.anim += dt * (Math.sin(o.anim * 0.21) > 0 ? 5 : 0.6); // flap, then glide
      return;
    }
    if (SWIMS.has(k)) {
      o.anim += dt * (o.scared ? 2 : 1) * (k === 'seal' ? 1.6 : 1);
      if (k === 'squid' && o.scared && !(o.ink > 0)) {
        // a cloud of ink, and it is gone
        o.ink = 14;
        this.fx.smoke(o.pos, this.small ? 30 : 50, 0.9, 0.02);
      }
      if (o.ink > 0) o.ink -= dt;
      o.t -= dt;
      if (o.t < 0) {
        o.t = rand(3, 7);
        o.want = o.yaw + rand(-0.6, 0.6);
        o.level = o.pos.y + rand(-2, 2);
      }
      if (o.post) {
        // waiting its turn: slow circles over the cleaning station
        const q = Math.atan2(o.pos.x - o.post.x, o.pos.z - o.post.z),
          r = Math.hypot(o.pos.x - o.post.x, o.pos.z - o.post.z);
        o.want = q + (1.57 + (r > 7 ? 0.7 : r < 5 ? -0.5 : 0)) * o.side;
        o.level = o.post.y + 5;
      }
      // give a big hunter some room
      const near = Math.hypot(d, o.pos.y - me.pos.y);
      o.scared = (near < (k === 'squid' ? 6 : 2.5) + me.L && me.L > (BIG[k] || 1.6)) || o.ink > 9;
      if (o.scared) o.want = Math.atan2(o.pos.x - me.pos.x, o.pos.z - me.pos.z);
      else if (k === 'sealion' && near < 30) {
        // curious: it comes over and loops around you
        o.want = Math.atan2(me.pos.x - o.pos.x, me.pos.z - o.pos.z) + (near < 5 + me.L ? 1.9 : 0.7) * (o.side ??= Math.random() < 0.5 ? -1 : 1);
        o.level = me.pos.y + Math.sin(o.anim * 0.4) * 2;
      }
      if (k === 'bear') o.level = TOP.bear;
      const g = ground(o.pos.x + Math.sin(o.yaw) * 3, o.pos.z + Math.cos(o.yaw) * 3);
      if (g > o.pos.y - 0.6) o.want = o.yaw + 1.2;
      const dy = turn((o.want ?? o.yaw) - o.yaw);
      o.yaw += clamp(dy, -0.5, 0.5) * dt * (o.scared ? 2 : k === 'sealion' ? 2.6 : 0.9);
      o.roll = ease(o.roll, -clamp(dy, -0.6, 0.6) * 0.8, 1.5, dt);
      const y = clamp(o.level ?? o.pos.y, g + 0.9, TOP[k] ?? -0.7);
      o.pitch = ease(o.pitch, clamp((y - o.pos.y) * 0.2, -0.35, 0.35), 1.2, dt);
      const v = o.v * (o.scared ? (k === 'squid' ? 12 : 2.2) : 1) * (0.8 + 0.3 * Math.sin(o.anim * 1.5));
      o.pos.addScaledVector(D.set(Math.sin(o.yaw) * Math.cos(o.pitch), Math.sin(o.pitch), Math.cos(o.yaw) * Math.cos(o.pitch)), v * dt);
      return;
    }
    // ships, boats and submarines
    o.anim += dt;
    if (o.speed) {
      // never steam up a beach
      const a = o.L * 0.8 + 25,
        g = ground(o.pos.x + Math.sin(o.yaw) * a, o.pos.z + Math.cos(o.yaw) * a);
      if (g > o.pos.y - o.D - 4) o.veer = (o.veer || (Math.random() < 0.5 ? -1 : 1)) * 1;
      else o.veer = 0;
      o.yaw += o.veer * dt * 0.16;
      if (k === 'submarine') o.pos.y = ease(o.pos.y, Math.max(o.pos.y, g + 22), 0.3, dt);
      const v = o.speed * lerp(1, 1, 1);
      o.spin += T * (k === 'cargo' ? 7 : k === 'submarine' ? 4 : 11);
      o.pos.x += Math.sin(o.yaw) * v * T;
      o.pos.z += Math.cos(o.yaw) * v * T;
      if (!o.under && (o.foam -= dt) < 0 && d < 170) {
        o.foam = 0.16;
        const s = o.L * 0.5;
        for (const w of [-1, 1]) {
          Q.set(o.pos.x + Math.sin(o.yaw) * s * 0.86 + Math.cos(o.yaw) * w * o.B * 0.22, 0, o.pos.z + Math.cos(o.yaw) * s * 0.86 - Math.sin(o.yaw) * w * o.B * 0.22);
          Q.y = waveAt(Q.x, Q.z);
          this.fx.wash?.(Q, o.yaw + w * 1.2, v * 0.45, Math.min(0.5 + o.B * 0.06, 2.2));
        }
        if (k !== 'yacht' && k !== 'brig') {
          Q.set(o.pos.x - Math.sin(o.yaw) * s * 0.92, -o.D * 0.6, o.pos.z - Math.cos(o.yaw) * s * 0.92);
          this.fx.bubbles(Q, 4, 0.4 + o.B * 0.12);
        }
      }
    } else if (k === 'submersible') {
      // it works its way along, then turns its lights and its crew towards you
      const to = Math.atan2(me.pos.x - o.pos.x, me.pos.z - o.pos.z),
        near = Math.hypot(d, o.pos.y - me.pos.y);
      o.yaw += clamp(turn(to - o.yaw), -0.25, 0.25) * dt * (near < 40 ? 1 : 0.2);
      o.spin += dt * 9;
      const g = ground(o.pos.x, o.pos.z);
      if (near > 9 + me.L) {
        o.pos.x += Math.sin(o.yaw) * o.v * T;
        o.pos.z += Math.cos(o.yaw) * o.v * T;
      }
      o.pos.y = Math.max(ease(o.pos.y, clamp(me.pos.y, g + 3, -8), 0.05, dt), g + 1.8);
      o.pitch = 0.03 * Math.sin(o.anim * 0.4);
      if (Math.random() < dt * 0.6) this.fx.bubbles(Q.copy(o.pos).setY(o.pos.y + 1.2), 4, 0.3);
    }
    if (!o.under) {
      // ride the waves: a long hull averages them out
      const s = Math.min(o.L * 0.32, 26),
        fx = Math.sin(o.yaw),
        fz = Math.cos(o.yaw),
        a = waveAt(o.pos.x + fx * s, o.pos.z + fz * s),
        b = waveAt(o.pos.x - fx * s, o.pos.z - fz * s),
        w = Math.min(o.B * 0.4, 6),
        l = waveAt(o.pos.x + fz * w, o.pos.z - fx * w),
        r = waveAt(o.pos.x - fz * w, o.pos.z + fx * w),
        soft = 1 / (1 + o.L * 0.02);
      o.pos.y = ease(o.pos.y, ((a + b + l + r) / 4) * soft, 3, dt);
      o.pitch = ease(o.pitch, Math.atan2(a - b, 2 * s) * soft, 2.5, dt);
      o.roll = ease(o.roll, Math.atan2(l - r, 2 * w) * 0.6 * soft + (k === 'yacht' ? 0.2 : k === 'brig' ? 0.06 : 0), 1.6, dt);
    }
  }
  dive(o, me, dt) {
    const near = o.pos.distanceTo(me.pos);
    o.t -= dt;
    if (!o.goal || o.t < 0) {
      o.t = rand(5, 11);
      const a = rand(0, TAU),
        r = rand(2, 9),
        x = o.home.x + Math.cos(a) * r,
        z = o.home.z + Math.sin(a) * r;
      o.goal = v3(x, Math.max(o.home.y + rand(-1, 2.5), ground(x, z) + 0.9), z);
    }
    let speed = o.v;
    D.copy(o.goal).sub(o.pos);
    const wary = 1.8 + me.L * 0.8;
    if (near < wary && me.L > 1.3) {
      // something big is right here: back off, but keep the eyes on it
      D.copy(o.pos).sub(me.pos);
      speed = 0.55;
      o.look = 1;
    } else if (near < 15) {
      D.copy(me.pos).sub(o.pos);
      speed = near > wary + 2.5 ? 0.3 : 0;
      o.look = 1;
    } else o.look = 0;
    const l = D.length() || 1,
      go = l > 0.6 ? speed : 0;
    o.speedNow = ease(o.speedNow ?? 0, go, 1.2, dt);
    o.pos.addScaledVector(D, (o.speedNow * dt) / l);
    o.pos.y = Math.min(Math.max(o.pos.y, ground(o.pos.x, o.pos.z) + 0.7), -1.2);
    if (o.look) D.copy(me.pos).sub(o.pos);
    const y = Math.atan2(D.x, D.z),
      p = Math.atan2(D.y, Math.hypot(D.x, D.z));
    o.yaw += clamp(turn(y - o.yaw), -1, 1) * dt * 1.3;
    o.pitch = ease(o.pitch, clamp(p, -0.6, 0.6) + (o.speedNow < 0.1 ? 0.35 : 0), 1.4, dt);
    o.roll = 0.08 * Math.sin(o.anim * 0.5);
    o.anim += dt * (0.5 + o.speedNow * 1.9);
    // breathing out through the regulator, about every four seconds
    o.air -= dt;
    if (o.air < 0) {
      o.air = 3.6 + Math.random();
      Q.set(0, 0.05, 0.6).applyEuler(R.set(-o.pitch, o.yaw, 0, 'YXZ')).add(o.pos);
      this.fx.bubbles(Q, 14, 0.13);
    }
  }
  pose(o) {
    o.mesh.rotation.set(-o.pitch - (o.tilt?.[0] || 0), o.yaw, o.roll + (o.tilt?.[1] || 0), 'YXZ');
  }
  // solid things push you aside
  bump(me) {
    let hit = 0;
    for (const o of this.all) {
      if (WILD.has(o.kind) || o.kind === 'diver') continue;
      const dx = me.pos.x - o.pos.x,
        dz = me.pos.z - o.pos.z;
      if (Math.abs(dx) + Math.abs(dz) > o.L) continue;
      const c = Math.cos(o.yaw),
        s = Math.sin(o.yaw),
        x = dx * c - dz * s,
        z = dx * s + dz * c,
        y = me.pos.y - o.pos.y,
        t = z / (o.L * 0.5);
      if (Math.abs(t) > 1) continue;
      const r = me.half * 0.9 + Math.min(me.L * 0.04, 0.3),
        w = (o.B / 2) * (1 - Math.abs(t) ** 3) + r,
        up = (o.under ? o.D : 1.2) + r,
        dn = o.D * (o.under ? 1 : smooth(1, 0.7, Math.abs(t))) + r;
      if (Math.abs(x) > w || y > up || y < -dn) continue;
      const side = w - Math.abs(x),
        below = y + dn;
      if (below < side || (!o.under && y > -o.D * 0.4 && below < side * 1.5)) {
        me.pos.y -= below;
        if (me.vel.y > 0) me.vel.y *= -0.1;
      } else {
        const q = Math.sign(x || 1) * side;
        me.pos.x += q * c;
        me.pos.z -= q * s;
      }
      hit = 1;
    }
    return hit;
  }
}
