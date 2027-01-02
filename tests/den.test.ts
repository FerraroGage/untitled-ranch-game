import { describe, expect, it } from 'vitest';
import { NO_GEAR, NO_UPGRADES, RAKE, TIME } from '../src/data/balance';
import { Sim } from '../src/sim/run';
import { groundY, TUNNEL_Y, containers, hatches, ladderAt, dug } from '../src/sim/layout';
const game = (seed: number, night = 3) => { const s = new Sim(seed), p = s.addPlayer(1, { name: 'A', color: 0, gear: { ...NO_GEAR }, up: { ...NO_UPGRADES } }); s.night = night; return { s, p }; };
const under = (p: { x: number; y: number; z: number; lvl: 0 | 1 }, x: number, z: number) => { p.x = x; p.z = z; p.y = TUNNEL_Y; p.lvl = 1; };
describe('its home', () => {
  it('gets up when somebody comes in while it lies there, and gives them a moment', () => { const { s, p } = game(3); under(p, 48, 8); s.rake.sleep(); s.rake.update(s, 1 / 30); expect(s.rake.state).toBe('rise'); const x = s.rake.x; for (let i = 0; i < 6 * 30; i++) s.rake.update(s, 1 / 30); expect(s.rake.state).toBe('rise'); expect(s.rake.x).toBe(x); for (let i = 0; i < 2 * 30; i++) s.rake.update(s, 1 / 30); expect(s.rake.state).not.toBe('rise'); });
  it('knows nothing of visitors while it is out', () => { const { s, p } = game(4); s.phase = 'night'; s.rake.wake(s); s.rake.known = null; under(p, 46, -35); s.rake.hear(s, p.x, p.z, 1, 500, 1); expect(s.rake.known).toBeNull(); expect(s.rake.rage).toBe(0); });
  it('rages when it sees you there, runs faster and strikes sooner', () => { const { s, p } = game(5); s.phase = 'night'; s.phaseT = TIME.night / 2; under(p, 46, -38); const k = s.rake; k.sleep(); k.state = 'stalk'; k.t = 20; k.x = 46; k.z = -43; k.yaw = Math.PI; p.light = true; for (let i = 0; i < 30 && k.rage <= 0; i++) { k.yaw = Math.atan2(-(p.x - k.x), -(p.z - k.z)); k.update(s, 1 / 30); } expect(k.rage).toBeGreaterThan(40); expect(k.state).toBe('hunt'); expect(RAKE.rageRun).toBeGreaterThan(1); expect(RAKE.windup * RAKE.rageHit).toBeLessThan(0.5); });
});
describe('what you climb and search', () => {
  it('has a ladder by every way down, against a wall', () => { for (const h of hatches) { const L = ladderAt(h); expect(dug(L.x, L.z)).toBe(true); expect(dug(L.x + L.dx * 0.5, L.z + L.dz * 0.5)).toBe(false); expect(Math.hypot(L.x - h.bx, L.z - h.bz)).toBeLessThan(2.5); } });
  it('searches the engine and the trunk of a car apart', () => { const c = containers.filter((q) => q.kind === 'covered_car'); expect(c.map((q) => q.name).sort()).toEqual(['Engine', 'Trunk']); expect(Math.hypot(c[0].x - c[1].x, c[0].z - c[1].z)).toBeGreaterThan(3); expect(containers.every((q, i) => q.id === i)).toBe(true); });
});
describe('getting out', () => {
  it('is never shut in by a locked door for the night', () => { for (const seed of [62, 124, 155, 31]) { const { s, p } = game(seed, 5); p.x = -33; p.z = 24; p.y = s.world.floorAt(p.x, p.z, 50, 0); s.phase = 'night'; for (const d of s.doors) if (!d.open) { d.locked = true; } s.rake.wake(s); const k = s.rake, f = s.world.nearestFree(69, -62, 0)!; k.x = f[0]; k.z = f[1]; k.y = s.world.floorAt(f[0], f[1], 50, 0); let far = 0; for (let i = 0; i < 20 * 60; i++) { s.update(0.05); s.events = []; p.hp = 100; far = Math.max(far, Math.hypot(k.x - f[0], k.z - f[1])); } expect(far, `seed ${seed}`).toBeGreaterThan(25); } }, 30000);
});

describe('coming up', () => {
  it('climbs out of the well or a trapdoor at dusk, also in plain sight, and does nothing else until it is out', () => { const ways = new Set<number>(); for (let seed = 1; seed < 25; seed++) { const { s, p } = game(seed); s.rake.sleep(); s.rake.wake(s); const k = s.rake, c = k.climb!; expect(c).not.toBeNull(); ways.add(c.id); expect(k.shown).toBe('climb'); expect(k.lvl).toBe(0); /* The floor in there, not the roof over it. */ const floor = s.world.floorAt(c.to.x, c.to.z, groundY(c.to.x, c.to.z) + 1, 0); expect(k.y).toBeLessThan(floor - 1); let top = -99, was = k.y; for (let i = 0; i < 5 * 30 + 2; i++) { k.update(s, 1 / 30); expect(Math.abs(k.y - was)).toBeLessThan(0.3); was = k.y; top = Math.max(top, k.y); } expect(k.climb).toBeNull(); expect(k.shown).toBe(k.state); expect(Math.hypot(k.x - c.to.x, k.z - c.to.z)).toBeLessThan(0.6); expect(Math.abs(k.y - floor)).toBeLessThan(0.3); void p; } expect(ways.size).toBe(3); });
  it('picks another way out when somebody stands by one, unless it is the only one not shut in', () => { for (const h of hatches) { let same = 0; for (let seed = 1; seed < 13; seed++) { const { s, p } = game(seed); p.x = h.ax; p.z = h.az; s.rake.wake(s); if (s.rake.climb!.id === h.id) same++; } expect(same).toBeLessThan(h.id === 2 ? 5 : 1); } });
});
