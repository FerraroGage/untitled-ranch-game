import { describe, expect, it } from 'vitest';
import { BEASTS, HALF_BAR, NO_GEAR, NO_UPGRADES } from '../src/data/balance';
import { Sim } from '../src/sim/run';
import { READY } from '../src/render/beasts';
import { Host } from '../src/net/host';
import { SNOWS } from '../src/sim/wildlife';
import { Lying } from '../src/sim/weather';
import { loadSave } from '../src/save/save';
const two = (d = 8) => { const s = new Sim(7), put = (id: number, z: number) => { const p = s.addPlayer(id, { name: 'P' + id, color: 0, gear: { ...NO_GEAR, pistol: 1, pistolAmmo: 20 }, up: { ...NO_UPGRADES } }); p.x = -190; p.z = z; p.y = s.world.floorAt(p.x, z, 60, 0); p.hide = -1; p.hp = 100; return p; }, a = put(1, 44), b = put(2, 44 - d); s.rake.state = 'asleep'; s.wild.list = []; a.held = 1; return { s, a, b, shoot: (yaw = 0) => { a.reloadT = 0; a.loading = false as never; a.mags[1] = 8; s.command(1, { c: 'shoot', yaw, pitch: Math.atan2(b.y + 0.95 - a.y - 1.66, d) }); } }; };
describe('friendly fire', () => {
  it('a shot at a friend hurts them, and only them', () => { const { a, b, shoot } = two(); shoot(); expect(b.hp).toBeCloseTo(100 - HALF_BAR * 2, 1); expect(a.hp).toBe(100); });
  it('does nothing when it is off, or when it goes past them', () => { const { s, b, shoot } = two(); s.ff = false; shoot(); expect(b.hp).toBe(100); s.ff = true; shoot(0.6); shoot(3); expect(b.hp).toBe(100); shoot(); expect(b.hp).toBeLessThan(100); });
  it('puts a friend down, so that they can be helped up', () => { const { b, shoot } = two(); for (let i = 0; i < 3; i++) shoot(); expect(b.state).toBe('down'); });
  it('someone hiding is not hit', () => { const { b, shoot } = two(); b.hide = 0; shoot(); expect(b.hp).toBe(100); });
  it('the choice is kept with the game, and older saves have it on', () => { const h = new Host(7, false); h.ff = false; expect(h.ff).toBe(false); expect(loadSave({ settings: { ff: false } }).settings.ff).toBe(false); expect(loadSave({ settings: {} }).settings.ff).toBe(true); });
});
describe('the white fox', () => {
  it('every animal is made ready for the screen', () => { expect(READY.length).toBe(BEASTS.length); expect(Math.min(...READY)).toBeGreaterThan(0); });
  it('lives in the snow and nowhere else', () => { for (let seed = 1; seed < 7; seed++) { const s = new Sim(seed), f = s.wild.list.filter((b) => b.kind === 5); expect(f.length).toBe(BEASTS[5].day); for (const b of f) expect(Math.min(...SNOWS.map((h) => Math.hypot(h.x - b.x, h.z - b.z) - h.r))).toBeLessThan(1); } });
  it('there is snow there from the first morning', () => { const L = new Lying(), got: string[] = []; for (let seed = 1; seed < 5; seed++) { L.at(seed, 1, 'day', 5); for (const h of SNOWS) got.push(`${h.x},${h.z} ${L.snow(h.x, h.z).toFixed(2)}`); } expect(got.filter((g) => +g.split(' ')[1] < 0.2)).toEqual([]); });
  it('has a pelt of its own', () => { const { s, a } = two(); s.dead = [{ id: 9, kind: 5, x: a.x + 1, z: a.z, yaw: 0, left: 1, at: 0 }]; s.command(1, { c: 'dress', id: 9 }); expect(a.items).toEqual(['whitepelt']); });
});
