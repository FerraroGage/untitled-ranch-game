/** Tracks in the snow. Everyone who walks on it leaves some: you, your friends, animals, and the creature. A picture of the ground around you holds how deep the snow is pressed down, and which way the sides of each print slope. It is only painted when somebody takes a step. New snow slowly fills it. */
import * as THREE from 'three';
import { roofAt, type Lying } from '../sim/weather';
import type { Level } from './kit';
/** 0 person, 1 creature, 2 deer, 3 hare. */
export type Feet = 0 | 1 | 2 | 3;
/** stride: meters between prints. apart: how far each foot is off the middle. marks: along, across, half length, half width and depth of every dent of one print. */
const KINDS: { stride: number; apart: number; marks: [number, number, number, number, number][] }[] = [
  { stride: 0.72, apart: 0.12, marks: [[0.05, 0, 0.13, 0.07, 0.8], [-0.11, 0, 0.07, 0.055, 0.85]] },
  // Long, narrow and deep, with toes that reach out in front and a scrape behind. Nothing else in the valley leaves a track like it.
  { stride: 1.05, apart: 0.2, marks: [[0, 0, 0.27, 0.1, 1], [0.34, -0.12, 0.13, 0.045, 0.95], [0.38, 0, 0.14, 0.045, 1], [0.34, 0.12, 0.13, 0.045, 0.95], [-0.42, 0.02, 0.22, 0.045, 0.5]] },
  { stride: 0.62, apart: 0.09, marks: [[0, -0.025, 0.06, 0.03, 0.8], [0, 0.035, 0.06, 0.03, 0.8]] },
  { stride: 0.75, apart: 0, marks: [[0.12, -0.06, 0.07, 0.035, 0.55], [0.12, 0.06, 0.07, 0.035, 0.55], [-0.1, -0.02, 0.03, 0.03, 0.5], [-0.2, 0.02, 0.03, 0.03, 0.5]] },
];
/** Prints that are remembered, the creature's apart from the rest, so a herd never wipes out its trail. */
const MANY = 3000, FILL = 1.4, ROOM = 6;
interface Walker { x: number; z: number; side: number }
export class Trail {
  readonly size: number; readonly meters = 61.44; private d: Uint8Array; tex: THREE.DataTexture; /** Corner of the picture, and one over its width in meters. */ at = { value: new THREE.Vector3(1e6, 1e6, 0) }; private cx = 1e6; private cz = 1e6; private filled = 0; private who = new Map<number, Walker>(); private seed = NaN;
  private px = new Float32Array(MANY * 2); private pz = new Float32Array(MANY * 2); private yaw = new Float32Array(MANY * 2); private kind = new Int8Array(MANY * 2).fill(-1); private fell = new Float32Array(MANY * 2); private n = [0, 0]; private box = [0, 0, 0, 0];
  constructor(level: Level) { const S = this.size = level === 'high' ? 768 : 512; this.d = new Uint8Array(S * S * 4); this.clear(); this.tex = new THREE.DataTexture(this.d, S, S); this.tex.magFilter = this.tex.minFilter = THREE.LinearFilter; this.tex.needsUpdate = true; this.at.value.z = 1 / this.meters; }
  private clear() { const d = new Uint32Array(this.d.buffer); d.fill(0xff808000); }
  /** Forgets everything, for a new run. */
  reset() { this.who.clear(); this.kind.fill(-1); this.n[0] = this.n[1] = 0; this.cx = 1e6; }
  /** Tells where somebody is now. A print is left once they have gone far enough, if there is snow under the open sky. */
  walk(id: number, k: Feet, x: number, y: number, z: number, L: Lying) {
    let w = this.who.get(id); if (!w) { this.who.set(id, { x, z, side: 1 }); return; } const K = KINDS[k], dx = x - w.x, dz = z - w.z, far = Math.hypot(dx, dz); if (far < K.stride) return; w.x = x; w.z = z; if (far > 7) return; w.side = -w.side; if (L.snow(x, z) < 0.06 || roofAt(x, z) > y) return;
    const own = k === 1 ? 1 : 0, i = own * MANY + this.n[own]; this.n[own] = (this.n[own] + 1) % MANY; const a = Math.atan2(dx, dz) + Math.sin(x * 9.1 + z * 7.3) * 0.12, off = K.apart * w.side * (0.8 + 0.4 * Math.abs(Math.sin(x * 5.7 + z * 3.1))); this.px[i] = x + Math.cos(a) * off; this.pz[i] = z - Math.sin(a) * off; this.yaw[i] = a; this.kind[i] = k; this.fell[i] = L.fell(x, z); if (this.print(i, 1)) this.send();
  }
  /** Presses one print into the picture. */
  private print(i: number, deep: number): boolean {
    const S = this.size, q = this.meters / S, u = (this.px[i] - this.at.value.x) / q, v = (this.pz[i] - this.at.value.y) / q, R = 0.62 / q; if (u < R + 2 || v < R + 2 || u > S - R - 2 || v > S - R - 2) return false;
    const s = Math.sin(this.yaw[i]), c = Math.cos(this.yaw[i]), d = this.d, B = this.box; B[0] = B[1] = S; B[2] = B[3] = 0;
    for (const m of KINDS[this.kind[i]].marks) {
      const mu = u + (s * m[0] + c * m[1]) / q, mv = v + (c * m[0] - s * m[1]) / q, ra = Math.max(0.62, m[2] / q), rb = Math.max(0.62, m[3] / q), r = Math.ceil(ra * 1.35 + 0.5), x0 = Math.floor(mu - r), x1 = Math.ceil(mu + r), z0 = Math.floor(mv - r), z1 = Math.ceil(mv + r); B[0] = Math.min(B[0], x0); B[1] = Math.min(B[1], z0); B[2] = Math.max(B[2], x1); B[3] = Math.max(B[3], z1);
      for (let b = z0; b <= z1; b++) for (let a = x0; a <= x1; a++) { const ex = a + 0.5 - mu, ez = b + 0.5 - mv, l = (ex * s + ez * c) / ra, w = (ex * c - ez * s) / rb, e = Math.sqrt(l * l + w * w); if (e > 1.35) continue; const k = Math.min(1, (1.35 - e) / 0.7), h = Math.round(255 * m[4] * deep * k * k * (3 - 2 * k)), o = (b * S + a) * 4; if (h > d[o]) d[o] = h; }
    }
    for (let b = B[1] - 1; b <= B[3] + 1; b++) for (let a = B[0] - 1; a <= B[2] + 1; a++) { const o = (b * S + a) * 4; d[o + 1] = 128 + (d[o + 4] - d[o - 4]) / 2; d[o + 2] = 128 + (d[o + S * 4] - d[o - S * 4]) / 2; } return true;
  }
  /** Sends only the rows that changed. */
  private send() { const S = this.size, B = this.box; for (let b = B[1] - 1; b <= B[3] + 1; b++) this.tex.addUpdateRange((b * S + B[0] - 1) * 4, (B[2] - B[0] + 3) * 4); this.tex.needsUpdate = true; }
  /** Keeps the picture around you, and paints it again when you have walked on or enough snow has fallen. */
  update(x: number, z: number, L: Lying, seed: number) {
    if (seed !== this.seed) { this.seed = seed; this.reset(); } const now = L.fell(x, z), moved = Math.max(Math.abs(x - this.cx), Math.abs(z - this.cz)) > ROOM; if (!moved && Math.abs(now - this.filled) < 0.05) return; this.filled = now;
    if (moved) { const q = this.meters / this.size; this.cx = x; this.cz = z; this.at.value.x = (Math.round(x / q) - this.size / 2) * q; this.at.value.y = (Math.round(z / q) - this.size / 2) * q; }
    this.clear(); for (let i = 0; i < MANY * 2; i++) { if (this.kind[i] < 0) continue; const left = 1 - (L.fell(this.px[i], this.pz[i]) - this.fell[i]) / FILL; if (left < 0.04) this.kind[i] = -1; else this.print(i, left); } this.tex.clearUpdateRanges(); this.tex.needsUpdate = true;
  }
}
