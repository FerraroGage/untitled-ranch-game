/** The outline of the land: where the fence runs, where the valley ends, and which kind of country is where. Nothing here is a square. */
import { clamp, noise2 } from '../core/rng';
type P = [number, number];
/** The old numbers for "at the fence" and "as far as anyone can walk". `reach` keeps their meaning whatever shape the land has. */
const AT_FENCE = 147, AT_EDGE = 236;
/** The fence, clockwise from the gate. Straight for a stretch at the gate, then it follows the land. */
const FENCE_PTS: P[] = [[0, 147], [22, 147], [44, 145], [68, 135], [92, 124], [112, 104], [126, 78], [127, 48], [121, 18], [135, -12], [139, -40], [124, -70], [100, -98], [70, -114], [38, -117], [8, -124], [-26, -138], [-58, -139], [-86, -118], [-108, -92], [-122, -62], [-113, -30], [-120, 0], [-138, 30], [-136, 62], [-116, 92], [-88, 116], [-60, 134], [-36, 145], [-20, 147]];
/** Where the valley walls get too steep, clockwise from the south. Two long arms reach up to the mountains, and bays cut in between them. */
const EDGE_PTS: P[] = [[0, 217], [38, 209], [74, 208], [106, 194], [136, 168], [160, 142], [184, 118], [204, 92], [222, 66], [225, 36], [208, 4], [198, -34], [184, -66], [172, -94], [194, -126], [222, -148], [234, -176], [232, -208], [212, -232], [178, -233], [148, -210], [118, -200], [86, -206], [56, -224], [22, -236], [-14, -228], [-46, -220], [-84, -218], [-118, -200], [-142, -172], [-164, -140], [-180, -104], [-206, -70], [-212, -30], [-222, 10], [-224, 50], [-214, 84], [-220, 118], [-232, 156], [-233, 196], [-212, 228], [-178, 230], [-150, 208], [-122, 202], [-92, 210], [-58, 200], [-28, 210]];
/** A closed, smooth line through the points, a step of about `step` meters at a time. */
function around(pts: P[], step: number): P[] { const out: P[] = [], n = pts.length; for (let i = 0; i < n; i++) { const a = pts[(i + n - 1) % n], b = pts[i], c = pts[(i + 1) % n], d = pts[(i + 2) % n], m = Math.max(1, Math.round(Math.hypot(c[0] - b[0], c[1] - b[1]) / step)); for (let k = 0; k < m; k++) { const t = k / m, f = (e: 0 | 1) => 0.5 * (2 * b[e] + (c[e] - a[e]) * t + (2 * a[e] - 5 * b[e] + 4 * c[e] - d[e]) * t * t + (3 * b[e] - a[e] - 3 * c[e] + d[e]) * t * t * t); out.push([f(0), f(1)]); } } return out; }
export const FENCE_LINE = around(FENCE_PTS, 3), EDGE_LINE = around(EDGE_PTS, 4);
const TURNS = 2048;
/** How far out a line lies in every direction. Both lines can be seen whole from the middle of the ranch, so one distance is enough. */
function radii(line: P[]) { const R = new Float32Array(TURNS + 1); for (let i = 0; i < TURNS; i++) { const a = i / TURNS * Math.PI * 2, dx = Math.cos(a), dz = Math.sin(a); let best = 0; for (let k = 0; k < line.length; k++) { const p = line[k], q = line[(k + 1) % line.length], ex = q[0] - p[0], ez = q[1] - p[1], den = dx * ez - dz * ex; if (Math.abs(den) < 1e-9) continue; const t = (p[0] * ez - p[1] * ex) / den, u = (p[0] * dz - p[1] * dx) / den; if (t > 0 && u >= -1e-6 && u <= 1 + 1e-6) best = Math.max(best, t); } R[i] = best; } R[TURNS] = R[0]; return R; }
const FR = radii(FENCE_LINE), ER = radii(EDGE_LINE);
const at = (R: Float32Array, x: number, z: number) => { let f = Math.atan2(z, x) / (Math.PI * 2); if (f < 0) f += 1; f *= TURNS; const i = Math.min(TURNS - 1, Math.floor(f)); return R[i] + (R[i + 1] - R[i]) * (f - i); };
export const fenceR = (x: number, z: number) => at(FR, x, z), edgeR = (x: number, z: number) => at(ER, x, z);
/** How far out a spot is, whatever the direction: 147 is on the fence line, 236 is where the valley ends. */
export function reach(x: number, z: number): number { const r = Math.hypot(x, z); if (r < 60) return r * 1.1; const f = at(FR, x, z); if (r <= f) return r / f * AT_FENCE; const e = at(ER, x, z); return r <= e ? AT_FENCE + (r - f) / (e - f) * (AT_EDGE - AT_FENCE) : AT_EDGE + r - e; }

/** trees: how thick the woods are. dead: how many of them are bare. young: how small they are. stones, litter: how much lies on the ground. */
export interface Region { name: string; x: number; z: number; size: number; trees: number; dead: number; young: number; stones: number; litter: number; bare: number; stumps: number }
/** The parts of the valley. Each looks different, so you can tell where you are without a map. */
export const REGIONS: Region[] = [
  { name: 'Home pasture', x: 0, z: 0, size: 1, trees: 1, dead: 0.07, young: 0, stones: 1, litter: 1, bare: 0, stumps: 0.3 },
  { name: 'Gate flats', x: 4, z: 182, size: 0.9, trees: 0.4, dead: 0.05, young: 0.2, stones: 0.7, litter: 0.6, bare: 0, stumps: 0.2 },
  { name: 'Burned hill', x: -178, z: 158, size: 1.15, trees: 0.78, dead: 0.82, young: 0, stones: 1.1, litter: 1.5, bare: 0.7, stumps: 0.8 },
  { name: 'Long meadow', x: -186, z: -6, size: 1.1, trees: 0.42, dead: 0.04, young: 0, stones: 0.6, litter: 0.6, bare: 0, stumps: 0.1 },
  { name: 'Cold timber', x: -104, z: -172, size: 1.2, trees: 1.3, dead: 0.08, young: 0, stones: 1, litter: 1.7, bare: 0, stumps: 0.2 },
  { name: 'The cut', x: 40, z: -190, size: 0.95, trees: 0.42, dead: 0.12, young: 0.5, stones: 0.8, litter: 1.4, bare: 0.25, stumps: 3 },
  { name: 'Old Baldy', x: 184, z: -178, size: 1.15, trees: 0.7, dead: 0.15, young: 0, stones: 2.2, litter: 0.8, bare: 0.2, stumps: 0.1 },
  { name: 'Dry hollow', x: 180, z: 12, size: 1.1, trees: 0.36, dead: 0.5, young: 0, stones: 2, litter: 0.9, bare: 0.6, stumps: 0.3 },
  { name: 'The thicket', x: 128, z: 152, size: 1, trees: 1.35, dead: 0.05, young: 1, stones: 0.7, litter: 1.3, bare: 0, stumps: 0.1 },
];
const near = (r: Region, x: number, z: number) => Math.hypot(x - r.x, z - r.z) / r.size;
/** Which part of the valley this is. The borders wander, so none of them is a straight line. */
export function regionAt(x: number, z: number): number { if (reach(x, z) < AT_FENCE) return 0; const wx = x + (noise2(x / 31, z / 31, 411) - 0.5) * 44, wz = z + (noise2(x / 31 + 9, z / 31, 412) - 0.5) * 44; let best = 1, d = 1e9; for (let i = 1; i < REGIONS.length; i++) { const q = near(REGIONS[i], wx, wz); if (q < d) { d = q; best = i; } } return best; }
type Num = 'trees' | 'dead' | 'young' | 'stones' | 'litter' | 'bare' | 'stumps';
/** One trait of the country here, blended between neighbors. */
export function trait(x: number, z: number, k: Num): number { const out = clamp((reach(x, z) - 132) / 30, 0, 1); if (!out) return REGIONS[0][k]; const wx = x + (noise2(x / 31, z / 31, 411) - 0.5) * 44, wz = z + (noise2(x / 31 + 9, z / 31, 412) - 0.5) * 44; let s = 0, w = 0; for (let i = 1; i < REGIONS.length; i++) { const d = near(REGIONS[i], wx, wz) + 1, q = 1 / (d * d * d * d * d * d); s += q * REGIONS[i][k]; w += q; } return REGIONS[0][k] * (1 - out) + s / w * out; }
