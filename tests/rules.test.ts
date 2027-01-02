import { describe, expect, it } from 'vitest';
import { GEAR, LOOT, NO_GEAR, NO_MATS, NO_UPGRADES, SURVIVAL, UPGRADE_COST, backpackSlots, nightPay } from '../src/data/balance';
import { addLoot, addMaterial, canCarry, lootValue, pouchWeight, slotsUsed } from '../src/sim/backpack';
import { fillContainer, lootOdds } from '../src/sim/loot';
import { Build } from '../src/sim/building';
import { buyGear, buyTokens, buyUpgrade, exportSave, importSave, loadSave, newSave, SAVE_VERSION } from '../src/save/save';
import { containers } from '../src/sim/layout';
import { Sim } from '../src/sim/run';
import { strangeEvents, weatherAt } from '../src/sim/sky';

describe('economy', () => {
  it('pays the listed amounts, then 250 more each night', () => { expect([1, 2, 3, 4, 5, 6, 7, 8].map(nightPay)).toEqual([100, 200, 350, 550, 800, 1050, 1300, 1550]); expect(nightPay(0)).toBe(0); });
  it('prices loot and gear as designed', () => { expect(LOOT.gold).toMatchObject({ slots: 3, value: 400 }); expect(LOOT.rifle).toMatchObject({ slots: 4, value: 220 }); expect(GEAR.pistolAmmo).toMatchObject({ price: 40, gives: 6 }); expect(GEAR.shells).toMatchObject({ price: 60, gives: 4 }); expect(UPGRADE_COST).toEqual([2, 4, 8, 15, 25]); });
  it('never lets you overspend or pass a limit', () => { const s = newSave(); expect(buyGear(s, 'medkit')).toBe(false); s.cash = 60; expect(buyGear(s, 'medkit')).toBe(true); expect(s.cash).toBe(0); expect(s.stash.medkit).toBe(1); s.cash = 1e4; expect(buyGear(s, 'flashlight')).toBe(true); expect(buyGear(s, 'flashlight')).toBe(false); });
  it('turns cash into tokens and tokens into upgrades', () => { const s = newSave(); s.cash = 5400; expect(buyTokens(s, 54)).toBe(true); expect(s.cash).toBe(0); for (let i = 0; i < 5; i++) expect(buyUpgrade(s, 'quiet')).toBe(true); expect(s.tokens).toBe(0); expect(buyUpgrade(s, 'quiet')).toBe(false); expect(s.upgrades.quiet).toBe(5); });
});
describe('backpack', () => {
  it('starts at 12 slots and grows at levels 1, 3 and 5', () => expect([0, 1, 2, 3, 4, 5].map(backpackSlots)).toEqual([12, 13, 13, 14, 14, 15]));
  it('refuses what does not fit', () => { const b: any[] = []; for (let i = 0; i < 4; i++) expect(addLoot(b, 'gold', 12)).toBe(true); expect(canCarry(b, 'copper', 12)).toBe(false); expect(addLoot(b, 'copper', 12)).toBe(false); expect(slotsUsed(b)).toBe(12); expect(lootValue(b)).toBe(1600); });
  it('limits materials by weight', () => { const p = { ...NO_MATS }; expect(addMaterial(p, 'metal', 1000)).toBe(360); expect(addMaterial(p, 'wood', 1)).toBe(0); expect(pouchWeight(p)).toBe(900); });
});
describe('seeded runs', () => {
  it('gives the same loot, doors, notes, weather and events for the same seed', () => { const a = new Sim(4242), b = new Sim(4242), c = new Sim(4243); const all = (s: Sim) => JSON.stringify([containers.map((q) => fillContainer(s.seed, q.id, 0)), s.doors, s.notes, s.genOk, s.pilesLeft, weatherAt(s.seed, 2, 'night', 90), strangeEvents(s.seed, 3)]); expect(all(a)).toBe(all(b)); expect(all(a)).not.toBe(all(c)); });
  it('makes good loot likelier in dangerous places and on later nights', () => { const share = (d: number, n: number) => { const o = lootOdds(d, n), t = o.reduce((a, b) => a + b, 0); return (o[4] + o[5]) / t; }; expect(share(1, 1)).toBeGreaterThan(share(0.1, 1) * 2); expect(share(0.3, 6)).toBeGreaterThan(share(0.3, 1)); });
  it('has at least one working generator and at most two events a night', () => { for (let s = 1; s < 40; s++) { expect(new Sim(s).genOk.some(Boolean)).toBe(true); expect(strangeEvents(s, 1).length).toBeLessThanOrEqual(2); } });
});
describe('building support', () => {
  const spot = () => { const b = new Build(); for (let x = -30; x < 30; x++) for (let z = 25; z < 50; z++) { let ok = true; for (let i = 0; i < 5 && ok; i++) for (let j = 0; j < 2 && ok; j++) { const c = b.check('foundation', x + i, z + j, 0, 0); if (!c.ok) ok = false; else b.add(c.piece, 1); } if (ok) return { b: new Build(), x, z }; b.load([]); } throw new Error('no flat spot'); };
  const place = (b: Build, k: any, x: number, z: number, y = 0, r = 0) => { const c = b.check(k, x, z, y, r); return c.ok ? b.add(c.piece, 1) : null; };
  it('needs a foundation, then a doorway for a door', () => { const { b, x, z } = spot(); expect(place(b, 'wall', x, z)).toBeNull(); place(b, 'foundation', x, z); expect(place(b, 'wall', x, z)).not.toBeNull(); expect(place(b, 'door', x, z, 0, 3)).toBeNull(); expect(place(b, 'doorway', x, z, 0, 3)).not.toBeNull(); expect(place(b, 'door', x, z, 0, 3)).not.toBeNull(); expect(place(b, 'wall', x, z)).toBeNull(); });
  it('treats a south edge as the next cell’s north edge', () => { const { b, x, z } = spot(); place(b, 'foundation', x, z); place(b, 'wall', x, z, 0, 2); expect(b.check('wall', x, z + 1, 0, 0).ok).toBe(false); });
  it('lets roofs reach two pieces from a wall and no more', () => { const { b, x, z } = spot(); place(b, 'foundation', x, z); place(b, 'wall', x, z, 0, 3); expect(place(b, 'roof', x, z)).not.toBeNull(); expect(place(b, 'roof', x + 1, z)).not.toBeNull(); expect(place(b, 'roof', x + 2, z)).not.toBeNull(); expect(place(b, 'roof', x + 3, z)).toBeNull(); });
  it('drops everything above when support goes', () => { const { b, x, z } = spot(); const f = place(b, 'foundation', x, z)!; place(b, 'wall', x, z, 0, 3); place(b, 'roof', x, z); place(b, 'wall', x, z, 1, 3); expect(b.pieces.size).toBe(4); expect(b.remove(f.id).length).toBe(4); expect(b.pieces.size).toBe(0); });
});
describe('saves', () => {
  it('survives export and import', () => { const s = newSave(); s.cash = 777; s.tokens = 3; s.upgrades.hardy = 2; s.stash.medkit = 2; s.notes = ['n03']; expect(importSave(exportSave(s))).toEqual(s); });
  it('repairs damaged and older saves', () => { expect(loadSave(null)).toEqual(newSave()); expect(loadSave({ version: 1, money: 450 }).cash).toBe(450); const s = loadSave({ cash: -5, tokens: 'x', upgrades: { quiet: 99 }, stash: { medkit: 1e9 }, settings: { sens: 50, quality: 'nonsense' } }); expect(s).toMatchObject({ cash: 0, tokens: 0, version: SAVE_VERSION }); expect(s.upgrades.quiet).toBe(5); expect(s.stash.medkit).toBe(GEAR.medkit.max); expect(s.settings.quality).toBe('auto'); });
  it('rejects files that are not saves', () => { expect(importSave('nope')).toBeNull(); expect(importSave('{"cash":999999}')).toBeNull(); expect(importSave(JSON.stringify({ kind: 'ranch-save', version: 99 }))).toBeNull(); });
});
describe('a run', () => {
  const join = (s: Sim, id = 1) => s.addPlayer(id, { name: 'A' + id, color: 0, gear: { ...NO_GEAR, medkit: 1 }, up: { ...NO_UPGRADES } });
  it('pays at sunrise, and lets you leave by walking down the road, never at the gate itself', () => { const s = new Sim(9), p = join(s); expect(s.gateOpen()).toBe(true); s.phaseT = 479.9; s.update(0.2); expect(s.phase).toBe('night'); s.rake.sleep(); s.phaseT = 359.9; s.update(0.2); expect(s.phase).toBe('day'); expect(s.pot.total).toBe(100); expect(s.gateOpen()).toBe(true); p.x = 0; p.z = 145; p.items.push('watch'); s.command(1, { c: 'leave' }); expect(p.state).toBe('alive'); p.z = 210; s.command(1, { c: 'leave' }); expect(p.state).toBe('left'); expect(p.payout).toBe(175); expect(p.gear.medkit).toBe(1); expect(s.over).toBe(true); });
  it('takes the pot, loot and gear on death', () => { const s = new Sim(9), p = join(s); s.pot.add(500); p.items.push('gold'); s.hurt(p, 200, true); expect(p).toMatchObject({ state: 'dead', payout: 0, items: [] }); expect(p.gear.medkit).toBe(0); expect(s.pot.total).toBe(0); expect(s.over).toBe(true); });
  it('lets a friend revive you for 45 seconds', () => { const s = new Sim(9), a = join(s, 1), b = join(s, 2); s.hurt(a, 200, true); expect(a.state).toBe('down'); s.command(2, { c: 'revive', id: 1 }); expect(a.state).toBe('alive'); a.hp = 1; s.hurt(a, 5, true); for (let i = 0; i < 460; i++) s.update(0.1); expect(a.state).toBe('dead'); expect(b.state).toBe('alive'); expect(s.over).toBe(false); });
});
describe('three bandages', () => {
  const join = (s: Sim, id = 1) => s.addPlayer(id, { name: 'A' + id, color: 0, gear: { ...NO_GEAR, medkit: 1 }, up: { ...NO_UPGRADES } });
  it('show whole, half and none', async () => { const { halves } = await import('../src/data/balance'); expect([100, 83.3, 66.7, 50, 33.3, 16.6, 0].map(halves)).toEqual([6, 5, 4, 3, 2, 1, 0]); });
  it('go one at a time to the creature, half at a time to a long fall', () => { const s = new Sim(9), p = join(s), n: number[] = []; for (let i = 0; i < 2; i++) { s.hurt(p, 33.34, true); n.push(p.hp); } expect(n.map(Math.round)).toEqual([67, 33]); p.hp = 100; p.hide = -1; p.peak = p.y + 6; p.ground = true; s.update(0.05); expect(p.hp).toBeCloseTo(83.33); s.update(0.05); expect(p.hp).toBeCloseTo(83.33); });
  it('wounds close on food, half a bandage at a time', () => { const s = new Sim(9), p = join(s); p.hp = 100 / 3; p.food = 1; let steps = 0, was = p.hp, t = 0; for (; t < 400 && p.hp < 99; t += 0.05) { p.warm = 1; p.hot = 0; s.phaseT = 10; s.update(0.05); if (p.hp !== was) { steps++; was = p.hp; } } expect(steps).toBe(4); expect(t).toBeGreaterThan(SURVIVAL.mend * 3.9); expect(t).toBeLessThan(SURVIVAL.mend * 4.2); expect(p.food).toBeLessThan(0.6); expect(p.food).toBeGreaterThan(0.3); });
  it('goes on far slower with an empty stomach, on a little breath, and hunger never wounds', () => { const s = new Sim(9), p = join(s); p.hp = 100 / 3; let t = 0; for (; t < 400 && p.hp < 40; t += 0.05) { p.food = 0; p.warm = 1; p.hot = 0; s.phaseT = 10; s.update(0.05); expect(p.hp).toBeGreaterThan(33); } expect(t).toBeGreaterThan(SURVIVAL.mend * 3); expect(t).toBeLessThan(SURVIVAL.mendEmpty + 2); expect(p.rest).toBeCloseTo(SURVIVAL.mendBreath, 3); p.stam = 0; p.mend = 0; (p as { tired: boolean }).tired = true; s.update(0.05); expect(p.mend).toBe(0); });
  it('a blow starts the healing over', () => { const s = new Sim(9), p = join(s); p.hp = 60; p.food = 1; for (let i = 0; i < 20 * 30; i++) { p.warm = 1; s.phaseT = 10; s.update(0.05); } expect(p.mend).toBeGreaterThan(0.5); s.hurt(p, 1, false); expect(p.mend).toBe(0); for (let i = 0; i < 20 * 10; i++) { p.warm = 1; s.phaseT = 10; s.update(0.05); } expect(p.mend).toBe(0); });
});
describe('dropping materials', () => {
  it('puts them down in one heap that a friend can take, as much as they can carry', () => {
    const s = new Sim(9), mk = (id: number) => s.addPlayer(id, { name: 'A' + id, color: 0, gear: { ...NO_GEAR }, up: { ...NO_UPGRADES } }), a = mk(1), b = mk(2); b.x = a.x; b.z = a.z; b.y = a.y; a.pouch.wood = 30; b.pouch.wood = 0;
    s.command(1, { c: 'dropmat', m: 'wood', n: 10 }); s.command(1, { c: 'dropmat', m: 'wood', n: 999 }); s.command(1, { c: 'dropmat', m: 'wood', n: 5 }); expect(a.pouch.wood).toBe(0); expect(s.drops.filter((d) => d.n).map((d) => [d.item, d.n])).toEqual([['wood', 30]]);
    const heap = () => s.drops.find((d) => d.n), id = heap()!.id; for (let i = 0; i < 5; i++) s.command(2, { c: 'pickup', id }); expect(b.pouch.wood + (heap()?.n ?? 0)).toBe(30); expect(b.pouch.wood).toBeGreaterThan(9);
  });
});

