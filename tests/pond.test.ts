import { describe, expect, it } from 'vitest';
import { POND, containers, creekAt, groundY, noteSpots, piles, pondEdge, trees, waterDepth } from '../src/sim/layout';
import { World } from '../src/sim/world';
import { PLAYER } from '../src/data/balance';
import { stepMover, type Mover } from '../src/sim/move';
describe('pond', () => {
  it('holds water up to its shore and none outside', () => { expect(waterDepth(POND.x, POND.z)).toBeGreaterThan(0.7); for (let x = 2; x < 120; x += 0.9) for (let z = 30; z < 130; z += 0.7) if (pondEdge(x, z) > 0.1) { /* Where a creek cuts through the bank, the lake laps in a little. */ if ((creekAt(x, z)?.e ?? 9) < 2.6 && pondEdge(x, z) < 0.7) expect(waterDepth(x, z)).toBeLessThan(0.06); else expect(waterDepth(x, z)).toBe(0); } });
  it('has a bank you can walk down, with no steps', () => { for (let x = 4; x < 118; x += 0.5) for (let z = 32; z < 128; z += 0.5) expect(Math.abs(groundY(x + 0.5, z) - groundY(x, z))).toBeLessThan((creekAt(x, z)?.e ?? 9) < 4 ? 0.4 : 0.3); });
  it('covers nothing you need', () => { for (const q of [...trees, ...piles, ...containers, ...noteSpots]) if (!('lvl' in q) || q.lvl === 0) expect(pondEdge(q.x, q.z)).toBeGreaterThan(0.5); });
  it('slows you down and lets you out again', () => { const w = new World(), p = { x: POND.x, y: groundY(POND.x, POND.z), z: POND.z, vy: 0, lvl: 0, ground: true, yaw: 0, pitch: 0, stance: 0, stam: 1, food: 1, tired: false, speed: 0, staminaLevel: 0 } as Mover, go = () => stepMover(w, p, { s: 0, mx: 0, mz: -1, yaw: 0, pitch: 0, sprint: false, crouch: false, dt: 1 / 30 }); go(); go(); expect(p.speed).toBeLessThan(PLAYER.walk * 0.65); for (let i = 0; i < 900; i++) go(); expect(pondEdge(p.x, p.z)).toBeGreaterThan(3); });
});
