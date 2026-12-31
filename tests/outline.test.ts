import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { outline } from '../src/render/impostor';
const wide = (o: number[], y: number) => { const B = o.length - 1, e = Math.min(B - 1, Math.floor(y * B)), f = y * B - e; return o[e] * (1 - f) + o[e + 1] * f; };
describe('cards cut to the shape of a tree', () => {
  for (const knots of [4, 8]) it(`never cuts into the tree, with ${knots} heights`, () => {
    const geo = new THREE.ConeGeometry(1.8, 9, 14, 5).translate(0, 5.5, 0), trunk = new THREE.CylinderGeometry(0.2, 0.25, 2, 8), s = { w: 4, h: 11, low: 1, parts: [{ geo }, { geo: trunk, m: new THREE.Matrix4().makeTranslation(0.1, 0.5, 0) }] }, o = outline(s, knots), p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) expect(wide(o, (p.getY(i) + 1) / 11)).toBeGreaterThanOrEqual(Math.hypot(p.getX(i), p.getZ(i)) / 2 - 1e-6);
    let area = 0; for (let i = 0; i < 100; i++) area += wide(o, (i + 0.5) / 100) / 100; expect(area).toBeLessThan(0.75);
  });
});
