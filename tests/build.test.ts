import { describe, expect, it } from 'vitest';
import { CLASSES, CLASS_IDS, OUTFITS, PARTS, WEAR, cleanClass, cleanLook } from '../src/data/looks';
import { NO_GEAR, NO_MATS, NO_UPGRADES, PIECES, REFUND, TIERS, UNDO, BUILD_GROUPS, type PieceKind, type Tier, backpackSlots } from '../src/data/balance';
import { Build, maxHp } from '../src/sim/building';
import { Sim } from '../src/sim/run';
import { validCmd } from '../src/net/protocol';
import { SIZE, SPOTS } from '../src/data/bake';
import { BUILDINGS, lamps } from '../src/sim/layout';
// @ts-ignore only the tests read files
import fs from 'node:fs';
const put = (b: Build, k: PieceKind, gx: number, gz: number, gy = 0, r = 0, t: Tier = 1) => { const c = b.check(k, gx, gz, gy, r); if (!c.ok) throw new Error(`${k}: ${c.why}`); return b.add(c.piece, t); };
/** Open, flat ground with room for a floor. */
const spot = () => { for (let x = -30; x < 30; x++) for (let z = 20; z < 60; z++) { const b = new Build(); if ([0, 1].every((i) => { const c = b.check('foundation', x + i, z, 0, 0); if (!c.ok) return false; b.add(c.piece, 1); return true; })) return [x, z]; } throw new Error('no room'); };
const [X, Z] = spot(), make = () => { const s = new Sim(5), p = s.addPlayer(1, { name: 'A', color: 0, gear: { ...NO_GEAR }, up: { ...NO_UPGRADES } }); p.pouch = { ...NO_MATS, scrap: 9, wood: 9, metal: 9 }; p.x = X * 2 + 1; p.z = Z * 2 + 3; p.y = s.world.floorAt(p.x, p.z, 80, 0); return { s, p }; };
describe('building', () => {
  it('holds a roof on a full wall but not on a half wall', () => { const b = new Build(); put(b, 'foundation', X, Z); const w = put(b, 'half', X, Z); expect(b.check('roof', X, Z, 0, 0).ok).toBe(false); expect(b.swap(w.id, 'wall', 1)).toBe(''); w.k = 'wall'; expect(b.check('roof', X, Z, 0, 0).ok).toBe(true); });
  it('will not turn a wall into a half wall while a roof rests on it', () => { const b = new Build(); put(b, 'foundation', X, Z); const w = put(b, 'wall', X, Z); put(b, 'roof', X, Z); expect(b.swap(w.id, 'half', 1)).toContain('rests'); expect(b.swap(w.id, 'window', 1)).toBe(''); expect(w.k).toBe('wall'); });
  it('upgrades in place, takes the price and gives part of the old one back', () => { const { s, p } = make(), b = s.build; put(b, 'foundation', X, Z); const w = put(b, 'wall', X, Z, 0, 0, 1), cost = PIECES.wall.cost, metal = p.pouch.metal, wood = p.pouch.wood; s.command(1, { c: 'swap', id: 10000 + w.id, k: 'wall', t: 2 } as never); if (w.t !== 2) s.command(1, { c: 'swap', id: w.id, k: 'wall', t: 2 } as never); expect(w.t).toBe(2); expect(w.hp).toBe(maxHp('wall', 2)); expect(p.pouch.metal).toBe(metal - cost); expect(p.pouch.wood).toBe(wood + Math.floor(cost * REFUND)); expect(b.swap(w.id, 'wall', 1)).toContain('stronger'); });
  it('gives everything back for a few seconds, then only part of it', () => { for (const wait of [1, UNDO + 2]) { const { s, p } = make(); s.command(1, { c: 'build', k: 'foundation', t: 1, gx: X, gz: Z, gy: 0, r: 0 } as never); const q = [...s.build.pieces.values()][0]; expect(q).toBeTruthy(); const left = p.pouch.wood; for (let i = 0; i < wait * 30; i++) s.update(1 / 30); p.x = X * 2 + 1; p.z = Z * 2 + 3; s.command(1, { c: 'unbuild', id: 10000 + q.id } as never); expect(s.build.pieces.size).toBe(0); expect(p.pouch.wood - left).toBe(wait < UNDO ? PIECES.foundation.cost : Math.floor(PIECES.foundation.cost * REFUND)); } });
  it('shows every piece in exactly one group', () => { const l = BUILD_GROUPS.flatMap((g) => (g as { list?: PieceKind[]; kinds?: PieceKind[] }).list ?? (g as { kinds?: PieceKind[] }).kinds ?? []); expect([...l].sort()).toEqual(Object.keys(PIECES).sort()); });
  it('refuses changed messages that make no sense', () => { expect(TIERS.length).toBe(3); expect(validCmd({ c: 'swap', id: 10003, k: 'wall', t: 2 })).toBeTruthy(); for (const bad of [{ k: 'castle' }, { t: 9 }, { id: 'x' }, { id: -4.5 }, { t: null }]) expect(validCmd({ c: 'swap', id: 10003, k: 'wall', t: 2, ...bad })).toBeFalsy(); });
});
describe('looks and jobs', () => {
  it('turns anything strange into something that can be worn', () => { for (const v of [null, 5, 'x', { coat: 99, hat: -1, mask: 1.5, pack: '2', print: NaN }]) for (const k of PARTS) expect(cleanLook(v)[k]).toBe(0); for (const o of OUTFITS) expect(cleanLook(o.look)).toEqual(o.look); expect(PARTS.every((k) => WEAR[k].list.length > 1)).toBe(true); expect(cleanClass('wizard')).toBe('caretaker'); });
  it('says in three short lines what each job can do', () => { for (const id of CLASS_IDS) for (const l of [CLASSES[id].can, CLASSES[id].plus, CLASSES[id].but]) { expect(l.length).toBeGreaterThan(9); expect(l.length).toBeLessThan(76); expect(l).not.toMatch(/[-–—!]/); } });
});
describe('light worked out ahead of time', () => {
  it('matches the buildings. If this fails, run: node tools/bake.mjs', () => { const f = fs.readFileSync('public/data/light.bin'); expect(f.length).toBe(16 + SIZE[0] * SIZE[1] * SIZE[2] * 4); expect(SPOTS.length).toBe(BUILDINGS.length); for (const l of lamps) { if (l.kind !== 'bulb') continue; const s = SPOTS[l.b], i = Math.floor((l.x - s.x) / 0.3), k = Math.floor((l.z - s.z) / 0.3), j = Math.floor((l.y - 0.5 - s.y) / 0.45); expect(f[16 + (((s.o + j) * SIZE[1] + k) * SIZE[0] + i) * 4 + 3], `lamp in ${BUILDINGS[l.b].name}`).toBeGreaterThan(120); } });
});
