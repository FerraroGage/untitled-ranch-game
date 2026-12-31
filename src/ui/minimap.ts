/** The small map in the corner. The land is drawn once; each update only turns that picture and puts the marks on top. */
import { BUILDINGS, CLEARINGS, EDGE_LINE, FENCES, HALF, MINE, POND, ROAD, TRACKS, TRUCK, buildingAt, regionAt, trees } from '../sim/layout';
export interface Mark { x: number; z: number; c: string; round?: boolean }
const K = 2, W = HALF * 2 * K;
let land: HTMLCanvasElement | null = null;
function draw() {
  const cv = document.createElement('canvas'); cv.width = cv.height = W; const x = cv.getContext('2d')!, X = (v: number) => (v + HALF) * K; x.fillStyle = '#0c0f0b'; x.fillRect(0, 0, W, W);
  // The land in its real outline, each part of the valley in its own shade.
  const out = () => { x.beginPath(); EDGE_LINE.forEach(([a, b], i) => i ? x.lineTo(X(a), X(b)) : x.moveTo(X(a), X(b))); x.closePath(); }; x.save(); out(); x.clip(); const TINT = ['#1f2619', '#262b1c', '#221d18', '#2a2f1d', '#141c18', '#24241a', '#24262a', '#2b261c', '#16201a'], q = 6; for (let j = -HALF; j < HALF; j += q) for (let i = -HALF; i < HALF; i += q) { x.fillStyle = TINT[regionAt(i + q / 2, j + q / 2)]; x.fillRect(X(i), X(j), q * K + 1, q * K + 1); } x.restore(); x.strokeStyle = '#4d5240'; x.lineWidth = 3; out(); x.stroke();
  x.fillStyle = '#343b28'; for (const c of CLEARINGS) { x.beginPath(); x.arc(X(c.x), X(c.z), c.r * K, 0, 7); x.fill(); }
  x.fillStyle = '#10150f'; for (const t of trees) { if (buildingAt(t.x, t.z)) continue; x.beginPath(); x.arc(X(t.x), X(t.z), 3.4, 0, 7); x.fill(); }
  const line = (p: readonly (readonly number[])[], w: number, c: string) => { x.strokeStyle = c; x.lineWidth = w; x.beginPath(); p.forEach(([a, b], i) => i ? x.lineTo(X(a), X(b)) : x.moveTo(X(a), X(b))); x.stroke(); }; x.lineJoin = x.lineCap = 'round';
  for (const t of TRACKS) line(t, 4, '#4a4636'); line(ROAD, 9, '#5c5643'); for (const f of FENCES) line(f, 2, '#8a8068');
  x.fillStyle = '#2f4a56'; x.beginPath(); x.arc(X(POND.x), X(POND.z), POND.r * K, 0, 7); x.fill();
  for (const b of BUILDINGS) { x.fillStyle = '#c9bfa4'; x.fillRect(X(b.x - b.w / 2), X(b.z - b.d / 2), b.w * K, b.d * K); } for (const p of [TRUCK, MINE]) { x.beginPath(); x.arc(X(p.x), X(p.z), 5, 0, 7); x.fill(); } return cv;
}
export class MiniMap {
  private last = ''; private t = 0;
  constructor(private cv: HTMLCanvasElement) {}
  update(me: { x: number; z: number; yaw: number; lvl: number }, marks: Mark[], now: number) {
    if (now - this.t < 50) return; const key = `${me.x.toFixed(1)} ${me.z.toFixed(1)} ${me.yaw.toFixed(2)} ${me.lvl} ${marks.map((m) => m.x.toFixed(0) + m.z.toFixed(0) + m.c).join()}`; if (key === this.last) return; this.last = key; this.t = now;
    const S = this.cv.clientWidth, r = Math.min(2, devicePixelRatio || 1); if (!S) return; if (this.cv.width !== Math.round(S * r)) this.cv.width = this.cv.height = Math.round(S * r); land ??= draw();
    const x = this.cv.getContext('2d')!, R = S / 2, zoom = R / 62; x.setTransform(r, 0, 0, r, 0, 0); x.clearRect(0, 0, S, S); x.save(); x.beginPath(); x.arc(R, R, R - 1.5, 0, 7); x.clip(); x.fillStyle = '#0c0f0b'; x.fillRect(0, 0, S, S);
    x.translate(R, R); x.rotate(me.yaw); x.scale(zoom / K, zoom / K); x.globalAlpha = me.lvl ? 0.25 : 1; x.drawImage(land, -(me.x + HALF) * K, -(me.z + HALF) * K); x.globalAlpha = 1; x.restore();
    x.strokeStyle = 'rgba(236,228,206,.55)'; x.lineWidth = 1.5; x.beginPath(); x.arc(R, R, R - 1.2, 0, 7); x.stroke();
    const c = Math.cos(me.yaw), s = Math.sin(me.yaw), at = (px: number, pz: number) => { let u = (px * c - pz * s) * zoom, v = (px * s + pz * c) * zoom; const d = Math.hypot(u, v), m = R - 7; if (d > m) { u *= m / d; v *= m / d; } return [R + u, R + v] as const; };
    x.lineWidth = 1.5; x.strokeStyle = '#111'; for (const m of marks) { const [u, v] = at(m.x - me.x, m.z - me.z); x.fillStyle = m.c; x.beginPath(); if (m.round) x.arc(u, v, 4, 0, 7); else x.rect(u - 3.5, v - 3.5, 7, 7); x.stroke(); x.fill(); }
    { const [u, v] = at(0, -1e4); x.font = '600 12px Con, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#0c0f0b'; x.beginPath(); x.arc(u, v, 7.5, 0, 7); x.fill(); x.fillStyle = '#e8823a'; x.fillText('N', u, v + 0.5); }
    x.fillStyle = '#fff'; x.beginPath(); x.moveTo(R, R - 7); x.lineTo(R + 5, R + 6); x.lineTo(R, R + 3); x.lineTo(R - 5, R + 6); x.fill(); x.stroke();
  }
}
