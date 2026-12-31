/** The valley as somebody would survey it, worked out once from the real ground: lines of equal height, light and shade, woods, and which part of the valley each belongs to. */
import { EDGE, HALF, POND, REGIONS, TRACKS, groundY, pondEdge, reach, regionAt, trees } from '../sim/layout';
import { Rng, clamp, smooth } from '../core/rng';
export type P2 = [number, number];
/** A line of one height. seg[i] is the part of the valley its i-th piece lies in. */
export interface Contour { pts: Float32Array; reg: Uint8Array; bold: boolean; x0: number; x1: number; z0: number; z1: number }
export interface Survey { contours: Contour[]; /** Size of the wash picture, and for every dot of it: how dark the slope is, how thick the woods, and the part of the valley (255 is outside). */ n: number; shade: Float32Array; wood: Float32Array; reg: Uint8Array; /** Trees in an order that stays fair however few are drawn: x, z, kind, part. */ trees: Float32Array; shore: P2[]; /** Which tracks a cart could use. */ lanes: Set<number>; /** Which part each piece of a track lies in. */ tracks: Uint8Array[] }
/** Meters between lines of equal height. Every fourth is bold. */
export const STEP = 3;
const G = 4, N = HALF * 2 / G;
let made: Survey | null = null;
export function survey(): Survey {
  if (made) return made; const H = new Float32Array((N + 1) ** 2), O = new Float32Array((N + 1) ** 2), at = (i: number, j: number) => j * (N + 1) + i; for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) { const x = i * G - HALF, z = j * G - HALF; O[at(i, j)] = reach(x, z); H[at(i, j)] = O[at(i, j)] < EDGE + 14 ? groundY(x, z) : 0; }
  return made = { contours: lines(H, O, at), ...wash(H), trees: stand(), shore: shoreline(), lanes: new Set([0, 1, 2, 17]), tracks: TRACKS.map((t) => Uint8Array.from(t, ([x, z]) => regionAt(x, z))) };
}
/** Joins the crossings of each height into long lines, so they bend smoothly and are quick to draw. */
function lines(H: Float32Array, O: Float32Array, at: (i: number, j: number) => number): Contour[] {
  const out: Contour[] = []; let lo = 1e9, hi = -1e9; for (let i = 0; i < H.length; i++) if (O[i] < EDGE) { lo = Math.min(lo, H[i]); hi = Math.max(hi, H[i]); }
  for (let q = Math.ceil(lo / STEP); q * STEP < hi; q++) {
    // A hair off the round number, so no corner of the grid ever lies exactly on the line.
    const h = q * STEP + 0.013, links = new Map<number, number[]>(), join = (a: number, b: number) => { for (const [p, r] of [[a, b], [b, a]]) { const l = links.get(p); if (l) l.push(r); else links.set(p, [r]); } };
    // An edge is named by its lower corner, times two, plus one if it runs down the sheet.
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { if (O[at(i, j)] > EDGE + 6) continue; const a = H[at(i, j)] > h, b = H[at(i + 1, j)] > h, c = H[at(i + 1, j + 1)] > h, d = H[at(i, j + 1)] > h, T = at(i, j) * 2, R = at(i + 1, j) * 2 + 1, B = at(i, j + 1) * 2, L = at(i, j) * 2 + 1, e: number[] = []; if (a !== b) e.push(T); if (b !== c) e.push(R); if (c !== d) e.push(B); if (d !== a) e.push(L); if (e.length === 2) join(e[0], e[1]); else if (e.length === 4) { const mid = (H[at(i, j)] + H[at(i + 1, j)] + H[at(i, j + 1)] + H[at(i + 1, j + 1)]) / 4 > h; if (mid === a) { join(T, R); join(B, L); } else { join(T, L); join(R, B); } } }
    const spot = (e: number): P2 => { const k = e >> 1, i = k % (N + 1), j = Math.floor(k / (N + 1)), a = H[k], b = e & 1 ? H[k + N + 1] : H[k + 1], t = clamp((h - a) / (b - a || 1), 0, 1); return e & 1 ? [i * G - HALF, (j + t) * G - HALF] : [(i + t) * G - HALF, j * G - HALF]; }, used = new Set<number>();
    const walk = (from: number) => { const l = [from]; used.add(from); for (let e = from; ;) { const next = links.get(e)!.find((n) => !used.has(n)); if (next === undefined) { if (l.length > 3 && links.get(e)!.includes(from)) l.push(from); break; } used.add(next); l.push(next); e = next; } if (l.length < 4) return; /* Cut where it leaves the valley and comes back. */ let p: P2[] = []; const end = () => { if (p.length >= 4) add(p); p = []; }; for (const e of l) { const q = spot(e); if (reach(q[0], q[1]) < EDGE) p.push(q); else end(); } end(); }, add = (p: P2[]) => { const r = round(p), pts = Float32Array.from(r.flat()), reg = Uint8Array.from(r, ([x, z]) => regionAt(x, z)), X = r.map((v) => v[0]), Z = r.map((v) => v[1]); out.push({ pts, reg, bold: q % 4 === 0, x0: Math.min(...X), x1: Math.max(...X), z0: Math.min(...Z), z1: Math.max(...Z) }); };
    for (const [e, l] of links) if (l.length === 1 && !used.has(e)) walk(e); for (const e of links.keys()) if (!used.has(e)) walk(e);
  } return out;
}
/** Takes the corners off a line. */
function round(p: P2[]): P2[] { const out: P2[] = [p[0]]; for (let i = 0; i + 1 < p.length; i++) { const [a, b] = [p[i], p[i + 1]]; out.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]); } out.push(p[p.length - 1]); return out; }
function wash(H: Float32Array) {
  const n = N * 2, shade = new Float32Array(n * n), wood = new Float32Array(n * n), reg = new Uint8Array(n * n), dense = new Float32Array(N * N); for (const t of trees) { const i = Math.floor((t.x + HALF) / G), j = Math.floor((t.z + HALF) / G); if (i >= 0 && j >= 0 && i < N && j < N) dense[j * N + i] += t.k === 2 ? 0.55 : 1; }
  const look = (a: Float32Array, w: number, x: number, z: number) => { const i = clamp(Math.floor(x), 0, w - 2), j = clamp(Math.floor(z), 0, w - 2), u = clamp(x - i, 0, 1), v = clamp(z - j, 0, 1), k = j * w + i; return (a[k] * (1 - u) + a[k + 1] * u) * (1 - v) + (a[k + w] * (1 - u) + a[k + w + 1] * u) * v; };
  // Trees are counted around every spot, so the edge of a wood is where the trees really stop.
  const soft = new Float32Array(N * N); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { let s = 0, w = 0; for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) { const x = i + a, z = j + b; if (x < 0 || z < 0 || x >= N || z >= N) continue; const q = 1 / (1 + a * a + b * b); s += dense[z * N + x] * q; w += q; } soft[j * N + i] = s / w; }
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = (i + 0.5) * 2 - HALF, z = (j + 0.5) * 2 - HALF, k = j * n + i; if (reach(x, z) > EDGE) { reg[k] = 255; continue; } reg[k] = regionAt(x, z); const u = (x + HALF) / G, v = (z + HALF) / G, gx = look(H, N + 1, u + 0.6, v) - look(H, N + 1, u - 0.6, v), gz = look(H, N + 1, u, v + 0.6) - look(H, N + 1, u, v - 0.6); shade[k] = clamp((gx * 0.75 + gz * 0.75) / (1.2 * G) * -1, -0.7, 0.7); wood[k] = smooth(0.12, 0.85, look(soft, N, u - 0.5, v - 0.5)); }
  return { n, shade, wood, reg };
}
function stand() { const l = trees.filter((t) => reach(t.x, t.z) < EDGE - 1), r = new Rng(77), out = new Float32Array(l.length * 4); r.shuffle(l).forEach((t, i) => { const g = regionAt(t.x, t.z); out.set([t.x, t.z, t.k === 2 ? 2 : REGIONS[g].young > 0.6 ? 1 : 0, g], i * 4); }); return out; }
function shoreline(): P2[] { return Array.from({ length: 40 }, (_, i): P2 => { const a = i / 40 * Math.PI * 2; let d = 6; while (d < 30 && pondEdge(POND.x + Math.cos(a) * d, POND.z + Math.sin(a) * d) < 0) d += 0.25; return [POND.x + Math.cos(a) * d, POND.z + Math.sin(a) * d]; }); }
