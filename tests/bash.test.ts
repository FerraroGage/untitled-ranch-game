import { describe, expect, it } from 'vitest';
import { NOISE, NO_GEAR, NO_UPGRADES } from '../src/data/balance';
import { Sim } from '../src/sim/run';
import { openings } from '../src/sim/layout';
const front = openings.find((o) => o.b === 0 && o.kind === 'door' && !o.inner)!;
/** Someone runs, or walks, at the front door of the farmhouse from so many meters away. */
const charge = (from: number, run: boolean, set: (d: Sim['doors'][number]) => void = () => {}) => {
  const s = new Sim(5), p = s.addPlayer(1, { name: 'A', color: 0, gear: { ...NO_GEAR }, up: { ...NO_UPGRADES } }), d = s.doors[front.id]; d.open = false; d.locked = false; d.barr = 0; set(d); s.syncDoor(front.id);
  const [ox, oz] = front.out; p.x = front.x + ox * from; p.z = front.z + oz * from; p.y = s.world.floorAt(p.x, p.z, 50, 0); const yaw = Math.atan2(ox, oz), ev: string[] = []; let loud = 0;
  for (let i = 1; i <= 90; i++) { s.update(1 / 30); s.input(1, { s: i, mx: 0, mz: -1, yaw, pitch: 0, sprint: run, crouch: false, dt: 1 / 30 }); loud = Math.max(loud, p.loud); ev.push(...s.events.filter((e) => e.e === 'door_bash').map((e) => String(e.d))); s.events = []; }
  return { s, p, d, ev, loud, inside: (p.x - front.x) * ox + (p.z - front.z) * oz < -0.5 };
};
describe('running into a door', () => {
  it('throws it open and carries you through, loudly', () => { const r = charge(4, true); expect(r.d.open).toBe(true); expect(r.inside).toBe(true); expect(r.ev).toEqual([`${front.id},-1`]); expect(r.loud).toBeGreaterThanOrEqual(NOISE.bash); });
  it('needs some speed: walking up to it does nothing, and neither does a start right in front of it', () => { expect(charge(4, false).d.open).toBe(false); expect(charge(0.7, true).d.open).toBe(false); });
  it('breaks a lock with a longer run, and damages the door', () => { const r = charge(5.5, true, (d) => { d.locked = true; }); expect(r.d.open).toBe(true); expect(r.d.locked).toBe(false); expect(r.loud).toBeGreaterThanOrEqual(NOISE.force); const q = charge(2.6, true, (d) => { d.locked = true; }); expect(q.d.open).toBe(false); });
  it('does not get through boards', () => { const r = charge(5, true, (d) => { d.barr = 90; }); expect(r.d.open).toBe(false); expect(r.inside).toBe(false); expect(r.ev.length).toBeGreaterThan(0); expect(r.ev.length).toBeLessThan(4); });
});
