import { describe, expect, it } from 'vitest';
import { Sim } from '../src/sim/run';
import { NO_GEAR, NO_UPGRADES } from '../src/data/balance';
import { GATE, groundY, wayOut } from '../src/sim/layout';
import { VAN, atVan, slot, trails, vanAt, vanStock, wayLength } from '../src/sim/van';
import { rankRelays, readServers, type Server } from '../src/net/servers';

const game = (seed = 5) => { const s = new Sim(seed), p = s.addPlayer(1, { name: 'A', color: 0, gear: { ...NO_GEAR }, up: { ...NO_UPGRADES } }); return { s, p }; };
const run = (s: Sim, sec: number, each = () => {}) => { for (let t = 0; t < sec; t += 0.1) { each(); s.update(0.1); } };
const arrive = (s: Sim) => { let n = 0; while (s.van?.s !== 1 && n++ < 3000) s.update(0.1); return s.van!; };
describe('the van', () => {
  it('has places all over the map, each with a way out past the gate', () => { const { spots, nodes } = trails(); expect(spots.length).toBeGreaterThan(40); for (const to of spots) { expect(wayLength(to)).toBeGreaterThan(20); expect(vanAt({ to, d: wayLength(to) - 2 }).z).toBeGreaterThan(GATE.z + 60); } const xs = spots.map((i) => nodes[i].x), zs = spots.map((i) => nodes[i].z); expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(150); expect(Math.max(...zs) - Math.min(...zs)).toBeGreaterThan(150); });
  it('never jumps on its way', () => { const { spots } = trails(); for (const to of spots.filter((_, i) => i % 9 === 0)) { let a = vanAt({ to, d: 0 }); for (let d = 0.5; d < wayLength(to) - 2; d += 0.5) { const b = vanAt({ to, d }); expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeLessThan(0.9); a = b; } } });
  it('comes on the first day, away from everyone, sells through the slot, and the box lies outside', () => {
    const { s, p } = game(), v = arrive(s); expect(v.s).toBe(1); const a = vanAt(v); expect(Math.hypot(a.x - p.x, a.z - p.z)).toBeGreaterThan(60); const q = slot(a.x, a.z, a.yaw, 1.9), w = vanStock(s.seed, s.night).find((k) => k.left > 0)!; expect(w).toBeTruthy();
    s.command(1, { c: 'buy', k: w.k, n: 1 }); expect(s.drops.some((d) => d.box)).toBe(false); p.x = q.x; p.z = q.z; p.y = groundY(q.x, q.z); expect(atVan(s, p.x, p.z)).toBeTruthy(); s.command(1, { c: 'buy', k: w.k, n: 1 }); expect(s.drops.some((d) => d.box)).toBe(false);
    s.pot.add(5000); s.command(1, { c: 'buy', k: w.k, n: 1 }); const box = s.drops.find((d) => d.box)!; expect(box.item).toBe(w.k); expect(s.pot.total).toBe(5000 - w.price); expect(vanStock(s.seed, s.night, v.sold).find((k) => k.k === w.k)!.left).toBe(w.left - 1);
    const had = p.gear[w.k]; p.x = box.x; p.z = box.z; s.command(1, { c: 'pickup', id: box.id }); expect(p.gear[w.k]).toBeGreaterThan(had); expect(s.drops.includes(box)).toBe(false);
  });
  it('drives off by itself, waits for whoever stands in front, and is gone after the gate', () => {
    const { s, p } = game(9), v = arrive(s); s.rake.sleep(); v.t = 1; run(s, VAN.warn + 4); expect(v.s).toBe(3); const a = vanAt(v), front = () => { p.x = a.x - Math.sin(a.yaw) * 4; p.z = a.z - Math.cos(a.yaw) * 4; }; front(); const d = v.d; run(s, 3, front); expect(v.d).toBeLessThan(d + 1); run(s, 200, () => { p.x = 60; p.z = -60; p.y = groundY(60, -60); s.phaseT = Math.min(s.phaseT, 100); }); expect(s.van).toBeNull();
  });
  it('is still there after the run was put away', () => { const { s } = game(5); arrive(s); const plain = () => JSON.parse(JSON.stringify(s.keep())); expect(Sim.from(plain()).van).toEqual(s.van); const old = plain(); delete old.van; expect(Sim.from(old).van!.s).toBe(0); });
});
describe('ways out', () => { it('only asks well past the gate', () => { expect(wayOut(GATE.x, GATE.z)).toBeNull(); expect(wayOut(0, 190)).toBeNull(); expect(wayOut(0, 212)!.pays).toBe(1); expect(wayOut(21, -234)!.pays).toBe(1.15); expect(wayOut(120, 212)).toBeNull(); }); });
describe('servers', () => {
  const R = (n: number, left: number | null, ping: number, up: boolean | null = true, gb = 1): Server => ({ n, name: 'S' + n, does: 'relay', up, ping, left, gb });
  const order = (...l: Server[]) => rankRelays(l).map((s) => s.n);
  it('picks the relay with the most data left, unless a much quicker one still has plenty', () => { expect(order(R(1, 0.5, 40), R(2, 0.9, 60))).toEqual([2, 1]); expect(order(R(1, 0.9, 300, true, 1000), R(2, 0.9, 35, true, 0.5))).toEqual([2, 1]); expect(order(R(1, 0.9, 300, true, 1000), R(2, 0.1, 35, true, 0.5))).toEqual([1, 2]); });
  it('takes the quickest when nobody knows, and leaves broken or empty ones for last', () => { expect(order(R(1, null, 90), R(2, null, 30))).toEqual([2, 1]); expect(order(R(1, 1, 10, false), R(2, 0, 20), R(3, 0.3, 200))).toEqual([3, 2, 1]); });
  it('does what was picked by hand, unless it is down', () => { expect(rankRelays([R(1, 1, 10), R(2, 0.1, 90)], 2)[0].n).toBe(2); expect(rankRelays([R(1, 1, 10), R(2, 0.1, 90, false)], 2)[0].n).toBe(1); });
  it('reads only what makes sense', () => { const ice = [{ urls: 'turn:a.example.com:3478', username: 'u', credential: 'c' }], l = readServers({ servers: [{ n: 1, name: 'A', does: 'meet', host: 'a.example.com' }, { n: 2, name: 'Empty', does: 'meet', host: '' }, { n: 3, name: 'Bad', does: 'meet', host: 'x/y' }, { n: 4, name: 'R', does: 'relay', id: 'r', match: 'a.example' }, { n: 5, name: 'No', does: 'relay', match: 'zzz' }, { n: 1, name: 'Twice', does: 'meet', host: 'b.example.com' }] }, ice); expect(l.map((s) => s.n)).toEqual([1, 4]); expect(readServers(null, [])).toEqual([]); });
});
