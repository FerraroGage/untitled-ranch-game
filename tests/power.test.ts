import { describe, expect, it } from 'vitest';
import { BUILDINGS, generators, openings, plugs } from '../src/sim/layout';
import { MIST, PINGS } from '../src/sim/board';
import { STOVES, Sim, atBench, type Cmd } from '../src/sim/run';
import { mendCost } from '../src/data/perks';
import { lab } from './net.test';
import { NO_GEAR, NO_UPGRADES } from '../src/data/balance';
const play = (n = 1) => { const l = lab(n, 10); l.run(1); l.clients.forEach((c) => c.gear(NO_GEAR, NO_UPGRADES)); l.run(1); l.host.start(); l.run(1); const s = l.host.sim as Sim, ps = [...s.players.values()]; return { l, s, p: ps[0], ps, go: (q: (typeof ps)[0], x: number, z: number) => { q.x = x; q.z = z; }, cmd: (c: Cmd, q = ps[0]) => { s.time += 1; s.command(q.id, c); } }; };
const plug = (k: string, g?: number) => plugs.find((q) => q.k === k && (g === undefined || q.gen === g))!;
describe('electric things', () => {
  it('each belongs to a real generator and stands inside a building', () => { for (const q of plugs) { expect(generators[q.gen], q.k).toBeTruthy(); const b = BUILDINGS[q.b]; expect(Math.abs(q.x - b.x) < b.w / 2 && Math.abs(q.z - b.z) < b.d / 2, `${q.k} in ${b.name}`).toBe(true); } });
  it('do nothing without power, and work with it', () => {
    const o = play(), { s, p } = o, c = plug('charger', 0); o.go(p, c.x, c.z + 0.6); p.bat = 0.2; s.genFuel[0] = 0; o.cmd({ c: 'plug', id: c.id }); expect(p.bat).toBeCloseTo(0.2, 1); s.genFuel[0] = 100; o.cmd({ c: 'plug', id: c.id }); expect(p.bat).toBe(1);
    const t = plug('tv'); o.go(p, t.x, t.z + 0.8); o.cmd({ c: 'plug', id: t.id }); expect(s.on.has(t.id)).toBe(true); o.cmd({ c: 'plug', id: t.id }); expect(s.on.has(t.id)).toBe(false);
  });
  it('cannot be used from far away', () => { const o = play(), c = plug('charger', 0); o.go(o.p, c.x + 9, c.z); o.p.bat = 0.2; o.s.genFuel[0] = 100; o.cmd({ c: 'plug', id: c.id }); expect(o.p.bat).toBeLessThan(0.3); });
  it('cooks on the electric stove only while it has power', () => { const o = play(), { s, p } = o, c = plug('stove', 0); o.go(p, c.x - 0.8, c.z); p.gear.meat = 1; s.genFuel[0] = 0; o.cmd({ c: 'cook', id: STOVES + c.id }); expect(p.gear.meat).toBe(1); s.genFuel[0] = 100; o.cmd({ c: 'cook', id: STOVES + c.id }); expect(p.gear.meat).toBe(0); o.cmd({ c: 'cook', id: STOVES + 999 }); });
  it('turns the machines in the shed into a workbench', () => { const s = play().s, t = plug('tools'), at = (f: number[]) => atBench(s.build, t.x, t.z + 1, 0, f); expect(at([0, 0, 0, 0, 0])).toBe(1); expect(at([0, 0, 0, 50, 0])).toBe(2); });
  it('the radio uncovers the trails, but not again at once', () => { const o = play(), { s, p } = o, r = plug('radio'), bits = () => s.board.fog.reduce((n, v) => n + (v >>> 0).toString(2).replace(/0/g, '').length, 0); o.go(p, r.x, r.z - 0.8); s.genFuel[r.gen] = 100; const was = bits(); o.cmd({ c: 'plug', id: r.id }); const now = bits(); expect(now).toBeGreaterThan(was + 20); });
  it('anybody can repair a seized generator, a mechanic for less', () => { const o = play(), { s, p } = o, g = generators[3]; s.genOk[3] = false; o.go(p, g.x, g.z + 1); p.pouch.metal = 5; o.cmd({ c: 'mend', id: 3 }); expect(s.genOk[3]).toBe(false); p.pouch.metal = 6; o.cmd({ c: 'mend', id: 3 }); expect(s.genOk[3]).toBe(true); expect(p.pouch.metal).toBe(0); expect(mendCost({ fixes: true })).toBeLessThan(mendCost({ fixes: false })); });
});
describe('the covered map', () => {
  it('starts covered, opens where somebody walks, and survives a save', () => {
    const o = play(), b = o.s.board, open = (x: number, z: number) => !!(b.fog[Math.floor(z / MIST.cell + MIST.n / 2)] >> Math.floor(x / MIST.cell + MIST.n / 2) & 1); expect(open(-168, -18)).toBe(false); o.go(o.p, -168, -18); b.update(o.s, 1); expect(open(-168, -18)).toBe(true); expect(open(150, -150)).toBe(false);
    const k = JSON.parse(JSON.stringify(b.keep())), q = play().s.board; q.wake(k); expect(q.fog).toEqual(b.fog);
  });
  it('reaches everybody', () => { const o = play(2); o.go(o.ps[1], -168, -18); o.s.board.update(o.s, 1); o.l.run(2); expect(o.l.clients[0].slow!.fog).toEqual(o.s.board.fog); });
});
describe('pings', () => {
  it('say what they mean, and go away again', () => {
    const o = play(2), { s, p } = o, mine = () => s.board.marks.filter((m) => m.p === p.id); for (const k of Object.keys(PINGS) as (keyof typeof PINGS)[]) { o.cmd({ c: 'mark', yaw: 0.3, pitch: -0.3, k }); const m = mine().at(-1)!; expect(m.k).toBe(k); expect(m.w.length).toBeGreaterThan(0); o.cmd({ c: 'unmark', id: m.id }, o.ps[1]); expect(mine().includes(m)).toBe(true); o.cmd({ c: 'unmark', id: m.id }); expect(mine().length).toBe(0); }
    o.cmd({ c: 'mark', yaw: 0, pitch: -0.3, k: 'go' }); o.cmd({ c: 'mark', yaw: 1.5, pitch: -0.3, k: 'danger' }); o.cmd({ c: 'flag', x: 10, z: 90 }); o.cmd({ c: 'unmark', id: 0 }); expect(mine().map((m) => m.k)).toEqual(['flag']);
  });
  it('reach a friend over the network, who can answer', () => { const o = play(2), [a, b] = o.l.clients; a.cmd({ c: 'mark', yaw: 0.3, pitch: -0.3, k: 'help' }); o.l.run(2); const m = b.slow!.marks.find((q) => q.k === 'help')!; expect(m.p).toBe(a.id); b.cmd({ c: 'coming', id: m.id }); o.l.run(1); expect(a.events.some((e) => e.e === 'coming')).toBe(true); });
});
describe('boards', () => { it('come off again and give something back', () => { const o = play(), i = openings.findIndex((q) => q.kind === 'window'), w = openings[i]; o.s.doors[i].barr = 50; o.go(o.p, w.x, w.z + 1); o.p.pouch.scrap = o.p.pouch.wood = o.p.pouch.metal = 0; o.cmd({ c: 'unbuild', id: 1000 + i }); expect(o.s.doors[i].barr).toBe(0); expect(o.p.pouch.scrap + o.p.pouch.wood + o.p.pouch.metal).toBeGreaterThan(0); }); });
