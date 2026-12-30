/** The axe, the shovel and the pickaxe in your hands, and how each one is swung. */
import * as THREE from 'three';
import { smooth } from '../core/rng';
import { type Kit, patch } from './kit';
import { POSES, keep, seat } from './grip';
import { loft } from './guns';
import { Hand } from './hand';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export type ToolId = 1 | 2 | 3;
/** One moment of a stroke: where the hands are, how the tool is turned, and how far the upper hand has slid along the handle. */
interface Key { t: number; p: [number, number, number]; r: [number, number, number]; s: number }
/** Every stroke starts where the last one landed, is drawn back, held for a breath, and comes down fast. */
const SWING: Record<ToolId, Key[]> = {
  1: [{ t: 0, p: [0.03, -0.15, -0.5], r: [-0.95, 0.5, 1.15], s: 0 }, { t: 0.12, p: [0.05, -0.15, -0.47], r: [-0.85, 0.42, 1.1], s: 0 }, { t: 0.55, p: [0.27, -0.03, -0.38], r: [0.3, -0.75, 0.72], s: 1 }, { t: 0.72, p: [0.29, -0.01, -0.36], r: [0.42, -0.9, 0.66], s: 1 }, { t: 1, p: [0.03, -0.15, -0.5], r: [-0.95, 0.5, 1.15], s: 0 }],
  2: [{ t: 0, p: [0.06, -0.37, -0.76], r: [1.6, 0.1, 0], s: 0 }, { t: 0.14, p: [0.06, -0.35, -0.74], r: [1.74, 0.1, 0], s: 0 }, { t: 0.36, p: [0.06, -0.24, -0.64], r: [1.96, 0.12, 0.05], s: 0 }, { t: 0.52, p: [0.15, -0.21, -0.62], r: [1.95, 0.5, 0.6], s: 0 }, { t: 0.76, p: [0.07, -0.27, -0.62], r: [1.76, 0.12, 0], s: 0 }, { t: 1, p: [0.06, -0.37, -0.76], r: [1.6, 0.1, 0], s: 0 }],
  3: [{ t: 0, p: [0.02, -0.24, -0.5], r: [-1.5, 0.12, 0.05], s: 0 }, { t: 0.13, p: [0.03, -0.22, -0.48], r: [-1.35, 0.12, 0.05], s: 0 }, { t: 0.56, p: [0.14, 0.03, -0.36], r: [0.35, -0.15, -0.18], s: 1 }, { t: 0.72, p: [0.14, 0.06, -0.34], r: [0.5, -0.15, -0.2], s: 1 }, { t: 1, p: [0.02, -0.24, -0.5], r: [-1.5, 0.12, 0.05], s: 0 }],
};
/** Where the hands sit on each handle: the low one, and the high one near and far from the head. */
const GRIP: Record<ToolId, { low: number; high: [number, number]; r: number }> = { 1: { low: -0.24, high: [-0.02, 0.17], r: 0.012 }, 2: { low: 0.45, high: [-0.05, -0.05], r: 0.016 }, 3: { low: -0.25, high: [-0.02, 0.19], r: 0.013 } };
export function pose(id: ToolId, t: number) { const K = SWING[id]; let i = 0; while (i < K.length - 2 && t > K[i + 1].t) i++; const a = K[i], b = K[i + 1], u = Math.min(1, Math.max(0, (t - a.t) / (b.t - a.t))), k = i === K.length - 2 ? u * u * u : smooth(0, 1, u), m = (x: number, y: number) => x + (y - x) * k; return { p: a.p.map((v, j) => m(v, b.p[j])) as [number, number, number], r: a.r.map((v, j) => m(v, b.r[j])) as [number, number, number], s: m(a.s, b.s) }; }
/** Longer handle, same head. The scan is of a small hatchet. */
function axe(g: THREE.BufferGeometry, head: boolean) { const src = head ? g : keep(g, (c) => c.y < 0.146), o = src.clone(), p = o.attributes.position = (src.attributes.position as THREE.BufferAttribute).clone() as THREE.BufferAttribute; for (let i = 0; i < p.count; i++) { const y = p.getY(i), up = Math.max(0, y - 0.146), dn = Math.min(y, 0.146); p.setXYZ(i, p.getX(i) * 1.35, dn * 2.55 - 0.1 + up * 1.45, p.getZ(i) * 1.35); } o.computeVertexNormals(); return o; }
export function toolBody(kit: Kit, id: ToolId): THREE.Group {
  const g = new THREE.Group(), add = (geo: THREE.BufferGeometry, m: THREE.Material) => { const q = new THREE.Mesh(geo, m); q.castShadow = true; g.add(q); }, own = (m: THREE.Material) => patch(m.clone(), { wet: false });
  if (id === 2) { for (const p of kit.parts('rusted_spade_01')) add(p.geo, own(p.mat)); return g; }
  for (const p of kit.parts('hatchet')) add(axe(p.geo, id === 1), own(p.mat)); if (id === 1) return g;
  // The head: one forged bar, thick at the eye, drawn out to a point on one side and a chisel edge on the other.
  const arc = (z: number) => 0.275 - z * z * 1.05, B = 0.5, rows: [number, number, number, number, number, number, number][] = [[-0.27, 0.004, 0.005], [-0.24, 0.013, 0.015], [-0.13, 0.021, 0.026], [-0.045, 0.026, 0.034], [-0.03, 0.046, 0.046], [0.03, 0.046, 0.046], [0.045, 0.026, 0.034], [0.13, 0.026, 0.025], [0.22, 0.036, 0.014], [0.255, 0.043, 0.004]].map(([z, w, h]) => [0, arc(z), z, w, h, 3.2, B]);
  add(loft(rows, kit.q.level === 'low' ? 10 : 16, 0.5), kit.mat('rust')); return g;
}
export class Tool {
  group = new THREE.Group(); private high: Hand; private low: Hand; private at: THREE.Vector3; private jolt = 0;
  constructor(kit: Kit, private id: ToolId) {
    const G = GRIP[id], down = id === 2 ? -1 : 1, mk = (left: boolean, y: number) => { const h = new Hand(kit, left); h.pose(POSES.fore); seat(h, V(-0.8, 0, -0.6), V(0, down, 0), left ? V(-0.4, 0, -1) : V(0.4, 0, -1), V(0, y, G.r * 0.4), V(0, -0.034, -0.075)); this.group.add(h.group); return h; };
    this.group.add(toolBody(kit, id)); this.low = mk(true, G.low); this.high = mk(false, G.high[0]); this.at = this.high.group.position.clone(); void this.low;
  }
  /** The moment the head meets wood, stone or soil. */
  hit() { this.jolt = 1; }
  step(dt: number, t: number, motion: number) { this.jolt *= Math.exp(-dt * 13); const k = pose(this.id, t), G = GRIP[this.id], j = this.jolt * motion; this.high.group.position.copy(this.at); this.high.group.position.y += (G.high[1] - G.high[0]) * k.s; return { p: V(...k.p).add(V(Math.sin(j * 21) * 0.006 * j, j * 0.012, j * 0.018)), r: new THREE.Euler(k.r[0] + Math.sin(j * 18) * 0.05 * j, k.r[1], k.r[2], 'YXZ') }; }
}
