import { describe, expect, it } from 'vitest';
import { BUILD_GROUPS, COOKING, EAT, GEAR, MAKERS, NO_GEAR, NO_MATS, NO_UPGRADES, PIECES, TRAPS, canCook, type Gear, type GearId, type PieceKind } from '../src/data/balance';
import { ICON } from '../src/ui/icons';
import { Sim, type Cmd } from '../src/sim/run';
import { aimPiece, findNext, findTarget } from '../src/game/target';
import { bushes } from '../src/sim/layout';
import { validCmd } from '../src/net/protocol';
import type { Client } from '../src/net/client';

const setup = (gear: Partial<Gear> = {}, seed = 7) => { const s = new Sim(seed), p = s.addPlayer(1, { name: 'A', color: 0, gear: { ...NO_GEAR, ...gear }, up: { ...NO_UPGRADES } }); s.rake.state = 'asleep'; p.pouch = { ...NO_MATS, wood: 60, scrap: 60, metal: 60, stone: 30, fabric: 30 } as typeof p.pouch; const f = s.world.nearestFree(-20, 74, 0)!; p.x = f[0]; p.z = f[1]; p.y = s.world.floorAt(p.x, p.z, 50, 0); return { s, p }; };
type S = ReturnType<typeof setup>;
const seen = ({ s, p }: S) => ({ me: { ...p, st: 'alive', hide: -1, open: null, near: null }, self: { ...p, stance: 0 }, id: 1, eyeX: p.x, eyeY: p.y, eyeZ: p.z, build: s.build, world: s.world, mods: p.mods, fast: { phase: 'day', night: 1, players: [] }, slow: { doors: s.doors, drops: [], junk: [], fires: s.fires, searched: [], piles: [], felled: [], rocks: [], soil: [], dead: [], plots: [], bushes: [], gens: [], seized: [], shop: {} } }) as unknown as Client;
/** Builds right here the way a player does, and hands back the piece. */
const raise = ({ s, p }: S, k: PieceKind, dx = 1, dz = 0, r = 0) => { const gx = Math.floor(p.x / 2) + dx, gz = Math.floor(p.z / 2) + dz, c = s.build.check(k, gx, gz, 0, r); if (!c.ok) throw new Error(`${k}: ${c.why}`); const n = s.build.pieces.size; s.command(1, { c: 'build', k, t: 1, gx, gz, gy: 0, r }); expect(s.build.pieces.size, k).toBe(n + 1); return [...s.build.pieces.values()].at(-1)!; };
const look = (o: S, x: number, y: number, z: number) => { const ax = x - o.p.x, az = z - o.p.z; return [Math.atan2(-ax, -az), Math.atan2(y - o.p.y - 1.62, Math.hypot(ax, az))] as const; };
const wait = (s: Sim, t: number) => { for (let i = 0; i < t * 20; i++) { s.phase = 'day'; s.phaseT = 300; s.update(0.05); } };

describe('building', () => {
  it('says what every piece is for, and has a picture for it', () => { const all = BUILD_GROUPS.flatMap((g) => g.list); expect([...all].sort()).toEqual(Object.keys(PIECES).sort()); for (const k of all) { expect(PIECES[k].note?.length, k).toBeGreaterThan(8); expect(ICON[k], k).toBeTruthy(); } });
  it('points at what the dot is on, not at what is merely close', () => {
    const o = setup(), f = raise(o, 'foundation', 1, 0), w = raise(o, 'wall', 1, 0, 1), c = seen(o), x = (w.gx + (w.r === 3 ? 0 : 0.5)) * 2, z = (w.gz + 0.5) * 2;
    for (const h of [0.3, 1.2, 2.3]) expect(aimPiece(c, ...look(o, x, w.y + h, z))?.piece?.id, `wall at ${h}`).toBe(w.id);
    expect(aimPiece(c, ...look(o, f.gx * 2 + 0.6, f.y, f.gz * 2 + 1))?.piece?.id).toBe(f.id); expect(aimPiece(c, look(o, x, 0, z)[0] + Math.PI, 0)).toBeNull();
  });
  it('can point at every kind of thing there is to build, low ones too', () => { for (const k of BUILD_GROUPS.flatMap((g) => g.list)) { const o = setup(); if (['foundation', 'wall', 'window', 'doorway', 'door', 'half', 'roof', 'stairs', 'frame', 'rail', 'barricade', /* only in water */ 'fishtrap', /* stands against the back of its square */ 'shelf', /* on walls and roofs, see decor.test */ 'curtains', 'picture', 'antlers', 'chimney', 'vane', 'eaves', 'lights'].includes(k)) continue; const q = raise(o, k, 1, 0); expect(aimPiece(seen(o), ...look(o, q.gx * 2 + 1, q.y + 0.2, q.gz * 2 + 1))?.piece?.id, k).toBe(q.id); } });
  it('an open frame holds up a roof, a railing does not', () => { for (const [k, ok] of [['frame', true], ['rail', false]] as const) { const o = setup(); raise(o, 'foundation'); raise(o, k); const gx = Math.floor(o.p.x / 2) + 1, gz = Math.floor(o.p.z / 2); expect(o.s.build.check('roof', gx, gz, 0, 0).ok, k).toBe(ok); } });
  it('keeps to the material somebody picked while there is enough of it', () => { const o = setup(); expect(findNext(seen(o), 0, 0)!.tier).toBe(1); expect(findNext(seen(o), 0, 0, 2)!.tier).toBe(2); o.p.pouch.metal = 0; expect(findNext(seen(o), 0, 0, 2)!.tier).toBe(1); });
  it('a log gate opens and shuts', () => { const o = setup(), q = raise(o, 'gate'), x = q.gx * 2 + 1, z = q.gz * 2 + 1; o.p.x = x; o.p.z = z + 1.8; const t = findTarget(seen(o), ...look(o, x, q.y + 1.1, z))!; expect(t.text).toBe('Open the gate'); o.s.command(1, t.cmd); expect(q.open).toBe(true); o.s.command(1, t.cmd); expect(q.open).toBe(false); });
  it('wire holds the creature up and is stretched again', () => { const o = setup(), q = raise(o, 'wire'), R = o.s.rake; o.s.phase = 'night'; R.state = 'stalk'; R.limp = 0; (o.s as unknown as { checkTraps(b: object, l: number, id: number): void }).checkTraps({ x: q.gx * 2 + 1, y: q.y, z: q.gz * 2 + 1 }, 0, -1); expect(q.open).toBe(true); expect(R.limp).toBeGreaterThanOrEqual(TRAPS.wire.limp - 1); o.s.command(1, { c: 'disarm', id: q.id }); expect(q.open).toBe(false); });
});
describe('things that work by themselves', () => {
  it('a garden box turns seed potatoes into more potatoes', () => { const o = setup({ seeds: 2 }), q = raise(o, 'planter'), M = MAKERS.planter!; o.s.command(1, { c: 'rack', id: q.id }); expect(o.p.gear.seeds).toBe(0); wait(o.s, M.time * 2.2 / Math.min(1, M.rain)); const n = o.s.racks.get(q.id)!; expect(n.done).toBe(2); o.s.command(1, { c: 'rack', id: q.id }); expect(o.p.gear.potato).toBe(4); });
  it('a rain barrel fills again after it is emptied', () => { const o = setup(), q = raise(o, 'rainbarrel'), M = MAKERS.rainbarrel!; for (let i = 0; i < 2; i++) { wait(o.s, M.time * 1.2); expect(o.s.racks.get(q.id)!.done).toBeGreaterThan(0); o.p.gear.water = 0; o.s.command(1, { c: 'rack', id: q.id }); expect(o.p.gear.water).toBeGreaterThan(0); const k = o.s.racks.get(q.id)!; expect(k.raw + k.done).toBe(M.holds); } });
  it('gives back what was in it when it is taken apart', () => { const o = setup({ seeds: 3 }), q = raise(o, 'planter'); o.s.command(1, { c: 'rack', id: q.id }); o.s.command(1, { c: 'unbuild', id: 10000 + q.id }); expect(o.s.drops.filter((d) => d.item === 'seeds').reduce((a, d) => a + (d.n ?? 1), 0) + o.p.gear.seeds).toBe(3); });
  it('is still there after saving', () => { const o = setup({ seeds: 3 }), q = raise(o, 'planter'); o.s.command(1, { c: 'rack', id: q.id }); const s = Sim.from(JSON.parse(JSON.stringify(o.s.keep()))); expect(s.racks.get(q.id)!.raw).toBe(3); });
});
describe('cooking', () => {
  const fire = (o: S, k: PieceKind = 'campfire') => { const q = raise(o, k); o.s.command(1, { c: 'fire', id: q.id + 100 }); expect(o.s.fires.some((f) => f.id === q.id + 100)).toBe(true); return q; };
  it('a campfire and a stove both cook, and the stove burns longer', () => { const t: number[] = []; for (const k of ['campfire', 'stove'] as const) { const o = setup({ meat: 1 }), q = fire(o, k); t.push(o.s.fires[0].t); o.s.command(1, { c: 'cook', id: q.id + 100 }); expect(o.p.gear.meal, k).toBe(1); } expect(t[1]).toBeGreaterThan(t[0] * 2); });
  it('makes every dish, and uses up exactly what it needs', () => { for (const d of COOKING) { const o = setup(d.need as Partial<Gear>), q = fire(o); o.s.command(1, { c: 'cook', id: q.id + 100, k: d.out }); expect(o.p.gear[d.out], d.out).toBe(1); for (const k of Object.keys(d.need) as GearId[]) expect(o.p.gear[k], d.out).toBe(0); } });
  it('cooks the best first, or what was asked for', () => { const g = { meat: 1, potato: 1, water: 1 }; let o = setup(g), q = fire(o); o.s.command(1, { c: 'cook', id: q.id + 100 }); expect(o.p.gear.stew).toBe(1); o = setup(g); q = fire(o); o.s.command(1, { c: 'cook', id: q.id + 100, k: 'baked' }); expect(o.p.gear).toMatchObject({ baked: 1, stew: 0, meat: 1 }); expect(canCook({ ...NO_GEAR, ...g }).map((c) => c.out)).toEqual(['stew', 'meal', 'baked']); });
  it('only takes sensible orders', () => { expect(validCmd({ c: 'cook', id: 3, k: 'stew' })).toEqual({ c: 'cook', id: 3, k: 'stew' }); expect(validCmd({ c: 'cook', id: 3, k: 'nonsense' })).toBeNull(); expect(validCmd({ c: 'cook', id: 3, k: '__proto__' })).toBeNull(); const o = setup(), q = fire(o); o.s.command(1, { c: 'cook', id: q.id + 100, k: 'axe' } as Cmd); expect(o.p.gear.axe).toBe(0); });
  it('berries go in the backpack', () => { const o = setup(); o.p.x = bushes[0].x + 0.8; o.p.z = bushes[0].z; o.p.y = o.s.world.floorAt(o.p.x, o.p.z, 50, 0); o.s.command(1, { c: 'berries', id: 0 }); expect(o.p.gear.berry).toBe(2); });
  it('everything to eat can be eaten', () => { for (const k of Object.keys(EAT) as GearId[]) { const o = setup({ [k]: 1 }); o.p.food = 0.1; o.p.warm = 0.2; o.p.stam = 0.2; o.s.command(1, { c: 'use', k, yaw: 0, pitch: 0 } as Cmd); expect(o.p.gear[k], k).toBe(0); expect(GEAR[k].kind).toBe('eat'); } });
});
