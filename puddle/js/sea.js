// The sea itself: seabed, surface, sky, sunbeams, drifting specks, and the marks Puddle leaves in the sand.
import * as THREE from '../../vendor/three.module.min.js';
import { W, TAU, clamp, lerp, smooth, wrap, noise, rng } from './util.js';
import { N, CELL, height, grass, mud, reef } from './world.js';
import { U, COMMON, material } from './water.js';

const hex = s => {
  const n = parseInt(s, 16);
  return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};
const mix = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

// ---- marks in the sand: a picture 128 units wide that follows Puddle around ----
const MARK = 128,
  MS = 1024;
class SandMarks {
  constructor(renderer) {
    this.r = renderer;
    this.map = new THREE.WebGLRenderTarget(MS, MS, {
      depthBuffer: false,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      wrapS: THREE.RepeatWrapping,
      wrapT: THREE.RepeatWrapping,
    });
    this.cam = new THREE.OrthographicCamera(0, MARK, MARK, 0, -1, 1);
    this.brush = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.ShaderMaterial({
        transparent: true,
        depthTest: false,
        depthWrite: false,
        blending: THREE.CustomBlending,
        blendEquation: THREE.MaxEquation,
        vertexShader:
          'varying vec2 v; void main(){ v = uv*2.-1.; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
        uniforms: { uPower: { value: 1 } },
        fragmentShader:
          'varying vec2 v; uniform float uPower; void main(){ float x = abs(v.x), e = smoothstep(1.,.55,abs(v.y)); gl_FragColor = vec4(smoothstep(.55,.0,x)*e, smoothstep(.95,.7,x)*smoothstep(.42,.66,x)*e, 0., 1.)*uPower; }',
      }),
    );
    this.wipe = new THREE.Mesh(
      new THREE.PlaneGeometry(MARK * 2, MARK * 2),
      new THREE.ShaderMaterial({
        transparent: true,
        depthTest: false,
        depthWrite: false,
        blending: THREE.CustomBlending,
        blendEquation: THREE.ReverseSubtractEquation,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneFactor,
        vertexShader: 'void main(){ gl_Position = vec4(position.xy,0.,1.); }',
        fragmentShader: 'void main(){ gl_FragColor = vec4(vec3(1./255.),0.); }',
      }),
    );
    this.brush.frustumCulled = this.wipe.frustumCulled = false;
    this.last = null;
    this.cx = this.cz = null;
    this.fade = 0;
    this.black = new THREE.Color(0);
  }
  into(fn) {
    const r = this.r,
      was = r.getRenderTarget(),
      auto = r.autoClear;
    r.setRenderTarget(this.map);
    r.autoClear = false;
    fn(r);
    r.setRenderTarget(was);
    r.autoClear = auto;
  }
  clear(x, z, w, h) {
    // wipe a strip that has just come into range
    const k = MS / MARK,
      m = v => ((v % MARK) + MARK) % MARK;
    const r = this.r,
      t = this.map;
    for (const [sx, sw] of split(m(x), w))
      for (const [sz, sh] of split(m(z), h)) {
        t.scissor.set(sx * k, sz * k, sw * k, sh * k);
        t.scissorTest = true;
        this.into(() => {
          const c = r.getClearColor(new THREE.Color()),
            a = r.getClearAlpha();
          r.setClearColor(0, 0);
          r.clear(true, false, false);
          r.setClearColor(c, a);
        });
      }
    t.scissorTest = false;
    t.scissor.set(0, 0, MS, MS);
  }
  update(p, near, dt) {
    const S = 8,
      cx = Math.floor(p.x / S),
      cz = Math.floor(p.z / S),
      half = MARK / 2;
    if (this.cx === null || Math.abs(cx - this.cx) + Math.abs(cz - this.cz) > 6) this.clear(0, 0, MARK, MARK);
    else {
      if (cx !== this.cx) this.clear(cx > this.cx ? (cx + 1) * S + half - S : cx * S - half, cz * S - half, S, MARK);
      if (cz !== this.cz) this.clear(cx * S - half, cz > this.cz ? (cz + 1) * S + half - S : cz * S - half, MARK, S);
    }
    this.cx = cx;
    this.cz = cz;
    this.fade += dt;
    if (this.fade > 0.55) {
      this.fade = 0;
      this.into(r => r.render(this.wipe, this.cam));
    }
    if (near <= 0) {
      this.last = null;
      return false;
    }
    if (!this.last) {
      this.last = [p.x, p.z];
      return false;
    }
    const dx = p.x - this.last[0],
      dz = p.z - this.last[1],
      d = Math.hypot(dx, dz);
    if (d < 0.28) return false;
    const m = v => ((v % MARK) + MARK) % MARK,
      b = this.brush;
    b.material.uniforms.uPower.value = near;
    b.scale.set(1.5, d + 0.8, 1);
    b.rotation.z = Math.atan2(dz, dx) - Math.PI / 2;
    const x = m(p.x - dx / 2),
      z = m(p.z - dz / 2);
    this.into(r => {
      for (const ox of [0, x < 2 ? MARK : x > MARK - 2 ? -MARK : null])
        for (const oz of [0, z < 2 ? MARK : z > MARK - 2 ? -MARK : null])
          if (ox !== null && oz !== null) {
            b.position.set(x + ox, z + oz, 0);
            r.render(b, this.cam);
          }
    });
    this.last = [p.x, p.z];
    return true;
  }
}
const split = (a, w) =>
  a + w <= MARK
    ? [[a, w]]
    : [
        [a, MARK - a],
        [0, a + w - MARK],
      ];

// ---- seabed and islands, in 64 tiles ----
const SAND = hex('eed3a2'),
  PALE = hex('f8e5c3'),
  MUD = hex('8b6647'),
  MOSS = hex('c3c486'),
  RUBBLE = hex('e3c9b6'),
  ROCK = hex('857b98'),
  SILT = hex('8794ad'),
  TURF = hex('9ab862');
function tiles(marks) {
  const T = 8,
    C = N / T,
    group = new THREE.Group(),
    at = (m, i, j) => m[((j + N) % N) * N + ((i + N) % N)];
  const mat = material({
    uniforms: { uMarks: { value: marks.map.texture }, uShadow: U.uShadow },
    vertex: `attribute vec3 color; varying vec3 vP, vN, vC;
      void main(){ vec4 w = modelMatrix*vec4(position, 1.); vP = w.xyz; vN = normal; vC = color; gl_Position = projectionMatrix*viewMatrix*w; }`,
    fragment: `varying vec3 vP, vN, vC; uniform sampler2D uMarks; uniform vec4 uShadow[6];
      void main(){
        vec3 n = normalize(vN); vec3 c = vC; float up = n.y;
        // ripples the water combs into flat sand
        vec2 q = vP.xz; float far = length(vP - uCam);
        float bend = sin(q.x*.23 + 1.) + sin(q.y*.19) + .6*sin((q.x - q.y)*.41);
        float a = q.x*1.7 + q.y*2.3 + bend*1.5, comb = sin(a);
        float soft = smoothstep(.8, .97, up)*smoothstep(70., 12., far)*smoothstep(.2, -1.2, vP.y);
        n.xz += vec2(1.7, 2.3)*cos(a)*.07*soft; c *= 1. + comb*.035*soft;
        // furrows
        vec2 e = abs(q - uHero.xz); float inside = smoothstep(62., 54., max(e.x, e.y));
        if (inside > 0. && far < 60.) {
          vec2 m = q/${MARK}.; float s = 1./${MS}.;
          vec2 h0 = texture2D(uMarks, m).rg, hx = texture2D(uMarks, m + vec2(s, 0.)).rg, hz = texture2D(uMarks, m + vec2(0., s)).rg;
          vec3 h = vec3(h0.g*.6 - h0.r, hx.g*.6 - hx.r, hz.g*.6 - hz.r);
          n.xz -= (h.yz - h.x)*2.6*inside; c *= 1. - h0.r*.2*inside + h0.g*.1*inside;
        }
        n = normalize(n);
        // living crust on the steep rock
        float wall = smoothstep(.76, .52, up)*step(vP.y, -1.)*smoothstep(-85., -45., vP.y);
        if (wall > .01) {
          vec3 k = vP*.62 + 1.5*sin(vP.yzx*.43), h = vP*.21 + sin(vP.zxy*.17)*1.7;
          float blob = sin(k.x)*sin(k.y*1.15 + 1.)*sin(k.z*.93 + 2.) + .35*sin(k.x*2.3 + 1.)*sin(k.y*2.1)*sin(k.z*2.6), pick = sin(h.x)*sin(h.y + 2.)*sin(h.z + 1.);
          vec3 crust = pick > .16 ? vec3(1., .74, .38) : pick > 0. ? vec3(.96, .5, .58) : pick > -.16 ? vec3(.68, .55, .95) : vec3(.5, .84, .74);
          c = mix(c*(.86 + .3*blob), crust, wall*smoothstep(.1, .2, blob)*.75); n = normalize(n + (k - vP*.62)*.12*wall);
        }
        c = mix(c*.72, c, smoothstep(.05, .5, vP.y + .25*sin(uTime*.8 + q.x*.2)) + step(vP.y, 0.));   // wet sand at the water's edge
        for (int i = 0; i < 6; i++) { vec4 s = uShadow[i]; if (s.w > 0.) { float d = length(q - s.xz)/s.w; c *= 1. - .38*smoothstep(1., .2, d)*smoothstep(9., .5, abs(s.y - vP.y)); } }
        gl_FragColor = vec4(haze(shade(c, n, vP, 0.), vP, 0.), 1.);
      }`,
  });
  for (let tj = 0; tj < T; tj++)
    for (let ti = 0; ti < T; ti++) {
      const pos = [],
        nor = [],
        col = [],
        idx = [];
      let land = false;
      for (let j = 0; j <= C; j++)
        for (let i = 0; i <= C; i++) {
          const gi = ti * C + i,
            gj = tj * C + j,
            h = at(height, gi, gj),
            x = gi * CELL,
            z = gj * CELL;
          const nx = at(height, gi - 1, gj) - at(height, gi + 1, gj),
            nz = at(height, gi, gj - 1) - at(height, gi, gj + 1),
            l = 1 / Math.hypot(nx, 2 * CELL, nz),
            ny = 2 * CELL * l;
          if (h > -0.5) land = true;
          pos.push(i * CELL, h, j * CELL);
          nor.push(nx * l, ny, nz * l);
          let c = mix(SAND, PALE, clamp(0.5 + noise(x, z, 20, 41) * 0.7));
          c = mix(c, MOSS, at(grass, gi, gj) * 0.75);
          c = mix(c, RUBBLE, at(reef, gi, gj) * 0.55);
          c = mix(c, SILT, smooth(-38, -80, h));
          c = mix(c, ROCK, smooth(0.86, 0.62, ny));
          c = mix(c, MUD, at(mud, gi, gj) * smooth(0.95, -0.2, h));
          c = mix(c, TURF, smooth(0.55, 1.15, h + noise(x, z, 10, 43) * 0.3));
          const g = 1 + noise(x, z, 10, 47) * 0.05;
          col.push(c[0] * g, c[1] * g, c[2] * g);
        }
      for (let j = 0; j < C; j++)
        for (let i = 0; i < C; i++) {
          const a = j * (C + 1) + i,
            b = a + C + 1;
          idx.push(a, b, a + 1, b, b + 1, a + 1);
        }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      g.setIndex(idx);
      g.computeBoundingSphere();
      const m = new THREE.Mesh(g, mat);
      m.matrixAutoUpdate = false;
      m.userData = { x: ti * C * CELL, z: tj * C * CELL, half: (C * CELL) / 2, land };
      group.add(m);
    }
  return group;
}

// ---- the surface: a round sheet that stays centred on the camera ----
function surface() {
  const rings = 70,
    spokes = 112,
    pos = [0, 0, 0],
    idx = [];
  for (let r = 0; r < rings; r++) {
    const d = 0.35 * Math.pow(1.109, r);
    for (let s = 0; s < spokes; s++) {
      const a = ((s + (r % 2) * 0.5) / spokes) * TAU;
      pos.push(Math.cos(a) * d, 0, Math.sin(a) * d);
    }
  }
  for (let s = 0; s < spokes; s++) idx.push(0, 1 + ((s + 1) % spokes), 1 + s);
  for (let r = 0; r < rings - 1; r++)
    for (let s = 0; s < spokes; s++) {
      const a = 1 + r * spokes + s,
        b = 1 + r * spokes + ((s + 1) % spokes),
        c = a + spokes,
        d = b + spokes;
      idx.push(a, b, c, b, d, c);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  const m = new THREE.Mesh(
    g,
    material({
      transparent: true,
      side: THREE.DoubleSide,
      vertex: `varying vec3 vP; varying float vA;
      void main(){ vec3 p = vec3(position.x + uCam.x, 0., position.z + uCam.z); float d = length(position.xz);
        vA = calmAt(-ground(p.xz)); p.y = waves(p.xz).x*vA*(1. - smoothstep(110., 260., d)); vP = p; gl_Position = projectionMatrix*viewMatrix*vec4(p, 1.); }`,
      fragment: `varying vec3 vP; varying float vA;
      void main(){
        vec3 v = vP - uCam; float L = length(v); vec3 d = v/L;
        vec3 w = waves(vP.xz)*vA; vec2 q = vP.xz;
        vec2 fine = vec2(cos(q.x*2.3 + q.y*.7 + uTime*2.6) + .6*cos(q.x*4.1 - q.y*2.2 + uTime*3.7), cos(q.y*2.6 - q.x*.9 + uTime*2.9) + .6*cos(q.y*4.6 + q.x*1.7 - uTime*3.3));
        vec3 n = vec3(-w.yz + 0., 1.).xzy; n.xz -= fine*.045*smoothstep(60., 4., L);
        n = normalize(mix(vec3(0., 1., 0.), n, 1./(1. + L*.012)));
        float depth = -ground(q);
        if (eyeY(d) >= 0.) {                                                   // looking down from the air
          float c = max(dot(-d, n), 0.), F = .025 + .975*pow(1. - c, 5.);
          vec3 r = reflect(d, n); r.y = abs(r.y); vec3 sky = skyCol(r);
          float glint = pow(max(dot(r, uSun), 0.), 260.);
          vec3 body = mix(uWater[0], uWater[1], smoothstep(1.5, 15., depth)); body = mix(body, uWater[2], smoothstep(15., 60., depth)*.85);
          body *= mix(.82, 1., smoothstep(-.25, .3, w.x)) ; body += uWater[0]*.16*smoothstep(.05, .4, w.x);
          vec3 col = mix(body, sky, F) + uSunCol*glint*1.3;
          float a = mix(mix(.1, .42, smoothstep(.6, 15., depth)), 1., max(F, glint)); a = mix(a, 1., smoothstep(14., 110., L)*smoothstep(1., 12., depth));
          float lap = depth + .16*sin(uTime*.9 + q.x*.31 + q.y*.23) + .1*sin(q.x*1.9 - q.y*1.4 + uTime*.7);   // foam along the shore
          float foam = smoothstep(.34, .06, lap) + .6*smoothstep(.11, 0., abs(fract(lap*.55 - uTime*.1) - .5)*1.4)*smoothstep(1.7, .5, lap)*step(.2, lap);
          foam *= smoothstep(120., 40., L); col = mix(col, mix(vec3(1.), uSkyLow, .3)*mix(vec3(1.), uLight, uNight), clamp(foam, 0., .92)); a = max(a, clamp(foam, 0., .92));
          col = mix(col, mix(uSkyLow, uSkyMid, .35), 1. - exp(-pow(L*.0033, 1.7)));
          gl_FragColor = vec4(col, a);
        } else {                                                               // looking up from below: a bright round window, and a mirror outside it
          vec3 m = -n; float c = dot(m, d), k = 1. - 1.769*(1. - c*c);
          vec3 t = k > 0. ? 1.33*d - (1.33*c + sqrt(k))*m : vec3(d.x, .04, d.z); t = normalize(t);
          vec3 air = skyCol(vec3(t.x, abs(t.y), t.z))*1.06; float s = max(dot(t, uSun), 0.); air += uSunCol*(pow(s, 900.)*2. + pow(s, 40.)*.35);
          vec3 r = reflect(d, m); vec3 under = waterCol(r.y*26.)*1.05 + uWater[0]*.1*smoothstep(-.1, .35, w.x);
          vec3 col = mix(under, air, smoothstep(-.03, .12, k)); col += uSunCol*.16*smoothstep(-.02, .05, k)*smoothstep(.2, .05, k);
          gl_FragColor = vec4(haze(col, vec3(vP.x, min(vP.y, -.001), vP.z), 0.), 1.);
        }
      }`,
    }),
  );
  m.frustumCulled = false;
  m.renderOrder = 1;
  return m;
}

// ---- everything behind everything: sky above, open water below ----
function backdrop() {
  const m = new THREE.Mesh(
    new THREE.SphereGeometry(10, 32, 24),
    material({
      side: THREE.BackSide,
      depthTest: false,
      depthWrite: false,
      vertex: `varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix*viewMatrix*vec4(position + uCam, 1.); gl_Position = p; }`,
      fragment: `varying vec3 vD;
      float h1(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7)))*43758.5453); }
      float vn(float x, float s, float per){ float i = floor(x), f = fract(x); f = f*f*(3. - 2.*f); return mix(h1(vec2(mod(i, per), s)), h1(vec2(mod(i + 1., per), s)), f); }   // repeats after per cells, so the ring of cloud has no seam
      // a row of heaped-up cloud along the horizon
      vec2 bank(float a, float y, float s, float base, float tall){
        float x = a*24., top = base + tall*pow(vn(x*.5 + s, s, 12.), 1.6) + tall*.35*vn(x + s*3., s + 2., 24.);
        float puff = abs(sin(x*3.1416*1.5 + vn(x, s + 5., 24.)*4.)); top += tall*.17*puff + tall*.05*abs(sin(x*3.1416*4.));
        return vec2(smoothstep(top + .006, top - .006, y)*smoothstep(base - .05, base + .02, y), clamp((y - base)/max(top - base, .01), 0., 1.));
      }
      void main(){
        vec3 d = normalize(vD); float a = eyeY(d); vec3 c;
        if (a < 0.) {
          c = waterCol(min(a + d.y*32., 0.));
          float s = max(dot(d, normalize(uSun + vec3(0., .5, 0.))), 0.); c += uSunCol*pow(s, 6.)*.12*exp(a*.03);
        } else if (d.y < 0.) c = mix(mix(uSkyLow, uSkyMid, .35), waterCol(d.y*30. - 1.5), smoothstep(0., -.05, d.y));
        else {
          c = skyCol(d);
          float s = dot(d, uSun);
          float disc = mix(smoothstep(.9982, .9988, s), smoothstep(.9975, .9979, s)*(1. - .55*smoothstep(.998, .9984, dot(d, normalize(uSun + vec3(.022, .012, 0.))))), step(.6, uNight));
          c = mix(c, mix(vec3(1., .97, .86), vec3(.93, .95, 1.), uNight), disc);
          if (uNight > .35) { vec2 g = vec2(atan(d.z, d.x)*26., d.y*46.), i = floor(g), f = fract(g) - .5; float r = h1(i); vec2 o = (vec2(h1(i + 7.), h1(i + 13.)) - .5)*.7;
            c += vec3(.9, .95, 1.)*step(.8, r)*smoothstep(.1*r, 0., length((f - o)*vec2(sqrt(max(1. - d.y*d.y, .02)), 1.)))*(.65 + .35*sin(uTime*2. + r*90.))*smoothstep(.35, 1., uNight)*smoothstep(.02, .3, d.y); }
          float az = atan(d.z, d.x)/6.28318 + .5;
          vec3 lit = mix(vec3(1.), uSunCol, .28)*mix(vec3(1.), uLight*.55, uNight), dim = mix(uSkyMid, uSkyLow, .4)*mix(.97, .8, uNight);
          vec2 b = bank(fract(az + uTime*.00025), d.y, 1., .05, .17); c = mix(c, mix(dim, lit, smoothstep(0., .85, b.y)), b.x*.62);
          b = bank(fract(az + .37 + uTime*.0005), d.y, 4., .015, .11); c = mix(c, mix(dim, lit, smoothstep(0., .7, b.y)), b.x*.9);
          c = mix(c, mix(uSkyLow, uSkyMid, .35), smoothstep(.05, 0., d.y)*.8);
        }
        gl_FragColor = vec4(c, 1.);
      }`,
    }),
  );
  m.frustumCulled = false;
  m.renderOrder = -10;
  return m;
}

// ---- sunbeams ----
function beams() {
  const n = 26,
    g = new THREE.InstancedBufferGeometry(),
    off = [],
    r = rng(9);
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, -1, 1, 0, 1, 1, 0], 3));
  g.setIndex([0, 1, 2, 1, 3, 2]);
  for (let i = 0; i < n; i++) off.push(r() * 64, r() * 64, 0.8 + r() * 2.4, r() * 9);
  g.setAttribute('aOff', new THREE.InstancedBufferAttribute(new Float32Array(off), 4));
  g.instanceCount = n;
  const m = new THREE.Mesh(
    g,
    material({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      vertex: `attribute vec4 aOff; varying vec2 vU; varying float vA; varying vec3 vP;
      void main(){ vec2 c = uCam.xz + uFwd.xz*14.; vec2 o = aOff.xy + floor((c - aOff.xy)/64. + .5)*64.;
        vec3 down = normalize(vec3(-uSun.x*.5, -1., -uSun.z*.5)); vec3 top = vec3(o.x, 0., o.y); vec3 p = top + down*position.y*46.;
        vec3 side = normalize(cross(down, normalize(uCam - (top + down*18.)))); p += side*position.x*aOff.z*(1. + position.y*1.1); vP = p;
        float d = length((top + down*12.).xz - uCam.xz); vU = vec2(position.x, position.y);
        vA = smoothstep(34., 16., d)*smoothstep(2., 9., d)*(.55 + .45*sin(uTime*.5 + aOff.w*3.))*smoothstep(-52., -5., uCam.y)*step(uCam.y, uWave.x)*uCaustic*smoothstep(-7., -15., ground(top.xz));
        gl_Position = projectionMatrix*viewMatrix*vec4(p, 1.); }`,
      fragment: `varying vec2 vU; varying float vA; varying vec3 vP;
      void main(){ float x = 1. - abs(vU.x); float a = x*x*(3. - 2.*x)*smoothstep(0., 5., vP.y - ground(vP.xz))*smoothstep(1., .1, vU.y)*smoothstep(0., .04, vU.y)*(.7 + .3*sin(vU.x*7. + uTime*.7)); gl_FragColor = vec4(mix(uSunCol, uWater[0], .45)*a*vA*.26, 1.); }`,
    }),
  );
  m.frustumCulled = false;
  m.renderOrder = 6;
  return m;
}

// ---- specks that show you are moving; at night they light up around Puddle ----
function specks(count) {
  const g = new THREE.BufferGeometry(),
    p = [],
    r = rng(3);
  for (let i = 0; i < count; i++) p.push(r() * 44, r() * 44, r() * 44);
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  const m = new THREE.Points(
    g,
    material({
      uniforms: { uSize: U.uSize },
      transparent: true,
      depthWrite: false,
      vertex: `uniform float uSize; varying float vA; varying float vG;
      void main(){ vec3 q = position + vec3(uTime*.25, sin(uTime*.3 + position.x)*.4 - uTime*.12, uTime*.1); vec3 p = q + floor((uCam - q)/44. + .5)*44.;
        float d = length(p - uCam); vG = smoothstep(6., .8, length(p - uHero.xyz))*uNight;
        vA = smoothstep(21., 9., d)*smoothstep(1., 3., d)*step(p.y, -.1); gl_Position = projectionMatrix*viewMatrix*vec4(p, 1.); gl_PointSize = uSize*(.045 + .05*fract(position.z*7.) + vG*.09)/max(gl_Position.w, .1); }`,
      fragment: `varying float vA, vG; void main(){ float r = length(gl_PointCoord - .5)*2.; if (r > 1.) discard; float a = (1. - r)*vA; gl_FragColor = vec4(mix(mix(uWater[0], vec3(1.), .6), uGlow*1.3, vG), a*(.5 + vG)); }`,
    }),
  );
  m.frustumCulled = false;
  m.renderOrder = 7;
  return m;
}

// ---- the thin bright line where the water crosses the camera ----
function waterline() {
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    material({
      transparent: true,
      depthTest: false,
      depthWrite: false,
      uniforms: { uRay: U.uRay },
      vertex: `varying vec2 vS; void main(){ vS = position.xy; gl_Position = vec4(position.xy, 0., 1.); }`,
      fragment: `varying vec2 vS; uniform mat3 uRay;
      void main(){ vec3 d = normalize(uRay*vec3(vS, 1.)); float y = eyeY(d)/uNear;
        float line = smoothstep(.016, .004, abs(y + .004)), under = smoothstep(-.09, -.012, y)*step(y, 0.);
        gl_FragColor = vec4(mix(uWater[1]*.55, mix(uWater[0], vec3(1.), .55), line), max(line*.85, under*.4)); }`,
    }),
  );
  m.frustumCulled = false;
  m.renderOrder = 20;
  return m;
}

export class Sea {
  constructor(scene, renderer, { small }) {
    U.uShadow = { value: Array.from({ length: 6 }, () => new THREE.Vector4()) };
    U.uSize = { value: 800 };
    U.uRay = { value: new THREE.Matrix3() };
    this.marks = new SandMarks(renderer);
    this.tiles = tiles(this.marks);
    this.surface = surface();
    this.beams = beams();
    this.line = waterline();
    scene.add(backdrop(), this.tiles, this.surface, this.beams, specks(small ? 260 : 460), this.line);
  }
  update(cam) {
    const c = U.uCam.value,
      below = c.y < U.uWave.value.x,
      reach = below ? 112 : 132;
    for (const m of this.tiles.children) {
      const u = m.userData,
        x = u.x + u.half,
        z = u.z + u.half,
        dx = wrap(x - c.x),
        dz = wrap(z - c.z);
      const d = Math.max(Math.abs(dx), Math.abs(dz)) - u.half;
      m.visible = d < (u.land && c.y > -1 ? 250 : reach);
      if (m.visible) {
        m.matrix.setPosition(c.x + dx - u.half, 0, c.z + dz - u.half);
        m.matrixWorld.copy(m.matrix);
      }
    }
    this.beams.visible = below;
    this.line.visible = Math.abs(c.y - U.uWave.value.x) < cam.near * Math.tan((cam.fov * Math.PI) / 360) * 1.6;
  }
}
