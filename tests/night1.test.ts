import { expect, it } from 'vitest';
import { avg, report, run } from './bot';
it('night 1: right amount of danger, far spawn, warned attacks', () => {
  /* Six nights say too little: one unlucky one decides. */ const many = Array.from({ length: 20 }, (_, i) => i + 1), a = run(1, 'camp', false, many), b = run(1, 'wander', true, many); report('n1 camp', a); report('n1 wander', b);
  for (const r of [...a, ...b]) { expect(r.minSpawn).toBeGreaterThan(50); expect(r.unfair).toBe(0); }
  expect([...a, ...b].filter((r) => r.dead).length).toBeLessThanOrEqual(7); expect(avg(a.map((r) => r.hits))).toBeLessThan(1);
}, 60000);
