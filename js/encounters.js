// Things that happen out there: hunts you can swim into, and a place on the deep sea floor worth finding.
import * as THREE from '../vendor/three.module.min.js';
import { TAU, clamp } from './util.js';
import { RIDE, STREAMS, ground, seaName, spot, theSea } from './world.js';
import { BY } from './species.js';
import { Shoal } from './life.js';
import { craft } from './craft.js';

// what the logbook says about each: its name, the fact you are told when you get there, and how to find it
export const PLACES = {
  baitball: ['Bait ball', 'Hunters have herded a school of fish up against the surface, where it cannot get away downwards. They take turns to rush through it.', 'Watch for seabirds circling over open water off the reef or the kelp.'],
  bubblenet: ['Bubble net', 'Humpbacks swim a circle under a school of fish and blow a wall of bubbles around it. The fish will not cross the bubbles, so the whales come up the middle with their mouths open.', 'Humpbacks feed like this off the kelp coast. Watch for seabirds circling.'],
  chase: ['Orca chase', 'A family of orcas is running down a minke whale. A minke that can keep up its speed in open water usually gets away. One that gets cornered in a bay does not.', 'Orcas hunt off the kelp coast, out over deep water.'],
  vent: ['Hot vent', 'Sea water that has seeped down to hot rock comes back out at up to 400 °C, black with metals. Bacteria live on the chemicals in it instead of on sunlight, and the tube worms live on the bacteria.', 'Black smokers stand on the deep sea floor of every sea of today, deeper than the whale fall.'],
  trench: ['The trench', 'The pressure down here is more than 800 times the air you breathe. The deepest fish ever filmed was a snailfish at 8,336 m, in a trench off Japan in 2022.', 'A research submersible waits about 900 m down on the side of the reef island away from the open sea. Swim up to it for a ride to the bottom.'],
  cleaning: ['Cleaning station', 'Cleaner wrasse keep shop on one coral head, and big fish come to have parasites and dead skin picked off. Mantas return to the same station for years and wait their turn.', 'On the reef about 16 m down. Look for mantas circling over one big coral head.'],
  current: ['Current', 'Currents run along the edge of the land like rivers in the sea. The East Australian Current moves at up to 7 km/h, and turtles, sharks and whales ride such streams to save effort.', 'Over sea floor about 60 m deep, to one side of where you start, in the reef sea and off the kelp coast.'],
  storm: ['Storm', 'Waves only stir the top of the sea. At a depth of half the length of a wave the motion is almost gone, so 30 m down a storm passes nearly unfelt.', 'Stay in the reef sea or off the kelp coast for a while and one will come in. Storms and currents must be on in Settings.'],
  whalefall: ['Whale fall', 'A dead whale feeds the deep sea for decades. Sleeper sharks and hagfish strip it first, then worms that eat nothing but bone move in.', 'One lies on the deep sea floor in every sea of today. Only deep divers can reach it.'],
};
// how deep each whale lies, and which way from the middle of the sea
const VENTS = { coral: [1450, 0.3], kelp: [1150, 0.12], ice: [900, 0.2] },
  FALLS = { coral: [1000, -0.3, 'sixgill'], kelp: [620, 0, 'sixgill'], ice: [430, -0.45, 'greenland'] },
  // what goes on in which sea, and how deep the water has to be for it
  EVENTS = { coral: ['bait'], kelp: ['bait', 'net', 'chase'] },
  FLOOR = { bait: 25, net: 45, chase: 70 },
  HUNT = { coral: ['scad', 'spinner', 'spinner', 'silky', 'spinner'], kelp: ['sardine', 'common', 'common', 'blue', 'common'] };
const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z),
  rand = (a, b) => a + Math.random() * (b - a),
  P = v3();

export class Encounters {
  constructor(scene, life, traffic, fx, small, met, wild = () => true) {
    this.wild = wild;
    Object.assign(this, { scene, life, traffic, fx, small, met });
    this.ball = new Shoal(scene, small ? 170 : 300, 9);
    this.ball.ball = true;
    this.wrasse = new Shoal(scene, 22, 8);
    this.wrasse.ball = true;
    this.turn = Math.floor(rand(0, 6));
    this.fall = null;
    this.use();
  }
  use() {
    this.ball.gone = 0;
    this.ball.mesh.visible = false;
    this.kind = null; // what is going on now: bait, net or chase
    this.clock = 0;
    this.next = rand(35, 60);
    this.mark = null;
    if (this.fall) this.fall.mesh?.removeFromParent();
    if (this.vent) this.vent.mesh?.removeFromParent();
    if (this.clean) this.clean.mesh?.removeFromParent();
    this.wrasse.gone = 0;
    this.wrasse.mesh.visible = false;
    this.clean = null;
    if (seaName() === 'coral') {
      const [cx, cz] = spot('coral', 16, 0.35);
      this.clean = { pos: v3(cx, ground(cx, cz), cz), floor: Math.round(-ground(cx, cz)), mesh: null };
    }
    this.fall = this.vent = null;
    const f = FALLS[seaName()];
    if (!f) return;
    // the flattest of a few spots at that depth
    let best = null;
    for (let s = -0.06; s <= 0.06; s += 0.02) for (const d of [-25, 0, 25]) {
      const [x, z] = spot(seaName(), f[0] + d, f[1] + s),
        g = ground(x, z);
      let rough = 0;
      for (const [u, w] of [[-6, 0], [6, 0], [0, -6], [0, 6]]) rough = Math.max(rough, Math.abs(ground(x + u, z + w) - g));
      if (!best || rough < best[0]) best = [rough, x, z];
    }
    const [, x, z] = best;
    let yaw = 0,
      low = 1e9;
    for (let a = 0; a < Math.PI; a += 0.26) {
      const d = Math.abs(ground(x + Math.sin(a) * 5, z + Math.cos(a) * 5) - ground(x - Math.sin(a) * 5, z - Math.cos(a) * 5));
      if (d < low) [low, yaw] = [d, a];
    }
    const side = ground(x + Math.cos(yaw) * 2, z - Math.sin(yaw) * 2) - ground(x - Math.cos(yaw) * 2, z + Math.sin(yaw) * 2),
      along = ground(x + Math.sin(yaw) * 5, z + Math.cos(yaw) * 5) - ground(x - Math.sin(yaw) * 5, z - Math.cos(yaw) * 5);
    const w = VENTS[seaName()],
      [vx, vz] = spot(seaName(), w[0], w[1]);
    this.vent = { pos: v3(vx, ground(vx, vz), vz), floor: Math.round(-ground(vx, vz)), mesh: null };
    this.fall = { pos: v3(x, ground(x, z), z), yaw, tilt: [Math.atan2(along, 10), Math.atan2(side, 4)], floor: Math.round(-ground(x, z)), eater: f[2], fed: false, mesh: null };
  }
  // where the current runs, for the arrow
  stream() {
    const s = STREAMS[seaName()],
      [x, z] = spot(seaName(), s.floor, s.side),
      pos = v3(x, -18, z);
    return { pos, floor: 18, id: 'current', d: pos.distanceTo(this.me.pos), what: 'Water on the move', near: 45 };
  }
  // something starts a little way ahead of you, if the water there is deep enough for it
  begin(me, yaw) {
    const list = EVENTS[seaName()],
      a = yaw + rand(-0.5, 0.5),
      r = rand(62, 80),
      x = me.pos.x + Math.sin(a) * r,
      z = me.pos.z + Math.cos(a) * r;
    for (let i = 0; i < list.length; i++) {
      const kind = list[(this.turn + i) % list.length];
      if (-ground(x, z) < FLOOR[kind]) continue;
      this.turn += i + 1;
      this.kind = kind;
      this.clock = 0;
      this[kind](me, x, z, a);
      return true;
    }
    return false;
  }
  school(fish, x, z, a) {
    const b = this.ball;
    b.fill(fish, x, -5.5, z, a);
    b.gone = 1;
    b.mesh.visible = true;
    b.go.set(Math.sin(a + 1.5), 0, Math.cos(a + 1.5));
    this.plop = 1;
    for (let i = 0; i < 5; i++) {
      const q = rand(0, TAU),
        R = rand(14, 26),
        v = rand(7, 9);
      this.traffic.put('gull', undefined, x + Math.sin(q) * R, rand(6, 15), z + Math.cos(q) * R, q + Math.PI / 2, { v, circle: v / R });
    }
  }
  // a ball of fish under the birds, with dolphins and a shark working it
  bait(me, x, z, a) {
    const sea = seaName(),
      [fish, ...who] = HUNT[sea];
    this.school(fish, x, z, a);
    who.slice(0, this.small ? 3 : 4).forEach((id, i) => {
      const q = (i / 4) * TAU + rand(0, 1),
        R = 9 + BY[id].len * 1.5;
      this.life.add(BY[id], v3(x + Math.sin(q) * R, -5 - i * 1.3, z + Math.cos(q) * R), q + 1.6, { sea, hunt: this.ball, side: i % 2 ? 1 : -1, t: 4 + i * 3.5 + rand(0, 3), nosy: 0, off: v3(0, rand(-4, 4), 0) });
    });
  }
  // humpbacks circle under the fish blowing bubbles, then come up the middle together
  net(me, x, z, a) {
    this.school('sardine', x, z, a);
    this.ball.go.set(0, 0, 0);
    const many = this.small ? 2 : 3,
      sp = BY.humpback;
    this.whales = [];
    this.phase = 'ring';
    this.pt = 0;
    for (let i = 0; i < many; i++) {
      const q = (i / many) * TAU;
      this.life.add(sp, v3(x + Math.sin(q) * 14, -13 - i, z + Math.cos(q) * 14), q + Math.PI / 2, {
        sea: seaName(), nosy: 0, keep: 1,
        plan: (n, D) => {
          const b = this.ball,
            c = b.anchor,
            p = n.b.pos;
          if (this.kind !== 'net' || !b.gone) return null;
          const q = Math.atan2(p.x - c.x, p.z - c.z) + 0.55,
            far = Math.hypot(p.x - c.x, p.z - c.z);
          n.far = far;
          n.blowing = this.phase === 'ring' && this.pt > 1 && far < 18;
          if (this.phase === 'lunge' && !n.out) {
            if (p.y > -1.6) {
              n.out = true;
              if (far < 9) this.burst = true;
            }
            return D.set(c.x + Math.sin(i * 2.1) * 2.5, 5, c.z + Math.cos(i * 2.1) * 2.5).sub(p).normalize(), 2.4;
          }
          // round the ring, and back down to it after a lunge
          return D.set(c.x + Math.sin(q) * 12, -11.5, c.z + Math.cos(q) * 12).sub(p).normalize(), this.phase === 'ring' ? 1.25 : 0.9;
        },
      }).then(n => n && this.whales.push(n));
    }
  }
  // orcas after a minke whale, which runs for it along the surface
  chase(me, x, z, a) {
    const sea = seaName(),
      many = this.small ? 3 : 4,
      E = (this.run = { yaw: a - Math.PI / 2, prey: null });
    this.life.add(BY.minke, v3(x, -5, z), E.yaw, {
      sea, nosy: 0, keep: 1,
      plan: (n, D, dt) => {
        if (this.kind !== 'chase') return null;
        const p = n.b.pos,
          t = this.clock;
        // run in a long weaving line, and turn back out to sea when the water gets shallow
        E.yaw -= (0.07 + Math.sin(t * 0.3) * 0.05 + (ground(p.x + Math.sin(E.yaw) * 40, p.z + Math.cos(E.yaw) * 40) > -45 ? 0.5 : 0)) * dt;
        D.set(Math.sin(E.yaw), clamp((-4.5 + 3 * Math.sin(t * 0.45) - p.y) / 6, -0.4, 0.4), Math.cos(E.yaw));
        return t > 70 ? 2.7 : 1.9;
      },
    }).then(n => (E.prey = n));
    for (let i = 0; i < many; i++) {
      const back = 14 + i * 5,
        side = (i % 2 ? 1 : -1) * (3 + i * 1.5);
      this.life.add(BY.orca, v3(x - Math.sin(E.yaw) * back + Math.cos(E.yaw) * side, -4 - i, z - Math.cos(E.yaw) * back - Math.sin(E.yaw) * side), E.yaw, {
        sea, nosy: 0, keep: 1,
        plan: (n, D) => {
          const m = E.prey;
          // after a minute and a half at this pace the orcas let it go
          if (this.kind !== 'chase' || !m || this.clock > 85) return null;
          P.copy(m.b.pos).addScaledVector(m.dir, -(5 + i * 2.5));
          P.x += m.dir.z * side;
          P.z -= m.dir.x * side;
          P.y = Math.min(P.y - 1 + i * 0.5, -1.5);
          const far = D.copy(P).sub(n.b.pos).length();
          D.normalize().lerp(m.dir, clamp(1 - far / 9, 0, 0.8));
          return clamp((m.b.speed + (far - 1) * 0.3) / n.sp.cruise, 0.6, 3);
        },
      });
    }
  }
  over() {
    this.kind = null;
    this.ball.gone = 0;
    this.ball.mesh.visible = false;
    this.next = rand(90, 170);
  }
  update(me, yaw, dt, steps) {
    this.mark = null;
    this.me = me;
    const b = this.ball,
      f = this.fall,
      T = dt * steps;
    this.clock += T;
    if (this.kind === 'chase') {
      const m = this.run.prey;
      if (m && this.life.all.includes(m) && this.clock < 100) this.mark = { id: 'chase', x: m.b.pos.x, y: m.b.pos.y, z: m.b.pos.z, what: 'Whales moving fast near the surface', near: 28 };
      else if (m || this.clock > 40) this.over();
    } else if (this.kind) {
      const d = Math.hypot(b.c.x - me.pos.x, b.c.z - me.pos.z);
      b.update(me, this.life.all, null, dt * Math.min(steps, 2));
      if (this.kind === 'net') {
        if ((this.puff = (this.puff || 0) - T) < 0) {
          this.puff = 0.1;
          for (const n of this.whales) if (n.blowing && d < 120) this.fx.curtain(P.copy(n.b.pos).addScaledVector(n.dir, n.sp.len * 0.35), this.small ? 2 : 3);
        }
        // the ring is blown once every whale is in place, then they all go up, then they gather again
        const w = this.whales,
          set = w.length && w.every(n => n.far < 19);
        if (this.phase !== 'ring' || set) this.pt += T;
        if (this.phase === 'ring' && this.pt > 15) [this.phase, this.pt] = ['lunge', 0];
        else if (this.phase === 'lunge' && (this.pt > 9 || w.every(n => n.out))) [this.phase, this.pt] = ['back', 0];
        else if (this.phase === 'back' && this.pt > 5) {
          [this.phase, this.pt] = ['ring', 0];
          for (const n of w) n.out = false;
        }
        if (this.burst) {
          // the whales break the surface in the middle of the ring
          this.burst = false;
          b.hits += 5;
          if (d < 150) this.fx.splash(v3(b.c.x, 0, b.c.z), 7, 9);
        }
      }
      if (b.hits) {
        // every rush through the ball costs it a few fish
        b.n = b.g.instanceCount = Math.max(b.n - b.hits * (this.small ? 4 : 6), 0);
        b.hits = 0;
        if (d < 110) {
          this.fx.bubbles(b.c, 26, 2.5);
          this.fx.splash(v3(b.c.x + rand(-2, 2), 0, b.c.z + rand(-2, 2)), 2.2, 1.2);
        }
      }
      if ((this.plop -= T) < 0 && d < 110) {
        // fish break the surface to get away
        this.plop = rand(0.7, 2.6);
        this.fx.splash(v3(b.c.x + rand(-3.5, 3.5), 0, b.c.z + rand(-3.5, 3.5)), rand(0.6, 1.4), 0.5);
      }
      // too few left to hold together, or you have gone: it is over
      if (b.n < 40 || !b.gone) this.over();
      else this.mark = { id: this.kind === 'net' ? 'bubblenet' : 'baitball', x: b.anchor.x, y: b.c.y, z: b.anchor.z, what: 'Seabirds circling over something', near: this.kind === 'net' ? 22 : 13 };
    } else if (EVENTS[seaName()] && !theSea().old && me.pos.y > -90 && (this.next -= dt * Math.min(steps, 4)) < 0) this.next = this.begin(me, yaw) ? 0 : 8;
    if (!f) return;
    const d = f.pos.distanceTo(me.pos);
    if (d < 200 && !f.mesh) {
      f.mesh = craft('whalefall');
      f.mesh.position.copy(f.pos);
      f.mesh.rotation.set(-f.tilt[0], f.yaw, f.tilt[1], 'YXZ');
      this.scene.add(f.mesh);
    }
    if (f.mesh) f.mesh.visible = d < 200;
    if (d < 130 && !f.fed) {
      f.fed = true;
      for (let i = 0; i < (this.small ? 1 : 2); i++) {
        const q = rand(0, TAU);
        this.life.add(BY[f.eater], v3(f.pos.x + Math.sin(q) * 9, f.pos.y + 2 + i, f.pos.z + Math.cos(q) * 9), q + 1.6, { sea: seaName(), home: f.pos, nosy: 0 });
      }
    } else if (d > 260) f.fed = false;
    // the black smokers, further down
    const w = this.vent,
      dv = w.pos.distanceTo(me.pos);
    if (dv < 220 && !w.mesh) {
      w.mesh = craft('vent');
      w.mesh.position.copy(w.pos);
      this.scene.add(w.mesh);
    }
    if (w.mesh) w.mesh.visible = dv < 220;
    if (dv < 90 && (this.fume = (this.fume || 0) - T) < 0) {
      this.fume = 0.09;
      for (const [x, y, z] of w.mesh.userData.tops) this.fx.smoke(P.set(w.pos.x + x, w.pos.y + y + 0.2, w.pos.z + z), 1, 0.3, 0.75);
    }
    // the cleaning station on the reef: a coral head, its wrasse, and two mantas waiting their turn over it
    const c = this.clean,
      wr = this.wrasse;
    let dc = 1e9;
    if (c) {
      dc = c.pos.distanceTo(me.pos);
      if (dc < 200 && !c.mesh) {
        c.mesh = craft('bommie');
        c.mesh.position.copy(c.pos);
        this.scene.add(c.mesh);
      }
      if (c.mesh) c.mesh.visible = dc < 200;
      if (dc < 130) {
        if (!this.traffic.all.some(o => o.post === c.pos)) for (const q of [0, 3.3]) this.traffic.put('manta', undefined, c.pos.x + Math.sin(q) * 6, c.pos.y + 5 + q * 0.3, c.pos.z + Math.cos(q) * 6, q + 1.57, { v: 0.8, post: c.pos, side: 1 });
        if (!wr.gone) {
          wr.hold = c.pos.y + 4.6;
          wr.fill('wrasse', c.pos.x, wr.hold, c.pos.z, 0, 22);
        }
      } else if (dc > 180) wr.gone = 0;
      if (wr.gone) {
        wr.anchor.set(c.pos.x, wr.hold, c.pos.z);
        wr.go.set(0, 0, 0);
        wr.update(me, [], null, dt * Math.min(steps, 2));
        if (dc < 14 && !this.met.has('~wrasse')) this.met.add('~wrasse');
      } else wr.mesh.visible = false;
    }
    // the arrow goes to the nearest of these that this animal can reach and has not found
    if (this.mark) return;
    const can = s => (!me.sp.deep || me.sp.deep > s.floor) && !this.met.has('!' + s.id),
      list = [{ ...f, id: 'whalefall', d, what: 'Something pale on the sea floor', near: 12 }, { ...w, id: 'vent', d: dv, what: 'Black smoke rising from the sea floor', near: 14 }, ...(STREAMS[seaName()] && this.wild() ? [this.stream()] : []), ...(c ? [{ ...c, id: 'cleaning', d: dc, what: 'Mantas circling over one coral head', near: 10 }] : []), ...(seaName() === RIDE.sea ? [{ pos: P.set(...RIDE.from), floor: Math.round(-RIDE.from[1]), id: 'trench', d: P.distanceTo(me.pos), what: 'A submersible waiting on the slope', near: -1e9 }] : [])].filter(can).sort((a, b) => a.d - b.d);
    if (list[0]) this.mark = { id: list[0].id, x: list[0].pos.x, y: list[0].pos.y, z: list[0].pos.z, what: list[0].what, floor: list[0].floor, near: list[0].near };
  }
}
