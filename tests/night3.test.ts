import { expect, it } from 'vitest';
import { avg, report, run } from './bot';
it('night 3: right amount of danger, far spawn, warned attacks', () => {
  const a = run(3, 'camp'), b = run(3, 'wander', true); report('n3 camp', a); report('n3 wander', b);
  for (const r of [...a, ...b]) { expect(r.minSpawn).toBeGreaterThan(50); expect(r.unfair).toBe(0); }
  expect(avg([...a, ...b].map((r) => r.hits))).toBeGreaterThan(0.3);
}, 60000);
