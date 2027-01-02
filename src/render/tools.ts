/** The axe, the shovel and the pickaxe in your hands, and how each one is swung. */
import * as THREE from 'three';
import { clamp } from '../core/rng';
import { Spring } from './gait';
import { type Kit, patch } from './kit';
import { POSES, keep, seat } from './grip';
import { loft } from './guns';
import { Hand } from './hand';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export type ToolId = 1 | 2 | 3;
/** One moment of a stroke: where the hands are, how the tool is turned, and how far the upper hand has slid along the handle. */
interface Key { t: number; p: [number, number, number]; r: [number, number, number]; s: number }
/** The same, told by where the handle points (d) and where the cutting edge faces (e), as seen by your own eyes. */
function turned(keys: { t: number; p: [number, number, number]; d: [number, number, number]; e: [number, number, number]; s: number }[]): Key[] {
  const w = Math.PI * 2; let was: number[] | null = null; return keys.map(({ t, p, d, e, s }) => { const y = V(...d).normalize(), z = V(...e).addScaledVector(y, -V(...e).dot(y)).normalize(), u = new THREE.Euler().setFromRotationMatrix(new THREE.Matrix4().makeBasis(y.clone().cross(z), y, z), 'YXZ'), r = [u.x, u.y, u.z].map((v, i) => was ? v + Math.round((was[i] - v) / w) * w : v) as [number, number, number]; was = r; return { t, p, r, s }; });
}
/** Every stroke starts where the last one landed, is drawn back, held for a breath, and comes down fast. */
export const SWING: Record<ToolId, Key[]> = {
  // A felling stroke: over the right shoulder, round, and into the side of the trunk with the edge in front.
  1: turned([{ t: 0, p: [-0.07, -0.085, -0.5], d: [0.52, 0.34, -0.78], e: [-0.8, -0.2, -0.56], s: 0 }, { t: 0.12, p: [-0.04, -0.085, -0.47], d: [0.56, 0.37, -0.74], e: [-0.8, -0.18, -0.57], s: 0 }, { t: 0.55, p: [0.24, 0.02, -0.39], d: [0.64, 0.74, 0.1], e: [-0.25, -0.1, -1], s: 1 }, { t: 0.72, p: [0.26, 0.04, -0.37], d: [0.64, 0.72, 0.24], e: [-0.2, -0.1, -1], s: 1 }, { t: 1, p: [-0.07, -0.085, -0.5], d: [0.52, 0.34, -0.78], e: [-0.8, -0.2, -0.56], s: 0 }]),
  2: [{ t: 0, p: [0.06, -0.30, -0.78], r: [1.56, 0.1, 0], s: 0 }, { t: 0.14, p: [0.06, -0.31, -0.74], r: [1.78, 0.1, 0], s: 0 }, { t: 0.36, p: [0.07, -0.16, -0.62], r: [2.08, 0.14, 0.06], s: 0 }, { t: 0.53, p: [0.19, -0.13, -0.6], r: [2.02, 0.66, 0.85], s: 0 }, { t: 0.76, p: [0.08, -0.16, -0.5], r: [1.7, 0.14, 0], s: 0 }, { t: 1, p: [0.06, -0.30, -0.78], r: [1.56, 0.1, 0], s: 0 }],
  3: [{ t: 0, p: [0.02, -0.24, -0.5], r: [-1.5, 0.12, 0.05], s: 0 }, { t: 0.13, p: [0.03, -0.22, -0.48], r: [-1.35, 0.12, 0.05], s: 0 }, { t: 0.56, p: [0.14, 0.03, -0.36], r: [0.35, -0.15, -0.18], s: 1 }, { t: 0.72, p: [0.14, 0.06, -0.34], r: [0.5, -0.15, -0.2], s: 1 }, { t: 1, p: [0.02, -0.24, -0.5], r: [-1.5, 0.12, 0.05], s: 0 }],
};
/** Where the hands sit on each handle: the low one, and the high one near and far from the head. */
const GRIP: Record<ToolId, { low: number; high: [number, number]; r: number }> = { 1: { low: -0.24, high: [-0.02, 0.17], r: 0.012 }, 2: { low: 0.45, high: [-0.05, -0.05], r: 0.016 }, 3: { low: -0.25, high: [-0.02, 0.19], r: 0.013 } };
/** What the hands feel when the head lands. stick: how long it stays in, as a part of the stroke. back: how it jumps back, along the view, up, and tipping. sink: how far it still goes in. ring: how the handle trembles. eye: a nudge to the view, up, sideways and rolled. */
export interface Bite { stick: number; back: [number, number, number]; sink: number; ring: number; eye: [number, number, number] }
export const BITE: Record<ToolId, Bite> = {
  1: { stick: 0.12, back: [0.35, 0.1, 0.9], sink: 0.018, ring: 1, eye: [-0.16, 0.2, 0.26] }, 2: { stick: 0.14, back: [0.08, -0.12, -0.35], sink: 0.05, ring: 0.25, eye: [-0.2, 0, 0.05] }, 3: { stick: 0.05, back: [0.75, 0.5, 2.6], sink: 0.008, ring: 1.6, eye: [-0.3, 0.05, 0.12] },
};
interface Pose3 { p: [number, number, number]; r: [number, number, number]; s: number }
const now: Pose3 = { p: [0, 0, 0], r: [0, 0, 0], s: 0 }, FAST = 0.94;
/** The way down: it gathers speed until just before the end, and is stopped by what it hits. */
export const strike = (u: number) => { const k = u < FAST ? 0.965 * Math.pow(u / FAST, 2.5) : 1 - 0.035 * Math.pow(1 - (u - FAST) / (1 - FAST), 2); return clamp(k, 0, 1); };
/** A place on the stroke. 0 and 1 are the blow. The way up runs through its places without stopping, and comes to rest only at the top. Hands back the same object every time. */
export function pose(id: ToolId, t: number): Pose3 {
  const K = SWING[id], n = K.length; t = clamp(t, 0, 1); let i = 0; while (i < n - 2 && t > K[i + 1].t) i++; const a = K[i], b = K[i + 1], h = b.t - a.t, u = clamp((t - a.t) / h, 0, 1), last = i === n - 2, k = strike(u), u2 = u * u, u3 = u2 * u, h0 = 2 * u3 - 3 * u2 + 1, h1 = u3 - 2 * u2 + u, h2 = 3 * u2 - 2 * u3, h3 = u3 - u2;
  // Slopes that never overshoot: flat where the way turns round, the smaller of both sides elsewhere.
  const slope = (j: number, f: (q: Key) => number) => { if (j === 0 || j >= n - 2) return 0; const l = (f(K[j]) - f(K[j - 1])) / (K[j].t - K[j - 1].t), r = (f(K[j + 1]) - f(K[j])) / (K[j + 1].t - K[j].t); return l * r <= 0 ? 0 : 2 * l * r / (l + r); }, m = (f: (q: Key) => number) => last ? f(a) + (f(b) - f(a)) * k : h0 * f(a) + h1 * h * slope(i, f) + h2 * f(b) + h3 * h * slope(i + 1, f);
  for (let j = 0; j < 3; j++) { now.p[j] = m((q) => q.p[j]); now.r[j] = m((q) => q.r[j]); } now.s = m((q) => q.s); return now;
}
/** Longer handle, same head. The scan is of a small hatchet. */
function axe(g: THREE.BufferGeometry, head: boolean) { const src = head ? g : keep(g, (c) => c.y < 0.146), o = src.clone(), p = o.attributes.position = (src.attributes.position as THREE.BufferAttribute).clone() as THREE.BufferAttribute; for (let i = 0; i < p.count; i++) { const y = p.getY(i), up = Math.max(0, y - 0.146), dn = Math.min(y, 0.146); p.setXYZ(i, p.getX(i) * 1.35, dn * 2.55 - 0.1 + up * 1.45, p.getZ(i) * 1.35); } o.computeVertexNormals(); return o; }
export function toolBody(kit: Kit, id: ToolId): THREE.Group {
  const g = new THREE.Group(), add = (geo: THREE.BufferGeometry, m: THREE.Material) => { const q = new THREE.Mesh(geo, m); q.castShadow = true; g.add(q); }, own = (m: THREE.Material) => patch(m.clone(), { wet: false });
  if (id === 2) { for (const p of kit.parts('rusted_spade_01')) add(p.geo, own(p.mat)); return g; }
  for (const p of kit.parts('hatchet')) add(axe(p.geo, id === 1), own(p.mat)); if (id === 1) return g;
  // The head: one forged bar, thick at the eye, drawn out to a point on one side and a chisel edge on the other.
  const arc = (z: number) => 0.275 - z * z * 1.05, B = 0.5, rows: [number, number, number, number, number, number, number][] = [[-0.27, 0.004, 0.005], [-0.24, 0.013, 0.015], [-0.13, 0.021, 0.026], [-0.045, 0.026, 0.034], [-0.03, 0.046, 0.046], [0.03, 0.046, 0.046], [0.045, 0.026, 0.034], [0.13, 0.026, 0.025], [0.22, 0.036, 0.014], [0.255, 0.043, 0.004]].map(([z, w, h]) => [0, arc(z), z, w, h, 3.2, B]);
  add(loft(rows, kit.q.min ? 7 : kit.q.level === 'low' ? 9 : 16, 0.5), kit.mat('rust')); return g;
}
/** Where your elbows hang, as seen by your own eyes. */
export const ELBOW = [V(0.27, -0.5, -0.06), V(-0.27, -0.5, -0.06)] as const;
const D = V(), F = V(), A1 = V(0, 1, 0), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion();
/** A fist on a round handle can turn about it. This one turns so that its forearm comes from the elbow, and the wrist bends for the rest. */
export class Fist {
  private p0: THREE.Vector3; private q0: THREE.Quaternion; private turn = 0; private fresh = true; slide = 0; constructor(private h: Hand, private y: number, private z: number) { this.p0 = h.group.position.clone(); this.q0 = h.group.quaternion.clone(); }
  /** p, q: the tool in front of your eyes. elbow: where the forearm starts. */
  aim(p: THREE.Vector3, q: THREE.Quaternion, elbow: THREE.Vector3, dt: number) {
    const g = this.h.group, cy = this.y + this.slide; D.copy(elbow).sub(p).applyQuaternion(q1.copy(q).invert()); D.y -= cy; D.z -= this.z; F.set(0, 0, 1).applyQuaternion(this.q0); let a = Math.atan2(D.x, D.z) - Math.atan2(F.x, F.z); while (a - this.turn > Math.PI) a -= Math.PI * 2; while (a - this.turn < -Math.PI) a += Math.PI * 2; const side = Math.hypot(D.x, D.z) / (D.length() + 1e-6); if (this.fresh) { this.turn = a; this.fresh = false; } else this.turn += (a - this.turn) * (1 - Math.exp(-dt * 22 * side * side));
    q2.setFromAxisAngle(A1, this.turn); g.quaternion.copy(q2).multiply(this.q0); g.position.copy(this.p0); g.position.z -= this.z; g.position.y -= this.y; g.position.applyQuaternion(q2); g.position.y += cy; g.position.z += this.z;
    F.copy(elbow).sub(p).applyQuaternion(q1).sub(g.position).applyQuaternion(q2.copy(g.quaternion).invert()); if (g.scale.x < 0) F.x = -F.x; this.h.sleeve.rotation.set(clamp(-Math.atan2(F.y, Math.hypot(F.x, F.z)), -0.6, 0.6), clamp(Math.atan2(F.x, F.z), -0.6, 0.6), 0, 'YXZ');
  }
  rest() { this.fresh = true; }
}
export class Tool {
  group = new THREE.Group(); private high: Hand; private low: Hand; private hi: Fist; private lo: Fist;
  constructor(kit: Kit, private id: ToolId) {
    const G = GRIP[id], down = id === 2 ? -1 : 1, mk = (left: boolean, y: number) => { const h = new Hand(kit, left); h.pose(POSES.haft); seat(h, V(-0.8, 0, -0.6), V(0, down, 0), left ? V(-0.4, 0, -1) : V(0.4, 0, -1), V(0, y, G.r * 0.4), V(0, -0.034, -0.075)); this.group.add(h.group); return h; };
    this.group.add(toolBody(kit, id)); this.low = mk(true, G.low); this.high = mk(false, G.high[0]); this.hi = new Fist(this.high, G.high[0], G.r * 0.4); this.lo = new Fist(this.low, G.low, G.r * 0.4);
  }
  private z = new Spring(420, 17); private y = new Spring(420, 19); private tip = new Spring(380, 13); private sink = new Spring(520, 40); private ring = 0; private out = { p: V(), r: new THREE.Euler(0, 0, 0, 'YXZ') };
  /** The moment the head meets wood, stone or soil. */
  hit() { const b = BITE[this.id]; this.z.push(b.back[0]); this.y.push(b.back[1]); this.tip.push(b.back[2]); this.sink.push(-b.sink * 30); this.ring = b.ring; }
  step(dt: number, t: number, motion: number) {
    this.ring *= Math.exp(-dt * 15); this.time += dt; const k = pose(this.id, t), G = GRIP[this.id], q = this.ring * (0.3 + 0.7 * motion), m = 0.4 + 0.6 * motion, shake = Math.sin(this.time * 190) * q; this.hi.slide = (G.high[1] - G.high[0]) * k.s;
    this.out.p.set(k.p[0] + shake * 0.0016, k.p[1] + this.y.step(dt) * m + this.sink.step(dt) * m, k.p[2] + this.z.step(dt) * m); this.out.r.set(k.r[0] + this.tip.step(dt) * m + shake * 0.006, k.r[1], k.r[2] + shake * 0.004); this.turn.setFromEuler(this.out.r); this.hi.aim(this.out.p, this.turn, ELBOW[0], dt); this.lo.aim(this.out.p, this.turn, ELBOW[1], dt); return this.out;
  }
  private time = 0; private turn = new THREE.Quaternion();
}
