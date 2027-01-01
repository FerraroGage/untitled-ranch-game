/** The small map in the corner. It is cut from the same drawing as the big one. The land is drawn once; each update only turns that picture and puts the marks on top. */
import { SPOTS } from '../sim/spots';
import { FONT, covered, mist, art, artSize, drawLand, glyph, tools, type View } from './chart';
import type { Live } from './live';
const K = 2, HALF = 250, W = HALF * 2 * K, WHOLE: View = { x: 0, z: 0, s: K, w: W, h: W };
/** Kept apart from the map, because every place needs one twice: in ink and in pencil. */
const stamps = new Map<string, HTMLCanvasElement>(); const ICON = 0.86;
function stamp(k: (typeof SPOTS)[number]['k'], known: boolean) { const id = k + +known; let cv = stamps.get(id); if (!cv) { const [w, h] = artSize(k); cv = tools.canvas(Math.ceil(w * 2 * ICON) + 4, Math.ceil(h * 2 * ICON) + 4); const c = cv.getContext('2d')!; art(c, k, cv.width / 2, cv.height - 2, 2 * ICON, !known); stamps.set(id, cv); } return cv; }
/** Changes whenever the list does. */
const tally = (l: readonly number[]) => { let n = l.length * 4096; for (const i of l) n += i; return n; };
export class MiniMap {
  private last = ''; private t = 0; private land: HTMLCanvasElement | null = null; private seen = new Set<number>(); private count = -1; /** Turned off in Settings. */ off = false;
  constructor(private cv: HTMLCanvasElement) {}
  /** Draws the land ahead of time, or only what changed since: a place is a small patch, a whole part of the valley is everything. */
  ready(seen: readonly number[]) {
    const sum = tally(seen); if (sum === this.count) return; const first = !this.land, fresh = seen.filter((i) => !this.seen.has(i)); this.count = sum; this.seen = new Set(seen); const cv = this.land ??= tools.canvas(W, W), c = cv.getContext('2d')!, all = first || fresh.length !== 1 || SPOTS[fresh[0]].k === 'region'; this.last = '';
    if (all) { drawLand(c, WHOLE, { seen: this.seen, mini: true }); c.fillStyle = 'rgba(52,42,24,.2)'; c.fillRect(0, 0, W, W); return; }
    const p = SPOTS[fresh[0]], n = 130, q = tools.canvas(n, n), x = Math.round((p.x + HALF) * K - n / 2), y = Math.round((p.z + HALF) * K - n / 2), d = q.getContext('2d')!; drawLand(d, { x: (x + n / 2) / K - HALF, z: (y + n / 2) / K - HALF, s: K, w: n, h: n }, { seen: this.seen, mini: true }); d.fillStyle = 'rgba(52,42,24,.2)'; d.fillRect(0, 0, n, n); c.drawImage(q, x, y);
  }
  update(me: { x: number; z: number; yaw: number; lvl: number }, marks: Live[], seen: readonly number[], dark: number, now: number, fog: readonly number[]) {
    if (this.off || now - this.t < 50) return; let key = `${me.x.toFixed(1)} ${me.z.toFixed(1)} ${me.yaw.toFixed(2)} ${me.lvl} ${dark.toFixed(1)}`; key += fog.join(); for (const m of marks) key += m.k + (m.x | 0) + ',' + (m.z | 0) + m.color; if (key === this.last && tally(seen) === this.count) return;
    const S = this.cv.clientWidth, r = Math.min(2, devicePixelRatio || 1) * (innerHeight > 1100 ? 1.4 : 1); if (!S) return; this.ready(seen); this.last = key; this.t = now; if (this.cv.width !== Math.round(S * r)) this.cv.width = this.cv.height = Math.round(S * r);
    const x = this.cv.getContext('2d')!, R = S / 2, zoom = R / 62, small = S < 120 ? 0.8 : 1; x.setTransform(r, 0, 0, r, 0, 0); x.clearRect(0, 0, S, S); x.save(); x.beginPath(); x.arc(R, R, R - 1.5, 0, 7); x.clip(); x.fillStyle = '#b3a482'; x.fillRect(0, 0, S, S);
    x.translate(R, R); x.rotate(me.yaw); x.scale(zoom / K, zoom / K); x.drawImage(this.land!, -(me.x + HALF) * K, -(me.z + HALF) * K); x.imageSmoothingEnabled = true; x.drawImage(mist(fog), -(me.x + HALF) * K, -(me.z + HALF) * K, W, W); x.setTransform(r, 0, 0, r, 0, 0);
    const c = Math.cos(me.yaw), s = Math.sin(me.yaw); for (const p of SPOTS) { if (p.k === 'region' || p.k === 'pond' || p.k === 'box' || covered(fog, p.x, p.z)) continue; const dx = p.x - me.x, dz = p.z - me.z; if (dx * dx + dz * dz > 4900) continue; const u = R + (dx * c - dz * s) * zoom, v = R + (dx * s + dz * c) * zoom, st = stamp(p.k, this.seen.has(p.id)), w = st.width / 2 * small, h = st.height / 2 * small; x.drawImage(st, u - w / 2, v - h / 2 - (p.i === undefined ? 0 : 3), w, h); }
    // After dark the paper is as hard to see as everything else.
    const dim = me.lvl ? 0.72 : dark * 0.42; if (dim > 0.02) { x.fillStyle = `rgba(8,10,14,${dim.toFixed(2)})`; x.fillRect(0, 0, S, S); } x.restore();
    x.strokeStyle = 'rgba(20,16,10,.9)'; x.lineWidth = 3; x.beginPath(); x.arc(R, R, R - 1.6, 0, 7); x.stroke(); x.strokeStyle = 'rgba(226,214,184,.75)'; x.lineWidth = 1.2; x.beginPath(); x.arc(R, R, R - 2.2, 0, 7); x.stroke();
    const at = (px: number, pz: number, m: number) => { let u = (px * c - pz * s) * zoom, v = (px * s + pz * c) * zoom; const d = Math.hypot(u, v); if (d > m) { u *= m / d; v *= m / d; } P[0] = R + u; P[1] = R + v; };
    for (const m of marks) { at(m.x - me.x, m.z - me.z, m.k === 'box' ? R - 17 : R - 7); glyph(x, m.k, P[0], P[1] + (m.k === 'flag' ? 4 : 0), (m.k === 'pal' ? 4.6 : 4.2) * (small + 0.1), m.color); }
    at(0, -1e4, R - 8); x.font = FONT.name(13); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#14120e'; x.beginPath(); x.arc(P[0], P[1], 7.5, 0, 7); x.fill(); x.fillStyle = '#ff9a4d'; x.fillText('N', P[0], P[1] + 0.5);
    x.fillStyle = '#fff'; x.strokeStyle = '#14120e'; x.lineWidth = 1.5; x.beginPath(); x.moveTo(R, R - 8); x.lineTo(R + 5.5, R + 6); x.lineTo(R, R + 3); x.lineTo(R - 5.5, R + 6); x.closePath(); x.stroke(); x.fill();
  }
}
const P: [number, number] = [0, 0];
