import { beforeAll, describe, expect, it } from 'vitest';
import { BUILDINGS, HALF, TOWER } from '../src/sim/layout';
import { Lying } from '../src/sim/weather';
import { Trail } from '../src/render/trail';
const X = 62, Z = -160;
describe('tracks', () => {
  const L = new Lying(), step = (t: Trail, id: number, k: 0 | 1 | 2 | 3, x: number, z: number, n: number, y = 99) => { for (let i = 0; i < n; i++) t.walk(id, k, x, y, z + i * 0.2, L); }, deep = (t: Trail) => { const d = t.tex.image.data as unknown as Uint8Array; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] > 60) n++; return n; }, at = (snow: number, fell = 0) => { L.at(3, 1, 'day', 0); L.force(snow); for (let i = 2; i < L.now.length; i += 3) L.now[i] = fell; };
  it('are left in snow under the open sky only, and the creature leaves the biggest', () => {
    at(0.8); const a = new Trail('medium'); a.update(X, Z, L, 3); step(a, 1, 0, X, Z, 40); const man = deep(a); expect(man).toBeGreaterThan(20); const b = new Trail('medium'); b.update(X, Z, L, 3); step(b, -2, 1, X, Z, 40); expect(deep(b)).toBeGreaterThan(man * 1.5);
    const c = new Trail('medium'); at(0); c.update(X, Z, L, 3); step(c, 1, 0, X, Z, 40); expect(deep(c)).toBe(0); at(0.8); const m = BUILDINGS[1], d = new Trail('medium'); d.update(m.x, m.z, L, 3); step(d, 1, 0, m.x, m.z - 4, 40, m.y + 1); expect(deep(d)).toBe(0);
  });
  it('are still there when you come back, fill up as it snows, and are forgotten in a new run', () => {
    at(0.8); const t = new Trail('medium'); t.update(X, Z, L, 3); step(t, -2, 1, X, Z, 60); const n = deep(t); t.update(X + 120, Z, L, 3); expect(deep(t)).toBe(0); t.update(X, Z, L, 3); expect(Math.abs(deep(t) - n)).toBeLessThan(n * 0.2); at(0.8, 0.6); t.update(X, Z, L, 3); const half = deep(t); expect(half).toBeLessThan(n); expect(half).toBeGreaterThan(0); at(0.8, 1.6); t.update(X, Z, L, 3); expect(deep(t)).toBe(0); at(0.8); step(t, -2, 1, X, Z, 60); expect(deep(t)).toBeGreaterThan(0); t.update(X, Z, L, 4); expect(deep(t)).toBe(0);
  });
  it('sees a trail made far away once you get there', () => { at(0.8); const t = new Trail('high'); t.update(0, 0, L, 3); step(t, -2, 1, X, Z, 60); expect(deep(t)).toBe(0); t.update(X, Z, L, 3); expect(deep(t)).toBeGreaterThan(50); });
});
describe('the picture of what is overhead', () => {
  let d: Uint8Array, S = 0; beforeAll(async () => { (globalThis as { location?: unknown }).location ??= { search: '' }; const { makeMap } = await import('../src/render/kit'), { Land } = await import('../src/render/land'), m = makeMap(new Land([24, 16])); d = m.data as Uint8Array; S = m.map.image.width as number; });
  const px = (x: number, z: number) => { const k = (Math.floor((z + HALF) / (HALF * 2) * S) * S + Math.floor((x + HALF) / (HALF * 2) * S)) * 4; return { sky: d[k], id: d[k + 1], roof: d[k + 3] }; };
  it('has a roof over every room, over the porch and at the edge of a house, and none in the yard', () => { for (const b of BUILDINGS) { expect(px(b.x, b.z).id).toBeGreaterThan(15); expect(px(b.x, b.z).roof).toBeLessThan(255); } const h = BUILDINGS[0]; for (const [x, z] of [[-31.5, 48.4], [h.x + 5, h.z + h.d / 2 + 0.4], [TOWER.x + 1, TOWER.z]]) { expect(px(x, z).roof).toBeLessThan(254); expect(px(x, z).id).toBe(4); } for (const [x, z] of [[-14, 64], [0, 139], [X, Z]]) expect(px(x, z)).toMatchObject({ id: 0, roof: 255 }); });
});
