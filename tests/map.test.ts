import { describe, expect, it } from 'vitest';
import { containers, generators, hatches, hides, piles, START, noteSpots, trees, boxes } from '../src/sim/layout';
import { World } from '../src/sim/world';
import { Sim } from '../src/sim/run';
import { NO_GEAR, NO_UPGRADES } from '../src/data/balance';
describe('the ranch can be walked', () => {
  const w = new World(); const go = (x: number, z: number, lvl: 0 | 1, fx = START.x, fz = START.z) => w.path(fx, fz, x, z, lvl, () => 1, 400000);
  it('reaches every container, hide, pile, generator, note and hatch', () => { const bad: string[] = []; const all = [...containers.map((c) => ({ ...c, n: `container ${c.id} ${c.kind} b${c.b}` })), ...hides.map((h) => ({ ...h, x: h.ex, z: h.ez, n: 'hide ' + h.id })), ...piles.map((q) => ({ ...q, n: 'pile ' + q.id })), ...generators.map((g) => ({ ...g, lvl: 0 as const, n: g.name })), ...noteSpots.map((q, i) => ({ ...q, n: 'note ' + i })), ...hatches.map((h) => ({ x: h.ax, z: h.az, lvl: 0 as const, n: h.name }))]; for (const c of all) { const q = c.lvl ? go(c.x, c.z, 1, 46, 8) : go(c.x, c.z, 0); if (!q) { bad.push('no path: ' + c.n); continue; } const e = q[q.length - 1]; if (Math.hypot(e.x - c.x, e.z - c.z) > 2.3) bad.push('too far: ' + c.n + ' ' + Math.hypot(e.x - c.x, e.z - c.z).toFixed(1)); } expect(bad).toEqual([]); });
  it('has a believable forest', () => { expect(trees.length).toBeGreaterThan(900); expect(boxes.length).toBeGreaterThan(400); });
});
describe('memory', () => {
  it('remembers a hiding place', () => { const s = new Sim(5); const p = s.addPlayer(1, { name: 'a', color: 0, gear: NO_GEAR, up: NO_UPGRADES }); s.phase = 'night'; const h = hides[0]; for (let i = 0; i < 2; i++) { p.x = h.ex; p.z = h.ez; p.hide = -1; s.command(1, { c: 'hide', id: 0 }); } expect(s.rake.hideMemory.get(0)).toBeGreaterThanOrEqual(2); });
});
