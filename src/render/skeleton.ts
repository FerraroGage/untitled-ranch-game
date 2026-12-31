/** The bones of a person, posed by code in body space. Nothing here makes new objects once it is built. */
import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { clamp } from '../core/rng';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion();
export const BONES = ['hips', 'spine', 'chest', 'neck', 'head', 'pack', 'clavR', 'armR', 'foreR', 'handR', 'fingR', 'tipR', 'thumbR', 'thighR', 'shinR', 'footR', 'toeR', 'clavL', 'armL', 'foreL', 'handL', 'fingL', 'tipL', 'thumbL', 'thighL', 'shinL', 'footL', 'toeL'] as const;
/** Places in the list above. For the left side add LEFT. */
export const HIPS = 0, SPINE = 1, CHEST = 2, NECK = 3, HEAD = 4, PACK = 5, CLAV = 6, ARM = 7, FORE = 8, HAND = 9, FING = 10, TIP = 11, THUMB = 12, THIGH = 13, SHIN = 14, FOOT = 15, TOE = 16, LEFT = 11;
const e = new THREE.Euler(0, 0, 0, 'YXZ'), a = V(), b = V(), c = V(), d = V(), q0 = Q(), q1 = Q(), one = Q();
/** The turn that takes one pair of directions to another. The first of each pair is met exactly. */
const F0 = [V(), V(), V()], F1 = [V(), V(), V()], M0 = new THREE.Matrix4(), M1 = new THREE.Matrix4();
const frame = (o: THREE.Vector3[], x: THREE.Vector3, y: THREE.Vector3) => { o[0].copy(x).normalize(); o[1].copy(y).addScaledVector(o[0], -y.dot(o[0])).normalize(); o[2].crossVectors(o[0], o[1]); };
export function turnTo(out: THREE.Quaternion, x0: THREE.Vector3, y0: THREE.Vector3, x1: THREE.Vector3, y1: THREE.Vector3) { frame(F0, x0, y0); frame(F1, x1, y1); M0.makeBasis(F0[0], F0[1], F0[2]).transpose(); M1.makeBasis(F1[0], F1[1], F1[2]).multiply(M0); return out.setFromRotationMatrix(M1); }
export class Skeleton {
  root = new THREE.Group(); bone: THREE.Bone[] = []; rest: THREE.Vector3[] = []; /** Turn and place of each bone in body space. */ w: THREE.Quaternion[] = []; pos: THREE.Vector3[] = []; private par: number[] = []; meshes: THREE.SkinnedMesh[] = []; private off: THREE.Vector3[] = [];
  /** Length of each bone to the next, the way it points at rest, and which way its joint folds. */
  private len: number[] = []; private way: THREE.Vector3[] = []; private hinge: THREE.Vector3[] = []; /** A hand at rest: along the fingers, towards the thumb, out of the palm. */ hand = [[V(), V(), V()], [V(), V(), V()]];
  constructor(src: THREE.Object3D, mat: THREE.Material) {
    const g = cloneSkinned(src); this.root.add(g); g.updateMatrixWorld(true); const at = new Map<string, THREE.Bone>(); g.traverse((o) => { if ((o as THREE.Bone).isBone) at.set(o.name, o as THREE.Bone); const m = o as THREE.SkinnedMesh; if (m.isSkinnedMesh) { m.material = mat; m.castShadow = m.receiveShadow = true; this.meshes.push(m); } }); this.meshes.sort((p, q) => p.name.localeCompare(q.name));
    // One generous ball around the body, so people behind you cost nothing.
    for (const m of this.meshes) { m.boundingSphere = new THREE.Sphere(V(0, 0.9, 0), 1.7); if (Math.abs(m.matrixWorld.elements[0] - 1) > 1e-4) m.frustumCulled = false; }
    BONES.forEach((n, i) => { const o = at.get(n)!; this.bone[i] = o; this.rest[i] = o.getWorldPosition(V()); this.pos[i] = this.rest[i].clone(); this.w[i] = Q(); this.par[i] = BONES.indexOf(o.parent!.name as 'hips'); this.off[i] = this.par[i] < 0 ? V() : this.rest[i].clone().sub(this.rest[this.par[i]]); });
    for (const s of [0, LEFT]) { for (const [i, j] of [[ARM, FORE], [FORE, HAND], [THIGH, SHIN], [SHIN, FOOT]]) { this.len[i + s] = this.rest[i + s].distanceTo(this.rest[j + s]); this.way[i + s] = this.rest[j + s].clone().sub(this.rest[i + s]).normalize(); } for (const i of [ARM, THIGH]) { const h = this.way[i + s].clone().cross(this.way[i + 1 + s]).normalize(); this.hinge[i + s] = h; this.hinge[i + 1 + s] = h; }
      const H = this.hand[s ? 1 : 0], x = s ? -1 : 1; H[0].copy(this.way[FORE + s]); H[1].set(0, 0, -1).addScaledVector(H[0], H[0].z).normalize(); H[2].crossVectors(H[0], H[1]); if (H[2].x * x > 0) H[2].negate(); }
  }
  lod(i: number) { for (let k = 0; k < this.meshes.length; k++) this.meshes[k].visible = k === Math.min(i, this.meshes.length - 1); }
  /** Turns a bone in body space and works out where it starts. */
  set(i: number, q: THREE.Quaternion) { const p = this.par[i], pq = p < 0 ? one : this.w[p]; this.w[i].copy(q); this.bone[i].quaternion.copy(pq).invert().multiply(q); if (p < 0) this.pos[i].copy(this.bone[i].position); else this.pos[i].copy(this.off[i]).applyQuaternion(pq).add(this.pos[p]); }
  /** x: tips back, y: turns left, z: rolls left. In body space. */
  turn(i: number, x: number, y: number, z: number) { this.set(i, q0.setFromEuler(e.set(x, y, z, 'YXZ'))); }
  /** The same, but from its parent. */
  bend(i: number, x: number, y: number, z: number) { this.set(i, q0.copy(this.w[this.par[i]]).multiply(q1.setFromEuler(e.set(x, y, z, 'YXZ')))); }
  follow(i: number) { this.set(i, q0.copy(this.w[this.par[i]])); }
  /** Where a spot of the resting body has gone with a bone. */
  spot(i: number, p: THREE.Vector3, out: THREE.Vector3) { return out.copy(p).sub(this.rest[i]).applyQuaternion(this.w[i]).add(this.pos[i]); }
  /** Two bones reach for a point. The joint between them bends towards pole. i is the upper one. Returns how far short it falls. */
  reach(i: number, to: THREE.Vector3, pole: THREE.Vector3) {
    this.follow(i); const A = this.pos[i], L1 = this.len[i], L2 = this.len[i + 1]; d.copy(to).sub(A); const far = Math.max(d.length(), 1e-4), D = clamp(far, Math.abs(L1 - L2) + 0.03, (L1 + L2) * 0.998); d.divideScalar(far); const k = (L1 * L1 + D * D - L2 * L2) / (2 * L1 * D), h = Math.sqrt(Math.max(1e-6, 1 - k * k));
    a.copy(pole).addScaledVector(d, -pole.dot(d)); if (a.lengthSq() < 1e-8) a.set(0, 0, -1).addScaledVector(d, d.z); a.normalize(); b.copy(d).multiplyScalar(k).addScaledVector(a, h); /* way of the upper bone */ c.copy(d).multiplyScalar(D).addScaledVector(b, -L1).normalize(); d.crossVectors(b, c); if (d.lengthSq() < 1e-8) d.crossVectors(b, a).negate(); d.normalize();
    this.set(i, turnTo(q0, this.way[i], this.hinge[i], b, d)); this.set(i + 1, turnTo(q0, this.way[i + 1], this.hinge[i + 1], c, d)); return far - D;
  }
  /** Turns a hand to q and lets the forearm take half of the twist, as real ones do. s is 0 or LEFT. */
  wrist(s: number, q: THREE.Quaternion) {
    const f = FORE + s; a.copy(this.way[f]).applyQuaternion(this.w[f]); q1.copy(this.w[f]).invert().premultiply(q); /* what is left to turn, in body space */ const dot = q1.x * a.x + q1.y * a.y + q1.z * a.z; let t = 2 * Math.atan2(dot, q1.w); if (t > Math.PI) t -= Math.PI * 2; if (t < -Math.PI) t += Math.PI * 2; q1.setFromAxisAngle(a, clamp(t, -2.2, 2.2) * 0.55).multiply(this.w[f]); this.set(f, q1); this.set(HAND + s, q);
  }
  /** Closes a hand. 0 hangs loose, 1 is a fist, below 0 is spread flat. */
  grip(s: number, k: number, thumb = k) { const H = this.hand[s ? 1 : 0], x = s ? -1 : 1; q1.setFromAxisAngle(H[1], x * (k > 0 ? k * 0.78 : k * 0.7)); this.set(FING + s, q0.copy(this.w[HAND + s]).multiply(q1)); q1.setFromAxisAngle(H[1], x * (k > 0 ? k * 0.95 : k * 0.9)); this.set(TIP + s, q0.copy(this.w[FING + s]).multiply(q1)); q1.setFromAxisAngle(H[0], -x * Math.max(0, thumb) * 0.75); this.set(THUMB + s, q0.copy(this.w[HAND + s]).multiply(q1)); }
}
