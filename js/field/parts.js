// Small coloured things made of straight tubes: a tag on its tether, the baited camera's arm.
import * as THREE from '../../vendor/three.module.min.js';
import { TAU } from '../util.js';
import { material } from '../water.js';

const A = new THREE.Vector3(),
  B = new THREE.Vector3(),
  D = new THREE.Vector3(),
  U = new THREE.Vector3(),
  W = new THREE.Vector3();
let mat;
// each tube is [from, to, radius, colour, sides]
export function tubes(list) {
  const p = [],
    nr = [],
    c = [],
    ix = [];
  for (const [from, to, r, col, n = 6] of list) {
    A.fromArray(from);
    B.fromArray(to);
    D.copy(B).sub(A).normalize();
    U.set(0, 1, 0);
    if (Math.abs(D.y) > 0.9) U.set(1, 0, 0);
    U.cross(D).normalize();
    W.copy(D).cross(U);
    const b = p.length / 3;
    for (let k = 0; k < n; k++) {
      const a = (k / n) * TAU,
        x = Math.cos(a),
        y = Math.sin(a),
        nx = U.x * x + W.x * y,
        ny = U.y * x + W.y * y,
        nz = U.z * x + W.z * y;
      for (const e of [A, B]) {
        p.push(e.x + nx * r, e.y + ny * r, e.z + nz * r);
        nr.push(nx, ny, nz);
        c.push(...col);
      }
    }
    for (let k = 0; k < n; k++) {
      const a = b + k * 2,
        d = b + ((k + 1) % n) * 2;
      ix.push(a, d, a + 1, a + 1, d, d + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('aN', new THREE.Float32BufferAttribute(nr, 3));
  g.setAttribute('aCol', new THREE.Float32BufferAttribute(c, 3));
  g.setIndex(ix);
  mat ||= material({
    side: THREE.DoubleSide,
    vertex: `attribute vec3 aCol, aN; varying vec3 vP, vK, vN; void main(){ vec4 q = modelMatrix*vec4(position, 1.); vP = q.xyz; vK = aCol; vN = normalize(mat3(modelMatrix)*aN); gl_Position = projectionMatrix*viewMatrix*q; }`,
    fragment: `varying vec3 vP, vK, vN; void main(){ vec3 c = vK*light(normalize(vN), vP, .5); gl_FragColor = vec4(film(haze(c, vP)) + dither(gl_FragCoord.xy), 1.); }`,
  });
  const m = new THREE.Mesh(g, mat);
  m.frustumCulled = false;
  return m;
}
