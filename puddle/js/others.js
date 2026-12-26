// Anyone else who has this page open right now swims in the same sea.
// Uses the page's live room when there is one; without it the game simply carries on alone.
import * as THREE from '../../vendor/three.module.min.js';
import { W, clamp, wrap, turn } from './util.js';
import { Puddle, COATS } from './puddle.js';

const num = (v, a, b) => (typeof v === 'number' && Number.isFinite(v) ? clamp(v, a, b) : 0);
const MODES = ['water', 'air', 'land'];

export class Others {
  constructor(scene) {
    this.scene = scene;
    this.room = null;
    this.crowd = new Map();
    this.wait = 0;
    this.onChange = null;
    this.splash = null;
  }
  async join() {
    try {
      const room = await window.claude?.use?.('room');
      if (!room) return;
      this.room = room;
      room.onPeers(
        ({ peers }) => this.meet(peers),
        () => this.meet([]),
      );
    } catch {
      this.room = null;
    }
  }
  meet(peers) {
    const here = new Set();
    for (const p of peers) {
      if (p.sameTab || p.kind !== 'viewer') continue;
      const s = p.presence?.swim;
      if (!s || typeof s !== 'object') continue;
      if (here.size >= 8) break;
      here.add(p.peer);
      let o = this.crowd.get(p.peer);
      if (!o) {
        let h = 0;
        for (const c of String(p.peer)) h = (h * 31 + c.charCodeAt(0)) >>> 0;
        const body = new Puddle(1 + (h % (COATS.length - 1)));
        this.scene.add(body.group);
        o = {
          body,
          s: { pos: new THREE.Vector3(), yaw: 0, pitch: 0, roll: 0, speed: 0, puff: 0, mode: 'water', look: null },
          fresh: true,
          to: null,
        };
        this.crowd.set(p.peer, o);
        this.onChange?.(this.crowd.size, 1);
      }
      o.to = {
        x: num(s.x, -W, W),
        y: num(s.y, -130, 60),
        z: num(s.z, -W, W),
        yaw: num(s.a, -50, 50),
        pitch: num(s.b, -2, 2),
        roll: num(s.r, -2, 2),
        puff: num(s.p, 0, 1),
        speed: num(s.v, 0, 40),
        mode: MODES[num(s.m, 0, 2) | 0],
      };
    }
    for (const [id, o] of this.crowd)
      if (!here.has(id)) {
        this.scene.remove(o.body.group);
        this.crowd.delete(id);
        this.onChange?.(this.crowd.size, -1);
      }
  }
  update(dt, hero, cam) {
    if (this.room) {
      this.wait -= dt;
      if (this.wait < 0) {
        this.wait = 0.09;
        const r = v => Math.round(v * 100) / 100,
          p = hero.pos;
        try {
          this.room
            .presence({
              swim: {
                x: r(wrap(p.x)),
                y: r(p.y),
                z: r(wrap(p.z)),
                a: r(turn(hero.yaw)),
                b: r(hero.pitch),
                r: r(hero.roll),
                p: r(hero.puff),
                v: r(hero.speed),
                m: MODES.indexOf(hero.mode),
              },
            })
            ?.catch?.(() => {});
        } catch {
          /* not connected just now */
        }
      }
    }
    const k = 1 - Math.exp(-9 * dt);
    for (const o of this.crowd.values()) {
      const t = o.to,
        s = o.s,
        x = cam.x + wrap(t.x - cam.x),
        z = cam.z + wrap(t.z - cam.z),
        far = Math.hypot(x - s.pos.x, t.y - s.pos.y, z - s.pos.z) > 40;
      if (o.fresh || far) {
        s.pos.set(x, t.y, z);
        s.yaw = t.yaw;
        o.fresh = false;
      } else {
        s.pos.x += (x - s.pos.x) * k;
        s.pos.y += (t.y - s.pos.y) * k;
        s.pos.z += (z - s.pos.z) * k;
        s.yaw += turn(t.yaw - s.yaw) * k;
      }
      if (s.mode !== t.mode && (s.mode === 'air' || t.mode === 'air')) this.splash?.(s.pos, t.speed);
      s.pitch += (t.pitch - s.pitch) * k;
      s.roll += (t.roll - s.roll) * k;
      if (s.puff > 0.3 && t.puff === 0) o.body.bump(1.4);
      s.puff = t.puff;
      s.speed = t.speed;
      s.mode = t.mode;
      s.look = hero.pos;
      o.body.group.visible = Math.hypot(s.pos.x - cam.x, s.pos.z - cam.z) < 110;
      o.body.update(s, dt);
    }
  }
}
