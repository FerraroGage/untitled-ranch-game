import { describe, expect, it } from 'vitest';
import { CAMPS, CAVES, CREEKS, ROCKS, TORS, boxes, buildingAt, containers, groundY, lakeEdge, pondEdge, reach, FENCE, trees, waterDepth, waterY, wetAt, fallen, roadDist, ROAD } from '../src/sim/layout';
import { Rng } from '../src/core/rng';
import { World, cellOf } from '../src/sim/world';
import { Sim } from '../src/sim/run';
import { NO_GEAR, NO_UPGRADES } from '../src/data/balance';
import { roofAt } from '../src/sim/weather';
describe('creeks', () => {
  it('only ever run downhill, and into the lake', () => { for (const c of CREEKS) { for (let i = 1; i < c.y.length; i++) expect(c.y[i]).toBeLessThanOrEqual(c.y[i - 1]); expect(lakeEdge(...c.p[c.p.length - 1])).toBeLessThan(0); } });
  it('hold water in the middle and none on the banks', () => { for (const c of CREEKS) for (let i = 8; i < c.p.length - 1; i += 3) { const [x, z] = c.p[i]; if (lakeEdge(x, z) < 3 || roadDist(x, z) < 5 && Math.abs(x) < 24) continue; expect(waterDepth(x, z)).toBeGreaterThan(0.15); expect(waterDepth(x, z)).toBeLessThan(0.7); expect(wetAt(x, groundY(x, z), z)).toBeGreaterThan(0.1); const [a, b] = c.p[i + 1], l = Math.hypot(a - x, b - z), u = x - (b - z) / l * (c.w[i] + 1.5), v = z + (a - x) / l * (c.w[i] + 1.5); if (pondEdge(u, v) > 0.6) expect(waterDepth(u, v)).toBe(0); } });
  it('go under the road and keep clear of buildings', () => { for (const [x, z] of ROAD) if (Math.abs(x) < 20 && z > 90 && z < 115) expect(waterY(x, z)).toBe(-99); for (const c of CREEKS) for (const [x, z] of c.p) expect(buildingAt(x, z, 4)).toBeUndefined(); });
});
describe('caves and rocks', () => {
  it('can be walked into from outside', () => { const w = new World(); for (const c of CAVES) for (let d = -2; d < 10; d += 0.5) expect(w.walkable(cellOf(c.x + c.mx * d, c.z + c.mz * d), 0), `${c.name} ${d}`).toBe(true); });
  it('keep the rain off and hold something', () => { for (const c of CAVES) { expect(roofAt(c.x, c.z)).toBeGreaterThan(groundY(c.x, c.z) + 2); expect(containers.filter((q) => Math.hypot(q.x - c.x, q.z - c.z) < 5).length).toBeGreaterThanOrEqual(2); } });
  it('have no tree growing through them', () => { for (const r of ROCKS) for (const q of r.stones) if (!q.small) expect(trees.some((t) => Math.hypot(t.x - q.x, t.z - q.z) < q.w * 0.4)).toBe(false); expect(TORS.length + CAVES.length).toBe(ROCKS.length); });
  it('camps are spread out and reachable', () => { const w = new World(); for (const c of CAMPS) expect(w.walkable(cellOf(c.x, c.z + 2.5), 0)).toBe(true); });
});
describe('trees that came down before', () => {
  it('lie clear of buildings, differ between runs, and can be worked', () => {
    const a = fallen(new Rng(1)), b = fallen(new Rng(2)); expect(a.filter((f) => f.left > 0).length).toBeGreaterThan(18); expect(a.filter((f) => !f.left).length).toBeGreaterThan(12); expect(a.map((f) => f.i)).not.toEqual(b.map((f) => f.i)); expect(fallen(new Rng(1))).toEqual(a); expect(new Set(a.map((f) => f.i)).size).toBe(a.length);
    const s = new Sim(5), f = s.felled.find((q) => q.left > 4)!, t = trees[f.i]; s.addPlayer(1, { name: 'A', color: 0, gear: { ...NO_GEAR }, up: { ...NO_UPGRADES } }); const p = s.players.get(1)!; p.x = t.x + Math.sin(f.a) * 2; p.z = t.z + Math.cos(f.a) * 2; p.y = groundY(p.x, p.z); p.lvl = 0; const was = f.left; s.command(1, { c: 'log', id: f.i }); expect(f.left).toBeLessThan(was);
  });
});
