/** What you see of the things that run on power: a screen that flickers, a ring that glows, a small light on a charger. */
import * as THREE from 'three';
import { plugs, type Plug } from '../sim/layout';
import { noise2 } from '../core/rng';
import { Builder, type Kit } from './kit';
/** Snow on a screen, drawn once and moved around. */
function snow() { const cv = document.createElement('canvas'); cv.width = cv.height = 64; const c = cv.getContext('2d')!, d = c.createImageData(64, 64); let n = 7; for (let i = 0; i < 4096; i++) { n = n * 16807 % 2147483647; const v = 60 + n % 190; d.data.set([v * 0.86, v * 0.95, v, 255], i * 4); } c.putImageData(d, 0, 0); const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t; }
export interface Shine { x: number; y: number; z: number; r: number; g: number; b: number; i: number; d: number }
export class Power {
  group = new THREE.Group(); private lit: { q: Plug; m: THREE.MeshStandardMaterial; g: THREE.Object3D }[] = []; private out: Shine[] = []; private snow = snow();
  constructor(kit: Kit) {
    const B = new Builder(); for (const q of plugs) {
      const m = new THREE.MeshStandardMaterial({ color: 0x0b0c0e, roughness: 0.25 }); let g: THREE.BufferGeometry;
      if (q.k === 'tv') { m.emissive.set(0xffffff); m.emissiveMap = this.snow; g = new THREE.PlaneGeometry(0.3, 0.23).translate(q.x - 0.05, q.y + 0.02, q.z + 0.2); }
      else if (q.k === 'stove') { m.emissive.set(0xff3a10); g = new THREE.RingGeometry(0.035, 0.085, 24, 1).rotateX(-Math.PI / 2).translate(q.x + 0.1, q.y - 0.03, q.z + 0.12); }
      else { m.emissive.set(q.k === 'charger' ? 0x5dff7a : 0xffa63d); const s = 0.008; g = new THREE.BoxGeometry(s * 2, s * 2, s * 2).translate(q.x + 0.05, q.y + 0.06, q.z + (q.k === 'charger' ? 0.062 : 0.12)); }
      // A charger is a small metal box with two batteries in it.
      if (q.k === 'charger') { B.box('rust', q.x - 0.1, q.y - 0.02, q.z - 0.06, q.x + 0.1, q.y + 0.08, q.z + 0.06, { tint: 0.42 }); for (const d of [-0.05, 0.02]) B.beam('rust', [q.x + d, q.y + 0.07, q.z], [q.x + d, q.y + 0.13, q.z], 0.03, 0.03, 8, 0.75); }
      const o = new THREE.Mesh(g, m); o.visible = q.k !== 'stove'; this.group.add(o); this.lit.push({ q, m, g: o });
    } const all = B.group(kit); this.group.add(all);
  }
  /** Lights up what has power. Gives back the light it throws into the room. */
  update(gens: readonly number[], on: readonly number[], x: number, z: number, t: number, under: boolean): Shine[] {
    this.out.length = 0; this.group.visible = !under; if (under) return this.out;
    for (const { q, m, g } of this.lit) {
      const d = Math.hypot(q.x - x, q.z - z), live = (gens[q.gen] ?? 0) > 0 && (q.k !== 'tv' || on.includes(q.id)); if (q.k === 'stove') g.visible = live && d < 20; else g.visible = d < 30; if (!g.visible) continue;
      const f = q.k === 'tv' ? 0.75 + 0.4 * noise2(t * 9, q.id, 3) : 1; m.emissiveIntensity = live ? q.k === 'tv' ? 1.5 * f : q.k === 'stove' ? 1.6 : 3 : 0; if (!live) continue;
      if (q.k === 'tv') { this.snow.offset.set((t * 37.3) % 1, (t * 23.7) % 1); this.out.push({ x: q.x, y: q.y + 0.1, z: q.z + 0.5, r: 0.55, g: 0.72, b: 1, i: 2.2 * f, d: 7 }); }
      else if (q.k === 'radio' && d < 12) this.out.push({ x: q.x, y: q.y + 0.1, z: q.z - 0.3, r: 1, g: 0.62, b: 0.25, i: 0.35, d: 2.5 });
    } return this.out;
  }
}
