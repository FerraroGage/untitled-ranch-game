/** Blood on the ground: where something was killed, and the way it was dragged. One draw for all of it. */
import * as THREE from 'three';
import { groundY, slope } from '../sim/layout';
import { hash } from '../core/rng';
import { type Kit, patch } from './kit';
const MAX = 90, FAR = 46;
/** Four ragged splashes in one picture: a few lobes, drops thrown outward and a smear. Drawn once at start. */
function splashes(n = 128) {
  const N = n * 2, d = new Uint8Array(N * N * 4); let s = 11; const r = () => (s = s * 16807 % 2147483647) / 2147483647;
  for (let k = 0; k < 4; k++) {
    const ox = (k & 1) * n, oy = (k >> 1) * n, blobs: number[][] = [];
    for (let i = 0; i < 7; i++) { const a = r() * 6.28, q = r() * 0.17; blobs.push([0.5 + Math.cos(a) * q, 0.5 + Math.sin(a) * q * (k === 3 ? 1.9 : 1), 0.06 + r() * 0.1]); }
    for (let i = 0; i < 26; i++) { const a = r() * 6.28, q = 0.2 + r() * 0.25; blobs.push([0.5 + Math.cos(a) * q, 0.5 + Math.sin(a) * q, 0.006 + r() ** 3 * 0.034]); }
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = (i + 0.5) / n, y = (j + 0.5) / n; let v = 0; for (const [bx, by, w] of blobs) { const e = Math.hypot(x - bx, y - by) / w; v += e < 1.6 ? Math.max(0, 1 - e * e / 2.56) ** 2 * 1.5 : 0; } const a = Math.min(1, Math.max(0, (v - 0.42) * 5)), q = ((oy + j) * N + ox + i) * 4; d[q] = 255 * Math.min(1, v * 0.55); d[q + 1] = d[q + 2] = 0; d[q + 3] = 255 * a; }
  }
  const t = new THREE.DataTexture(d, N, N); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}
export class Blood {
  mesh: THREE.InstancedMesh; private from: readonly unknown[] | null = null; private at = new THREE.Vector2(1e9, 0); private o = new THREE.Object3D(); private up = new THREE.Vector3(); private q = new THREE.Quaternion();
  constructor(kit: Kit) {
    const g = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), m = patch(new THREE.MeshStandardMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6, roughness: 0.4 }), { key: 'blood', wet: false, uniforms: { sB: { value: splashes() } }, vertPars: 'varying vec2 vS; varying vec2 vD;', vert: 'float h_=fract(sin(float(gl_InstanceID)*12.9898)*43758.5); float i_=floor(h_*4.); vS=(uv+vec2(mod(i_,2.),floor(i_*.5)))*.5; vD=vec2(length((modelViewMatrix*instanceMatrix*vec4(position,1.)).xyz),h_);', fragPars: 'varying vec2 vS; varying vec2 vD; uniform sampler2D sB;', normalFrag: `vec4 b_=texture2D(sB,vS); diffuseColor=vec4(mix(vec3(.085,.009,.006),vec3(.03,.0035,.003),b_.r),b_.a*.9*(1.-smoothstep(${(FAR * 0.7).toFixed(1)},${FAR.toFixed(1)},vD.x))); if(diffuseColor.a<.02) discard; roughnessFactor=mix(.62,.3,b_.r);` });
    void kit; this.mesh = new THREE.InstancedMesh(g, m, MAX); this.mesh.count = 0; this.mesh.frustumCulled = false; this.mesh.receiveShadow = true; this.mesh.renderOrder = 1;
  }
  /** Only looks again when there is more of it, or you have walked a few steps. */
  update(list: readonly [number, number, number][], cam: THREE.Vector3) {
    if (list === this.from && Math.hypot(cam.x - this.at.x, cam.z - this.at.y) < 4) return; this.from = list; this.at.set(cam.x, cam.z); let n = 0;
    for (let i = list.length - 1; i >= 0 && n < MAX; i--) { const [x, z, k] = list[i]; if (Math.hypot(x - cam.x, z - cam.z) > FAR + 4) continue; const [sx, sz] = slope(x, z), h = hash(Math.round(x * 100), Math.round(z * 100)) % 1000 / 1000, s = (0.45 + k * 0.5) * (0.8 + h * 0.5); this.o.position.set(x, groundY(x, z) + 0.022, z); this.o.quaternion.setFromUnitVectors(THREE.Object3D.DEFAULT_UP, this.up.set(-sx, 1, -sz).normalize()).multiply(this.q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, h * 6.28)); this.o.scale.set(s, 1, s); this.o.updateMatrix(); this.mesh.setMatrixAt(n++, this.o.matrix); }
    this.mesh.count = n; this.mesh.visible = n > 0; if (n) this.mesh.instanceMatrix.needsUpdate = true;
  }
}
