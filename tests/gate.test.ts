import { describe, expect, it } from 'vitest';
import { World } from '../src/sim/world';
import { stepMover, type Mover } from '../src/sim/move';
import { GATE, groundY } from '../src/sim/layout';
import { RateLadder } from '../src/render/scale';
import { loadSave } from '../src/save/save';
const walk = (open: boolean, x: number, from: number, way: number) => { const w = new World(); w.gate(open); const m = { x, y: groundY(x, from), z: from, vy: 0, lvl: 0, ground: true, yaw: way > 0 ? Math.PI : 0, pitch: 0, speed: 0, stam: 1 } as unknown as Mover; for (let i = 0; i < 300; i++) stepMover(w, m, { n: i, mx: 0, mz: -1, yaw: way > 0 ? Math.PI : 0, pitch: 0, sprint: true, crouch: false, dt: 1 / 60 } as never); return m.z; };
describe('the front gate', () => {
  it('cannot be walked through while it is shut, from either side', () => { for (const x of [GATE.x, GATE.x - 2.9, GATE.x + 2.9, GATE.x - 3.4]) { expect(walk(false, x, 142, 1)).toBeLessThan(GATE.z); expect(walk(false, x, 151, -1)).toBeGreaterThan(GATE.z); } });
  it('lets you through once it is open', () => { expect(walk(true, GATE.x, 142, 1)).toBeGreaterThan(GATE.z + 1); });
});
describe('frame rate on phones', () => {
  const run = (l: RateLadder, s: number, o: { hz?: number; step?: number; ms?: number; heat?: number }) => { for (let i = 0; i < s * 10; i++) l.frame(0.1, o.hz ?? 120, o.step ?? 0, 0, o.ms ?? 1000 / l.rate, 2, 0, o.heat ?? 0); return l.rate; };
  it('goes to 120 when it can and stays at 60 on a slower screen', () => { expect(run(new RateLadder(), 10, {})).toBe(120); expect(run(new RateLadder(), 10, { hz: 60 })).toBe(60); });
  it('steps down before the picture suffers, and tries less and less often', () => { const l = new RateLadder(); run(l, 10, {}); expect(run(l, 4, { step: 5 })).toBe(60); expect(run(l, 8, {})).toBe(60); });
  it('heat wins over everything', () => { const l = new RateLadder(); run(l, 10, {}); expect(run(l, 1, { heat: 1 })).toBe(60); expect(run(l, 60, { heat: 2 })).toBe(30); });
});
it('older saves keep their movement choice, and odd settings are repaired', () => { expect(loadSave({ settings: { motion: false } }).settings.motion).toBe(0); expect(loadSave({ settings: { motion: true } }).settings.motion).toBe(1); const s = loadSave({ settings: { fov: 900, edges: 'x', keys: { use: 'KeyZ', '<b>': 'a', run: 5 } } }).settings; expect([s.fov, s.edges, s.keys]).toEqual([90, 'auto', { use: 'KeyZ' }]); });
