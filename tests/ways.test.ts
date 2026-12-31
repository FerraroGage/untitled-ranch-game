import { describe, expect, it } from 'vitest';
import { BUILDINGS, MINE, EXITS, GATE, START, TRACKS, groundY, reach, regionAt, relics, roadDist, sites, slope, waymarks } from '../src/sim/layout';
import { World } from '../src/sim/world';
import { placesOn, rumor } from '../src/sim/finds';
import { Sim } from '../src/sim/run';
import { NO_GEAR, NO_UPGRADES, backpackSlots } from '../src/data/balance';
import { slotsUsed } from '../src/sim/backpack';
const w = new World(), way = (x: number, z: number) => w.path(START.x, START.z, x, z, 0, () => 1, 400000);
const game = () => { const s = new Sim(77); s.addPlayer(1, { name: 'A', color: 0, gear: { ...NO_GEAR }, up: { ...NO_UPGRADES } }); return { s, p: s.players.get(1)! }; };
describe('ways through the valley', () => {
  it('has no track that just stops', () => {
    const on = (x: number, z: number, not: number) => TRACKS.some((t, i) => i !== not && t.some(([a, b]) => Math.hypot(a - x, b - z) < 12));
    TRACKS.forEach((t, i) => { for (const [x, z] of [t[0], t[t.length - 1]]) { const edge = reach(x, z) > 236, home = reach(x, z) < 122 || Math.abs(x) < 1, top = groundY(x, z) > 20, door = BUILDINGS.some((b) => Math.hypot(b.x - x, b.z - z) < 11) || Math.hypot(MINE.x - x, MINE.z - z) < 12; expect(edge || home || top || door || on(x, z, i), `track ${i} ends at ${x},${z}`).toBe(true); } });
  });
  it('lets you walk to every find and both ways out', () => { expect(sites.length).toBeGreaterThan(18); for (const q of [...sites, ...EXITS]) { expect(way(q.x, q.z), `${q.x},${q.z}`).not.toBeNull(); expect(Math.hypot(...slope(q.x, q.z))).toBeLessThan(0.6); } });
  it('keeps the finds off the path but close to one', () => { for (const q of sites) { const d = roadDist(q.x, q.z); expect(d).toBeGreaterThan(5.9); } });
});
describe('what is going on today', () => {
  it('is the same on every device and different from day to day', () => { for (let d = 1; d < 9; d++) { const a = placesOn(5, d); expect(placesOn(5, d)).toEqual(a); expect(a.length).toBe(3); expect(new Set(a.map((q) => q.kind)).size).toBe(3); for (const q of placesOn(5, d + 1)) expect(a.some((o) => o.x === q.x && o.z === q.z)).toBe(false); } });
  it('pulls different runs different ways', () => { const s = new Set<string>(); for (let i = 0; i < 40; i++) s.add(placesOn(i, 1).map((q) => `${q.x | 0},${q.z | 0}`).join(' ')); expect(s.size).toBeGreaterThan(36); });
  it('sends people in more than one direction', () => { for (let i = 0; i < 60; i++) { const a = placesOn(i, 1); for (const p of a) for (const q of a) if (p !== q) expect(Math.hypot(p.x - q.x, p.z - q.z)).toBeGreaterThan(39); expect(rumor(a[0]).length).toBeLessThan(70); } });
  it('puts the loot there, and clears away what is left the next morning', () => {
    const { s, p } = game(), now = placesOn(77, 1), want = now.flatMap((q) => q.loot).length; expect(s.drops.length).toBe(want); s.drops.push({ id: 5000, item: 'gold', x: 0, y: 0, z: 0, lvl: 0 }); const d = s.drops[0]; p.x = d.x; p.z = d.z; p.y = d.y; s.command(1, { c: 'pickup', id: d.id }); expect(p.items).toEqual([d.item]);
    (s as unknown as { dawn(): void }).dawn(); expect(s.drops.some((q) => q.id === 5000)).toBe(true); expect(s.drops.length).toBe(placesOn(77, 2).flatMap((q) => q.loot).length + 1); expect(slotsUsed(p.items)).toBeLessThanOrEqual(backpackSlots(0));
  });
});
describe('leaving', () => {
  const out = (x: number, z: number) => { const { s, p } = game(); s.night = 2; s.pot.add(1000); p.x = x; p.z = z; p.y = groundY(x, z); s.command(1, { c: 'leave' }); return p; };
  it('works at the gate', () => { const p = out(GATE.x, GATE.z); expect(p.state).toBe('left'); expect(p.payout).toBe(1000); });
  it('works on the old road, for more', () => { const p = out(EXITS[1].x, EXITS[1].z); expect(p.state).toBe('left'); expect(p.payout).toBe(1150); });
  it('works nowhere else', () => { expect(out(0, 60).state).toBe('alive'); });
});
describe('things to find your way by', () => {
  it('puts a post where trails meet, and its arrow on a trail', () => { const posts = waymarks.filter((q) => q.k === 'post'); expect(posts.length).toBeGreaterThan(15); for (const q of posts) { const x = q.x - Math.sin(q.ry) * 7.5, z = q.z - Math.cos(q.ry) * 7.5; expect(roadDist(q.x, q.z)).toBeGreaterThan(1.6); expect(roadDist(x, z), `post at ${q.x | 0},${q.z | 0}`).toBeLessThan(5); } });
  it('marks the borders in more than one way', () => expect(new Set(waymarks.map((q) => q.k)).size).toBe(4));
  it('never stands anything in a trail, a building or each other', () => { for (const q of [...relics, ...waymarks.filter((w) => w.k !== 'arch')]) { expect(roadDist(q.x, q.z)).toBeGreaterThan(1.6); expect(BUILDINGS.some((b) => Math.abs(b.x - q.x) < b.w / 2 + 0.6 && Math.abs(b.z - q.z) < b.d / 2 + 0.6)).toBe(false); } for (const q of waymarks.filter((w) => w.k === 'arch')) expect(way(q.x, q.z)).not.toBeNull(); });
  it('fills the bare ground in several parts of the valley', () => { expect(relics.length).toBeGreaterThan(18); expect(new Set(relics.map((q) => regionAt(q.x, q.z))).size).toBeGreaterThan(5); });
});
