/** Works out what cannot be seen: things outside the view, and everything outdoors that no door or window looks onto. */
import * as THREE from 'three';
import { boxes, buildingAt, openings } from '../sim/layout';
import type { Horizon } from './horizon';
export class Culler {
  private f = new THREE.Frustum(); private m = new THREE.Matrix4(); private sp = new THREE.Sphere(); /** Nothing past this can be seen, because of fog. */ far = 1e5; /** What hills and buildings hide. */ hills: Horizon | null = null; hidden = 0; x = 0; y = 0; z = 0; private b: ReturnType<typeof buildingAt> = undefined; private open: { x: number; z: number; r: number }[] = []; private free = true; turn = ''; indoors = false; at = -1; /** Which way the camera looks, and how wide. */ fx = 0; fy = 0; fz = -1; fov = 0;
  set(cam: THREE.PerspectiveCamera) {
    cam.updateMatrixWorld(); this.m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); this.f.setFromProjectionMatrix(this.m); this.x = cam.position.x; this.y = cam.position.y; this.z = cam.position.z; const e = cam.matrixWorld.elements; this.fx = -e[8]; this.fy = -e[9]; this.fz = -e[10]; this.fov = cam.fov; this.turn = `${e[8].toFixed(2)},${e[9].toFixed(2)},${e[10].toFixed(2)}`; const b = this.y < -4 ? undefined : buildingAt(this.x, this.z);
    if (b !== this.b) { this.b = b; this.open = b ? openings.filter((o) => o.b === b.i && !o.inner).map((o) => ({ x: o.x, z: o.z, r: o.w / 2 + 0.45 })) : []; } this.indoors = !!b; this.at = b?.i ?? -1; this.free = !b || !!b.airy || this.open.some((o) => Math.hypot(o.x - this.x, o.z - this.z) < 2.2);
  }
  /** Whether anything of an upright thing, h tall and w to each side, is inside the view. Much closer than a ball around it. */
  post(x: number, y: number, z: number, h: number, w: number, /** However far away it is. */ any = false) { for (let i = 0; i < 6; i++) { if (any && i > 3) break; const p = this.f.planes[i], n = p.normal, a = n.x * x + n.y * y + n.z * z + p.constant; if (Math.max(a, a + n.y * h) < -w) return false; } return true; }
  /** Which way the sun or moon is, and how far from you its shadows are drawn. 0: none. */ sun = new THREE.Vector3(0, 1, 0); cast = 0;
  /** Whether the shadow of an upright thing that is out of view or hidden still falls where you can see it. Follows the shadow along the ground, where it gets lower toward its tip. */
  shades(x: number, y: number, z: number, h: number, w: number) {
    const R = this.cast; if (!R) return false; const s = this.sun, flat = Math.hypot(s.x, s.z) || 1e-4, L = Math.min(56, h * flat / Math.max(0.08, s.y)), dx = -s.x / flat, dz = -s.z / flat, along = Math.max(0, Math.min(L, (this.x - x) * dx + (this.z - z) * dz)); if (Math.hypot(x + dx * along - this.x, z + dz * along - this.z) > R * 1.42 + w) return false;
    const n = Math.max(1, Math.ceil(L / 6)); for (let i = 0; i <= n; i++) { const t = i / n * L, px = x + dx * t, pz = z + dz * t; if (Math.hypot(px - this.x, pz - this.z) < 4 + w || this.post(px, y - 1.5, pz, Math.max(1.5, h * (1 - t / L * 0.9)) + 1.5, w + 3.5)) return true; } return false;
  }
  sees(x: number, y: number, z: number, r: number) { if (this.far < 9e4 && Math.hypot(x - this.x, y - this.y, z - this.z) - r > this.far) return false; this.sp.center.set(x, y, z); this.sp.radius = r; if (!this.f.intersectsSphere(this.sp) || !this.through(x, z, r)) return false; if (this.y > -4 && this.hills?.hides(x, y, z, r)) { this.hidden++; return false; } return true; }
  /** Walls of every building, for looking whether one stands in the way. */ private walls: Map<number, typeof boxes> = (() => { const m = new Map<number, typeof boxes>(); for (const q of boxes) if (q.b !== undefined && q.b >= 0 && !q.lvl && !q.see && (q.mat === 'inner' || q.y1 - q.y0 > 0.4) && !q.mat.startsWith('prop')) { const l = m.get(q.b); if (l) l.push(q); else m.set(q.b, [q]); } return m; })();
  /** Whether a wall hides a thing in building b from the eye. Tries its middle and a little past each side, so it is there before you see it. */
  walled(b: number, x: number, y: number, z: number, w: number, h: number) {
    const l = this.walls.get(b); if (!l) return false; const dx = x - this.x, dz = z - this.z, d = Math.hypot(dx, dz) || 1, px = -dz / d * w, pz = dx / d * w; for (const [k, v] of [[0, 0.5], [1, 0.5], [-1, 0.5], [0, 1.1], [1, 1], [-1, 1]]) { const X = x + px * k, Z = z + pz * k, Y = y + h * v; if (!l.some((q) => this.cuts(q, X, Y, Z))) return false; } return true;
  }
  private cuts(q: (typeof boxes)[number], X: number, Y: number, Z: number) { let a = 0, b = 0.995; for (const [o, d, lo, hi] of [[this.x, X - this.x, q.x0, q.x1], [this.z, Z - this.z, q.z0, q.z1], [this.y, Y - this.y, q.y0, q.y1]]) { if (Math.abs(d) < 1e-6) { if (o < lo || o > hi) return false; continue; } const s = (lo - o) / d, e = (hi - o) / d; a = Math.max(a, Math.min(s, e)); b = Math.min(b, Math.max(s, e)); if (a >= b) return false; } return true; }
  /** From inside a building, only what lines up with an opening can be seen. */
  through(x: number, z: number, r: number) {
    if (this.free) return true; const dx = x - this.x, dz = z - this.z, d = Math.hypot(dx, dz); for (const o of this.open) { const ox = o.x - this.x, oz = o.z - this.z, od = Math.hypot(ox, oz), dot = (ox * dx + oz * dz) / (od * d); if (dot <= 0) continue; const off = Math.abs(ox * dz - oz * dx) / (od * d); if (off < o.r / od + r / d) return true; } return false;
  }
}
