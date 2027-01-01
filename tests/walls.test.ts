import { describe, expect, it } from 'vitest';
import { NO_GEAR, NO_MATS, NO_UPGRADES } from '../src/data/balance';
import { boxes, buildingAt, containers, generators, groundY, hides, openings, piles, plugs, type Level } from '../src/sim/layout';
import { Sim, stoves } from '../src/sim/run';
import { findTarget } from '../src/game/target';
import type { Client } from '../src/net/client';
const setup = () => { const s = new Sim(7), p = s.addPlayer(1, { name: 'A', color: 0, gear: { ...NO_GEAR }, up: { ...NO_UPGRADES } }); s.rake.state = 'asleep'; p.pouch = { ...NO_MATS, wood: 90 } as typeof p.pouch; return { s, p }; };
type S = ReturnType<typeof setup>;
const client = ({ s, p }: S, drops: unknown[]) => ({ me: { ...p, st: 'alive', hide: -1, open: null, near: null }, self: { ...p, stance: 0 }, id: 1, eyeX: p.x, eyeY: p.y, eyeZ: p.z, build: s.build, world: s.world, mods: p.mods, fast: { phase: 'day', night: 1, players: [] }, slow: { doors: s.doors, drops, junk: [], fires: s.fires, searched: [], piles: [], felled: [], rocks: [], soil: [], dead: [], plots: [], bushes: [], gens: [], seized: [], racks: [], lines: [], shop: {} } }) as unknown as Client;
/** What Use would take, standing at one place with something lying at another and looking right at it. */
const grab = (o: S, x: number, z: number, tx: number, tz: number, y = groundY(x, z)) => { Object.assign(o.p, { x, z, y }); const ty = y + 0.1, ax = tx - x, az = tz - z; return findTarget(client(o, [{ id: 5, item: 'wood', n: 3, x: tx, y: ty, z: tz, lvl: 0 }]), Math.atan2(-ax, -az), Math.atan2(ty + 0.1 - y - 1.62, Math.hypot(ax, az)))?.key; };

describe('walls', () => {
  it('nothing can be taken through the wall of a house, from either side or from the next room', () => {
    const o = setup(); let n = 0;
    for (const b of boxes) { if (b.lvl || b.see || !['house', 'inner', 'barn', 'shed', 'hut', 'chapel', 'cabin', 'bunk', 'mill'].includes(b.mat) || b.y1 - b.y0 < 2) continue; const wx = b.x1 - b.x0, wz = b.z1 - b.z0, along = wx > wz; if (Math.max(wx, wz) < 1.6) continue; const mx = (b.x0 + b.x1) / 2, mz = (b.z0 + b.z1) / 2, y = Math.max(b.y0, groundY(mx, mz)) + 0.05;
      if (openings.some((q) => Math.hypot(q.x - mx, q.z - mz) < 1.2)) continue; for (const k of [1, -1]) { n++; expect(grab(o, mx + (along ? 0 : k * 0.7), mz + (along ? k * 0.7 : 0), mx - (along ? 0 : k * 0.6), mz - (along ? k * 0.6 : 0), y), `${b.mat} ${mx.toFixed(1)},${mz.toFixed(1)}`).not.toBe('d5'); } }
    expect(n).toBeGreaterThan(60);
  });
  it('a wall you built keeps your things in, and a shut door does too', () => {
    const o = setup(), f = o.s.world.nearestFree(-20, 74, 0)!, gx = Math.floor(f[0] / 2), gz = Math.floor(f[1] / 2), x = gx * 2 + 1; Object.assign(o.p, { x, z: gz * 2 + 1, y: o.s.world.floorAt(x, gz * 2 + 1, 50, 0) }); const line = gz * 2, test = (from: number, to: number) => grab(o, x, line + from, x, line + to, groundY(x, line));
    expect(test(0.9, -0.7)).toBe('d5'); const put = (k: 'foundation' | 'wall' | 'doorway' | 'door') => { o.p.z = gz * 2 + 1; const was = o.s.build.pieces.size; o.s.command(1, { c: 'build', k, t: 1, gx, gz, gy: 0, r: 0 }); expect(o.s.build.pieces.size, k).toBe(was + 1); return [...o.s.build.pieces.values()].at(-1)!; };
const y = put('foundation').y, at = (from: number, to: number) => grab(o, x, line + from, x, line + to, y), free = () => !o.s.world.walled(x, y + 1.62, line + 0.9, x, y + 0.1, line - 0.7, 0); expect(at(0.9, -0.7)).toBe('d5');
    const w = put('wall'); expect(at(0.9, -0.7)).not.toBe('d5'); expect(at(-0.7, 0.9)).not.toBe('d5'); expect(at(1.9, 0.6)).toBe('d5'); o.s.command(1, { c: 'unbuild', id: 10000 + w.id }); expect(at(0.9, -0.7)).toBe('d5');
    put('doorway'); expect(free()).toBe(true); const d = put('door'); expect(free()).toBe(false); o.s.command(1, { c: 'pdoor', id: d.id }); expect(free()).toBe(true);
  });
  it('everything in the world can still be had from somewhere a person can stand', () => {
    const { s } = setup(), all: [string, number, number, number, Level, number][] = [...containers.map((c) => [`box ${c.id} ${c.name}`, c.x, c.y, c.z, c.lvl, 2.5] as const), ...piles.map((c, i) => [`pile ${i} ${c.mat}`, c.x, c.y + 0.4, c.z, c.lvl, 3] as const), ...hides.map((c) => [`hide ${c.id} ${c.name}`, c.x, c.y + 0.5, c.z, c.lvl, 2.1] as const), ...plugs.map((c) => [`plug ${c.id} ${c.k}`, c.x, c.y, c.z, 0, 2.4] as const), ...generators.map((c) => [`generator ${c.id}`, c.x, c.y + 0.35, c.z, 0, 2.5] as const), ...stoves.map((c) => [`stove ${c.id}`, c.x, c.y + 0.5, c.z, 0, 2.4] as const)] as never, bad: string[] = [];
    for (const [name, x, y, z, lvl, far] of all) { let ok = false; for (let r = 0.5; r <= far && !ok; r += 0.25) for (let a = 0; a < 6.28 && !ok; a += 0.26) { const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r, c = Math.floor((pz + 240) / 0.5) * 960 + Math.floor((px + 240) / 0.5); if (!s.world.walkable(c, lvl) || (!lvl && buildingAt(px, pz) !== buildingAt(x, z))) continue; const fy = s.world.floorAt(px, pz, y + 0.4, lvl); if (Math.abs(fy - y) > 2.2) continue; ok = !s.world.walled(px, fy + 1.62, pz, x, y, z, lvl); } if (!ok) bad.push(name + ` ${x.toFixed(1)},${z.toFixed(1)}`); }
    expect(bad).toEqual([]);
  });
});
