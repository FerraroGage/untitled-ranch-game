import { describe, expect, it } from 'vitest';
import { BEDS, BUILD_GROUPS, NO_GEAR, NO_MATS, NO_UPGRADES, PIECES, PLAYER, REFUND, UNDO, costOf, type MatId, type PieceKind } from '../src/data/balance';
import { Sim } from '../src/sim/run';
import { HUNG, ON_ROOF, ROOF_EDGE, aimBoxes, pieceBoxes, swaps, type Piece } from '../src/sim/building';
import { aimPiece, findGhost } from '../src/game/target';
import { tickBoosts } from '../src/sim/goods';
import { validCmd } from '../src/net/protocol';
import { Builder } from '../src/render/kit';
import { decorShape } from '../src/render/decor';
import type { Client } from '../src/net/client';

const NEW: PieceKind[] = BUILD_GROUPS.filter((g) => ['Beds', 'Decor', 'Roof'].includes(g.name)).flatMap((g) => g.list);
const setup = () => { const s = new Sim(7), p = s.addPlayer(1, { name: 'A', color: 0, gear: { ...NO_GEAR }, up: { ...NO_UPGRADES } }); s.rake.state = 'asleep'; const f = s.world.nearestFree(-20, 74, 0)!; p.x = f[0]; p.z = f[1]; p.y = s.world.floorAt(p.x, p.z, 50, 0); const fill = () => p.pouch = { ...NO_MATS, wood: 90, scrap: 90, metal: 90, stone: 90, fabric: 90 } as typeof p.pouch; fill(); const gx = Math.floor(p.x / 2) + 1, gz = Math.floor(p.z / 2); return { s, p, gx, gz, fill }; };
type S = ReturnType<typeof setup>;
const build = ({ s, gx, gz, fill }: S, k: PieceKind, r = 0, dx = 0, dz = 0): Piece => { fill(); const n = s.build.pieces.size; s.command(1, { c: 'build', k, t: 1, gx: gx + dx, gz: gz + dz, gy: 0, r }); expect(s.build.pieces.size, k).toBe(n + 1); return [...s.build.pieces.values()].at(-1)!; };
/** A floor with a wall on its north side and a roof. */
const house = (o: S) => ({ floor: build(o, 'foundation'), wall: build(o, 'wall', 0), roof: build(o, 'roof') });
/** Builds any new kind with whatever holds it up. */
const any = (o: S, k: PieceKind) => { if (HUNG.includes(k) || ON_ROOF.includes(k) || ROOF_EDGE.includes(k)) house(o); return build(o, k, ROOF_EDGE.includes(k) ? 1 : 0); };
const seen = ({ s, p }: S) => ({ me: { ...p, st: 'alive', hide: -1 }, self: { ...p, stance: 0 }, id: 1, eyeX: p.x, eyeY: p.y, eyeZ: p.z, build: s.build, world: s.world, mods: p.mods, slow: { doors: s.doors } }) as unknown as Client;

describe('a floor that goes away', () => {
  it('lets what stood on it down to the ground, and a new one lifts it again', () => { const o = setup(), { s, p, gx, gz } = o, f = build(o, 'foundation'), bed = build(o, 'bed'), up = bed.y; expect(up).toBe(f.y); s.command(1, { c: 'unbuild', id: 10000 + f.id }); expect(s.build.pieces.has(bed.id)).toBe(true); expect(bed.y).toBeLessThan(up); expect(bed.y).toBeCloseTo(s.world.floorAt(gx * 2 + 0.02, gz * 2 + 0.02, 50, 0), 0); build(o, 'foundation'); expect(bed.y).toBeCloseTo(up, 5); void p; });
  it('pays back for everything that comes down with it', () => { const o = setup(), { floor } = house(o); o.p.pouch = { ...NO_MATS } as typeof o.p.pouch; o.s.command(1, { c: 'unbuild', id: 10000 + floor.id }); expect(o.s.build.pieces.size).toBe(0); expect(o.p.pouch.wood).toBeGreaterThan(costOf('foundation', 1).wood!); });
});
describe('beds, decor and roof things', () => {
  it('are all listed, drawn, cheap in triangles and accepted from the network and a save', () => {
    expect(NEW.length).toBe(15);
    for (const k of NEW) { const B = new Builder(); expect(decorShape(B, k), k).toBe(true); let v = 0; for (const b of B.b.values()) v += b.p.length / 9; expect(v, `${k} triangles`).toBeLessThan(400); expect(validCmd({ c: 'build', k, t: 1, gx: 1, gz: 1, gy: 0, r: 0 }), k).toBeTruthy(); }
    for (const k of NEW) { const o = setup(), q = any(o, k), s = Sim.from(JSON.parse(JSON.stringify(o.s.keep()))); expect(s.build.pieces.get(q.id), k).toMatchObject({ k, ...(q.on === undefined ? {} : { on: q.on }) }); }
  });
  it('can all be pointed at and taken apart, with everything back at first and part of it later', () => {
    for (const wait of [1, UNDO + 2]) for (const k of NEW) {
      const o = setup(), q = any(o, k), before = { ...o.p.pouch }, b = aimBoxes(q)[0], x = (b.x0 + b.x1) / 2, y = (b.y0 + b.y1) / 2, z = (b.z0 + b.z1) / 2;
      // Stand a step away from it, on the side nothing else is in front of.
      const out = ROOF_EDGE.includes(k) ? [1.6, 0] : [0, 1.5]; o.p.x = x + out[0]; o.p.z = z + out[1]; o.p.y = y - PLAYER.eye + (k === 'rug' ? 1.6 : ON_ROOF.includes(k) ? 0.2 : 0.4);
      const yaw = Math.atan2(out[0], out[1]), pitch = Math.atan2(y - o.p.y - PLAYER.eye, 1.5 + (ROOF_EDGE.includes(k) ? 0.1 : 0));
      expect(aimPiece(seen(o), yaw, pitch)?.piece?.id, `aim ${k}`).toBe(q.id);
      if (wait > 1) for (let i = 0; i < wait * 10; i++) { o.s.phase = 'day'; o.s.phaseT = 300; o.s.update(0.1); }
      const have = { ...o.p.pouch }; o.p.x = q.gx * 2 + 1; o.p.z = q.gz * 2 + 1; o.s.command(1, { c: 'unbuild', id: 10000 + q.id }); expect(o.s.build.pieces.has(q.id), k).toBe(false); void before;
      for (const [m, n] of Object.entries(costOf(k, 0)) as [MatId, number][]) expect(o.p.pouch[m] - have[m], `${k} ${m}`).toBe(wait < UNDO ? n : Math.floor(n * REFUND));
    }
  });
  it('roof things need a roof, and come down with it or with the wall under it', () => {
    for (const k of [...ON_ROOF, ...ROOF_EDGE]) { const o = setup(); build(o, 'foundation'); expect(o.s.build.check(k, o.gx, o.gz, 0, 1).ok, k).toBe(false); }
    for (const drop of ['roof', 'wall'] as const) { const o = setup(), h = house(o); for (const k of ON_ROOF) build(o, k); for (const k of ROOF_EDGE) build(o, k, 1); o.s.command(1, { c: 'unbuild', id: 10000 + h[drop].id }); expect([...o.s.build.pieces.values()].map((q) => q.k).sort(), drop).toEqual(drop === 'roof' ? ['foundation', 'wall'] : ['foundation']); }
    const o = setup(); house(o); expect(o.s.build.check('eaves', o.gx, o.gz, 0, 0).ok).toBe(true); build(o, 'foundation', 0, 0, -1); build(o, 'roof', 0, 0, -1); expect(o.s.build.check('eaves', o.gx, o.gz, 0, 0)).toMatchObject({ ok: false });
  });
  it('wall things need a wall, go on the side you stand, and come down with it', () => {
    for (const k of HUNG) { const o = setup(); build(o, 'foundation'); expect(o.s.build.check(k, o.gx, o.gz, 0, 0).ok, k).toBe(false); const w = build(o, 'wall'), q = build(o, k); expect(q.on, k).toBe(o.p.z < o.gz * 2 ? 1 : 0); o.s.command(1, { c: 'unbuild', id: 10000 + w.id }); expect(o.s.build.pieces.size, k).toBe(1); }
    const o = setup(); build(o, 'foundation'); build(o, 'window'); expect(o.s.build.check('curtains', o.gx, o.gz, 0, 0).ok).toBe(true); expect(o.s.build.check('picture', o.gx, o.gz, 0, 0).ok).toBe(false);
    const q = setup(); build(q, 'foundation'); const w = build(q, 'wall'); build(q, 'picture'); expect(q.s.build.swap(w.id, 'window', 1)).toContain('rests');
  });
  it('a rug goes under furniture, and thin things stop nobody', () => {
    const o = setup(); build(o, 'foundation'); build(o, 'rug'); build(o, 'bed'); expect(o.s.build.pieces.size).toBe(3);
    for (const k of ['rug', 'curtains', 'picture', 'antlers', 'vane', 'eaves', 'lights'] as PieceKind[]) { const t = setup(); expect(pieceBoxes(any(t, k)), k).toEqual([]); }
  });
  it('beds rest like the cot, a little better', () => {
    const got = (['cot', 'bed', 'bigbed'] as const).map((k) => { const o = setup(), q = build(o, k), x = q.gx * 2 + 1, z = q.gz * 2 + 1; o.s.fires = [{ id: 1, x: x + 2, y: q.y, z, lvl: 0, t: 99, kind: 'camp' }]; Object.assign(o.p, { x, z: z + 1.5, speed: 0, hp: 10 }); tickBoosts(o.s, o.p, 1); return o.p.hp - 10; });
    expect(got[0]).toBeGreaterThan(0); expect(got[1]).toBeCloseTo(got[0] * BEDS.bed!); expect(got[2]).toBeCloseTo(got[0] * BEDS.bigbed!);
  });
  it('every kind in the list can be previewed after switching to it, and rooms do not offer to upgrade them', () => {
    for (const k of BUILD_GROUPS.flatMap((g) => g.list)) { if (k === 'fishtrap' || k === 'barricade') continue; const o = setup(); if (k !== 'foundation') { house(o); } if (k === 'door') { o.s.command(1, { c: 'swap', id: [...o.s.build.pieces.values()][1].id, k: 'doorway', t: 2 }); } o.p.x = o.gx * 2 + 1; o.p.z = o.gz * 2 + 2.6; const pitch = ON_ROOF.includes(k) || ROOF_EDGE.includes(k) || k === 'roof' ? 0.6 : -0.3, g = findGhost(seen(o), 0, pitch, k, 1, 1); expect(g?.piece?.k ?? g?.board, k).toBe(k); expect(PIECES[k].name).toBeTruthy(); }
    for (const k of NEW) expect(swaps(k, 'wall')).toBe(false);
  });
});
