/** How fingers sit around things, and how a hand is put onto what it holds. */
import * as THREE from 'three';
import { Hand, type Pose } from './hand';
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
/** How the fingers sit around each thing you hold. */
export const POSES: Record<string, Pose> = {
  torch: { index: [0.8, 1.05, 0.6], middle: [0.9, 1.15, 0.65], ring: [1.0, 1.15, 0.65], pinky: [1.05, 1.2, 0.65], thumb: [-0.45, -0.7, -0.2, 0.35, 0.5], wrist: [0.1, 0.35] },
  pistol: { index: [0.4, 0.8, 0.45], middle: [1.1, 1.4, 0.8], ring: [1.2, 1.4, 0.8], pinky: [1.25, 1.4, 0.8], thumb: [-0.45, -0.35, 0, 0.1, 0.1], wrist: [-0.3, 0.42] },
  support: { index: [1.0, 1.15, 0.5], middle: [1.05, 1.2, 0.5], ring: [1.1, 1.2, 0.5], pinky: [1.1, 1.2, 0.5], thumb: [-0.4, -0.25, 0, 0.05, 0.05], wrist: [-0.35, 0.42] },
  fore: { index: [0.95, 1.1, 0.6], middle: [1.0, 1.15, 0.6], ring: [1.05, 1.15, 0.6], pinky: [1.1, 1.15, 0.6], thumb: [-0.1, -0.45, 0, 0.3, 0.4], wrist: [-0.35, 0.45] },
  /** A whole fist round a handle, with the thumb closed over the fingers. */
  haft: { index: [1.1, 1.35, 0.75], middle: [1.15, 1.4, 0.75], ring: [1.2, 1.4, 0.75], pinky: [1.25, 1.4, 0.75], thumb: [-0.5, -0.25, -0.2, 0.5, 0.7], wrist: [-0.35, 0.45] },
  rest: { index: [0.3, 0.4, 0.2], middle: [0.4, 0.5, 0.25], ring: [0.5, 0.55, 0.3], pinky: [0.55, 0.6, 0.3], spread: 0.1, thumb: [0.1, -0.15, 0, 0.15, 0.2], wrist: [0.05, 0] },
};
/** Puts a hand so that a direction in its palm lines up with the thing it grips. grip and palm are in hand space, dir and face in the item's space, at is where the grip centre goes. */
export function seat(h: Hand, grip: THREE.Vector3, dir: THREE.Vector3, face: THREE.Vector3, at: THREE.Vector3, centre: THREE.Vector3) {
  const left = h.group.scale.x < 0, g = grip.clone().normalize(), c = centre.clone(); if (left) { g.x *= -1; c.x *= -1; } const y0 = V(0, -1, 0), z0 = g.clone().cross(y0).normalize(), d = dir.clone().normalize(), f = face.clone().addScaledVector(d, -face.dot(d)).normalize(), z1 = d.clone().cross(f).normalize(), a = new THREE.Matrix4().makeBasis(g, y0, z0), b = new THREE.Matrix4().makeBasis(d, f, z1);
  h.group.quaternion.setFromRotationMatrix(b.multiply(a.transpose())); h.group.position.copy(at).sub(c.applyQuaternion(h.group.quaternion));
}
/** Keeps only the triangles a test accepts. Some scans hold several objects side by side. */
export function keep(g: THREE.BufferGeometry, ok: (c: THREE.Vector3) => boolean) { const f = g.index ? g.toNonIndexed() : g, p = f.attributes.position, use: number[] = [], c = new THREE.Vector3(); for (let i = 0; i < p.count; i += 3) { c.set(0, 0, 0); for (let k = 0; k < 3; k++) c.add(V(p.getX(i + k), p.getY(i + k), p.getZ(i + k))); if (ok(c.multiplyScalar(1 / 3))) use.push(i, i + 1, i + 2); } const o = f.clone(); o.setIndex(use); return o; }
