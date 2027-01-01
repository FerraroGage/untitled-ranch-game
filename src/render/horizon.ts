/** Works out what hills, buildings and thick trunks hide. Around the viewer it keeps, for every direction and distance, how steeply you would have to look up to see over everything nearer. */
import { BUILDINGS, openings, roofPitch } from '../sim/layout';
const BINS = 720, STEP = Math.PI * 2 / BINS, BANDS = 30, NEAR = 5, GROW = 1.139, PARTS = 5;
const D = Float32Array.from({ length: BANDS }, (_, i) => NEAR * GROW ** i);
const band = (d: number) => d < NEAR ? -1 : Math.min(BANDS - 1, Math.floor(Math.log(d / NEAR) / Math.log(GROW)));
const SIN = Float32Array.from({ length: BINS }, (_, i) => Math.sin(i * STEP)), COS = Float32Array.from({ length: BINS }, (_, i) => Math.cos(i * STEP));
const holes = BUILDINGS.map((b) => openings.filter((o) => o.b === b.i && !o.inner));
export class Horizon {
  private h = new Float32Array(BINS * BANDS); /** The hills alone, which change slowly and are only looked at again after a few steps. */ private hills = new Float32Array(BINS * BANDS); private hx = 1e9; private hy = 0; private hz = 0; private x = 1e9; private y = 0; private z = 0; on = false; private ay = 0; private az = 0;
  constructor(private land: { y(x: number, z: number): number }) {}
  private part = -1; private fresh = false; private next = new Float32Array(BINS * BANDS);
  /** One slice of the hills. Spread over a few frames, so no single frame takes long. */
  private scan(part: number) {
    const h = this.next, x = this.hx, y = this.hy, z = this.hz;
    if (part < PARTS) { for (let a = part * 2; a < BINS; a += PARTS * 2) { let top = -9; const s = SIN[a], c = COS[a]; for (let k = 0; k < BANDS; k++) { const d = D[k], px = x + s * d, pz = z + c * d; if (Math.abs(px) < 296 && Math.abs(pz) < 296) top = Math.max(top, (this.land.y(px, pz) - 0.95 - y) / d); h[a * BANDS + k] = top; } } return; }
    for (let a = 1; a < BINS; a += 2) { const p = (a - 1) * BANDS, q = (a + 1) % BINS * BANDS, o = a * BANDS; for (let k = 0; k < BANDS; k++) h[o + k] = Math.min(h[p + k], h[q + k]); } this.hills.set(h); this.part = -1; this.fresh = true;
  }
  /** Looks around again once the viewer has moved a little. Everything is kept slightly low, so nothing is ever hidden too soon. */
  look(x: number, y: number, z: number, trunks: { x: number; z: number; w: number; y: number }[]) {
    if (this.part >= 0) { const k = this.part++; this.scan(k); } else if (Math.abs(x - this.hx) > 0.5 || Math.abs(z - this.hz) > 0.5 || Math.abs(y - this.hy) > 0.25) { const jump = Math.abs(x - this.hx) > 4 || Math.abs(z - this.hz) > 4 || Math.abs(y - this.hy) > 1; this.hx = x; this.hy = y; this.hz = z; if (jump) for (let k = 0; k <= PARTS; k++) this.scan(k); else this.part = 0; }
    if (!this.fresh && Math.abs(x - this.x) < 0.12 && Math.abs(z - this.z) < 0.12 && Math.abs(y - this.y) < 0.1) return; this.fresh = false; this.x = x; this.y = y; this.z = z; const h = this.h; h.set(this.hills);
    for (const b of BUILDINGS) {
      if (b.airy) continue;
      const dx = b.x - x, dz = b.z - z, far = Math.hypot(dx, dz), w = b.w / 2 - 0.1, d = b.d / 2 - 0.1; if (Math.abs(dx) < w + 0.4 && Math.abs(dz) < d + 0.4 || far > 150) continue; const mid = Math.atan2(dx, dz), half = Math.min(Math.PI * 0.6, Math.asin(Math.min(1, Math.hypot(w, d) / far)) + STEP * 2), n = Math.ceil(half / STEP), a0 = Math.round(mid / STEP), hit: number[] = [], out: number[] = [];
      for (let i = -n; i <= n; i++) { const a = ((a0 + i) % BINS + BINS) % BINS, s = SIN[a], c = COS[a]; const tx1 = s ? (dx - w) / s : (Math.abs(dx) < w ? -1e9 : 1e9), tx2 = s ? (dx + w) / s : (Math.abs(dx) < w ? 1e9 : -1e9), tz1 = c ? (dz - d) / c : (Math.abs(dz) < d ? -1e9 : 1e9), tz2 = c ? (dz + d) / c : (Math.abs(dz) < d ? 1e9 : -1e9), t0 = Math.max(Math.min(tx1, tx2), Math.min(tz1, tz2)), t1 = Math.min(Math.max(tx1, tx2), Math.max(tz1, tz2)); let ok = t1 > t0 && t0 > 0;
        // Looking in through one window and out through another.
        if (ok) { let through = 0; for (const o of holes[b.i]) { const ox = o.x - x, oz = o.z - z, t = ox * s + oz * c; if (t > 0 && Math.abs(ox * c - oz * s) < o.w / 2 + 0.15) through++; } ok = through < 2; } hit.push(ok ? t0 : 0); out.push(t1); }
      // The roof hides what is past its ridge, which runs along x. The attic has no windows to look through.
      if (b.style !== 'cellar') { const top = b.y + b.h + b.d / 2 * roofPitch(b.style) - 0.15 - y, rw = b.w / 2 - 0.3; if (Math.abs(dz) > 1) for (let i = -n; i <= n; i++) { const a = ((a0 + i) % BINS + BINS) % BINS; let t = 0; for (const q of [a - 1, a, a + 1]) { const g = (q + BINS) % BINS, c = COS[g], s = SIN[g], u = c ? dz / c : -1; if (u <= 0 || Math.abs(u * s - dx) > rw) { t = 0; break; } t = Math.max(t, u); } if (!t) continue; const e = top > 0 ? top / t * 0.98 : top / t * 1.03, k0 = Math.max(0, band(Math.max(t, out[i + n])) + 1); for (let k = k0; k < BANDS; k++) if (h[a * BANDS + k] < e) h[a * BANDS + k] = e; } }
      for (let i = 1; i < hit.length - 1; i++) { if (!hit[i - 1] || !hit[i] || !hit[i + 1]) continue; const a = ((a0 + i - n) % BINS + BINS) % BINS, up = b.y + b.h - 0.1 - y, e = up > 0 ? up / hit[i] * 0.97 : up / hit[i] * 1.03, k0 = band(out[i]) + 1; for (let k = Math.max(0, k0); k < BANDS; k++) if (h[a * BANDS + k] < e) h[a * BANDS + k] = e; }
    }
    for (const t of trunks) { const dx = t.x - x, dz = t.z - z, d = Math.hypot(dx, dz), half = Math.asin(Math.min(1, t.w / d)) - STEP; if (d < 0.5 || half < 0) continue; const mid = Math.atan2(dx, dz), a0 = Math.ceil((mid - half) / STEP), a1 = Math.floor((mid + half) / STEP), e = (t.y - y) / (d + 0.5), k0 = Math.max(0, band(d) + 1); for (let i = a0; i <= a1; i++) { const a = (i % BINS + BINS) % BINS; for (let k = k0; k < BANDS; k++) if (h[a * BANDS + k] < e) h[a * BANDS + k] = e; } }
  }
  /** Whether an upright thing, w to each side and reaching up to `top`, is wholly behind something. Much closer than a ball around it. */
  covers(x: number, top: number, z: number, w: number) {
    const dx = x - this.x, dz = z - this.z, d = Math.hypot(dx, dz), k = band(d - w); if (k < 0 || d < w * 1.3) return false; const up = top - this.y, e = up > 0 ? up / (d - w) : up / (d + w), half = Math.asin(Math.min(1, w / d)), mid = Math.atan2(dx, dz), a0 = Math.floor((mid - half) / STEP), a1 = Math.ceil((mid + half) / STEP); for (let i = a0; i <= a1; i++) if (this.h[((i % BINS + BINS) % BINS) * BANDS + k] <= e) return false; return true;
  }
  /** Whether a round thing is wholly behind something. */
  hides(x: number, y: number, z: number, r: number) {
    const dx = x - this.x, dz = z - this.z, d = Math.hypot(dx, dz), k = band(d - r); if (k < 0 || d < r * 2.5) return false; const top = y + r - this.y, e = top > 0 ? top / (d - r) : top / (d + r), half = Math.asin(r / d), mid = Math.atan2(dx, dz), a0 = Math.floor((mid - half) / STEP), a1 = Math.ceil((mid + half) / STEP); for (let i = a0; i <= a1; i++) if (this.h[((i % BINS + BINS) % BINS) * BANDS + k] <= e) return false; return true;
  }
}
