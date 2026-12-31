import { expect, it } from 'vitest';
import { NO_GEAR, NO_UPGRADES } from '../src/data/balance';
import { Sim } from '../src/sim/run';
import { findNext } from '../src/game/target';
import type { Client } from '../src/net/client';
it('easy building puts up a whole shelter by only looking around and holding', () => {
  const s = new Sim(9), p = s.addPlayer(1, { name: 'A', color: 0, gear: { ...NO_GEAR }, up: { ...NO_UPGRADES } }); s.rake.state = 'asleep'; const f = s.world.nearestFree(-40, 90, 0)!; p.x = f[0]; p.z = f[1]; p.pouch.wood = 90; s.phaseT = 60; const seen: string[] = []; let yaw = 0;
  for (let i = 0; i < 60; i++) { p.y = Math.max(p.y, s.world.floorAt(p.x, p.z, 50, 0)); const c = { me: p, eyeX: p.x, eyeY: p.y, eyeZ: p.z, build: s.build, mods: p.mods, slow: { doors: s.doors } } as unknown as Client, n = findNext(c, yaw, i < 1 ? -0.6 : 0)!; if (n.plan.now === 'done') break; yaw += 0.9; if (!n.ghost?.ok || !n.ghost.cmd) { const q = [...s.build.pieces.values()][0]; if (q) { p.x = (q.gx + 0.5) * 2; p.z = (q.gz + 0.5) * 2; } continue; } seen.push(n.k); s.command(1, n.ghost.cmd); s.update(0.05); }
  expect(seen).toEqual(['foundation', 'wall', 'wall', 'wall', 'doorway', 'door', 'roof']); expect(p.pouch.wood).toBe(90 - 26);
});
