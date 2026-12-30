/** Every morning three things are going on somewhere in the valley, each in a different direction. What and where comes from the seed alone, so every device agrees. */
import { Rng, hash } from '../core/rng';
import type { LootId } from '../data/balance';
import { groundY, sites } from './layout';
import { rollLoot } from './loot';
export type FindKind = 'crows' | 'smoke' | 'cloth';
export interface Place { kind: FindKind; x: number; z: number; y: number; loot: { item: LootId; x: number; z: number; y: number }[] }
/** Crows found something dead. Smoke is a camp someone just left. A cloth marks a stash, farther out and worth more. */
const WORTH: Record<FindKind, { n: [number, number]; danger: number }> = { crows: { n: [2, 3], danger: 0.55 }, smoke: { n: [2, 3], danger: 0.4 }, cloth: { n: [3, 4], danger: 0.85 } };
const cache = new Map<string, Place[]>();
export function placesOn(seed: number, day: number): Place[] {
  const key = `${seed},${day}`, have = cache.get(key); if (have) return have; const r = new Rng(hash('finds', seed, day)), out: Place[] = [], before = day > 1 ? placesOn(seed, day - 1) : [];
  const pool = r.shuffle(sites.map((_, i) => i)).map((i) => sites[i]).filter((s) => !before.some((b) => b.x === s.x && b.z === s.z)), way = (s: { x: number; z: number }) => Math.atan2(s.x, -s.z);
  const apart = (a: number, b: number) => { const d = Math.abs(a - b) % (Math.PI * 2); return Math.min(d, Math.PI * 2 - d); };
  for (const kind of r.shuffle<FindKind>(['crows', 'smoke', 'cloth'])) {
    const s = pool.find((s) => (kind === 'cloth') === (Math.max(Math.abs(s.x), Math.abs(s.z)) > 175) && !out.some((o) => apart(way(o), way(s)) < 0.95)) ?? pool.find((s) => !out.some((o) => o.x === s.x && o.z === s.z)); if (!s) continue;
    const w = WORTH[kind], turn = r.range(0, 6.283), n = r.int(...w.n); out.push({ kind, x: s.x, z: s.z, y: s.y, loot: Array.from({ length: n }, (_, i) => { const a = turn + i / n * 6.283 + r.range(-0.3, 0.3), d = r.range(1.15, 1.5), x = s.x + Math.cos(a) * d, z = s.z + Math.sin(a) * d; return { item: rollLoot(r, w.danger, day), x, z, y: groundY(x, z) }; }) });
  }
  if (cache.size > 40) cache.clear(); cache.set(key, out); return out;
}
const WAYS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
/** Seen from the farmhouse yard. */
export const wayTo = (p: { x: number; z: number }) => WAYS[(Math.round(Math.atan2(p.x, -(p.z - 20)) / (Math.PI / 4)) + 8) % 8];
export const rumor = (p: Place) => ({ crows: `Crows are circling to the ${wayTo(p)}`, smoke: `Smoke is rising in the ${wayTo(p)}`, cloth: `Someone tied a red cloth to a post, far to the ${wayTo(p)}` })[p.kind];
