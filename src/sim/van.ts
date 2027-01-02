/** The armored van. Once a day it stands somewhere along a trail, sells things through a slot in its side, and later drives down the road and out of the gate. */
import { GEAR, type GearId } from '../data/balance';
import { Rng, hash } from '../core/rng';
import { GATE, ROAD, TRACKS, boxes, buildingAt, groundY, reach, slope, type Box } from './layout';
import { WARES, type Stock } from './bunker';
import type { Sim } from './run';
/** to: which place on the trails. s: 0 not here yet, 1 standing, 2 about to go, 3 driving. d: meters driven. t: seconds left of what it is doing. */
export interface Van { to: number; s: 0 | 1 | 2 | 3; d: number; t: number; sold: Partial<Record<GearId, number>> }
export const VAN = { stay: 250, go: 6.5, reach: 3.4, warn: 6, markup: 1.15 } as const, VAN_REF = -78;
interface Node { x: number; z: number; ok: boolean; next: number; far: number; way: number[] }
let net: { nodes: Node[]; spots: number[] } | null = null;
/** Every point of every trail, with the shortest way from there to the road out. Worked out once, the first time somebody asks. */
export function trails() {
  if (net) return net; const nodes: Node[] = [], link = (a: number, b: number) => { nodes[a].way.push(b); nodes[b].way.push(a); };
  const solid = boxes.filter((b) => !b.lvl && b.mat !== 'fence'), free = (x: number, z: number) => { const y = groundY(x, z), g = slope(x, z); return Math.hypot(g[0], g[1]) < 0.42 && !buildingAt(x, z, 1.6) && !solid.some((b) => b.x1 > x - 1.3 && b.x0 < x + 1.3 && b.z1 > z - 1.3 && b.z0 < z + 1.3 && b.y1 > y + 0.3 && b.y0 < y + 2); };
  for (const l of [ROAD, ...TRACKS]) l.forEach(([x, z], i) => { nodes.push({ x, z, ok: free(x, z), next: -1, far: Infinity, way: [] }); const n = nodes.length - 1; if (i && free((x + l[i - 1][0]) / 2, (z + l[i - 1][1]) / 2)) link(n, n - 1); });
  for (let a = 0; a < nodes.length; a++) for (let b = a + 2; b < nodes.length; b++) if (Math.hypot(nodes[a].x - nodes[b].x, nodes[a].z - nodes[b].z) < 2.6) link(a, b);
  nodes[0].far = 0; const open = new Set([0]); while (open.size) { let a = -1; for (const i of open) if (a < 0 || nodes[i].far < nodes[a].far) a = i; open.delete(a); for (const b of nodes[a].way) { if (!nodes[b].ok) continue; const f = nodes[a].far + Math.hypot(nodes[a].x - nodes[b].x, nodes[a].z - nodes[b].z); if (f < nodes[b].far - 1e-6) { nodes[b].far = f; nodes[b].next = a; open.add(b); } } }
  const spots = nodes.map((_, i) => i).filter((i) => { const n = nodes[i], q = nodes[n.next]; if (!q || n.far === Infinity || Math.hypot(n.x - GATE.x, n.z - GATE.z) < 30 || reach(n.x, n.z) > 222) return false; const g = slope(n.x, n.z); return Math.hypot(g[0], g[1]) < 0.16; });
  return net = { nodes, spots };
}
const ways = new Map<number, { p: [number, number][]; at: number[] }>();
/** The way from one place to the edge of the world. */
function way(to: number) { let w = ways.get(to); if (w) return w; const { nodes } = trails(), p: [number, number][] = [], at: number[] = []; for (let i = to, n = 0; i >= 0 && nodes[i] && n < 999; i = nodes[i].next, n++) { const q = nodes[i], l = p[p.length - 1], d = l ? Math.hypot(q.x - l[0], q.z - l[1]) : 0; if (l && d < 0.5) continue; at.push(l ? at[at.length - 1] + d : 0); p.push([q.x, q.z]); } w = { p, at }; if (ways.size > 8) ways.clear(); ways.set(to, w); return w; }
const on = (w: ReturnType<typeof way>, d: number): [number, number] => { const { p, at } = w; if (d <= 0) return p[0]; let i = 1; while (i < p.length - 1 && at[i] < d) i++; if (!p[i]) return p[0]; const k = Math.min(1, (d - at[i - 1]) / (at[i] - at[i - 1] || 1)); return [p[i - 1][0] + (p[i][0] - p[i - 1][0]) * k, p[i - 1][1] + (p[i][1] - p[i - 1][1]) * k]; };
export const wayLength = (to: number) => { const a = way(to).at; return a[a.length - 1] ?? 0; };
/** Where it is. Forward is -sin(yaw), -cos(yaw), as for people. */
export function vanAt(v: Pick<Van, 'to' | 'd'>) { const w = way(v.to), [ax, az] = on(w, v.d + 1.9), [bx, bz] = on(w, v.d - 1.9), dx = ax - bx, dz = az - bz; return { x: (ax + bx) / 2, z: (az + bz) / 2, yaw: Math.atan2(-dx, -dz) }; }
/** The slot is on its left side, a little behind the door. */
export const slot = (x: number, z: number, yaw: number, out = 1.12) => { const c = Math.cos(yaw), s = Math.sin(yaw); return { x: x - c * out + s * 0.5, z: z + s * out + c * 0.5 }; };
/** What stands in the way while it is parked: five squares in a row. */
export function vanBoxes(x: number, z: number, yaw: number): Box[] { const y = groundY(x, z), s = Math.sin(yaw), c = Math.cos(yaw); return [-2.1, -1.05, 0, 1.05, 2.1].map((k) => ({ x0: x - s * k - 0.85, x1: x - s * k + 0.85, z0: z - c * k - 0.85, z1: z - c * k + 0.85, y0: y - 1, y1: y + 2.5, lvl: 0, mat: 'plate', see: false } as unknown as Box)); }
const five = (v: number) => Math.max(5, Math.ceil(v / 5 - 1e-9) * 5);
/** What it brought today. Cheaper than the bunker, dearer than the shop at home. */
export function vanStock(seed: number, day: number, sold: Van['sold'] = {}): Stock[] { const out: Stock[] = []; for (const w of WARES) { const r = new Rng(hash('van', seed, day, w.k)); if (r.next() < w.odds) out.push({ k: w.k, left: Math.max(0, r.int(w.n[0], w.n[1] + 1) - (sold[w.k] ?? 0)), price: five((GEAR[w.k].price || w.price || 20) * (GEAR[w.k].price ? VAN.markup : 1)) }); } return out; }

/** Plans the next visit. */
export function bookVan(sim: Sim, first = false) { const r = new Rng(hash('van-at', sim.seed, sim.night)); sim.van = { to: -1, s: 0, d: 0, t: first ? r.range(70, 130) : r.range(25, 90), sold: {} }; }
export function tickVan(sim: Sim, dt: number) {
  const v = sim.van; if (!v) return; v.t -= dt;
  if (v.s === 0) {
    if (v.t > 0 || sim.phase !== 'day') return; const { nodes, spots } = trails(), r = new Rng(hash('van-to', sim.seed, sim.night)), ps = sim.living().filter((p) => !p.lvl); let to = -1;
    for (let i = 0; i < 60; i++) { const q = spots[r.int(0, spots.length - 1)], n = nodes[q]; if (!n || ps.some((p) => Math.hypot(p.x - n.x, p.z - n.z) < 70)) continue; const at = vanAt({ to: q, d: 0 }); if (sim.build.pieces.size && [...sim.build.pieces.values()].some((b) => Math.hypot(b.gx * 2 + 1 - at.x, b.gz * 2 + 1 - at.z) < 5)) continue; to = q; break; }
    if (to < 0) { v.t = 10; return; } v.to = to; v.s = 1; v.t = VAN.stay; standVan(sim); sim.rev++; for (const p of sim.living()) sim.say(p.id, 'A van shop is here. Look for it on the map'); return;
  }
  const at = vanAt(v), near = sim.living().filter((p) => !p.lvl);
  if (v.s === 1) { const s = slot(at.x, at.z, at.yaw); if ((v.t <= 0 || sim.phase === 'night') && (v.t < -25 || !near.some((p) => Math.hypot(p.x - s.x, p.z - s.z) < 3))) { v.s = 2; v.t = VAN.warn; sim.rev++; for (const p of near) if (Math.hypot(p.x - at.x, p.z - at.z) < 40) sim.say(p.id, 'The van is leaving'); } return; }
  if (v.s === 2) { if (v.t <= 0) { v.s = 3; sim.world.setSolid(VAN_REF, null, false); sim.rev++; } return; }
  // It waits for anybody standing in front of it.
  const fx = -Math.sin(at.yaw), fz = -Math.cos(at.yaw); if (near.some((p) => { const dx = p.x - at.x, dz = p.z - at.z, a = dx * fx + dz * fz, b = Math.abs(dx * fz - dz * fx); return a > -2.6 && a < 6 && b < 1.7; })) return;
  const turn = Math.abs(Math.atan2(Math.sin(vanAt({ to: v.to, d: v.d + 5 }).yaw - at.yaw), Math.cos(vanAt({ to: v.to, d: v.d + 5 }).yaw - at.yaw))); v.d += dt * VAN.go * (1 - Math.min(0.6, turn)) * Math.min(1, 0.25 + v.d / 9);
  if (v.d >= wayLength(v.to) - 6) { sim.van = null; sim.rev++; }
}
/** Makes it solid while it is parked. */
export function standVan(sim: Sim) { const v = sim.van; if (!v || v.s === 0 || v.s === 3) { sim.world.setSolid(VAN_REF, null, false); return; } const a = vanAt(v); sim.world.setSolid(VAN_REF, vanBoxes(a.x, a.z, a.yaw), true); }
/** Whether somebody can reach the slot. */
export function atVan(sim: Sim, x: number, z: number, m: number = VAN.reach) { const v = sim.van; if (!v || v.s !== 1) return null; const a = vanAt(v), s = slot(a.x, a.z, a.yaw); return Math.hypot(x - s.x, z - s.z) < m ? { ...s, yaw: a.yaw, out: slot(a.x, a.z, a.yaw, 1.75) } : null; }
