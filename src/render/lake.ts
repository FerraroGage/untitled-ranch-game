/** Life in the lake: fish under the surface that jump now and then, rings on the water, and fishing lines. */
import * as THREE from 'three';
import type { Line } from '../sim/fishing';
import { POND, pondEdge, waterDepth } from '../sim/layout';
import { type Kit, patch } from './kit';
interface Fish { x: number; z: number; a: number; v: number; turn: number; s: number; /** Seconds into a jump, or less than 0. */ up: number }
interface Ring { m: THREE.Mesh; t: number; s: number }
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(0, 0, 0, 'YXZ'), A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), JUMP = 0.8;
/** A fish seen from above: a narrow body and a tail, lying along +z. */
function body() {
  const g = new THREE.SphereGeometry(1, 10, 8), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const z = p.getZ(i), w = Math.pow(Math.max(0, 1 - z * z), 0.25) * (z > 0 ? 1 : 1 - 0.72 * -z); p.setXYZ(i, p.getX(i) * 0.034 * w, p.getY(i) * 0.05 * w, z * 0.16); }
  const t = new THREE.BufferGeometry(); t.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -0.13, 0, 0.055, -0.23, 0, -0.055, -0.23, 0, 0, -0.13, 0, -0.055, -0.23, 0, 0.055, -0.23], 3)); g.deleteAttribute('uv'); g.computeVertexNormals(); t.computeVertexNormals(); const a = g.toNonIndexed(), out = new THREE.BufferGeometry();
  for (const k of ['position', 'normal']) out.setAttribute(k, new THREE.Float32BufferAttribute([...(a.attributes[k].array as Float32Array), ...(t.attributes[k].array as Float32Array)], 3)); return out;
}
export class Lake {
  group = new THREE.Group(); private fish: Fish[] = []; private mesh: THREE.InstancedMesh; private rings: Ring[] = []; private next = 6; private gear: { rod: THREE.Mesh; line: THREE.Mesh; bob: THREE.Group; dip: number }[] = []; private mats: THREE.Material[];
  constructor(private kit: Kit) {
    const n = kit.q.min ? 3 : kit.q.level === 'high' ? 9 : 5, std = (c: number, rough: number, key: string, o: THREE.MeshStandardMaterialParameters = {}) => patch(new THREE.MeshStandardMaterial({ color: c, roughness: rough, ...o }), { key: 'lake' + key, wet: false, snow: false });
    this.mesh = new THREE.InstancedMesh(body(), std(0x4b5147, 0.35, 'fish', { transparent: true, opacity: 0.62, depthWrite: false }), n); this.mesh.frustumCulled = false; this.mesh.renderOrder = 3; this.group.add(this.mesh);
    for (let i = 0; i < n; i++) { const a = i * 2.4, d = 4 + (i * 3.7) % 11; this.fish.push({ x: POND.x + Math.cos(a) * d, z: POND.z + Math.sin(a) * d, a: a * 1.7, v: 0.3, turn: 0, s: 0.8 + (i * 0.37) % 0.7, up: -1 }); }
    const rg = new THREE.RingGeometry(0.9, 1, 40).rotateX(-Math.PI / 2); for (let i = 0; i < 6; i++) { const m = new THREE.Mesh(rg, std(0x9aa3a4, 0.2, 'ring', { transparent: true, depthWrite: false })); m.renderOrder = 3; m.visible = false; this.rings.push({ m, t: 9, s: 1 }); this.group.add(m); }
    this.mats = [std(0x6f5a36, 0.6, 'rod'), std(0xb9bdb6, 0.5, 'line', { transparent: true, opacity: 0.5 }), std(0xb3261a, 0.4, 'bob'), std(0xe8e4d8, 0.5, 'bob')];
  }
  /** Rings that spread from a place on the water. */
  ring(x: number, z: number, s: number) { const r = this.rings.reduce((a, b) => b.t > a.t ? b : a); r.t = 0; r.s = s; r.m.position.set(x, POND.y + 0.012, z); }
  private tackle() {
    const cyl = new THREE.CylinderGeometry(0.3, 1, 1, 8).translate(0, 0.5, 0), rod = new THREE.Mesh(cyl, this.mats[0]), line = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 4).translate(0, 0.5, 0), this.mats[1]), bob = new THREE.Group(), g = new THREE.SphereGeometry(0.07, 16, 8, 0, 6.2832, 0, Math.PI / 2);
    bob.add(new THREE.Mesh(g, this.mats[2]), new THREE.Mesh(g.clone().rotateX(Math.PI), this.mats[3])); line.renderOrder = 4; rod.frustumCulled = line.frustumCulled = false; this.group.add(rod, line, bob); const t = { rod, line, bob, dip: 0 }; this.gear.push(t); return t;
  }
  private span(m: THREE.Mesh, a: THREE.Vector3, b: THREE.Vector3, r: number) { C.subVectors(b, a); const l = C.length(); m.position.copy(a); m.quaternion.setFromUnitVectors(UP, C.divideScalar(l || 1)); m.scale.set(r, l, r); }
  /** lines: those out now. at: where a player's eyes are, and which way they face. feet: what fish swim away from. */
  update(dt: number, show: boolean, cam: THREE.PerspectiveCamera, self: number, lines: Line[], at: (id: number) => { x: number; y: number; z: number; yaw: number } | null, feet: { x: number; z: number }[]) {
    this.group.visible = show; if (!show) return; dt = Math.min(dt, 0.1); const now = performance.now() / 1000;
    if ((this.next -= dt) < 0) { this.next = 7 + Math.random() * 16; const f = this.fish[Math.floor(Math.random() * this.fish.length)]; if (f.up < 0 && waterDepth(f.x, f.z) > 0.4) { f.up = 0; this.ring(f.x, f.z, 0.7); } }
    const c = cam.position; this.fish.forEach((f, i) => {
      // Fish far from anybody come back closer, out of sight under the deep water.
      if (Math.hypot(f.x - c.x, f.z - c.z) > 30) { const a = Math.random() * 6.2832, d = 9 + Math.random() * 14, x = c.x + Math.cos(a) * d, z = c.z + Math.sin(a) * d; if (pondEdge(x, z) < -3) { f.x = x; f.z = z; f.up = -1; } }
      const scare = feet.find((p) => Math.hypot(p.x - f.x, p.z - f.z) < 3.2), e = pondEdge(f.x, f.z); let want = Math.sin(now * 0.31 + i * 5) * 0.5, v = 0.22 + 0.16 * Math.sin(now * 0.7 + i * 2);
      const face = (x: number, z: number) => { const d = Math.atan2(x, z) - f.a; return Math.atan2(Math.sin(d), Math.cos(d)) * 2.5; }; if (scare) { want = face(f.x - scare.x, f.z - scare.z); v = 2.2; } if (e > -4) want = face(POND.x - f.x, POND.z - f.z);
      f.v += (v - f.v) * Math.min(1, dt * 3); f.turn += (want - f.turn) * Math.min(1, dt * 4); f.a += f.turn * dt; f.x += Math.sin(f.a) * f.v * dt; f.z += Math.cos(f.a) * f.v * dt;
      let y = POND.y - 0.14 - 0.1 * (i % 3), pitch = 0; if (f.up >= 0) { f.up += dt; const k = f.up / JUMP; if (k >= 1) { f.up = -1; this.ring(f.x, f.z, 1.3); } else { y = POND.y - 0.1 + Math.sin(k * Math.PI) * 0.5; pitch = -(0.5 - k) * 2; f.x += Math.sin(f.a) * dt * 0.8; f.z += Math.cos(f.a) * dt * 0.8; } }
      E.set(pitch, f.a + Math.sin(now * (5 + f.v * 8) + i) * 0.16, 0); this.mesh.setMatrixAt(i, M.compose(A.set(f.x, y, f.z), Q.setFromEuler(E), B.setScalar(f.s)));
    }); this.mesh.instanceMatrix.needsUpdate = true;
    for (const r of this.rings) { r.t += dt; const k = r.t / 2.4; r.m.visible = k < 1; if (k < 1) { r.m.scale.setScalar(r.s * (0.12 + k * 0.95)); (r.m.material as THREE.MeshStandardMaterial).opacity = 0.45 * (1 - k) ** 2; } }
    for (let i = 0; i < Math.max(lines.length, this.gear.length); i++) {
      const l = lines[i], g = this.gear[i] ?? this.tackle(), p = l ? at(l.id) : null; g.rod.visible = g.line.visible = g.bob.visible = !!p; if (!l || !p) { g.dip = 0; continue; }
      const was = g.dip; g.dip += ((l.b ? 1 : 0) - g.dip) * Math.min(1, dt * 9); if (l.b && was < 0.1 && g.dip >= 0.1) this.ring(l.x, l.z, 0.8); const jerk = g.dip * Math.sin(now * 21) * 0.02;
      if (l.id === self) { A.set(-0.34, -0.5, -0.35).applyMatrix4(cam.matrixWorld); B.set(-0.14, 0.2 - g.dip * 0.16 + jerk, -2).applyMatrix4(cam.matrixWorld); } else { const s = Math.sin(p.yaw), c = Math.cos(p.yaw); A.set(p.x - s * 0.3 + c * 0.2, p.y - 0.55, p.z - c * 0.3 - s * 0.2); B.set(p.x - s * 1.9 + c * 0.2, p.y + 0.35 - g.dip * 0.2 + jerk, p.z - c * 1.9 - s * 0.2); }
      this.span(g.rod, A, B, 0.011); g.bob.position.set(l.x, POND.y + 0.016 + Math.sin(now * 1.7 + l.id) * 0.008 - g.dip * 0.12 + jerk, l.z); g.bob.rotation.set(Math.sin(now * 1.3) * 0.12, 0, Math.cos(now * 1.1) * 0.12); A.copy(g.bob.position); A.y += 0.04; this.span(g.line, B, A, 0.0022);
    }
  }
}
