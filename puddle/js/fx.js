// Bubbles, spray, puffs of sand, glowing plankton, and rings on the water.
import * as THREE from '../../vendor/three.module.min.js';
import { TAU, rng } from './util.js';
import { U, material } from './water.js';

export const BUBBLE = 0,
  SPRAY = 1,
  SAND = 2,
  GLOW = 3,
  SPARK = 4;

export class Particles {
  constructor(scene, max = 900) {
    this.max = max;
    this.i = 0;
    this.dirty = false;
    const g = new THREE.BufferGeometry(),
      A = (n, s) => {
        const a = new THREE.BufferAttribute(new Float32Array(max * s), s);
        a.setUsage(THREE.DynamicDrawUsage);
        g.setAttribute(n, a);
        return a;
      };
    this.p = A('position', 3);
    this.v = A('aVel', 3);
    this.d = A('aData', 4);
    this.d.array.fill(-99);
    const m = new THREE.Points(
      g,
      material({
        transparent: true,
        depthWrite: false,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneMinusSrcAlphaFactor,
        uniforms: { uSize: U.uSize },
        vertex: `attribute vec3 aVel; attribute vec4 aData; uniform float uSize; varying float vK, vL, vR; varying vec3 vP;
        void main(){
          float a = uTime - aData.x, life = aData.y, k = aData.w; vK = k; vL = a/life; vR = fract(aData.x*91.7 + position.x*3.1);
          if (a < 0. || a > life) { gl_Position = vec4(2., 2., 2., 1.); gl_PointSize = 0.; return; }
          vec3 p = position; float s = aData.z;
          if (k < .5) { p += aVel*(1. - exp(-2.6*a))/2.6; p.y += a*(1.1 + s*5.) + .25*a*a; p.x += sin(a*7. + vR*30.)*.06*min(a, 1.); s *= .55 + .45*min(a*5., 1.); if (p.y > waves(p.xz).x*calmAt(-ground(p.xz)) - .05) s = 0.; }
          else if (k < 1.5) { p += aVel*a; p.y -= 7.5*a*a; s *= 1. - .5*vL; if (p.y < -.25 && a > .12) s = 0.; }
          else if (k < 2.5) { p += aVel*(1. - exp(-3.*a))/3.; s *= 1. + 2.6*sqrt(vL); }
          else if (k < 3.5) { p += aVel*(1. - exp(-2.*a))/2. + .08*vec3(sin(a*3. + vR*20.), cos(a*2.3 + vR*9.), sin(a*2.7)); s *= (1. - vL*.6)*(.7 + .5*sin(a*9. + vR*40.)); }
          else { p += aVel*(1. - exp(-2.2*a))/2.2; p.y += .5*a; s *= sin(3.1416*min(vL*1.05, 1.))*1.2; }
          vP = p; gl_Position = projectionMatrix*viewMatrix*vec4(p, 1.); gl_PointSize = min(uSize*s/max(gl_Position.w, .3), 220.);
        }`,
        fragment: `varying float vK, vL, vR; varying vec3 vP;
        void main(){
          vec2 q = gl_PointCoord*2. - 1.; float r = length(q); vec4 o = vec4(0.);
          if (vK < .5) { if (r > 1.) discard; float rim = smoothstep(.62, .92, r)*smoothstep(1., .94, r), hi = smoothstep(.3, .12, length(q - vec2(-.36, -.4))); float a = (rim*.75 + hi*.9 + .1)*smoothstep(1., .85, vL); vec3 c = haze(mix(uWater[0], vec3(1.), .7)*mix(uLight, vec3(1.), .3), vP, .4); o = vec4(c*a, a*.9); }
          else if (vK < 1.5) { if (r > 1.) discard; float a = smoothstep(1., .55, r)*.92; o = vec4(mix(uSkyLow, vec3(1.), .55)*mix(uLight, vec3(1.), .5)*a, a); }
          else if (vK < 2.5) { float a = smoothstep(1., .1, r)*.42*(1. - vL)*smoothstep(0., .08, vL); vec3 c = haze(shade(vec3(.93, .84, .66), vec3(0., 1., 0.), vP, 0.), vP, 0.); o = vec4(c*a, a); }
          else if (vK < 3.5) { float a = smoothstep(1., .0, r); a *= a*(1. - vL); o = vec4(mix(uGlow, vec3(.55, .8, 1.), vR)*a*1.5, a*.15); }
          else { vec2 w = abs(q); float a = smoothstep(.16, 0., w.x*w.y*3.2)*smoothstep(1., .2, r); a = max(a*.95, smoothstep(.36, .1, r)); vec3 c = mix(vec3(1., .86, .42), mix(vec3(1.), uGlow, step(.75, vR)), step(.5, vR)); o = vec4(c*a, a*.85); }
          gl_FragColor = o;
        }`,
      }),
    );
    m.frustumCulled = false;
    m.renderOrder = 8;
    scene.add(m);
  }
  add(kind, x, y, z, vx, vy, vz, size, life, wait = 0) {
    const i = this.i;
    this.i = (i + 1) % this.max;
    this.p.setXYZ(i, x, y, z);
    this.v.setXYZ(i, vx, vy, vz);
    this.d.setXYZW(i, U.uTime.value + wait, life, size, kind);
    this.dirty = true;
  }
  burst(kind, p, n, spread, speed, size, life, dir = null) {
    // n of them, thrown outwards from p
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU,
        e = Math.acos(2 * Math.random() - 1),
        k = speed * (0.35 + Math.random() * 0.75),
        x = Math.sin(e) * Math.cos(a),
        y = Math.cos(e),
        z = Math.sin(e) * Math.sin(a);
      this.add(
        kind,
        p.x + x * spread,
        p.y + y * spread,
        p.z + z * spread,
        x * k + (dir ? dir.x : 0),
        (kind === SPRAY || kind === SAND ? Math.abs(y) : y) * k + (dir ? dir.y : 0),
        z * k + (dir ? dir.z : 0),
        size * (0.45 + Math.random() * 0.8),
        life * (0.6 + Math.random() * 0.55),
        Math.random() * 0.06,
      );
    }
  }
  flush() {
    if (this.dirty) {
      this.p.needsUpdate = this.v.needsUpdate = this.d.needsUpdate = true;
      this.dirty = false;
    }
  }
}

// Rings that spread out where something breaks the surface.
export class Rings {
  constructor(scene, max = 26) {
    const g = new THREE.InstancedBufferGeometry(),
      n = 28,
      pos = [],
      idx = [];
    this.max = max;
    this.i = 0;
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * TAU;
      pos.push(Math.cos(a), 0, Math.sin(a), Math.cos(a), 1, Math.sin(a));
      if (i < n) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    }
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    this.a = new THREE.InstancedBufferAttribute(new Float32Array(max * 4).fill(-99), 4);
    g.setAttribute('aRing', this.a);
    g.instanceCount = max;
    const m = new THREE.Mesh(
      g,
      material({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        vertex: `attribute vec4 aRing; varying float vV, vL; varying vec3 vP;
        void main(){ float a = uTime - aRing.z, life = 1.1 + aRing.w*.5; vL = a/life; vV = position.y; if (a < 0. || vL > 1.) { gl_Position = vec4(2.); return; }
          float r = aRing.w*(.35 + 2.3*pow(vL, .6)); vec2 q = aRing.xy + position.xz*r*(1. - position.y*.42); vP = vec3(q.x, waves(q).x*calmAt(-ground(q)) + .03, q.y); gl_Position = projectionMatrix*viewMatrix*vec4(vP, 1.); }`,
        fragment: `varying float vV, vL; varying vec3 vP; void main(){ float a = smoothstep(0., .18, vV)*smoothstep(1., .2, vV)*(1. - vL)*(1. - vL)*.85; gl_FragColor = vec4(haze(mix(vec3(1.), uSkyLow, .35)*mix(vec3(1.), uLight, uNight), vP, .3), a); }`,
      }),
    );
    m.frustumCulled = false;
    m.renderOrder = 3;
    scene.add(m);
  }
  add(x, z, size, wait = 0) {
    this.a.setXYZW(this.i, x, z, U.uTime.value + wait, size);
    this.i = (this.i + 1) % this.max;
    this.a.needsUpdate = true;
  }
}
