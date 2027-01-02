import { describe, expect, it } from 'vitest';
import { FRESH, Pot, comesHome, nextPay, streak } from '../src/sim/pay';
import { NO_GEAR, NO_UPGRADES } from '../src/data/balance';
import { GATE } from '../src/sim/layout';
import { Sim } from '../src/sim/run';
import { loadSave, newSave } from '../src/save/save';
const plain = <T>(v: T): T => JSON.parse(JSON.stringify(v));
/** A few people on the ranch on the morning of a later day. */
const group = (n: number, night = 4) => { const s = new Sim(9), l = Array.from({ length: n }, (_, i) => s.addPlayer(i + 1, { name: 'P' + i, color: i, gear: { ...NO_GEAR, medkit: 1 }, up: { ...NO_UPGRADES } })); s.night = night; return { s, l }; };
/** Far enough down the road to be asked. */ const OUT = 210;
const gate = (s: Sim, p: { x: number; z: number; id: number }) => { p.x = GATE.x; p.z = OUT; s.command(p.id, { c: 'leave' }); };
const night = (s: Sim) => { s.phase = 'night'; s.phaseT = 1e4; s.rake.sleep(); s.update(0.01); };
describe('the pot', () => {
  it('splits evenly among those still in and pays the last one everything', () => { const p = new Pot(); p.add(1000); expect(p.leave(1, [1, 2, 3, 4])).toBe(250); expect(p.leave(2, [2, 3, 4])).toBe(250); expect(p.leave(3, [3, 4])).toBe(250); expect(p.leave(4, [4])).toBe(250); expect(p.total).toBe(0); });
  it('never pays out more than went in, whoever spends what', () => { for (let t = 1; t < 900; t += 37) for (let n = 1; n <= 4; n++) for (const cost of [0, 5, 60]) { const p = new Pot(), ids = [1, 2, 3, 4].slice(0, n); p.add(t); let out = 0; for (const i of ids) if (p.spend(i, ids, cost * i)) out += cost * i; for (let i = 0; i < n; i++) out += p.leave(ids[i], ids.slice(i)); expect(out).toBe(t); expect(p.total).toBe(0); } });
  it('takes what someone buys out of their own part, and never out of a friend’s', () => { const p = new Pot(), ids = [1, 2]; p.add(1000); expect(p.spend(1, ids, 400)).toBe(true); expect(p.share(1, ids)).toBe(100); expect(p.share(2, ids)).toBe(500); expect(p.spend(1, ids, 101)).toBe(false); expect(p.total).toBe(600); p.add(200); expect([p.share(1, ids), p.share(2, ids)]).toEqual([200, 600]); });
  it('remembers sunrise for when the host drops', () => { const p = new Pot(); p.add(300); p.sunrise(); p.add(500); expect(p.safe(1, [1, 2, 3])).toBe(100); });
});
describe('staying and leaving', () => {
  it('pays more for each night in a row and starts again at the first', () => { expect([1, 2, 3, 4, 5].map(nextPay)).toEqual([100, 200, 350, 550, 800]); expect([1, 2, 6].map(streak)).toEqual([0, 1, 5]); expect(FRESH).toBe(100); });
  it('gives whoever leaves their part as it stands, and nothing of what comes later', () => {
    const { s, l: [a, b] } = group(2); s.pot.add(1000); expect(s.share(a)).toEqual([500, 500]); gate(s, a); expect(a).toMatchObject({ state: 'left', payout: 500 }); expect(s.over).toBe(false); expect(s.pot.total).toBe(500);
    b.x = 0; b.z = 40; night(s); expect(s.pot.total).toBe(500 + nextPay(4)); s.pot.add(700); expect(a.payout).toBe(500); expect(s.share(a)).toEqual([0, 0]); gate(s, b); expect(b.payout).toBe(500 + 550 + 700); expect(s.over).toBe(true);
  });
  it('shows what walking out would pay with everything carried', () => { const { s, l: [a] } = group(2); s.pot.add(1000); a.items.push('watch'); expect(s.share(a)).toEqual([500, 537]); gate(s, a); expect(a.payout).toBe(537); });
  it('takes everything from this stay when someone dies, and leaves the rest to the others', () => { const { s, l: [a, b] } = group(2); s.pot.add(1000); a.items.push('gold'); s.hurt(a, 999, true); a.downT = 0.01; s.update(0.1); expect(a).toMatchObject({ state: 'dead', payout: 0, items: [], gear: NO_GEAR }); expect(s.share(a)).toEqual([0, 0]); expect(s.share(b)[0]).toBe(1000); });
  it('sends home what each ending is worth', () => { const g = { ...NO_GEAR, axe: 1 }; expect(comesHome('left', 612.7, g)).toEqual({ cash: 612, gear: g }); expect(comesHome('lost', 80, g)).toEqual({ cash: 80, gear: g }); expect(comesHome('dead', 900, g)).toEqual({ cash: 0, gear: null }); expect(comesHome('quit', 900, g)).toEqual({ cash: 0, gear: null }); });
});
describe('putting it away and coming back', () => {
  it('does not undo a death or a share that was taken', () => { const { s, l: [a, b, c] } = group(3); s.pot.add(900); gate(s, a); s.hurt(b, 999, true); b.downT = 0.01; s.update(0.1); const t = Sim.from(plain(s.keep())), [a2, b2, c2] = [1, 2, 3].map((i) => t.players.get(i)!); expect(a2).toMatchObject({ state: 'left', payout: 300 }); expect(b2).toMatchObject({ state: 'dead', payout: 0 }); expect(t.share(c2)[0]).toBe(s.share(c)[0]); t.command(1, { c: 'leave' }); t.command(2, { c: 'leave' }); expect(t.pot.total).toBe(600); });
  it('keeps the nights in a row as they were, and what was spent', () => { const { s, l: [a] } = group(2, 5); s.pot.add(800); s.pot.spend(1, [1, 2], 150); const t = Sim.from(plain(s.keep())); expect(streak(t.night)).toBe(4); expect(t.share(t.players.get(1)!)).toEqual(s.share(a)); expect(t.share(t.players.get(1)!)[0]).toBe(250); });
  it('opens a run from before the shop was there', () => { const { s } = group(1), k = plain(s.keep()) as unknown as Record<string, unknown> & { pot: Record<string, unknown>; players: Record<string, unknown>[] }; for (const q of ['bought', 'shut', 'tried']) delete k[q]; delete k.pot.spent; for (const q of ['rise', 'risen', 'pace']) delete k.players[0][q]; const t = Sim.from(k as never); t.update(0.1); expect(t.players.get(1)).toMatchObject({ rise: 0, risen: false }); expect(t.shelf().length).toBeGreaterThan(3); expect(t.pot.spent).toEqual({}); });
  it('remembers which run was already paid out', () => { expect(newSave().done).toBe(''); const s = newSave(); s.done = '77'; expect(loadSave(plain(s)).done).toBe('77'); expect(loadSave({ version: 2, cash: 5 }).done).toBe(''); expect(loadSave({ version: 2, done: { x: 1 } }).done).toBe(''); });
});
