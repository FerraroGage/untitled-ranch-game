import { expect, it } from 'vitest';
import { avg, report, run } from './bot';
it('night 6: right amount of danger, far spawn, warned attacks', () => {
  const a = run(6, 'camp'), b = run(6, 'wander', true); report('n6 camp', a); report('n6 wander', b);
  for (const r of [...a, ...b]) { expect(r.minSpawn).toBeGreaterThan(50); expect(r.unfair).toBe(0); }
  expect(avg([...a, ...b].map((r) => r.hits))).toBeGreaterThan(1);
}, 60000);
