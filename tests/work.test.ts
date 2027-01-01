import { describe, expect, it } from 'vitest';
import { Sim } from '../src/sim/run';
import { TREE, WORK, NO_GEAR, NO_UPGRADES } from '../src/data/balance';
import { boulders, boxes, buildingAt, digs, roadDist, trees, woodIn } from '../src/sim/layout';
import { fromClient } from '../src/net/protocol';
const make = (gear = {}) => { const s = new Sim(5); s.felled = []; const p = s.addPlayer(1, { name: 'A', color: 0, gear: { ...NO_GEAR, ...gear }, up: { ...NO_UPGRADES } }); return { s, p }; };
const go = (s: Sim, t: number) => { for (let i = 0; i < t * 30; i++) s.update(1 / 30); };
const cut = trees.findIndex((t) => t.box && Math.abs(t.x) < 130 && Math.abs(t.z) < 130);
const stand = (p: { x: number; z: number }, q: { x: number; z: number }) => { p.x = q.x + 1.2; p.z = q.z; };
describe('trees, boulders and digging', () => {
  it('has places to work, all reachable and off the road', () => { expect(boulders.length).toBeGreaterThan(20); expect(digs.length).toBeGreaterThan(18); for (const q of [...boulders, ...digs]) { expect(roadDist(q.x, q.z)).toBeGreaterThan(2); expect(buildingAt(q.x, q.z)).toBeFalsy(); } });
  it('needs the right tool', () => { const { s, p } = make({ spade: 1 }); stand(p, trees[cut]); for (let i = 0; i < 12; i++) { s.command(1, { c: 'work', k: 'chop', id: cut }); go(s, 1); } expect(s.felled.length).toBe(0); });
  it('fells a tree, clears the way, and gives wood once it lands', () => {
    const { s, p } = make({ axe: 1 }), t = trees[cut]; stand(p, t); let n = 0; while (!s.felled.length && n++ < 14) { s.command(1, { c: 'work', k: 'chop', id: cut }); go(s, 1); } expect(n).toBeLessThanOrEqual(10); s.command(1, { c: 'log', id: cut }); expect(p.pouch.wood).toBe(0);
    go(s, TREE.fall + 0.2); expect(s.events.some((e) => e.e === 'tree_fall')).toBe(true); const all = s.felled[0].left; p.x = t.x; p.z = t.z; for (let i = 0; i < 12; i++) s.command(1, { c: 'log', id: cut }); expect(p.pouch.wood).toBe(all); expect(s.felled[0].left).toBe(0);
    const b = { x: t.x - 1, y: t.y, z: t.z, vy: 0, lvl: 0 as const, ground: true }; for (let i = 0; i < 40; i++) s.world.move(b, 0.05, 0, 1 / 30, 0.3, 1.78); expect(b.x).toBeGreaterThan(t.x + 0.5); expect(boxes.includes(t.box!)).toBe(true);
  });
  it('gives more wood from thick, tall trees than from saplings and dead ones', () => { const l = trees.filter((t) => t.box), of = (f: (t: (typeof l)[number]) => boolean) => { const q = l.filter(f).map(woodIn); expect(q.length).toBeGreaterThan(20); return q.reduce((a, b) => a + b) / q.length; }, small = of((t) => t.s < 0.55 && t.k !== 2), mid = of((t) => t.s > 0.8 && t.s < 1.3 && t.k !== 2), big = of((t) => t.s > 1.7 && t.k !== 2), dead = of((t) => t.s > 0.8 && t.s < 1.3 && t.k === 2); expect(small).toBeLessThan(mid / 2); expect(big).toBeGreaterThan(mid * 1.7); expect(dead).toBeLessThan(mid); for (const t of l) { const n = woodIn(t); expect(n).toBeGreaterThanOrEqual(2); expect(n).toBeLessThanOrEqual(48); } });
  it('cannot be rushed or done from afar', () => { const { s, p } = make({ pick: 1 }), b = boulders[0]; stand(p, b); go(s, 0.1); for (let i = 0; i < 20; i++) s.command(1, { c: 'work', k: 'mine', id: 0 }); expect(s.rocks[0]).toBe(WORK.mine.hits - 1); p.x += 20; go(s, 2); s.command(1, { c: 'work', k: 'mine', id: 0 }); expect(s.rocks[0]).toBe(WORK.mine.hits - 1); });
  it('breaks a boulder for metal', () => { const { s, p } = make({ pick: 1 }); stand(p, boulders[2]); for (let i = 0; i < WORK.mine.hits; i++) { s.command(1, { c: 'work', k: 'mine', id: 2 }); go(s, 1.2); } expect(s.rocks[2]).toBe(0); expect(p.pouch.metal).toBeGreaterThan(6); });
  it('turns over new soil every morning, and digging always gives something', () => { const { s, p } = make({ spade: 1 }), live = s.soil.map((n, i) => n ? i : -1).filter((i) => i >= 0); expect(live.length).toBe(TREE.spots); for (const i of live) { stand(p, digs[i]); for (let k = 0; k < WORK.dig.hits; k++) { s.command(1, { c: 'work', k: 'dig', id: i }); go(s, 1.3); } } expect(p.pouch.scrap).toBeGreaterThanOrEqual(3 * live.length); expect(p.items.length + s.drops.length).toBeGreaterThan(0); expect(s.soil.every((n) => n === 0)).toBe(true); });
  it('rejects malformed work from other players', () => { expect(fromClient({ t: 'cmd', c: { c: 'work', k: 'toString', id: 1 } })).toBeNull(); expect(fromClient({ t: 'cmd', c: { c: 'work', k: 'chop', id: -1 } })).toBeNull(); expect(fromClient({ t: 'cmd', c: { c: 'work', k: 'chop', id: 4 } })).toBeTruthy(); const { s } = make({ axe: 1 }); expect(() => s.command(1, { c: 'work', k: 'chop', id: 99999 })).not.toThrow(); });
});
