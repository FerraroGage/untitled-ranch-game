/** The ranch itself. Fixed every run, so players can learn it. No rendering here. */
import { Rng, clamp, fbm, noise2, smooth } from '../core/rng';

export type Level = 0 | 1;
export interface Box { x0: number; y0: number; z0: number; x1: number; y1: number; z1: number; lvl: Level; mat: string; ref?: number; b?: number; see?: boolean }
export type Side = 'n' | 's' | 'e' | 'w';
export interface Opening { id: number; b: number; kind: 'door' | 'barn' | 'window'; x: number; z: number; y: number; w: number; h: number; axis: 'x' | 'z'; inner: boolean; out: [number, number] }
export interface Prop { m: string; x: number; y: number; z: number; ry: number; s: number; lvl: Level; b: number; solid?: [number, number, number] }
export interface Container { id: number; kind: string; name: string; x: number; y: number; z: number; lvl: Level; b: number; danger: number }
export interface Hide { id: number; name: string; x: number; y: number; z: number; ex: number; ez: number; lvl: Level; b: number; /** How many people fit. */ fits: 1 | 2 }
export interface Pile { id: number; mat: 'scrap' | 'wood' | 'metal' | 'fuel'; x: number; y: number; z: number; lvl: Level; amount: number }
export interface Hatch { id: number; name: string; ax: number; az: number; bx: number; bz: number }
export interface Generator { id: number; name: string; x: number; y: number; z: number; b: number }
export interface Lamp { x: number; y: number; z: number; b: number; gen: number; kind: 'bulb' | 'flood' }
export interface NoteSpot { x: number; y: number; z: number; lvl: Level; b: number }
export interface Tree { x: number; z: number; y: number; s: number; r: number; k: number; /** What blocks your way, for trees inside the fence. Only these can be cut. */ box?: Box }
interface OpenSpec { side: Side; at: number; w: number; kind: 'door' | 'barn' | 'window' }
interface Part { axis: 'x' | 'z'; at: number; from: number; to: number; door?: number }
export interface Building { i: number; id: string; name: string; x: number; z: number; w: number; d: number; h: number; style: 'house' | 'barn' | 'bunk' | 'shed' | 'hut'; danger: number; open: OpenSpec[]; parts: Part[]; y: number; surface: 'wood' | 'dirt' | 'concrete' }

/** HALF: how far the map reaches from the middle. EDGE: as far as anyone can walk. LAND: where the ground is still drawn. */
export const HALF = 240, EDGE = 236, LAND = 300, FENCE = 147, TUNNEL_Y = -9, TUNNEL_H = 2.6;
export const GATE = { x: 0, z: 147, w: 6 };
export const DROPBOX = { x: 4.6, z: 142.5 };
export const START = { x: 0, z: 139 };

const B = (i: number, id: string, name: string, x: number, z: number, w: number, d: number, h: number, style: Building['style'], danger: number, surface: Building['surface'], open: OpenSpec[], parts: Part[] = []): Building =>
  ({ i, id, name, x, z, w, d, h, style, danger, open, parts, y: 0, surface });
const o = (side: Side, at: number, kind: OpenSpec['kind'], w = kind === 'barn' ? 3 : kind === 'door' ? 1.1 : 1.2): OpenSpec => ({ side, at, w, kind });

export const BUILDINGS: Building[] = [
  B(0, 'house', 'Farmhouse', -30, 42, 13, 10, 2.8, 'house', 0.15, 'wood',
    [o('s', -1.5, 'door'), o('s', -4.5, 'window'), o('s', 3.5, 'window'), o('n', 4, 'door'), o('n', -3, 'window'), o('w', 2, 'window'), o('w', -2.7, 'window'), o('e', 0, 'window')],
    [{ axis: 'x', at: -0.6, from: -6.5, to: 1, door: -1.8 }, { axis: 'z', at: 1, from: -5, to: 5, door: 2.6 }]),
  B(1, 'barn', 'Barn', 46, 8, 18, 12, 4.6, 'barn', 0.35, 'dirt',
    [o('w', 0, 'barn'), o('e', 0, 'barn'), o('s', 5, 'door'), o('n', -5, 'window'), o('n', 4, 'window'), o('s', -4, 'window')],
    [{ axis: 'x', at: -2.4, from: -8, to: -3 }, { axis: 'x', at: -2.4, from: 3, to: 8 }]),
  B(2, 'bunk', 'Bunkhouse', -76, -18, 15, 7, 2.7, 'bunk', 0.35, 'wood',
    [o('e', 0, 'door'), o('s', -3, 'window'), o('s', 3, 'window'), o('n', -4, 'window'), o('n', 2, 'window'), o('w', 1, 'door')],
    [{ axis: 'z', at: 2.2, from: -3.5, to: 3.5, door: 0 }]),
  B(3, 'shed', 'Machine shed', 74, -66, 14, 10, 3.6, 'shed', 0.6, 'concrete',
    [o('s', -3, 'barn'), o('w', -2, 'door'), o('e', 1, 'window'), o('n', 3, 'window')],
    [{ axis: 'z', at: 2.8, from: -5, to: 5, door: 2.2 }]),
  B(4, 'pump', 'Pump house', 17, -74, 5, 4.4, 2.5, 'hut', 0.65, 'concrete', [o('s', 0, 'door'), o('w', 0, 'window')]),
];
export const TOWER = { x: 24, z: -80 }, WELL = { x: -44, z: -98 };

export interface Rect { x: number; z: number; w: number; d: number; name?: string }
export const TUNNELS: Rect[] = [
  { x: 46, z: 8, w: 8, d: 7, name: 'Barn cellar' }, { x: 46, z: -14, w: 3, d: 40 }, { x: 46, z: -40, w: 15, d: 13, name: 'The nest' },
  { x: 62, z: -40, w: 22, d: 3 }, { x: 74, z: -52, w: 3, d: 26 }, { x: 74, z: -66, w: 7, d: 7, name: 'Shed cellar' },
  { x: 20, z: -40, w: 42, d: 3 }, { x: -2, z: -40, w: 9, d: 9, name: 'Store room' }, { x: -24, z: -40, w: 40, d: 3 },
  { x: -44, z: -68, w: 3, d: 60 }, { x: -44, z: -98, w: 6, d: 6, name: 'Well bottom' }, { x: -2, z: -56, w: 2.6, d: 26 }, { x: -2, z: -70, w: 8, d: 6, name: 'Pay office' },
];
export const inTunnel = (x: number, z: number, m = 0) => TUNNELS.some((r) => Math.abs(x - r.x) < r.w / 2 - m && Math.abs(z - r.z) < r.d / 2 - m);

/** The tunnels as actually dug: one-meter cells, shared by collision, paths and the visible rock. */
export const dug = (x: number, z: number) => inTunnel(Math.floor(x) + 0.5, Math.floor(z) + 0.5);

/** The dirt road: a list of points from the gate up through the yard. */
const LINES: [number, number][][] = [[[0, 300], [2, 200], [0, 160], [0, 120], [-3, 95], [-8, 72], [-6, 52], [4, 30], [16, 14], [32, 8]],
  [[4, 30], [-14, 8], [-44, -10], [-66, -18]], [[16, 14], [24, -20], [40, -48], [64, -58]], [[24, -20], [20, -48], [18, -68]], [[-66, -22], [-62, -60], [-46, -92]],
  // Out through the broken fence: north to the meadow and up the mountain, west to the wide clearing, east to the hollow.
  [[-46, -92], [-57, -120], [-58, -147], [-60, -186]], [[-60, -186], [-10, -204], [44, -196], [96, -204], [140, -196], [184, -190]], [[-62, -15], [-68, -8], [-88, -8], [-110, 8], [-128, 28], [-147, 30], [-188, 22]], [[-188, 22], [-198, 76], [-192, 128], [-190, 176]], [[64, -58], [104, -56], [128, -42], [147, -40], [178, -8], [188, 38]],
  // Side trails that join everything into loops, so there is always another way round.
  [[-64, -40], [-96, -52], [-124, -78], [-147, -88], [-178, -112], [-160, -160], [-112, -178], [-60, -186]], [[-178, -112], [-206, -60], [-188, 22]], [[64, -58], [70, -100], [86, -147], [72, -176], [44, -196]], [[178, -8], [206, -44], [196, -88], [158, -120], [118, -140], [104, -172], [96, -204]],
  [[-6, 52], [22, 90], [64, 92], [98, 62], [124, 84], [147, 96], [182, 104], [188, 38]], [[182, 104], [170, 152], [128, 180], [92, 196], [46, 180], [1, 194]], [[1, 194], [-46, 176], [-96, 200], [-122, 176], [-140, 146], [-162, 118], [-194, 106]], [[-14, 8], [-54, 12], [-96, 66], [-120, 44], [-128, 28]],
  // The old logging road, and the other way out.
  [[-10, -204], [8, -214], [20, -228], [20, -300]]];
/** Nobody walks in straight lines. Bends every way smoothly through its points, wandering more out in the wild. */
function wind(l: [number, number][], n: number): [number, number][] {
  const out: [number, number][] = [], at = (i: number) => l[Math.min(l.length - 1, Math.max(0, i))]; for (let i = 0; i + 1 < l.length; i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)], len = Math.hypot(c[0] - b[0], c[1] - b[1]), m = Math.max(2, Math.round(len / 5)), px = -(c[1] - b[1]) / len, pz = (c[0] - b[0]) / len;
    for (let k = 0; k < m; k++) { const t = k / m, f = (e: 0 | 1) => 0.5 * (2 * b[e] + (c[e] - a[e]) * t + (2 * a[e] - 5 * b[e] + 4 * c[e] - d[e]) * t * t + (3 * b[e] - a[e] - 3 * c[e] + d[e]) * t * t * t), x = f(0), z = f(1), wild = smooth(100, 165, Math.max(Math.abs(x), Math.abs(z))), w = (noise2(x / 19 + n * 7, z / 19, 230) - 0.5) * 2 * Math.sin(Math.PI * t) * (n === 0 || len < 12 ? 0.8 : 1.6 + 7 * wild); out.push([x + px * w, z + pz * w]); }
  } out.push(l[l.length - 1]); return out;
}
const ALL = LINES.map(wind); export const ROAD = ALL[0], TRACKS = ALL.slice(1);
/** Both ways out. The one over the mountain pass is far, but the buyer waiting there pays more. */
export const EXITS = [{ x: GATE.x, z: GATE.z, pays: 1 }, { x: 20, z: -228, pays: 1.15 }];
/** Where the fence has come down. Something went through it. */
export const GAPS: { side: Side; at: number; w: number }[] = [{ side: 'n', at: -58, w: 7 }, { side: 'n', at: 86, w: 4 }, { side: 'w', at: 30, w: 7 }, { side: 'w', at: -88, w: 4.5 }, { side: 'e', at: -40, w: 7 }, { side: 'e', at: 96, w: 4 }];
/** Mountains that can be climbed, gently from one side (gx, gz) and hardly at all from the others. */
export const PEAKS = [{ x: 186, z: -190, h: 42, r: 52, long: 100, gx: -1, gz: -0.05, name: 'Old Baldy' }, { x: -190, z: 182, h: 27, r: 44, long: 86, gx: 0.05, gz: -1, name: 'The Lookout' }];
/** Open ground in the woods, where things grow and animals come to feed. */
export const CLEARINGS = [{ x: -60, z: -192, r: 25 }, { x: -190, z: 22, r: 27 }, { x: 190, z: 44, r: 24 }, { x: 92, z: 196, r: 21 }, { x: -96, z: -52, r: 13 }];
/** The vegetable garden behind the farmhouse, and an old field in the west clearing. */
export const GARDEN = { x: -47.5, z: 41, w: 6.4, d: 8 }, FIELD = { x: -196, z: 34, w: 6.4, d: 5.4 };
function segDist(x: number, z: number, line: [number, number][]) {
  let best = 1e9;
  for (let i = 0; i + 1 < line.length; i++) {
    const [ax, az] = line[i], [bx, bz] = line[i + 1], dx = bx - ax, dz = bz - az;
    const t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1);
    best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t));
  }
  return best;
}
const WAYS = ALL.flatMap((l, i) => Array.from({ length: Math.ceil((l.length - 1) / 6) }, (_, k) => ({ l: l.slice(k * 6, k * 6 + 7), i }))).map(({ l, i }) => ({ l, off: i ? 0.8 : 0, x0: Math.min(...l.map((p) => p[0])) - 14, x1: Math.max(...l.map((p) => p[0])) + 14, z0: Math.min(...l.map((p) => p[1])) - 14, z1: Math.max(...l.map((p) => p[1])) + 14 }));
/** How far the nearest road or track is. Past 14 m it only says "far". */
export const roadDist = (x: number, z: number) => { let d = 99; for (const w of WAYS) if (x > w.x0 && x < w.x1 && z > w.z0 && z < w.z1) d = Math.min(d, segDist(x, z, w.l) + w.off); return d; };

const rawHeight = (x: number, z: number) => {
  const far = Math.max(Math.abs(x), Math.abs(z));
  const base = (fbm(x / 70 + 9, z / 70 + 4, 11, 4) - 0.5) * 9 + (noise2(x / 9, z / 9, 5) - 0.5) * 0.35, out = smooth(144, 184, far); if (!out) return base;
  // Beyond the fence the ground rolls, climbs into two mountains, and rises all around like the rim of a bowl.
  let y = base + out * (3 + (fbm(x / 46 + 30, z / 46 + 8, 71, 3) - 0.45) * 24) + smooth(220, 296, far) * 48; const mid = Math.abs(x) < 34 && z > 0 ? 1 - smooth(16, 34, Math.abs(x)) : 0; if (mid) y += (base - y) * mid * 0.9; const pass = z < -150 ? (1 - smooth(9, 32, Math.abs(x - 20))) * smooth(196, 226, -z) : 0; if (pass) y += (base + 3.5 - y) * pass * 0.94;
  for (const p of PEAKS) { const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz); if (d > p.long) continue; const soft = d < 1 ? 1 : smooth(0.25, 0.97, (dx * p.gx + dz * p.gz) / d), R = p.r + (p.long - p.r) * soft, u = 1 - d / R; if (u <= 0) continue; const k = u * u * (3 - 2 * u); y += out * (p.h * k + (fbm(x / 11, z / 11, 88, 3) - 0.5) * 11 * Math.min(1, u * 3) * (1 - soft) * smooth(6, 14, d)); }
  return y;
};
const OPEN = CLEARINGS.map((c) => ({ ...c, y: rawHeight(c.x, c.z) }));
const PADS = [...BUILDINGS.map((b) => ({ x: b.x, z: b.z, w: b.w / 2 + 2, d: b.d / 2 + 2, y: rawHeight(b.x, b.z) * 0.6 })),
  { x: WELL.x, z: WELL.z, w: 3, d: 3, y: rawHeight(WELL.x, WELL.z) }, { x: TOWER.x, z: TOWER.z, w: 4, d: 4, y: rawHeight(TOWER.x, TOWER.z) }, { x: GATE.x, z: GATE.z - 4, w: 8, d: 8, y: rawHeight(0, 143) }];
for (const c of [{ x: 186, z: -190 }, { x: -190, z: 182 }, { x: 206, z: 52 }]) PADS.push({ x: c.x, z: c.z, w: 3.4, d: 3, y: rawHeight(c.x, c.z) });
for (const g of [GARDEN, FIELD]) PADS.push({ x: g.x, z: g.z, w: g.w / 2 + 0.6, d: g.d / 2 + 0.6, y: rawHeight(g.x, g.z) });
/** The stock pond in the south pasture. */
export const POND = { x: 37, z: 71, r: 12, y: 0, deep: 0.85 };
/** Meters outside the shoreline. Negative is in the water. */
export function pondEdge(x: number, z: number) { const dx = (x - POND.x) / 1.18, dz = z - POND.z, d = Math.hypot(dx, dz); if (d > 40) return d - POND.r; const a = Math.atan2(dz, dx); return d - POND.r * (1 + 0.13 * Math.sin(a * 2 + 0.6) + 0.07 * Math.sin(a * 3 + 1.9) + 0.035 * Math.sin(a * 5 + 0.4)); }
function dryY(x: number, z: number): number {
  let y = rawHeight(x, z);
  for (const c of OPEN) { const d = Math.hypot(x - c.x, z - c.z); if (d < c.r + 16) y = c.y + (y - c.y) * (0.22 + 0.78 * smooth(c.r * 0.7, c.r + 16, d)); }
  for (const p of PADS) {
    const d = Math.hypot(Math.max(0, Math.abs(x - p.x) - p.w), Math.max(0, Math.abs(z - p.z) - p.d));
    if (d < 9) y = p.y + (y - p.y) * smooth(0, 9, d);
  }
  const r = roadDist(x, z);
  return y - 0.12 * (1 - smooth(1.2, 3, r));
}
{ let lo = 1e9; for (let i = 0; i < 48; i++) for (let k = 0; k < 6; k++) { const a = i / 48 * 6.2832, R = POND.r * 0.95 + k * 2; lo = Math.min(lo, dryY(POND.x + Math.cos(a) * R * 1.18, POND.z + Math.sin(a) * R)); } POND.y = lo - 0.12; }
export function groundY(x: number, z: number): number {
  const e = Math.abs(x - POND.x) < 30 && Math.abs(z - POND.z) < 30 ? pondEdge(x, z) : 99; if (e < 0) return POND.y - POND.deep * smooth(0, 6.5, -e) - Math.min(0.12, -e * 0.09); const y = dryY(x, z); return e < 6 ? POND.y + e * 0.05 + (y - POND.y - e * 0.05) * smooth(0, 6, e) : y;
}
/** How deep the water is over the ground here. */
export const waterDepth = (x: number, z: number) => Math.abs(x - POND.x) < 30 && Math.abs(z - POND.z) < 30 ? Math.max(0, POND.y - groundY(x, z)) : 0;
/** Which way is uphill, and how steep. Only the wild land outside the fence has anything too steep to climb. */
export const STEEP = 0.98;
export function slope(x: number, z: number, e = 0.7): [number, number] { return [(groundY(x + e, z) - groundY(x - e, z)) / (2 * e), (groundY(x, z + e) - groundY(x, z - e)) / (2 * e)]; }
for (const b of BUILDINGS) b.y = groundY(b.x, b.z) + 0.16;
export const buildingAt = (x: number, z: number, m = 0) => BUILDINGS.find((b) => Math.abs(x - b.x) < b.w / 2 + m && Math.abs(z - b.z) < b.d / 2 + m);

export const boxes: Box[] = [], openings: Opening[] = [], props: Prop[] = [], containers: Container[] = [], hides: Hide[] = [], piles: Pile[] = [], generators: Generator[] = [], lamps: Lamp[] = [], noteSpots: NoteSpot[] = [], trees: Tree[] = [];
export const hatches: Hatch[] = [
  { id: 0, name: 'Barn hatch', ax: 50, az: 11.6, bx: 48, bz: 10 },
  { id: 1, name: 'Shed hatch', ax: 79, az: -69, bx: 76, bz: -68 },
  { id: 2, name: 'Old well', ax: -44, az: -96.2, bx: -44, bz: -99.5 },
];

const T = 0.2; // wall thickness
function wallRun(b: Building, axis: 'x' | 'z', cx: number, cz: number, from: number, to: number, ops: { at: number; w: number; kind: Opening['kind'] }[], inner: boolean, out: [number, number]) {
  const y0 = b.y - 0.5, top = b.y + b.h, mat = inner ? 'inner' : b.style;
  const put = (a: number, c: number, lo: number, hi: number) => {
    if (c - a < 0.02) return;
    boxes.push(axis === 'x' ? { x0: cx + a, x1: cx + c, z0: cz - T / 2, z1: cz + T / 2, y0: lo, y1: hi, lvl: 0, mat, b: b.i } : { x0: cx - T / 2, x1: cx + T / 2, z0: cz + a, z1: cz + c, y0: lo, y1: hi, lvl: 0, mat, b: b.i });
  };
  let cur = from;
  for (const p of [...ops].sort((m, n) => m.at - n.at)) {
    const h = p.kind === 'barn' ? 3 : p.kind === 'door' ? 2.08 : 1.15, sill = p.kind === 'window' ? 0.95 : 0;
    put(cur, p.at - p.w / 2, y0, top); put(p.at - p.w / 2, p.at + p.w / 2, b.y + sill + h, top);
    put(p.at - p.w / 2, p.at + p.w / 2, y0, b.y + sill - (sill ? 0 : 0.02));
    openings.push({ id: openings.length, b: b.i, kind: p.kind, x: axis === 'x' ? cx + p.at : cx, z: axis === 'x' ? cz : cz + p.at, y: b.y + sill, w: p.w, h, axis, inner, out });
    cur = p.at + p.w / 2;
  }
  put(cur, to, y0, top);
}
for (const b of BUILDINGS) {
  const hw = b.w / 2, hd = b.d / 2, by = (s: Side) => b.open.filter((q) => q.side === s);
  wallRun(b, 'x', b.x, b.z - hd, -hw, hw, by('n'), false, [0, -1]); wallRun(b, 'x', b.x, b.z + hd, -hw, hw, by('s'), false, [0, 1]);
  wallRun(b, 'z', b.x - hw, b.z, -hd, hd, by('w'), false, [-1, 0]); wallRun(b, 'z', b.x + hw, b.z, -hd, hd, by('e'), false, [1, 0]);
  for (const p of b.parts) {
    const ops = p.door === undefined ? [] : [{ at: p.door, w: 1.05, kind: 'door' as const }];
    if (p.axis === 'x') wallRun(b, 'x', b.x, b.z + p.at, p.from, p.to, ops, true, [0, 1]); else wallRun(b, 'z', b.x + p.at, b.z, p.from, p.to, ops, true, [1, 0]);
  }
  boxes.push({ x0: b.x - hw, x1: b.x + hw, z0: b.z - hd, z1: b.z + hd, y0: b.y - 1, y1: b.y, lvl: 0, mat: 'floor', b: b.i });
  boxes.push({ x0: b.x - hw - 0.4, x1: b.x + hw + 0.4, z0: b.z - hd - 0.4, z1: b.z + hd + 0.4, y0: b.y + b.h, y1: b.y + b.h + 0.2, lvl: 0, mat: 'ceiling', b: b.i });
}

/** Footprint in meters (width, depth, height) of each scanned model, used for collision. */
export const MODEL_SIZE: Record<string, [number, number, number]> = {
  Barrel_01: [0.56, 0.56, 0.88], Barrel_02: [0.49, 0.48, 0.88], barrel_03: [0.63, 0.64, 0.93], barrel_stove: [0.6, 0.6, 0.86], wooden_crate_01: [0.83, 0.41, 0.35], wooden_crate_02: [1.17, 0.53, 0.46], cardboard_box_01: [0.39, 0.52, 0.34],
  wooden_table_02: [1.13, 0.71, 0.8], round_wooden_table_01: [1.4, 1.4, 1.01], WoodenTable_01: [1.8, 0.66, 0.55], sofa_02: [1.81, 0.82, 0.71], ArmChair_01: [0.85, 0.77, 1.07], Rockingchair_01: [0.71, 0.83, 0.99], vintage_cabinet_01: [2.02, 0.67, 2.24], drawer_cabinet: [1.14, 0.49, 1.88],
  painted_wooden_stool: [0.38, 0.41, 0.58], steel_frame_shelves_01: [1.1, 0.5, 2.14], Shelf_01: [1, 0.26, 2.08], GothicBed_01: [1.49, 2.04, 1.53], portable_generator: [0.82, 0.56, 0.58], power_box_01: [0.38, 0.42, 0.5], old_drill_press: [0.53, 0.61, 1.05], metal_tool_chest: [0.69, 0.41, 0.65],
  covered_car: [1.79, 4.38, 1.41], electric_stove: [0.5, 0.65, 0.86], small_lpg_tank: [0.41, 0.41, 0.64], wooden_bucket_01: [0.37, 0.34, 0.55], Television_01: [0.6, 0.47, 0.46], bench_vice_01: [0.2, 0.4, 0.27],
};
const NAMES: Record<string, string> = { vintage_cabinet_01: 'Cabinet', drawer_cabinet: 'Drawers', steel_frame_shelves_01: 'Shelves', Shelf_01: 'Shelf', metal_tool_chest: 'Tool chest', wooden_crate_01: 'Crate', wooden_crate_02: 'Crate', cardboard_box_01: 'Box', Barrel_01: 'Barrel', Barrel_02: 'Barrel', barrel_03: 'Barrel', electric_stove: 'Stove', covered_car: 'Covered car' };
let ctxB = -1, ctxX = 0, ctxZ = 0, ctxY: number | null = null, ctxL: Level = 0, ctxD = 0;
const at = (b: number) => { const q = BUILDINGS[b]; ctxB = b; ctxX = q.x; ctxZ = q.z; ctxY = q.y; ctxL = 0; ctxD = q.danger; };
const below = (danger: number) => { ctxB = -2; ctxX = 0; ctxZ = 0; ctxY = TUNNEL_Y; ctxL = 1; ctxD = danger; };
const outside = (danger: number) => { ctxB = -1; ctxX = 0; ctxZ = 0; ctxY = null; ctxL = 0; ctxD = danger; };
function put(m: string, x: number, z: number, turn = 0, opt: { loot?: boolean; dy?: number; solid?: boolean; s?: number } = {}): Prop {
  const s = opt.s ?? 1, size = MODEL_SIZE[m], X = ctxX + x, Z = ctxZ + z, y = (ctxY ?? groundY(X, Z)) + (opt.dy ?? 0);
  const p: Prop = { m, x: X, y, z: Z, ry: turn * Math.PI / 2, s, lvl: ctxL, b: ctxB };
  props.push(p);
  if (size && opt.solid !== false && !opt.dy) {
    const flip = Math.round(turn) % 2 !== 0, w = (flip ? size[1] : size[0]) * s / 2, d = (flip ? size[0] : size[1]) * s / 2;
    p.solid = [w * 2, d * 2, size[2] * s];
    boxes.push({ x0: X - w, x1: X + w, z0: Z - d, z1: Z + d, y0: y, y1: y + size[2] * s, lvl: ctxL, mat: 'prop', b: ctxB, see: size[2] < 1.2 });
  }
  if (opt.loot) containers.push({ id: containers.length, kind: m, name: NAMES[m] ?? 'Box', x: X, y: y + Math.min(1.2, (size?.[2] ?? 0.5) * 0.7), z: Z, lvl: ctxL, b: ctxB, danger: ctxD });
  return p;
}
const hide = (name: string, x: number, z: number, ex: number, ez: number) => hides.push({ id: hides.length, name, x: ctxX + x, z: ctxZ + z, y: ctxY ?? 0, ex: ctxX + ex, ez: ctxZ + ez, lvl: ctxL, b: ctxB, fits: /bed|hay|shelves/i.test(name) ? 2 : 1 });
const pile = (mat: Pile['mat'], x: number, z: number, amount: number) => piles.push({ id: piles.length, mat, x: ctxX + x, z: ctxZ + z, y: ctxY ?? groundY(ctxX + x, ctxZ + z), lvl: ctxL, amount });
const gen = (name: string, x: number, z: number) => { put('portable_generator', x, z); generators.push({ id: generators.length, name, x: ctxX + x, y: ctxY ?? groundY(ctxX + x, ctxZ + z), z: ctxZ + z, b: ctxB }); };
const lamp = (x: number, z: number, h: number, g: number, kind: Lamp['kind'] = 'bulb') => lamps.push({ x: ctxX + x, z: ctxZ + z, y: (ctxY ?? groundY(ctxX + x, ctxZ + z)) + h, b: ctxB, gen: g, kind });
const note = (x: number, z: number, h: number) => noteSpots.push({ x: ctxX + x, z: ctxZ + z, y: (ctxY ?? groundY(ctxX + x, ctxZ + z)) + h, lvl: ctxL, b: ctxB });

// Farmhouse. South-west room: parlor. North-west: bedroom. East: kitchen.
at(0);
put('sofa_02', -4.6, 4.3, 2); put('ArmChair_01', -5.8, 1.4, 1); put('WoodenTable_01', -4.4, 2.3); put('Television_01', -4.4, 2.3, 0, { dy: 0.55 }); put('Shelf_01', -4.9, -0.32, 0, { loot: true }); put('Rockingchair_01', 0.1, 3.9, 2);
put('GothicBed_01', -5.4, -3.8, 0); put('drawer_cabinet', -2.6, -4.55, 0, { loot: true }); put('vintage_cabinet_01', -0.35, -4.4, 0, { loot: true }); put('cardboard_box_01', -6, -1.2, 0, { loot: true });
put('round_wooden_table_01', 3.9, 0.7); put('painted_wooden_stool', 3.1, 1.9); put('painted_wooden_stool', 5, -0.4); put('electric_stove', 6.1, 3.2, 3, { loot: true }); put('steel_frame_shelves_01', 6.1, -2.7, 1, { loot: true }); put('wooden_crate_01', 1.7, -4.4, 0, { loot: true }); put('barrel_stove', 1.75, 4.2); put('vintage_oil_lamp', 3.9, 0.7, 0, { dy: 1.01, solid: false });
hide('Under the bed', -5.4, -3.8, -4.2, -2.6); hide('Inside the cabinet', -0.35, -4.4, -0.35, -3.5);
lamp(-3, 2, 2.6, 0); lamp(3.8, 0.6, 2.6, 0); lamp(-3, -2.8, 2.6, 0); note(3.7, 1, 1.03); note(-4.7, 2.4, 0.57);
for (const px of [-3.3, 0.3]) boxes.push({ x0: ctxX + px - 0.07, x1: ctxX + px + 0.07, z0: ctxZ + 6.9 - 0.07, z1: ctxZ + 6.9 + 0.07, y0: BUILDINGS[0].y - 0.5, y1: BUILDINGS[0].y + 2.4, lvl: 0, mat: 'post', see: true });
gen('House generator', 8.2, -3.4); pile('scrap', 8.4, 1.6, 22); pile('wood', -8.2, 2, 26); pile('fuel', 8.3, -1.9, 2);
// Barn.
at(1);
put('covered_car', 0.4, 3.6, 1, { loot: true }); put('wooden_crate_02', -7.8, 4.9, 0, { loot: true }); put('Barrel_01', -6.4, 5.3); put('Barrel_02', -5.8, 4.9, 0, { loot: true }); put('barrel_03', 7.9, -4.9); put('metal_tool_chest', 8.2, -3.4, 1, { loot: true }); put('steel_frame_shelves_01', 5.4, -5.5, 0, { loot: true });
put('wooden_crate_01', -4.4, -5.3, 0, { loot: true }); put('wooden_crate_02', -7.6, -5.2, 0, { loot: true }); put('wooden_bucket_01', -3.6, -4.9); put('small_lpg_tank', 7.9, 5.3); put('wooden_axe', -3.4, 5.72, 0, { dy: 0.05, solid: false });
hide('In the hay', -6, -4, -4.4, -3.6); lamp(0, 0, 4.1, 1); lamp(-6, 0, 4.1, 1); lamp(9.7, 0, 3.8, 1, 'flood'); note(5.4, -5.3, 1.0);
gen('Barn generator', 7.4, -7.2); pile('wood', -6, 7.6, 34); pile('metal', 10.6, 4, 12); pile('fuel', 8.6, -7.2, 2); pile('scrap', -10.6, -4, 24);
// Bunkhouse.
at(2);
put('GothicBed_01', -6.5, -2.2); put('GothicBed_01', -3.8, -2.2); put('GothicBed_01', -1, -2.2); put('drawer_cabinet', -4.6, 3.1, 2, { loot: true }); put('cardboard_box_01', -1.2, 3, 0, { loot: true }); put('barrel_stove', 0.9, 2.6); put('wooden_table_02', 4.6, -0.2); put('painted_wooden_stool', 4.4, 0.8); put('Shelf_01', 6.3, -3.2, 0, { loot: true }); put('wooden_crate_01', 3.4, 3.1, 0, { loot: true }); put('vintage_cabinet_01', 5.8, 3, 2, { loot: true });
hide('Under a bunk', -3.8, -2.2, -2.4, -0.4); hide('Inside the cabinet', 5.8, 3, 5.8, 2); lamp(-3, 0, 2.5, 2); lamp(4.6, 0, 2.5, 2); note(4.6, -0.1, 0.82); note(-4.6, 3, 1.9);
gen('Bunkhouse generator', -1, 5.4); pile('scrap', 6, -5.4, 20); pile('wood', 8.6, -3, 22); pile('fuel', 0.4, 5.4, 1);
// Machine shed.
at(3);
put('old_drill_press', -6.2, -4.2); put('metal_tool_chest', -4.8, -4.6, 0, { loot: true }); put('steel_frame_shelves_01', -2.8, -4.6, 0, { loot: true }); put('WoodenTable_01', 0.4, -4.5); put('bench_vice_01', 0.9, -4.4, 0, { dy: 0.55 }); put('Barrel_01', -6.4, 4.2); put('barrel_03', -5.6, 4.4, 0, { loot: true }); put('wooden_crate_02', 5.4, -4.5, 0, { loot: true }); put('drawer_cabinet', 6.5, 1.8, 3, { loot: true }); put('small_lpg_tank', 1.9, 4.4); put('Drill_01', 0.1, -4.4, 0, { dy: 0.55, solid: false });
hide('Behind the shelves', 6.2, -2.6, 5, -1.6); lamp(-2, 0, 3.2, 3); lamp(4.8, 0, 3.2, 3); lamp(-3, 5.4, 3.2, 3, 'flood'); note(0.2, -4.3, 0.57);
gen('Shed generator', 8.6, 3); pile('metal', -9, 2, 20); pile('metal', -8.8, -1, 14); pile('scrap', 3, 7, 26); pile('fuel', 8.6, 1.6, 3);
// Pump house, water tower, well.
at(4);
put('steel_frame_shelves_01', 1.6, -1.8, 0, { loot: true }); put('power_box_01', -2, -1.8); put('metal_tool_chest', -1.9, 1.7, 0, { loot: true }); lamp(0, 0, 2.3, 3); note(1.6, -1.7, 1.0);
outside(0.6);
for (const [dx, dz] of [[-2, -2], [2, -2], [-2, 2], [2, 2]]) { const x = TOWER.x + dx, z = TOWER.z + dz; boxes.push({ x0: x - 0.14, x1: x + 0.14, z0: z - 0.14, z1: z + 0.14, y0: groundY(x, z) - 1, y1: groundY(x, z) + 9, lvl: 0, mat: 'tower' }); }
put('wooden_crate_01', TOWER.x + 0.6, TOWER.z - 0.4, 0, { loot: true }); pile('metal', TOWER.x + 4, TOWER.z + 1, 12); pile('wood', -52, -90, 24);
{ const y = groundY(WELL.x, WELL.z); boxes.push({ x0: WELL.x - 1, x1: WELL.x + 1, z0: WELL.z - 1, z1: WELL.z + 1, y0: y - 1, y1: y + 0.85, lvl: 0, mat: 'well', see: true }); }
put('wooden_bucket_01', WELL.x + 1.5, WELL.z + 0.6); note(WELL.x + 1.02, WELL.z - 0.4, 0.88);
outside(0.05);
boxes.push({ x0: DROPBOX.x - 0.45, x1: DROPBOX.x + 0.45, z0: DROPBOX.z - 0.35, z1: DROPBOX.z + 0.35, y0: groundY(DROPBOX.x, DROPBOX.z), y1: groundY(DROPBOX.x, DROPBOX.z) + 1.15, lvl: 0, mat: 'dropbox', see: true });
note(-3.9, 143, 1.25); pile('wood', -9, 120, 14); pile('scrap', 10, 112, 14);
/** Unfinished camps left by people who came before. */
export const CAMPS = [{ x: -96, z: 66 }, { x: 98, z: 62 }, { x: 104, z: -14 }, { x: 186, z: -190 }, { x: -190, z: 182 }, { x: 206, z: 52 }];
for (const [i, c] of CAMPS.entries()) { outside(i > 2 ? 0.75 : 0.3); put('wooden_crate_01', c.x + 1.5, c.z + 0.6, 0, { loot: true }); put('barrel_03', c.x - 1.8, c.z - 0.6); note(c.x + 1.5, c.z + 0.6, 0.37); pile('scrap', c.x - 2.4, c.z + 1.8, 16); pile('wood', c.x + 2.6, c.z - 1.6, 14); const y = groundY(c.x, c.z) + 0.1; boxes.push({ x0: c.x - 1, x1: c.x + 1, z0: c.z - 2.28, z1: c.z - 2.12, y0: y - 0.4, y1: y + 2.4, lvl: 0, mat: 'ruin' }, { x0: c.x - 3.08, x1: c.x - 2.92, z0: c.z - 2.2, z1: c.z - 0.2, y0: y - 0.4, y1: y + 1.5, lvl: 0, mat: 'ruin' }); }
// Tunnels.
below(0.85);
for (const [m, x, z] of [['wooden_crate_02', 43.2, 5.5], ['Barrel_02', 49, 5.4], ['wooden_crate_01', 40, -35], ['metal_tool_chest', 52.4, -45.4], ['wooden_crate_02', 40.4, -45.4], ['metal_tool_chest', 71.6, -68.8], ['wooden_crate_01', 1.4, -43.6], ['steel_frame_shelves_01', -3.4, -44.1], ['Barrel_01', -5.6, -36.4]] as const) put(m, x, z, 0, { loot: true });
ctxD = 1;
put('wooden_table_02', -2, -71.6); put('drawer_cabinet', -4.8, -72.6, 0, { loot: true }); put('metal_tool_chest', 1, -72.6, 0, { loot: true }); put('steel_frame_shelves_01', 1.6, -68.6, 1, { loot: true }); put('wooden_crate_01', -45.8, -100, 1, { loot: true });
note(-2.2, -71.5, 0.82); note(43.4, 5.6, 0.48); note(51.9, -45.3, 0.67); note(-3.4, -43.9, 1.0); pile('metal', 74.8, -63.6, 16);
hide('Behind the shelves', -4.9, -43.4, -3.8, -42);

// Fence around the ranch, with the gate gap to the south.
const F = FENCE;
/** Every standing stretch of fence, as lines on the ground. */
export const FENCES: [number, number, number, number][] = [[-F, F, -GATE.w / 2 - 0.3, F], [GATE.w / 2 + 0.3, F, F, F]];
for (const s of ['n', 'w', 'e'] as const) { let from = -F; for (const g of [...GAPS.filter((q) => q.side === s).sort((a, b) => a.at - b.at), { at: F, w: 0 }]) { const to = g.at - g.w / 2; FENCES.push(s === 'n' ? [from, -F, to, -F] : s === 'w' ? [-F, from, -F, to] : [F, from, F, to]); from = g.at + g.w / 2; } }
for (const [x0, z0, x1, z1] of FENCES)
  boxes.push({ x0: Math.min(x0, x1) - 0.1, x1: Math.max(x0, x1) + 0.1, z0: Math.min(z0, z1) - 0.1, z1: Math.max(z0, z1) + 0.1, y0: -30, y1: 40, lvl: 0, mat: 'fence', see: true });
// The end of the world, for anyone who gets that far.
for (const [x0, z0, x1, z1] of [[-HALF, -HALF, HALF, -EDGE], [-HALF, EDGE, HALF, HALF], [-HALF, -HALF, -EDGE, HALF], [EDGE, -HALF, HALF, HALF]] as const) boxes.push({ x0, x1, z0, z1, y0: -30, y1: 160, lvl: 0, mat: 'edge', see: true });
const inBed = (x: number, z: number, m: number) => [GARDEN, FIELD].some((g) => Math.abs(x - g.x) < g.w / 2 + m && Math.abs(z - g.z) < g.d / 2 + m);
/** How thick the woods are here outside the fence, 0 to 1. Deepest in the north and west. */
export function woods(x: number, z: number) { let w = 0.5 + 0.5 * smooth(0.36, 0.6, fbm(x / 52 + 3, z / 52 + 60, 140, 3)) + 0.3 * smooth(60, -120, x + z * 0.6); for (const c of CLEARINGS) w *= smooth(c.r * 0.82, c.r + 7, Math.hypot(x - c.x, z - c.z)); for (const p of PEAKS) { const h = 1 - Math.hypot(x - p.x, z - p.z) / 46; if (h > 0) w *= 1 - smooth(0, 0.5, h) * 0.86; } return clamp(w, 0, 1); }

/** How wide and how tall a tree stands. Every one is different: some shot up thin toward the light, some stayed short and full. Only for looks: the trunk you bump into is the same. */
export function treeSize(t: Tree): [number, number] { const a = (t.r * 7.919) % 1, b = (t.r * 23.37) % 1, c = a * a * (3 - 2 * a); return [t.s * (0.8 + b * 0.42) * (1.1 - c * 0.2), Math.min(2.1, t.s * (0.66 + c * 0.86))]; }
// Trees: thick at the edges, scattered inside, never on roads or by buildings.
{
  const r = new Rng(77123), cell = new Map<string, Tree[]>();
  const add = (x: number, z: number, gap: number, s: number, k: number) => {
    const cx = Math.floor(x / 5), cz = Math.floor(z / 5); for (let a = -1; a <= 1; a++) for (let c = -1; c <= 1; c++) for (const t of cell.get(`${cx + a},${cz + c}`) ?? []) if (Math.hypot(t.x - x, t.z - z) < gap) return;
    const t: Tree = { x, z, y: groundY(x, z) - 0.15, s, r: r.range(0, 6.283), k }; trees.push(t); const key = `${cx},${cz}`; if (!cell.has(key)) cell.set(key, []); cell.get(key)!.push(t);
    if (Math.abs(x) < EDGE && Math.abs(z) < EDGE) boxes.push(t.box = { x0: x - 0.22 * s, x1: x + 0.22 * s, z0: z - 0.22 * s, z1: z + 0.22 * s, y0: t.y - 1, y1: t.y + 12, lvl: 0, mat: 'tree', see: true });
  };
  for (let i = 0; i < 4200; i++) {
    const x = r.range(-F, F), z = r.range(-F, F), far = Math.max(Math.abs(x), Math.abs(z));
    const grove = fbm(x / 38, z / 38, 40, 3);
    const p = (smooth(92, 146, far) * 0.55 + (grove > 0.56 ? 0.6 : 0.012)) * (Math.hypot(x + 96, z + 52) < 13 ? 0 : 1);
    if (!r.chance(p) || roadDist(x, z) < 5 || Math.hypot(x - EXITS[1].x, z - EXITS[1].z) < 9 || (Math.abs(x) < 9 && z > 128) || inBed(x, z, 3) || Math.abs(far - F) < 1.6) continue;
    if (buildingAt(x, z, 6) || Math.hypot(x - TOWER.x, z - TOWER.z) < 8 || Math.hypot(x - WELL.x, z - WELL.z) < 6 || CAMPS.some((c) => Math.hypot(x - c.x, z - c.z) < 6) || pondEdge(x, z) < 2) continue;
    add(x, z, grove > 0.56 ? 2.9 : 3.4, r.range(0.75, 1.3), r.chance(0.07) ? 2 : r.int(0, 1));
  }
  // The deep woods outside. Old trees stand among thin young ones, close enough that you cannot see far.
  for (let i = 0; i < 60000; i++) {
    const x = r.range(-LAND + 12, LAND - 12), z = r.range(-LAND + 12, LAND - 12), far = Math.max(Math.abs(x), Math.abs(z)); if (far < F + 1.6) continue; const w = far > EDGE ? 0.55 : woods(x, z);
    if (!r.chance(w * 0.95) || roadDist(x, z) < 2.6 || Math.hypot(x - EXITS[1].x, z - EXITS[1].z) < 9 || (Math.abs(x) < 9 && z > 128) || inBed(x, z, 3) || CAMPS.some((c) => Math.hypot(x - c.x, z - c.z) < 6)) continue; if (far < EDGE) { const g = slope(x, z); if (Math.hypot(g[0], g[1]) > 1.15) continue; }
    const old = r.chance(0.16); add(x, z, far > EDGE ? 5.2 : 4.9 - 2 * w, old ? r.range(1.3, 1.62) : r.range(0.55, 1.2), r.chance(0.06) ? 2 : r.int(0, 1));
  }
}
// Solid ground around the tunnels: walls along every edge of the dug-out shape.
{
  const S = 1, open = dug;
  const x0 = -50, x1 = 82, z0 = -106, z1 = 16;
  for (let z = z0; z < z1; z += S) { let s = NaN; for (let x = x0; x <= x1; x += S) { const cx = x + S / 2, cz = z + S / 2, solid = !open(cx, cz) && (open(cx + S, cz) || open(cx - S, cz) || open(cx, cz + S) || open(cx, cz - S) || open(cx + S, cz + S) || open(cx - S, cz - S) || open(cx + S, cz - S) || open(cx - S, cz + S)); if (solid && Number.isNaN(s)) s = x; if (!solid && !Number.isNaN(s)) { boxes.push({ x0: s, x1: x, z0: z, z1: z + S, y0: TUNNEL_Y - 1, y1: TUNNEL_Y + 5, lvl: 1, mat: 'rock' }); s = NaN; } } }
}
/** Places with a vice or a drill, where the harder things can be made. */
export const benches = props.filter((p) => p.m === 'bench_vice_01' || p.m === 'old_drill_press').map((p) => ({ x: p.x, y: p.y, z: p.z, lvl: p.lvl }));

/** Boulders with iron in them, and patches of loose soil where something may be buried. */
export interface Boulder { x: number; z: number; y: number; s: number; r: number; box: Box; /** Up on the mountains there is silver in them. */ rich: boolean }
export const boulders: Boulder[] = [], digs: { x: number; z: number; y: number; r: number }[] = [];
{
  const r = new Rng(55217), clear = (x: number, z: number, m: number) => Math.abs(Math.max(Math.abs(x), Math.abs(z)) - F) > 4 && !inBed(x, z, 1.5) && roadDist(x, z) > 2.4 + m && !buildingAt(x, z, 2.5 + m) && pondEdge(x, z) > 1.5 + m && !CAMPS.some((c) => Math.hypot(x - c.x, z - c.z) < 5) && Math.hypot(x - TOWER.x, z - TOWER.z) > 6 && Math.hypot(x - WELL.x, z - WELL.z) > 6 && !boxes.some((b) => b.lvl === 0 && x > b.x0 - m - 0.7 && x < b.x1 + m + 0.7 && z > b.z0 - m - 0.7 && z < b.z1 + m + 0.7) && !piles.some((p) => !p.lvl && Math.hypot(p.x - x, p.z - z) < 3) && !digs.some((d) => Math.hypot(d.x - x, d.z - z) < 14);
  const stone = (x: number, z: number, s: number, gap: number, rich: boolean) => { if (!clear(x, z, s * 0.6) || boulders.some((b) => Math.hypot(b.x - x, b.z - z) < gap)) return; const y = groundY(x, z) - 0.12, b: Box = { x0: x - 0.5 * s, x1: x + 0.5 * s, z0: z - 0.5 * s, z1: z + 0.5 * s, y0: y - 1, y1: y + 0.72 * s, lvl: 0, mat: 'boulder', see: true }; boxes.push(b); boulders.push({ x, z, y, s, r: r.range(0, 6.283), box: b, rich }); };
  for (let i = 0; i < 4000 && boulders.length < 26; i++) stone(r.range(-F, F), r.range(-F, F), r.range(0.95, 1.5), 17, false);
  for (const p of PEAKS) for (let i = 0, n = boulders.length; i < 900 && boulders.length < n + (p.h > 30 ? 13 : 8); i++) { const a = r.range(0, 6.283), d = r.range(7, 46), x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d; if (Math.max(Math.abs(x), Math.abs(z)) > EDGE - 3 || groundY(x, z) < p.h * 0.42) continue; const g = slope(x, z); if (Math.hypot(g[0], g[1]) < 0.8 && [[2.5, 0], [-2.5, 0], [0, 2.5], [0, -2.5]].every(([a, b]) => { const q = slope(x + a, z + b); return Math.hypot(q[0], q[1]) < 0.85; })) stone(x, z, r.range(1, 1.5), 6.5, true); }
  for (let i = 0; i < 4000 && digs.length < 24; i++) { const x = r.range(-F, F), z = r.range(-F, F); if (clear(x, z, 0.6)) digs.push({ x, z, y: groundY(x, z), r: r.range(0, 6.283) }); }
  for (let i = 0; i < 4000 && digs.length < 36; i++) { const x = r.range(-EDGE + 6, EDGE - 6), z = r.range(-EDGE + 6, EDGE - 6), g = slope(x, z); if (Math.max(Math.abs(x), Math.abs(z)) > F + 4 && Math.hypot(g[0], g[1]) < 0.4 && clear(x, z, 0.6)) digs.push({ x, z, y: groundY(x, z), r: r.range(0, 6.283) }); }
}

/** Beds for growing potatoes: rows by the farmhouse, and more in the west clearing. */
export const plots: { x: number; z: number; y: number }[] = [];
for (const g of [GARDEN, FIELD]) for (let j = 0; j < Math.floor(g.d / 1.6); j++) for (let i = 0; i < 4; i++) { const x = g.x + (i - 1.5) * 1.5, z = g.z - g.d / 2 + 0.9 + j * 1.6; plots.push({ x, z, y: groundY(x, z) }); }
/** Berry bushes, mostly around the clearings. */
export const bushes: { x: number; z: number; y: number; s: number; r: number }[] = [];
{
  const r = new Rng(90211); for (let i = 0; i < 5000 && bushes.length < 44; i++) {
    const c = r.pick(CLEARINGS), a = r.range(0, 6.283), d = c.r * r.range(0.62, 1.12), wild = r.chance(0.25), x = wild ? r.range(-EDGE + 8, EDGE - 8) : c.x + Math.cos(a) * d, z = wild ? r.range(-EDGE + 8, EDGE - 8) : c.z + Math.sin(a) * d, g = slope(x, z);
    if (Math.max(Math.abs(x), Math.abs(z)) > EDGE - 4 || Math.abs(Math.max(Math.abs(x), Math.abs(z)) - F) < 3 || Math.hypot(g[0], g[1]) > 0.5 || roadDist(x, z) < 2.6 || inBed(x, z, 1.6) || buildingAt(x, z, 2) || pondEdge(x, z) < 1.5 || bushes.some((b) => Math.hypot(b.x - x, b.z - z) < 3) || boxes.some((b) => !b.lvl && x > b.x0 - 0.8 && x < b.x1 + 0.8 && z > b.z0 - 0.8 && z < b.z1 + 0.8)) continue;
    bushes.push({ x, z, y: groundY(x, z), s: r.range(0.8, 1.25), r: r.range(0, 6.283) });
  }
}

/** Quiet spots a little way off the trails, where something may be going on that day. */
export const sites: { x: number; z: number; y: number }[] = [];
{
  const r = new Rng(31871), solid = boxes.filter((b) => !b.lvl && b.x1 - b.x0 < 60); for (let i = 0; i < 9000 && sites.length < 26; i++) {
    const home = sites.length < 6, x = r.range(-1, 1) * (home ? 128 : EDGE - 14), z = r.range(-1, 1) * (home ? 128 : EDGE - 14), far = Math.max(Math.abs(x), Math.abs(z)), d = roadDist(x, z), g = slope(x, z); if (home ? far < 45 : far < FENCE + 9) continue;
    if (d < 6 || d > (home ? 40 : 13.9) || Math.hypot(g[0], g[1]) > 0.35 || z > 120 && Math.abs(x) < 20 || inBed(x, z, 4) || buildingAt(x, z, 9) || pondEdge(x, z) < 4 || CAMPS.some((c) => Math.hypot(c.x - x, c.z - z) < 24) || sites.some((q) => Math.hypot(q.x - x, q.z - z) < 40) || bushes.some((b) => Math.hypot(b.x - x, b.z - z) < 3) || digs.some((b) => Math.hypot(b.x - x, b.z - z) < 3) || solid.some((b) => x > b.x0 - 1.7 && x < b.x1 + 1.7 && z > b.z0 - 1.7 && z < b.z1 + 1.7)) continue;
    sites.push({ x, z, y: groundY(x, z) });
  }
}
