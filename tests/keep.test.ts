import { describe, expect, it } from 'vitest';
import { Sim } from '../src/sim/run'; import { Host, goodRun, type Kept } from '../src/net/host'; import { Client } from '../src/net/client'; import { lab } from './net.test'; import { cleanLook } from '../src/data/looks'; import { NO_GEAR, NO_UPGRADES, TIME } from '../src/data/balance'; import { boulders, trees } from '../src/sim/layout';
const still = <T extends { rev: number }>(v: T) => ({ ...v, rev: 0 }); const plain = <T>(v: T): T => JSON.parse(JSON.stringify(v));
/** A run with a bit of everything in it. */
function lived() {
  const s = new Sim(31), p = s.addPlayer(1, { name: 'A', color: 0, gear: { ...NO_GEAR, axe: 1, pistol: 1, pistolAmmo: 9 }, up: NO_UPGRADES, cls: 'hand' }); s.addPlayer(2, { name: 'B', color: 1, gear: NO_GEAR, up: NO_UPGRADES }); p.pouch.wood = 60;
  const f = s.build.check('foundation', 6, 30, 0, 0); expect(f.ok).toBe(true); if (f.ok) { const q = s.build.add(f.piece, 1); s.syncPiece(q, q.id); }
  const t = trees.findIndex((q) => q.box && q.k < 2); p.x = trees[t].x + 1; p.z = trees[t].z; for (let i = 0; i < 12; i++) { s.time += 5; s.command(1, { c: 'work', k: 'chop', id: t }); } expect(s.felled.length).toBe(1); s.rocks[0] = 0; s.world.clear(boulders[0].box);
  s.contents(3); s.contents(9).length = 0; s.pot.add(150); p.items.push('watch'); p.x = 10; p.z = 100; for (let i = 0; i < 30 * 5; i++) s.update(1 / 30); s.phaseT = TIME.day - 1; for (let i = 0; i < 30 * 40; i++) s.update(1 / 30); s.events = []; return s;
}
describe('putting a run away', () => {
  it('comes back exactly as it was, and goes on the same way', () => {
    const s = lived(), k = plain(s.keep()), b = Sim.from(k); expect(b.phase).toBe('night'); expect(still(plain(b.keep()))).toEqual(still(k));
    // A run that was put away and one that was not must not drift apart, apart from what was in the air.
    const a = Sim.from(plain(s.keep())); for (let i = 0; i < 30 * 30; i++) { a.update(1 / 30); b.update(1 / 30); } expect(still(plain(a.keep()))).toEqual(still(plain(b.keep()))); expect(b.rake.state).not.toBe('asleep');
    expect(b.build.pieces.size).toBe(1); expect(b.world.floorAt(12.8, 61, 60, 0)).toBeCloseTo(s.world.floorAt(12.8, 61, 60, 0), 5); expect(b.players.get(1)!.mods.work).toBeLessThan(1);
  });
  it('takes less than a fifth of a megabyte', () => expect(JSON.stringify(lived().keep()).length).toBeLessThan(200_000));
  it('opens a run from 1.9.2, with none of the food that did not exist yet', () => { const l = lab(1); l.run(1); l.clients[0].gear(NO_GEAR, NO_UPGRADES); l.run(1); l.host.start(); l.run(1); const k = plain(l.host.keep('ABCD'))! as Kept; k.v = 8; for (const p of k.sim.players) for (const g of ['soup', 'honey', 'berry', 'baked', 'stew', 'tea'] as const) delete (p.gear as Partial<typeof p.gear>)[g]; expect(goodRun(k)).toBe(true); const p = [...Host.from(k).sim!.players.values()][0]; expect(Object.values(p.gear).every(Number.isFinite)).toBe(true); expect(p.gear.stew).toBe(0); expect(goodRun({ ...k, v: 7 })).toBe(false); expect(goodRun({ ...k, v: 99 })).toBe(false); });
  it('refuses a run from another version or another map', () => { const l = lab(1); l.run(1); l.clients[0].gear(NO_GEAR, NO_UPGRADES); l.run(1); l.host.start(); l.run(1); const k = plain(l.host.keep('ABCD'))!; expect(goodRun(k)).toBe(true); expect(goodRun({ ...k, v: 1 })).toBe(false); expect(goodRun({ ...k, map: 'x' })).toBe(false); expect(goodRun(null)).toBe(false); expect(goodRun({ v: 8 })).toBe(false); });
  it('lets the whole group back in, and nobody else', () => {
    const l = lab(3, 20); l.run(1); l.clients.forEach((c) => c.gear(NO_GEAR, NO_UPGRADES)); l.run(1); l.host.start(); l.run(2); l.host.sim!.players.get(2)!.gear.beans = 3; l.host.sim!.pot.add(500); const k = plain(l.host.keep('ABCD'))! as Kept, h = Host.from(k), in2 = (token: string) => { let end: ReturnType<Host['connect']>; const c: Client = new Client({ send: (m) => end.receive(plain(m)), close() {} }, () => 0); end = h.connect({ send: (m) => c.receive(plain(m)), close() {} }); c.hello('P', cleanLook(null), 'caretaker', 1, false, token); return c; };
    const a = in2('token-number-0'), b = in2('token-number-1'), x = in2('somebody-else-entirely'); for (let i = 0; i < 30; i++) h.update(1 / 30); expect(a.back && b.back).toBe(true); expect(b.id).toBe(2); expect(b.me!.gear.beans).toBe(3); expect(a.fast!.pot).toBe(500); expect(x.refused).toMatch(/already/); expect(h.sim!.players.get(3)!.gone).toBe(true); expect(h.sim!.players.get(3)!.state).toBe('alive');
    // The third never comes. After a good while the others stop waiting.
    h.sim!.phaseT = 0; const p = h.sim!.players.get(3)!; p.goneT = 149; for (let i = 0; i < 60; i++) h.update(1 / 30); expect(p.state).toBe('dead'); expect(h.sim!.over).toBe(false);
  });
  it('tells guests when the game is put away for now', () => { const l = lab(2, 10); l.run(1); l.clients.forEach((c) => c.gear(NO_GEAR, NO_UPGRADES)); l.run(1); l.host.start(); l.run(1); l.host.rest(); l.run(1); expect(l.clients[1].resting).toBe(true); expect(l.clients[1].ended).toBeNull(); });
  it('says who is reached through a relay', () => { const h = new Host(5), got: Client[] = []; let link: { onRelay?: () => void } = {}; for (const t of ['token-number-0', 'token-number-1']) { let end: ReturnType<Host['connect']>; const c: Client = new Client({ send: (m) => end.receive(plain(m)), close() {} }, () => 0); end = h.connect(link = { send: (m: unknown) => c.receive(plain(m)), close() {} } as never); c.hello('P', cleanLook(null), 'caretaker', 1, false, t); got.push(c); } expect(got[0].lobbyList.map((p) => p.relay)).toEqual([false, false]); link.onRelay!(); expect(got[0].lobbyList.map((p) => p.relay)).toEqual([false, true]); });
});
