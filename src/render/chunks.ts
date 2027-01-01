/** Things that never move, cut into squares of land and kept in one shape for each surface. Only the squares in view are on its list of triangles, so a few draws show everything nearby and nothing outside the view costs a thing. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Culler } from './cull';
/** One square: its triangles near and far, and the ball around them. small: nothing in it is over a meter wide. */
interface Square { small: boolean; near: number[]; far: number[]; x: number; y: number; z: number; r: number; on: number }
interface Sheet { mesh: THREE.Mesh; squares: Square[]; had: string }
/** Triangles smaller than this, in square meters, are left out from afar: wire, nails, chips of wood. */ const LEAST = 0.05;
/** Squares this near are always there, for the shadows of what stands behind you. */ const ROUND = 36;
export class Chunks {
  group = new THREE.Group(); private sheets: Sheet[] = [];
  constructor(root: THREE.Object3D, private size = 48) {
    root.updateMatrixWorld(true); const heaps = new Map<string, THREE.Mesh[]>(); root.traverse((o) => { const m = o as THREE.Mesh; if (!m.isMesh) return; const k = [(m.material as THREE.Material).uuid, m.castShadow, m.receiveShadow, m.renderOrder, Object.entries(m.geometry.attributes).map(([n, a]) => n + a.itemSize + a.array.constructor.name + a.normalized)].join(), h = heaps.get(k); if (h) h.push(m); else heaps.set(k, [m]); });
    for (const list of heaps.values()) this.sheets.push(this.sheet(list)); this.group.add(...this.sheets.map((s) => s.mesh));
  }
  private sheet(list: THREE.Mesh[]): Sheet {
    const squares = new Map<string, Square>(), parts: THREE.BufferGeometry[] = [], S = this.size, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(); let at = 0;
    for (const m of list) { const g = (m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone()).applyMatrix4(m.matrixWorld), p = g.attributes.position; g.computeBoundingSphere(); const small = g.boundingSphere!.radius <= 1; parts.push(g);
      for (let i = 0; i + 2 < p.count; i += 3) { a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2); const k = `${Math.floor((a.x + b.x + c.x) / 3 / S)},${Math.floor((a.z + b.z + c.z) / 3 / S)},${small}`; let q = squares.get(k); if (!q) squares.set(k, q = { small, near: [], far: [], x: 0, y: 0, z: 0, r: 0, on: 0 }); q.near.push(at + i, at + i + 1, at + i + 2); if (b.sub(a).cross(c.sub(a)).length() / 2 >= LEAST) q.far.push(at + i, at + i + 1, at + i + 2); }
      at += p.count; }
    const g = mergeGeometries(parts.map((q) => { q.userData = {}; return q; })), p = g.attributes.position, box = new THREE.Box3(), ball = new THREE.Sphere(); for (const q of squares.values()) { box.makeEmpty(); for (const i of q.near) box.expandByPoint(a.fromBufferAttribute(p, i)); box.getBoundingSphere(ball); q.x = ball.center.x; q.y = ball.center.y; q.z = ball.center.z; q.r = ball.radius; }
    const ix = new THREE.BufferAttribute(at > 65535 ? new Uint32Array(at) : new Uint16Array(at), 1); ix.setUsage(THREE.DynamicDrawUsage); g.setIndex(ix); g.setDrawRange(0, 0); const f = list[0], mesh = new THREE.Mesh(g, f.material); mesh.castShadow = f.castShadow; mesh.receiveShadow = f.receiveShadow; mesh.renderOrder = f.renderOrder; mesh.frustumCulled = false; return { mesh, squares: [...squares.values()], had: '' };
  }
  /** near: how far small things are drawn. cut: how much sooner detail should go. */
  update(c: Culler, near: number, cut: number) {
    const far = 56 / Math.sqrt(cut); for (const s of this.sheets) { let key = '';
      // A little wider than the view, so the list is not made anew with every small turn.
      for (const q of s.squares) { const d = Math.hypot(q.x - c.x, q.y - c.y, q.z - c.z) - q.r; q.on = d < ROUND || (!q.small || d < near) && c.sees(q.x, q.y, q.z, q.r + 4) ? d > (q.on === 2 ? far - 4 : far) ? 2 : 1 : 0; key += q.on; }
      if (key === s.had) continue; s.had = key; const ix = s.mesh.geometry.index!, a = ix.array; let n = 0; for (const q of s.squares) if (q.on) { const l = q.on === 2 ? q.far : q.near; (a as Uint32Array).set(l, n); n += l.length; } ix.clearUpdateRanges(); ix.addUpdateRange(0, n); ix.needsUpdate = true; s.mesh.geometry.setDrawRange(0, n); s.mesh.visible = n > 0; }
  }
  /** Squares drawn, all of them, and triangles on the list. */ get held() { let on = 0, all = 0, t = 0; for (const s of this.sheets) { all += s.squares.length; on += s.squares.filter((q) => q.on).length; if (s.mesh.visible) t += s.mesh.geometry.drawRange.count / 3; } return [on, all, t]; }
}
