import { describe, expect, it } from 'vitest';
import { GUNS, NO_GEAR, NO_UPGRADES, RECIPES, reloadTime } from '../src/data/balance';
import { Sim } from '../src/sim/run';
import { validCmd } from '../src/net/protocol';
import { benches } from '../src/sim/layout';
import { AutoScale } from '../src/render/scale';

const setup = (gear = {}, seed = 9) => { const s = new Sim(seed), p = s.addPlayer(1, { name: 'A', color: 0, gear: { ...NO_GEAR, ...gear }, up: { ...NO_UPGRADES } }); s.phaseT = 60; s.rake.state = 'asleep'; return { s, p }; };
const wait = (s: Sim, t: number) => { for (let i = 0; i < t * 20; i++) s.update(0.05); };
const took = (s: Sim, e: string) => s.events.filter((q) => q.e === e).length;
describe('guns', () => {
  it('fires what is loaded, then has to be reloaded', () => { const { s, p } = setup({ pistol: 1, pistolAmmo: 8 }); s.command(1, { c: 'hold', h: 1 }); wait(s, 4); expect(p.mags[1]).toBe(6); for (let i = 0; i < 6; i++) { s.command(1, { c: 'shoot', yaw: 0, pitch: 0 }); wait(s, 0.3); } expect(took(s, 'pistol')).toBe(6); expect(p.gear.pistolAmmo).toBe(2); s.command(1, { c: 'shoot', yaw: 0, pitch: 0 }); expect(took(s, 'pistol')).toBe(6); wait(s, 4); expect(p.mags[1]).toBe(2); });
  it('cannot fire faster than the gun allows, or while loading', () => { const { s, p } = setup({ rifle: 1, rifleAmmo: 10 }); s.command(1, { c: 'hold', h: 3 }); wait(s, 5); for (let i = 0; i < 10; i++) s.command(1, { c: 'shoot', yaw: 0, pitch: 0 }); expect(took(s, 'rifle')).toBe(1); wait(s, 1.3); s.command(1, { c: 'reload' }); s.command(1, { c: 'shoot', yaw: 0, pitch: 0 }); expect(took(s, 'rifle')).toBe(1); wait(s, reloadTime(3, 1) + 0.2); expect(p.mags[3]).toBe(5); expect(p.gear.rifleAmmo).toBe(9); });
  it('never makes rounds out of nothing when guns are swapped mid-reload', () => { const { s, p } = setup({ pistol: 1, pistolAmmo: 3, shotgun: 1, shells: 1 }); for (let i = 0; i < 12; i++) { s.command(1, { c: 'hold', h: i % 2 ? 1 : 2 }); wait(s, 0.4); } wait(s, 5); expect(p.mags[1]).toBeLessThanOrEqual(3); expect(p.mags[2]).toBeLessThanOrEqual(1); });
  it('refuses a gun you do not own', () => { const { s, p } = setup(); s.command(1, { c: 'hold', h: 3 }); expect(p.held).toBe(0); });
  it('scares it off up close, mostly', () => { let ran = 0; for (let i = 1; i <= 40; i++) { const { s, p } = setup({ shotgun: 1, shells: 4 }, i); s.command(1, { c: 'hold', h: 2 }); wait(s, 4); s.phase = 'night'; Object.assign(s.rake, { state: 'stalk', x: p.x, z: p.z + 9, y: p.y, lvl: 0 }); s.command(1, { c: 'shoot', yaw: 0, pitch: 1.2 }); if (s.rake.state === 'retreat') ran++; } expect(ran).toBeGreaterThan(20); expect(ran).toBeLessThan(40); });
  it('tells everything within earshot where you are', () => { const { s, p } = setup({ rifle: 1, rifleAmmo: 5 }); s.command(1, { c: 'hold', h: 3 }); wait(s, 5); s.phase = 'night'; Object.assign(s.rake, { state: 'stalk', x: p.x + 120, z: p.z, y: 0, lvl: 0, known: null }); s.command(1, { c: 'shoot', yaw: 0, pitch: 1 }); expect(s.rake.known).not.toBeNull(); expect(Math.hypot(s.rake.known!.x - p.x, s.rake.known!.z - p.z)).toBeLessThan(8); });
  it('gets louder and harder on the ears with size', () => { expect(GUNS[1].noise).toBeLessThan(GUNS[2].noise); expect(GUNS[2].noise).toBeLessThan(GUNS[3].noise); expect(GUNS[1].deaf).toBeLessThan(GUNS[2].deaf); });
});
describe('making things', () => {
  it('takes time and uses up what it needs', () => { const { s, p } = setup(); p.pouch.scrap = 5; s.command(1, { c: 'make', k: 'bandage' }); wait(s, 2); expect(p.gear.bandage).toBe(0); expect(p.pouch.scrap).toBe(5); wait(s, 2.5); expect(p.gear.bandage).toBe(1); expect(p.pouch.scrap).toBe(2); });
  it('stops when you walk off, and costs nothing', () => { const { s, p } = setup(); p.pouch.scrap = 5; s.command(1, { c: 'make', k: 'bandage' }); wait(s, 1); p.x += 2; wait(s, 5); expect(p.gear.bandage).toBe(0); expect(p.pouch.scrap).toBe(5); });
  it('needs the bench for the hard jobs', () => { const { s, p } = setup(); p.pouch.metal = 9; p.pouch.wood = 9; p.items = ['rifle', 'tools', 'gold']; s.command(1, { c: 'make', k: 'rifle' }); expect(p.make).toBeNull(); const b = benches[0]; p.x = b.x + 1; p.z = b.z; p.lvl = b.lvl; p.y = b.y; s.command(1, { c: 'make', k: 'rifle' }); expect(p.make).not.toBeNull(); wait(s, RECIPES.rifle.time + 0.5); expect(p.gear.rifle).toBe(1); expect(p.items).toEqual(['gold']); });
  it('heals with a bandage', () => { const { s, p } = setup({ bandage: 1 }); p.hp = 40; s.command(1, { c: 'bandage' }); expect(p.hp).toBeCloseTo(73.34); expect(p.gear.bandage).toBe(0); });
  it('throws a can that rattles where it lands, not where you stand', () => { const { s, p } = setup({ lure: 1 }); s.phase = 'night'; Object.assign(s.rake, { state: 'stalk', x: p.x + 30, z: p.z, y: 0, lvl: 0, known: null }); s.command(1, { c: 'lure', yaw: 0, pitch: 0.2 }); const to = String(s.events.find((e) => e.e === 'throw')!.d).split(',').map(Number); wait(s, 1.6); expect(p.gear.lure).toBe(0); expect(s.rake.known).not.toBeNull(); expect(Math.hypot(s.rake.known!.x - to[0], s.rake.known!.z - to[2])).toBeLessThan(Math.max(6, Math.hypot(p.x - to[0], p.z - to[2]))); });
  it('drops junk commands from other players', () => { for (const c of [{ c: 'make', k: 'gold' }, { c: 'make', k: '__proto__' }, { c: 'lure', yaw: NaN, pitch: 0 }, { c: 'hold', h: 4 }, { c: 'lure' }]) expect(validCmd(c)).toBeNull(); expect(validCmd({ c: 'make', k: 'bandage' })).toEqual({ c: 'make', k: 'bandage' }); });
});
describe('automatic resolution', () => {
  const run = (a: AutoScale, sec: number, cost: (s: number) => number, cpu = 3) => { let t = 0, changes = 0; while (t < sec) { const ms = Math.max(1000 / 30, cost(a.scale) + cpu); t += ms / 1000; if (a.frame(ms, cpu, cost(a.scale))) changes++; } return changes; };
  it('stays sharp when there is room', () => { const a = new AutoScale(30); run(a, 30, (s) => 12 * s * s); expect(a.scale).toBe(1); });
  it('drops fast on a slow device and then holds still', () => { const a = new AutoScale(30); run(a, 4, (s) => 55 * s * s); expect(a.scale).toBeLessThan(0.8); expect(55 * a.scale ** 2).toBeLessThan(37); expect(run(a, 60, (s) => 55 * s * s)).toBeLessThan(5); });
  it('comes back when the heavy moment is over', () => { const a = new AutoScale(30); run(a, 6, (s) => 60 * s * s); run(a, 90, (s) => 9 * s * s); expect(a.scale).toBe(1); });
  it('takes sharpness back when giving it up bought nothing', () => { const a = new AutoScale(120); a.eager = true; let t = 0; while (t < 20) { t += 0.0155; a.frame(15.5, 4); } expect(a.scale).toBe(1); expect(a.lean).toBeGreaterThan(1); });
  it('starts where it ended and stays in range', () => { const a = new AutoScale(60); a.begin(99, -3); expect(a.step).toBe(5); expect(a.cutStep).toBe(0); a.eager = true; a.begin(99, 99); expect([a.step, a.cutStep, a.lean]).toEqual([6, 6, 3]); });
  it('does not blur the picture when the processor is the slow part', () => { const a = new AutoScale(30); run(a, 10, () => 5, 50); expect(a.scale).toBe(1); });
});
describe('cutting detail', () => {
  const go = (a: AutoScale, sec: number, cost: (cut: number, s: number) => [number, number]) => { let t = 0; while (t < sec) { const [cpu, gpu] = cost(a.cut, a.scale), ms = Math.max(1000 / 30, cpu + gpu); t += ms / 1000; a.frame(ms, cpu, gpu); } };
  it('cuts far detail, not sharpness, when the processor is slow', () => { const a = new AutoScale(30); go(a, 12, (c) => [70 / c, 5]); expect(a.scale).toBe(1); expect(70 / a.cut).toBeLessThan(38); expect(a.stuck).toBe(0); });
  it('goes all the way on a very slow device, and says so', () => { const a = new AutoScale(30); go(a, 40, (c, s) => [30, 400 * s * s / Math.sqrt(c)]); expect(a.scale).toBe(0.5); expect(a.cut).toBeGreaterThan(3); expect(a.stuck).toBeGreaterThan(6); });
  it('brings detail back when there is room again', () => { const a = new AutoScale(30); go(a, 12, (c) => [70 / c, 5]); go(a, 120, () => [6, 5]); expect(a.cut).toBe(1); });
});
