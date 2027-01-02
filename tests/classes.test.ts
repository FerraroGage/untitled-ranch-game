import { POND, shoreAt } from '../src/sim/layout';
import { describe, expect, it } from 'vitest';
import { MEND, mendTime, PERKS, RISE, benchFor, makeTime, perk, priceOf, workTime } from '../src/data/perks';
import { CLASS_IDS, type ClassId } from '../src/data/looks';
import { GEAR, GUNS, NO_GEAR, NO_UPGRADES, PIECES, PLAYER, RAKE, RECIPES, REFUND, UNDO, backpackSlots, costOf, type MatId, type Mats, type PieceKind } from '../src/data/balance';
import { benches, generators, openings } from '../src/sim/layout';
import { cellCenter } from '../src/sim/building';
import { stepMover, type Mover } from '../src/sim/move';
import { Sim } from '../src/sim/run';
import { World } from '../src/sim/world';
const plain = <T>(v: T): T => JSON.parse(JSON.stringify(v));
const game = (cls: ClassId, more: ClassId[] = []) => { const s = new Sim(9), add = (c: ClassId, i: number) => s.addPlayer(i, { name: 'P' + i, color: 0, gear: { ...NO_GEAR }, up: { ...NO_UPGRADES }, cls: c }), p = add(cls, 1); more.forEach((c, i) => add(c, i + 2)); return { s, p }; };
const go = (s: Sim, sec: number) => { for (let i = 0; i < sec * 20; i++) s.update(0.05); };
/** How far each noise went, as the creature would hear it. */
const listen = (s: Sim) => { const l: number[] = [], n = s.noise.bind(s); s.noise = (x, z, lvl, r, id) => { l.push(r); n(x, z, lvl, r, id); }; return l; };
describe('classes', () => {
  it('start with nothing extra in their hands', () => { for (const c of CLASS_IDS) { const { p } = game(c); expect(p.gear).toEqual(NO_GEAR); expect(p.fuel + p.items.length).toBe(0); expect(p.hp).toBeCloseTo(c === 'hand' ? 400 / 3 : 100); } });
  it('are worth the same when two people pick the same one', () => { for (const c of CLASS_IDS) { const { s, p } = game(c, [c, c]); expect(p.mods).toEqual(PERKS[c]); for (const q of s.players.values()) expect(q.mods).toBe(p.mods); } });
  it('fall back to the caretaker for anything unknown', () => { expect(perk(undefined)).toBe(PERKS.caretaker); expect(perk('wizard' as ClassId)).toBe(PERKS.caretaker); });
});
describe('caretaker', () => {
  const force = (c: ClassId) => { const { s, p } = game(c), o = openings.find((q) => q.kind === 'door' && !q.inner)!, d = s.doors[o.id]; d.locked = true; d.open = false; d.hp = 130; p.x = o.x; p.z = o.z + 1; p.y = o.y; const l = listen(s); s.command(1, { c: 'force', id: o.id }); return { d, loud: Math.max(...l) }; };
  it('opens a locked door as quietly as any other, and leaves it whole', () => { expect(force('caretaker')).toMatchObject({ d: { open: true, locked: false, hp: 130 }, loud: 13 }); const other = force('scout'); expect(other.loud).toBe(30); expect(other.d.hp).toBeLessThan(130); });
  it('carries two spaces more', () => { const fill = (c: ClassId) => { const { s, p } = game(c); for (let i = 0; i < 30; i++) { s.drops.push({ id: 9000 + i, item: 'copper', x: p.x, y: p.y, z: p.z, lvl: 0 }); s.command(1, { c: 'pickup', id: 9000 + i }); } return p.items.length; }; expect(fill('caretaker')).toBe(backpackSlots(0) + 2); expect(fill('hunter')).toBe(backpackSlots(0)); });
});
describe('ranch hand', () => {
  it('pays a quarter less, rounded up', () => { for (const k of Object.keys(PIECES) as PieceKind[]) { const c = PIECES[k].cost; expect(priceOf(PERKS.hand, c)).toBe(Math.ceil(c * 0.75)); expect(priceOf(PERKS.scout, c)).toBe(c); } });
  it('chops, digs and mines 40% faster, and turns soil like anyone else', () => { for (const k of ['chop', 'dig', 'mine'] as const) { expect(workTime(PERKS.hand, k)).toBe(0.6); expect(workTime(PERKS.medic, k)).toBe(1); } expect(workTime(PERKS.hand, 'till')).toBe(1); });
  // Every way there is to put something up and take it down again, for everyone who could do either half of it.
  it('cannot make material out of nothing by building and taking apart', () => {
    const [wx, wz] = shoreAt(POND.x, POND.z + 80, -2), sum = (m: Partial<Mats>) => Object.values(m).reduce((a, b) => a + b, 0), all = (p: { pouch: Mats }) => sum(p.pouch);
    const seen = new Set<string>(); for (const [builder, breaker] of [[1, 1], [1, 2], [2, 1]]) for (const k of Object.keys(PIECES) as PieceKind[]) for (const t of [0, 1, 2] as const) for (const wait of [1, UNDO + 2]) {
      if (k === 'barricade') continue; const X = k === 'fishtrap' ? Math.floor(wx / 2) : 6, Z = k === 'fishtrap' ? Math.floor(wz / 2) : 30; const { s, p } = game('hand', ['scout']), q = s.players.get(2)!, [cx, cz] = cellCenter(X, Z); for (const w of [p, q]) { w.pouch = { wood: 12, scrap: 12, metal: 6, fabric: 8, stone: 4 }; w.x = cx; w.z = cz + 4; } const hand = [p, q][builder - 1], other = [p, q][breaker - 1];
      const base = (kind: PieceKind, gy = 0, r = 0) => { const c = s.build.check(kind, X, Z, gy, r); return c.ok ? s.build.add(c.piece, 1) : null; }; if (!s.build.check(k, X, Z, 0, 0).ok) { base('foundation'); if (!s.build.check(k, X, Z, 0, 0).ok) base('doorway'); if (!s.build.check(k, X, Z, 0, 0).ok) { s.build.load([]); base('foundation'); base('wall'); } if (!s.build.check(k, X, Z, 0, 0).ok) base('roof'); }
      const was = all(p) + all(q), n = s.build.pieces.size; s.command(builder, { c: 'build', k, t, gx: X, gz: Z, gy: 0, r: 0 }); if (s.build.pieces.size === n) continue; seen.add(k); const made = [...s.build.pieces.values()].pop()!, paid = made.paid!; expect(paid).toEqual(costOf(k, t, hand.mods.build)); expect(sum(paid)).toBeLessThanOrEqual(sum(costOf(k, t))); expect(all(p) + all(q)).toBe(was - sum(paid));
      s.time += wait; const had = { ...other.pouch }; s.command(breaker, { c: 'unbuild', id: 10000 + made.id }); for (const [mat, n] of Object.entries(paid) as [MatId, number][]) expect(other.pouch[mat] - had[mat], `${k} ${mat} after ${wait}`).toBe(wait < UNDO ? n : Math.floor(n * REFUND)); expect(all(p) + all(q)).toBeLessThanOrEqual(was);
    }
    expect((Object.keys(PIECES) as PieceKind[]).filter((k) => !seen.has(k) && k !== 'barricade')).toEqual([]);
  }, 30000);
  it('gains nothing from changing pieces or boarding windows either', () => {
    const { s, p } = game('hand'), [cx, cz] = cellCenter(6, 30); p.pouch = { wood: 20, scrap: 20, metal: 6, fabric: 0, stone: 0 }; p.x = cx; p.z = cz + 4; const all = () => p.pouch.wood + p.pouch.scrap + p.pouch.metal; for (const k of ['foundation', 'wall'] as const) { const c = s.build.check(k, 6, 30, 0, 0); if (c.ok) s.build.add(c.piece, 0); } const w = [...s.build.pieces.values()][1]; w.paid = costOf('wall', 0, p.mods.build);
    for (const m of [{ k: 'window', t: 0 }, { k: 'wall', t: 0 }, { k: 'wall', t: 1 }] as const) { const was = all(); s.command(1, { c: 'swap', id: w.id, k: m.k, t: m.t }); expect(all()).toBeLessThan(was); }
    const o = openings.find((q) => q.kind === 'window')!; p.x = o.x; p.z = o.z + 1; for (let i = 0; i < 4; i++) { const was = all(); s.command(1, { c: 'board', id: o.id, t: 1 }); expect(was - all()).toBe(priceOf(p.mods, PIECES.barricade.cost)); s.command(1, { c: 'unbuild', id: 1000 + o.id }); expect(all()).toBeLessThan(was); }
  });
});
describe('scout', () => {
  const run = (pace: number) => { const w = new World(), p: Mover = { x: 0, y: 0, z: 100, vy: 0, lvl: 0, ground: true, yaw: 0, pitch: 0, stance: 0, stam: 1, food: 1, tired: false, speed: 0, staminaLevel: 0, pace }; let top = 0, t = 0; for (; !p.tired && t < 20; t += 1 / 30) { stepMover(w, p, { s: 1, mx: 0, mz: -1, yaw: 0, pitch: 0, sprint: true, crouch: false, dt: 1 / 30 }); top = Math.max(top, p.speed); } return { top, t }; };
  it('runs 5% faster and tires just as soon', () => { const a = run(1), b = run(perk('scout').pace); expect(a.top).toBeCloseTo(PLAYER.sprint, 1); expect(b.top / a.top).toBeCloseTo(1.05, 2); expect(b.top).toBeCloseTo(4.94, 1); expect(b.t).toBeCloseTo(a.t, 1); });
  it('is still slower than a hunting creature on the very first night', () => { expect(PLAYER.sprint * perk('scout').pace).toBeLessThan(RAKE.hunt + RAKE.huntPerNight); expect(RAKE.hunt + RAKE.huntPerNight - PLAYER.sprint * perk('scout').pace).toBeGreaterThan(0.25); });
  it('is the same on the host as on the device itself', () => { const { p } = game('scout'); expect(p.pace).toBe(1.05); expect(Object.values(PERKS).filter((q) => q.pace !== 1).length).toBe(1); expect(perk('scout').search).toBe(0.6); });
});
describe('medic', () => {
  const alone = (bandages: number) => { const g = game('medic'); g.p.gear.bandage = bandages; g.p.items.push('gold'); return g; };
  it('gets up alone after 12 seconds, with a bandage less and half a bandage of health', () => { const { s, p } = alone(2); s.hurt(p, 999, true); expect(p.state).toBe('down'); expect(s.over).toBe(false); go(s, RISE.time - 0.5); expect(p.state).toBe('down'); go(s, 1); expect(p.state).toBe('alive'); expect(p.hp).toBeCloseTo(PLAYER.bandage / 2, 1); expect(p.gear.bandage).toBe(1); expect(p.items).toEqual(['gold']); });
  it('only once in a run, also after the run was put away', () => { const { s, p } = alone(5); s.hurt(p, 999, true); go(s, 13); expect(p.state).toBe('alive'); const t = Sim.from(plain(s.keep())), q = t.players.get(1)!; expect(q.risen).toBe(true); t.hurt(q, 999, true); expect(q.state).toBe('dead'); expect(t.over).toBe(true); });
  it('goes on getting up when the run is put away in the middle of it', () => { const { s, p } = alone(1); s.hurt(p, 999, true); go(s, 5); const t = Sim.from(plain(s.keep())); go(t, 7.5); expect(t.players.get(1)).toMatchObject({ state: 'alive', risen: true }); });
  it('not without a bandage, and nobody else can', () => { const { s, p } = alone(0); s.hurt(p, 999, true); expect(p.state).toBe('dead'); expect(s.over).toBe(true); const o = game('hunter'); o.p.gear.bandage = 3; o.s.hurt(o.p, 999, true); expect(o.p.state).toBe('dead'); });
  it('is left alone meanwhile', () => { const { s, p } = alone(1); s.phase = 'night'; s.phaseT = 60; s.rake.wake(s); const k = s.rake; k.x = p.x + 3; k.z = p.z; k.lvl = 0; s.hurt(p, 999, true); s.events = []; let hits = 0; for (let i = 0; i < 11 * 20; i++) { s.update(0.05); hits += s.events.filter((e) => e.e === 'clawed').length; s.events = []; } expect(hits).toBe(0); expect(k.state).not.toBe('hunt'); expect(Math.hypot(k.x - p.x, k.z - p.z)).toBeGreaterThan(12); });
  it('waits for the others if one of them is still up', () => { const { s, p } = game('medic', ['scout']); s.hurt(p, 999, true); expect(p).toMatchObject({ state: 'down', rise: 0, risen: false }); s.command(2, { c: 'revive', id: 1 }); expect(p.state).toBe('alive'); });
  it('gets half as much again out of a bandage and helps twice as fast', () => { const heal = (c: ClassId) => { const { s, p } = game(c); p.hp = 10; p.gear.bandage = 1; s.command(1, { c: 'use', k: 'bandage', yaw: 0, pitch: 0 }); return p.hp - 10; }; expect(heal('medic') / heal('scout')).toBeCloseTo(1.5, 2); expect(perk('medic').revive).toBe(0.5); });
});
describe('mechanic', () => {
  const at = (c: ClassId) => { const g = game(c), i = g.s.genOk.findIndex((v) => !v), q = generators[i]; g.p.x = q.x + 1; g.p.z = q.z; g.p.pouch.metal = 5; return { ...g, i }; };
  it('repairs a seized generator for 2 metal, as loud as hammering', () => { const { s, p, i } = at('mechanic'), l = listen(s); s.command(1, { c: 'gen', id: i }); expect(s.tried.has(i)).toBe(true); s.command(1, { c: 'mend', id: i }); expect(s.genOk[i]).toBe(true); expect(p.pouch.metal).toBe(3); expect(l).toContain(27); s.command(1, { c: 'mend', id: i }); expect(p.pouch.metal).toBe(3); p.fuel = 1; s.command(1, { c: 'gen', id: i }); expect(s.genFuel[i]).toBeGreaterThan(0); expect(Sim.from(plain(s.keep())).genOk[i]).toBe(true); expect(mendTime(PERKS.mechanic)).toBeLessThan(mendTime(PERKS.scout)); });
  it('others need 6 metal for it, and nobody can without', () => { const a = at('scout'); a.s.command(1, { c: 'mend', id: a.i }); expect(a.s.genOk[a.i]).toBe(false); a.p.pouch.metal = MEND.metal; a.s.command(1, { c: 'mend', id: a.i }); expect(a.s.genOk[a.i]).toBe(true); const b = at('mechanic'); b.p.pouch.metal = 1; b.s.command(1, { c: 'mend', id: b.i }); expect(b.s.genOk[b.i]).toBe(false); expect(b.p.pouch.metal).toBe(1); });
  it('makes workbench things anywhere, but half as slow again', () => {
    const made = (c: ClassId, bench: boolean) => { const { s, p } = game(c); if (bench) { const b = benches.find((q) => !q.lvl)!; p.x = b.x; p.z = b.z + 0.8; p.y = b.y - 0.8; } else { p.x = 6; p.z = 60; } p.pouch.scrap = 10; p.pouch.fabric = 10; p.items.push('copper'); s.command(1, { c: 'make', k: 'medkit' }); let t = 0; for (; !p.gear.medkit && t < 40; t += 0.05) s.update(0.05); return p.gear.medkit ? t : 0; };
    expect(made('scout', false)).toBe(0); const there = made('mechanic', true), away = made('mechanic', false); expect(there).toBeCloseTo(RECIPES.medkit.time, 0); expect(away / there).toBeCloseTo(1.5, 1); expect(benchFor(PERKS.mechanic, 0)).toBe(2); expect([0, 1, 2].map((q) => benchFor(PERKS.scout, q as 0))).toEqual([0, 1, 2]); expect(makeTime(PERKS.mechanic, 0, 0)).toBe(1); expect(makeTime(PERKS.mechanic, 2, 1)).toBe(1.5); expect(makeTime(PERKS.scout, 2, 2)).toBe(1);
  });
});
describe('hunter', () => {
  const near = (c: ClassId, d = 20) => { const { s, p } = game(c), k = s.rake; s.phase = 'night'; s.phaseT = 60; k.wake(s); p.stance = 1; p.speed = 0; k.lvl = 0; k.x = p.x + d; k.z = p.z; return { s, p, k }; };
  it('feels which way it is while crouched and still, within 30 m, and never how far', () => { const { s, p, k } = near('hunter'); expect(s.sense(p)).toBeCloseTo(Math.PI / 2, 1); const a = s.sense(p); k.x = p.x + 6; expect(s.sense(p)).toBe(a); expect(typeof a).toBe('number'); k.x = p.x + 31; expect(s.sense(p)).toBeNull(); });
  it('feels nothing while walking, standing, or when it is on another level', () => { const { s, p, k } = near('hunter'); p.speed = 1; expect(s.sense(p)).toBeNull(); p.speed = 0; p.stance = 0; expect(s.sense(p)).toBeNull(); p.stance = 1; k.lvl = 1; expect(s.sense(p)).toBeNull(); const o = near('scout'); expect(o.s.sense(o.p)).toBeNull(); });
  it('keeps it away 30% longer with every hit', () => { const hit = (c: ClassId) => { const { s, p, k } = near(c, 0); k.x = p.x; k.z = p.z - 8; k.y = p.y; p.gear.pistol = 1; p.gear.pistolAmmo = 6; p.mags[1] = 6; p.held = 1; let got = 0; const d = k.drive.bind(k); k.drive = ((a: Sim, n: number, g: number) => { got = n; d(a, n, g as never); }) as never; s.command(1, { c: 'shoot', yaw: 0, pitch: 0 }); return got; }; expect(hit('scout')).toBe(GUNS[1].drive); expect(hit('hunter')).toBeCloseTo(GUNS[1].drive * 1.3, 5); });
});
it('has something to buy, eat, light and throw for the quick wheel', () => { const uses = new Set(Object.values(GEAR).map((g) => g.kind)); for (const k of ['eat', 'heal', 'light', 'throw']) expect(uses.has(k as 'eat')).toBe(true); });
