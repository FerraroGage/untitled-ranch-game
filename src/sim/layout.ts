/** The ranch itself. Fixed every run, so players can learn it. No rendering here. */
import { Rng, clamp, fbm, noise2, smooth } from '../core/rng';
import { EDGE_LINE, FENCE_LINE, REGIONS, edgeR, fenceR, reach, regionAt, trait } from './shape';
export { EDGE_LINE, REGIONS, edgeR, reach, regionAt, trait };

export type Level = 0 | 1;
export interface Box { x0: number; y0: number; z0: number; x1: number; y1: number; z1: number; lvl: Level; mat: string; ref?: number; b?: number; see?: boolean; /** A thin wall that may run at any angle, from one end to the other. The box is only what surrounds it. */ seg?: [number, number, number, number] }
export type Side = 'n' | 's' | 'e' | 'w';
export interface Opening { id: number; b: number; kind: 'door' | 'barn' | 'window'; x: number; z: number; y: number; w: number; h: number; axis: 'x' | 'z'; inner: boolean; out: [number, number] }
export interface Prop { m: string; x: number; y: number; z: number; ry: number; s: number; lvl: Level; b: number; solid?: [number, number, number] }
export interface Container { id: number; kind: string; name: string; x: number; y: number; z: number; lvl: Level; b: number; danger: number; /** The thing it is part of. */ of: Prop; /** A car is searched at either end: 1 the engine, -1 the trunk. */ end?: 1 | -1 }
export interface Hide { id: number; name: string; x: number; y: number; z: number; ex: number; ez: number; lvl: Level; b: number; /** How many people fit. */ fits: 1 | 2 }
export interface Pile { id: number; mat: 'scrap' | 'wood' | 'metal' | 'fuel'; x: number; y: number; z: number; lvl: Level; amount: number }
export interface Hatch { id: number; name: string; ax: number; az: number; bx: number; bz: number }
export interface Generator { id: number; name: string; x: number; y: number; z: number; b: number }
export interface Lamp { x: number; y: number; z: number; b: number; gen: number; kind: 'bulb' | 'flood' }
export interface NoteSpot { x: number; y: number; z: number; lvl: Level; b: number }
export interface Tree { x: number; z: number; y: number; s: number; r: number; k: number; /** What blocks your way, for trees inside the fence. Only these can be cut. */ box?: Box }
interface OpenSpec { side: Side; at: number; w: number; kind: 'door' | 'barn' | 'window' }
interface Part { axis: 'x' | 'z'; at: number; from: number; to: number; door?: number }
export interface Building { i: number; id: string; name: string; x: number; z: number; w: number; d: number; h: number; style: 'house' | 'barn' | 'bunk' | 'shed' | 'hut' | 'chapel' | 'cabin' | 'mill' | 'cellar'; danger: number; open: OpenSpec[]; parts: Part[]; y: number; surface: 'wood' | 'dirt' | 'concrete'; /** Has a roof but hardly any walls: dry, but no place to hide. */ airy?: boolean }

/** HALF: half the width of the square the maps and grids cover. EDGE: as far out as anyone can walk, and FENCE: the fence, both measured with `reach`, because neither is a square. LAND: where the ground is still drawn. */
export const HALF = 240, EDGE = 236, LAND = 300, FENCE = 147, TUNNEL_Y = -9, TUNNEL_H = 2.6;
export const GATE = { x: 0, z: 147, w: 6 };
export const DROPBOX = { x: 4.6, z: 142.5 };
export const START = { x: 0, z: 139 };

const B = (i: number, id: string, name: string, x: number, z: number, w: number, d: number, h: number, style: Building['style'], danger: number, surface: Building['surface'], open: OpenSpec[], parts: Part[] = []): Building =>
  ({ i, id, name, x, z, w, d, h, style, danger, open, parts, y: 0, surface });
const o = (side: Side, at: number, kind: OpenSpec['kind'], w = kind === 'barn' ? 3 : kind === 'door' ? 1.1 : 1.2): OpenSpec => ({ side, at, w, kind });

/** How steep a roof is: height gained for every meter in from the wall. The ridge runs along the long side. */
export const roofPitch = (style: Building['style']) => style === 'barn' ? 0.72 : style === 'chapel' ? 0.95 : style === 'mill' ? 0.42 : style === 'shed' ? 0.32 : 0.6;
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
  B(5, 'chapel', 'Chapel', -74, 154, 12, 7.4, 3.5, 'chapel', 0.45, 'wood', [o('e', 0, 'door', 1.3), o('n', -3.4, 'window'), o('n', 0, 'window'), o('n', 3.2, 'window'), o('s', -3.4, 'window'), o('s', 0, 'window'), o('s', 3.2, 'window')]),
  B(6, 'cabin', 'Hunting cabin', -107, -146, 7.4, 5.8, 2.5, 'cabin', 0.6, 'wood', [o('n', 1.2, 'door'), o('s', -1.6, 'window'), o('w', 0.4, 'window'), o('e', 0, 'window')]),
  { ...B(7, 'mill', 'Sawmill', 50, -172, 16, 9, 3.9, 'mill', 0.55, 'dirt', [o('n', -5, 'window'), o('n', 3, 'window')]), airy: true },
  B(8, 'cellar', 'Root cellar', -42, 64, 3.8, 4.8, 2.1, 'cellar', 0.25, 'dirt', [o('e', 0.6, 'door')]),
  B(9, 'ranger', 'Ranger cabin', -168, -18, 9, 6.6, 2.6, 'cabin', 0.5, 'wood', [o('w', 0.8, 'door'), o('n', -2, 'window'), o('e', 0.6, 'window'), o('s', -1.4, 'window'), o('s', 2.4, 'window')], [{ axis: 'z', at: 1.4, from: -3.3, to: 3.3, door: 1.6 }]),
];
/** A log truck that left the road and never got back on it, and the mine that fell in at the foot of the mountain. */
export const TRUCK = { x: 1, z: -219 }, MINE = { x: 172, z: -146 };
/** A concrete bunker dug into the slope east of the ranch, with no windows and one steel door. Somebody lives in it. x, z: its middle. dx, dz: in front of the door, which looks west. */
export const BUNKER = { x: 151.5, z: 84, w: 4.8, d: 5.6, h: 2.75, dx: 148.5, dz: 84 };
/** Rows of graves beside the chapel. Some have sunk, and one is newer than the rest. */
export const GRAVES: { x: number; z: number; h: number; lean: number; cross: boolean; fresh: boolean }[] = Array.from({ length: 15 }, (_, i) => ({ x: -80 + (i % 5) * 2.7 + Math.sin(i * 5.1) * 0.25, z: 161.6 + Math.floor(i / 5) * 3 + Math.cos(i * 3.3) * 0.25, h: 0.62 + 0.38 * Math.abs(Math.sin(i * 7.7)), lean: Math.sin(i * 11.3) * 0.16, cross: i % 4 === 1, fresh: i === 13 }));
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
  // Out through the broken fence: north to the timber and along to the mountain, west to the wide clearing, east to the hollow.
  [[-46, -92], [-57, -120], [-58, -147], [-60, -186]], [[-60, -186], [-10, -204], [44, -196], [92, -178], [134, -180], [184, -190]], [[-62, -15], [-68, -8], [-88, -8], [-110, 8], [-128, 28], [-147, 30], [-188, 22]], [[-188, 22], [-198, 76], [-192, 128], [-190, 176]], [[64, -58], [104, -56], [128, -42], [147, -40], [172, -12], [188, 38]],
  // Side trails that join everything into loops, so there is always another way round.
  [[-64, -40], [-96, -52], [-124, -78], [-147, -88], [-156, -112], [-134, -150], [-104, -178], [-60, -186]], [[-156, -112], [-182, -56], [-188, 22]], [[64, -58], [70, -100], [84, -140], [76, -168], [44, -196]], [[172, -12], [176, -44], [158, -80], [140, -112], [116, -140], [108, -162], [92, -178]],
  [[2, 33], [22, 31], [50, 34], [84, 35], [108, 44], [120, 58], [128, 76], [147, 90], [176, 92], [188, 38]], [[176, 92], [158, 126], [122, 158], [86, 182], [46, 180], [1, 194]], [[1, 194], [-46, 172], [-92, 184], [-122, 172], [-140, 146], [-162, 118], [-194, 106]], [[-14, 8], [-54, 12], [-96, 66], [-120, 44], [-128, 28]],
  // The old logging road, and the other way out.
  [[-10, -204], [8, -214], [20, -228], [20, -300]],
  // Short paths to the chapel, the cabin, the mine and the root cellar.
  [[-66, 176], [-71, 168], [-72, 163]], [[-118, -166], [-108, -158], [-105, -150]], [[140, -112], [156, -124], [170, -138]], [[-8, 66], [-24, 66], [-38, 64]],
  // From the ring trail up to the bunker's door.
  [[143.4, 88.6], [144.4, 86.2], [146.2, 84.4], [148.2, 84.1]]];
/** Nobody walks in straight lines. Bends every way smoothly through its points, wandering more out in the wild. */
function wind(l: [number, number][], n: number): [number, number][] {
  const out: [number, number][] = [], at = (i: number) => l[Math.min(l.length - 1, Math.max(0, i))]; for (let i = 0; i + 1 < l.length; i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)], len = Math.hypot(c[0] - b[0], c[1] - b[1]), m = Math.max(2, Math.round(len / 5)), px = -(c[1] - b[1]) / len, pz = (c[0] - b[0]) / len;
    for (let k = 0; k < m; k++) { const t = k / m, f = (e: 0 | 1) => 0.5 * (2 * b[e] + (c[e] - a[e]) * t + (2 * a[e] - 5 * b[e] + 4 * c[e] - d[e]) * t * t + (3 * b[e] - a[e] - 3 * c[e] + d[e]) * t * t * t), x = f(0), z = f(1), wild = smooth(100, 165, reach(x, z)), w = (noise2(x / 19 + n * 7, z / 19, 230) - 0.5) * 2 * Math.sin(Math.PI * t) * (n === 0 || len < 12 ? 0.8 : 1.6 + 7 * wild); out.push([x + px * w, z + pz * w]); }
  } out.push(l[l.length - 1]); return out;
}
const ALL = LINES.map(wind); export const ROAD = ALL[0], TRACKS = ALL.slice(1);
/** Both ways out. The one over the mountain pass is far, but the buyer waiting there pays more. */
export const EXITS = [{ x: GATE.x, z: GATE.z, pays: 1 }, { x: 20, z: -228, pays: 1.15 }];
/** The way out somebody is standing in, once they are far enough down the road to mean it. `m` gives some room for a device that is a little behind. */
export const wayOut = (x: number, z: number, m = 0) => z > 206 - m && Math.abs(x) < 16 + m ? EXITS[0] : z < -231 + m && Math.abs(x - 21) < 12 + m ? EXITS[1] : null;
/** Where the fence has come down. Something went through it. Each gap is where a trail crosses the line. */
export const GAPS: { x: number; z: number; w: number }[] = ([[5, 7], [7, 7], [9, 7], [10, 4.5], [12, 4], [14, 4]] as const).map(([i, w]) => { const l = ALL[i]; let k = 1; while (k < l.length - 1 && (reach(...l[k - 1]) < FENCE) === (reach(...l[k]) < FENCE)) k++; const [a, b] = [l[k - 1], l[k]], ra = reach(...a), t = clamp((FENCE - ra) / (reach(...b) - ra || 1), 0, 1); return { x: a[0] + (b[0] - a[0]) * t, z: a[1] + (b[1] - a[1]) * t, w }; });
/** Mountains that can be climbed, gently from one side (gx, gz) and hardly at all from the others. */
export const PEAKS = [{ x: 186, z: -190, h: 42, r: 52, long: 100, gx: -1, gz: -0.05, name: 'Old Baldy' }, { x: -190, z: 182, h: 27, r: 44, long: 86, gx: 0.05, gz: -1, name: 'The Lookout' }];
/** Open ground in the woods, where things grow and animals come to feed. */
export const CLEARINGS = [{ x: -60, z: -192, r: 24 }, { x: -190, z: 22, r: 27 }, { x: 188, z: 44, r: 24 }, { x: 86, z: 184, r: 18 }, { x: -96, z: -52, r: 13 }];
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
  const far = reach(x, z);
  const base = (fbm(x / 70 + 9, z / 70 + 4, 11, 4) - 0.5) * 9 + (noise2(x / 9, z / 9, 5) - 0.5) * 0.35, out = smooth(144, 184, far); if (!out) return base;
  // Beyond the fence the ground rolls, climbs into two mountains, and rises all around like the rim of a bowl.
  let y = base + out * (3 + (fbm(x / 46 + 30, z / 46 + 8, 71, 3) - 0.45) * 24) + smooth(220, 296, far) * 48; const mid = Math.abs(x) < 34 && z > 0 ? 1 - smooth(16, 34, Math.abs(x)) : 0; if (mid) y += (base - y) * mid * 0.9; const pass = z < -150 ? (1 - smooth(9, 32, Math.abs(x - 20))) * smooth(196, 226, -z) : 0; if (pass) y += (base + 3.5 - y) * pass * 0.94;
  for (const p of PEAKS) { const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz); if (d > p.long) continue; const soft = d < 1 ? 1 : smooth(0.25, 0.97, (dx * p.gx + dz * p.gz) / d), R = p.r + (p.long - p.r) * soft, u = 1 - d / R; if (u <= 0) continue; const k = u * u * (3 - 2 * u); y += out * (p.h * k + (fbm(x / 11, z / 11, 88, 3) - 0.5) * 11 * Math.min(1, u * 3) * (1 - soft) * smooth(6, 14, d)); }
  return y;
};
const OPEN = CLEARINGS.map((c) => ({ ...c, y: rawHeight(c.x, c.z) }));
/** Rooms between huge boulders, big enough to crawl out of the weather in. The mouth looks along (mx, mz). */
export const CAVES = [{ x: 60, z: -140, name: 'Sawyer cave', mx: 0, mz: 1 }, { x: -115, z: 121, name: 'Creek cave', mx: 1, mz: 0 }, { x: -140, z: -130, name: 'Timber cave', mx: 0, mz: -1 }];
/** Groups of standing rock that can be seen from a long way off. s is how big the largest stone is. */
export const TORS = [{ x: -20, z: -110, name: 'Crow Rocks', s: 4.6 }, { x: 65, z: -30, name: 'Anvil Rock', s: 3.8 }, { x: 15, z: 120, name: 'Split Rock', s: 4.2 }, { x: -65, z: 117, name: 'The Choir', s: 4 }, { x: -140, z: -30, name: 'Old Tooth', s: 5.4 }, { x: 0, z: -140, name: 'Cut Rocks', s: 5 }, { x: 170, z: 80, name: 'The Sisters', s: 5.2 }, { x: 50, z: 160, name: 'Table Rock', s: 5.6 }, { x: 165, z: 5, name: 'Hollow Rock', s: 4.8 }, { x: -45, z: -130, name: 'Lone Stones', s: 4.4 }];
/** Whether a spot is among those rocks. */
export const rocky = (x: number, z: number, m: number) => CAVES.some((c) => Math.hypot(x - c.x, z - c.z) < 9 + m) || TORS.some((t) => Math.hypot(x - t.x, z - t.z) < t.s * 1.35 + m);
const PADS = [...BUILDINGS.map((b) => ({ x: b.x, z: b.z, w: b.w / 2 + 2, d: b.d / 2 + 2, y: rawHeight(b.x, b.z) * 0.6 })),
  { x: WELL.x, z: WELL.z, w: 3, d: 3, y: rawHeight(WELL.x, WELL.z) }, { x: TOWER.x, z: TOWER.z, w: 4, d: 4, y: rawHeight(TOWER.x, TOWER.z) }, { x: GATE.x, z: GATE.z - 4, w: 8, d: 8, y: rawHeight(0, 143) }];
for (const c of [{ x: 186, z: -190 }, { x: -190, z: 182 }, { x: 206, z: 52 }]) PADS.push({ x: c.x, z: c.z, w: 3.4, d: 3, y: rawHeight(c.x, c.z) });
PADS.push({ x: TRUCK.x, z: TRUCK.z, w: 5, d: 2.6, y: rawHeight(TRUCK.x, TRUCK.z) }, { x: MINE.x, z: MINE.z, w: 3.4, d: 3.6, y: rawHeight(MINE.x, MINE.z + 3) }, { x: -74.5, z: 164.6, w: 8, d: 4.4, y: rawHeight(-74, 154) * 0.6 });
for (const c of CAVES) PADS.push({ x: c.x, z: c.z, w: 5, d: 5, y: rawHeight(c.x, c.z) });
PADS.push({ x: BUNKER.dx - 1.4, z: BUNKER.z, w: 2, d: 3, y: rawHeight(BUNKER.dx - 4, BUNKER.z) });
/** The earth heaped over the bunker. It starts right behind the front wall, on the line where two pieces of ground meet, so it stays behind that wall however roughly the ground is drawn. */
export const heap = (x: number, z: number) => x <= 150 || x > 160 || Math.abs(z - BUNKER.z) > 7.4 ? 0 : (BUNKER.h + 0.2) * smooth(150, 151, x) * (1 - smooth(2.6, 7.2, Math.abs(z - BUNKER.z))) * (1 + 0.1 * (noise2(x / 2.3, z / 2.3, 733) - 0.5));
for (const g of [GARDEN, FIELD]) PADS.push({ x: g.x, z: g.z, w: g.w / 2 + 0.6, d: g.d / 2 + 0.6, y: rawHeight(g.x, g.z) });
/** The lake that fills the southeast of the ranch. */
export const POND = { x: 60, z: 79, r: 38, y: 0, deep: 1.1 }, /** A low island with a few trees on it. */ ISLE = { x: 76, z: 72, r: 7.5 }; const WIDE = 1.2, LAKE = 66;
/** Meters outside the shoreline of the lake, as if it had no island. */
export function shoreEdge(x: number, z: number) { const dx = (x - POND.x) / WIDE, dz = z - POND.z, d = Math.hypot(dx, dz); if (d > 62) return d - POND.r; const a = Math.atan2(dz, dx); return d - POND.r * (1 + 0.05 * Math.sin(a * 2 - 2.4) + 0.06 * Math.sin(a * 3 + 2.3) + 0.045 * Math.sin(a * 5 + 0.4) + 0.028 * Math.sin(a * 8 + 1.1) + 0.016 * Math.sin(a * 13 + 2.7) + 0.008 * Math.sin(a * 21)); }
/** Meters outside the water of the lake. Negative is in it. */
export function lakeEdge(x: number, z: number) { const e = shoreEdge(x, z); if (e > 0) return e; const dx = x - ISLE.x, dz = z - ISLE.z, d = Math.hypot(dx, dz); if (d > 20) return e; const a = Math.atan2(dz, dx); return Math.max(e, ISLE.r * (1 + 0.16 * Math.sin(a * 2 + 1) + 0.1 * Math.sin(a * 3)) - d); }
let BUNKER_Y = -99;
function dryY(x: number, z: number): number {
  let y = rawHeight(x, z);
  for (const c of OPEN) { const d = Math.hypot(x - c.x, z - c.z); if (d < c.r + 16) y = c.y + (y - c.y) * (0.22 + 0.78 * smooth(c.r * 0.7, c.r + 16, d)); }
  for (const p of PADS) {
    const d = Math.hypot(Math.max(0, Math.abs(x - p.x) - p.w), Math.max(0, Math.abs(z - p.z) - p.d));
    if (d < 9) y = p.y + (y - p.y) * smooth(0, 9, d);
  }
  const up = heap(x, z); if (up > 0) y = Math.max(y, BUNKER_Y + up);
  const r = roadDist(x, z); y -= 0.12 * (1 - smooth(1.2, 3, r));
  // Shallow ditches run along the road to the farmhouse, wherever no trail crosses them.
  if (Math.abs(x) < 24 && z > 26 && z < 131) { let main = 99, side = 99; for (const w of WAYS) if (x > w.x0 && x < w.x1 && z > w.z0 && z < w.z1) { const d = segDist(x, z, w.l); if (w.off) side = Math.min(side, d); else main = Math.min(main, d); } if (main > 2.6 && main < 6) y -= 0.3 * Math.exp(-(((main - 4.2) / 0.8) ** 2)) * smooth(2, 4.5, side) * smooth(26, 36, z) * smooth(131, 124, z) * (0.35 + 0.8 * noise2(x / 9, z / 9, 501)); }
  return y;
}
{ let lo = 1e9; for (let i = 0; i < 72; i++) for (let k = 0; k < 6; k++) { const a = i / 72 * 6.2832, R = POND.r * 0.95 + k * 2; lo = Math.min(lo, dryY(POND.x + Math.cos(a) * R * WIDE, POND.z + Math.sin(a) * R)); } POND.y = lo - 0.12; }
BUNKER_Y = dryY(BUNKER.dx - 0.8, BUNKER.z);
/** Creeks that run down to the lake. Each point has its own water level, which only ever falls. */
export interface Creek { p: [number, number][]; y: number[]; w: number[] }
const COURSES: [number, number][][] = [[[108, -104], [110, -78], [116, -48], [124, -20], [117, 8], [106, 30], [95, 50], [84, 66]], [[-122, 108], [-100, 99], [-78, 104], [-58, 98], [-38, 110], [-18, 103], [-4, 104], [14, 98], [30, 92], [42, 86]]];
export const CREEKS: Creek[] = COURSES.map((l, n) => {
  const q = wind(l, 40 + n), p: [number, number][] = [q[0]]; for (let i = 1; i < q.length; i++) { const [a, b] = [q[i - 1], q[i]], m = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 2)); for (let k = 1; k <= m; k++) p.push([a[0] + (b[0] - a[0]) * k / m, a[1] + (b[1] - a[1]) * k / m]); }
  let y = 1e9; const ys = p.map(([x, z]) => { let lo = 1e9; if (lakeEdge(x, z) > 3) for (const [a, b] of [[0, 0], [2.4, 0], [-2.4, 0], [0, 2.4], [0, -2.4]]) lo = Math.min(lo, lakeBed(x + a, z + b)); else lo = POND.y; return y = Math.max(POND.y, Math.min(y, lo - 0.14)); }); return { p, y: ys, w: p.map((_, i) => 0.8 + 0.75 * smooth(0, 22, i) + 0.4 * noise2(i / 5, n, 61) + 0.5 * smooth(0.7, 1, i / p.length)) };
});
const REACHES = CREEKS.flatMap((c) => Array.from({ length: Math.ceil((c.p.length - 1) / 8) }, (_, k) => { const a = k * 8, b = Math.min(c.p.length - 1, a + 8), l = c.p.slice(a, b + 1); return { c, a, b, x0: Math.min(...l.map((q) => q[0])) - 16, x1: Math.max(...l.map((q) => q[0])) + 16, z0: Math.min(...l.map((q) => q[1])) - 16, z1: Math.max(...l.map((q) => q[1])) + 16 }; }));
/** The nearest creek: meters from its edge, its water level, and how far the middle is. Far away from all of them it is nothing. */
export function creekAt(x: number, z: number): { e: number; y: number; d: number; w: number } | null {
  let best = 16, y = 0, w = 1, hit = false; for (const r of REACHES) { if (x < r.x0 || x > r.x1 || z < r.z0 || z > r.z1) continue; for (let i = r.a; i < r.b; i++) { const [ax, az] = r.c.p[i], [bx, bz] = r.c.p[i + 1], dx = bx - ax, dz = bz - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1), 0, 1), d = Math.hypot(x - ax - dx * t, z - az - dz * t); if (d < best) { best = d; hit = true; y = r.c.y[i] + (r.c.y[i + 1] - r.c.y[i]) * t; w = r.c.w[i] + (r.c.w[i + 1] - r.c.w[i]) * t; } } }
  return hit ? { e: best - w, y, d: best, w } : null;
}
/** Where a creek goes under the road through a pipe, the ground stays. 1 is open water. */
const unpiped = (x: number, z: number) => Math.abs(x) > 24 ? 1 : smooth(2.6, 3.6, segDist(x, z, ROAD));
/** Meters outside any water, lake or creek. Negative is in it. */
export function pondEdge(x: number, z: number) { const e = lakeEdge(x, z), c = creekAt(x, z); return c ? Math.min(e, c.e) : e; }
export function groundY(x: number, z: number): number {
  const y = lakeBed(x, z), c = creekAt(x, z); if (!c || lakeEdge(x, z) < 0) return y; const bank = 2.6 + Math.max(0, y - c.y) * 1.7; if (c.e > bank) return y; const k = c.d / c.w, bed = c.e < 0 ? c.y - 0.05 - 0.33 * (1 - k * k) : c.y - 0.05 + (y - c.y + 0.05) * smooth(0, bank, c.e); return y + (bed - y) * unpiped(x, z);
}
function lakeBed(x: number, z: number): number {
  const e = Math.abs(x - POND.x) < LAKE && Math.abs(z - POND.z) < LAKE ? lakeEdge(x, z) : 99; if (e < 0) return POND.y - POND.deep * smooth(0, 6.5, -e) - Math.min(0.12, -e * 0.09); if (e < 9 && Math.hypot(x - ISLE.x, z - ISLE.z) < 12) return POND.y + Math.min(e * 0.05 + e * e * 0.022, 0.9); const y = dryY(x, z); return e < 15 ? POND.y + e * 0.05 + (y - POND.y - e * 0.05) * smooth(0, 15, e) : y;
}
/** How deep the water is over the ground here. */
export const waterDepth = (x: number, z: number) => { const l = waterY(x, z); return l < -50 ? 0 : Math.max(0, l - groundY(x, z)); };
/** The level of the water at a spot, whether or not the ground is above it. -99 far from any. */
export function waterY(x: number, z: number) { if (Math.abs(x - POND.x) < LAKE && Math.abs(z - POND.z) < LAKE && shoreEdge(x, z) < 0.6) return POND.y; const c = creekAt(x, z); return c && c.e < 0 && unpiped(x, z) > 0.5 ? c.y : -99; }
/** How deep somebody stands in it. Nothing on the dock. */
export const wetAt = (x: number, y: number, z: number) => { const l = waterY(x, z); return y > l + 0.02 ? 0 : Math.min(waterDepth(x, z), l - y + 0.06); };
/** The dock: a walkway from the west bank and a wider end. x0 is on land. */
export const DOCK = { x0: 0, x1: 0, z: 0, w: 1.7, y: 0, end: [3, 3.2] as [number, number] };
/** The nearest place on the shore, on the line to the middle of the lake. */
export function shoreAt(x: number, z: number, out = 0.35): [number, number] { let a = 0, b = 1; for (let i = 0; i < 22; i++) { const m = (a + b) / 2; if (shoreEdge(x + (POND.x - x) * m, z + (POND.z - z) * m) > out) a = m; else b = m; } return [x + (POND.x - x) * a, z + (POND.z - z) * a]; }
/** Which way is uphill, and how steep. Only the wild land outside the fence has anything too steep to climb. */
export const STEEP = 0.98;
export function slope(x: number, z: number, e = 0.7): [number, number] { return [(groundY(x + e, z) - groundY(x - e, z)) / (2 * e), (groundY(x, z + e) - groundY(x, z - e)) / (2 * e)]; }
for (const b of BUILDINGS) b.y = groundY(b.x, b.z) + 0.16;
export const buildingAt = (x: number, z: number, m = 0) => BUILDINGS.find((b) => Math.abs(x - b.x) < b.w / 2 + m && Math.abs(z - b.z) < b.d / 2 + m);

export const boxes: Box[] = [], openings: Opening[] = [], props: Prop[] = [], containers: Container[] = [], hides: Hide[] = [], piles: Pile[] = [], generators: Generator[] = [], lamps: Lamp[] = [], noteSpots: NoteSpot[] = [], trees: Tree[] = [];
/** Something that runs on power: which generator feeds it, and where you use it. */
export type PlugKind = 'stove' | 'charger' | 'tv' | 'radio' | 'tools';
export interface Plug { id: number; k: PlugKind; x: number; y: number; z: number; gen: number; b: number }
export const plugs: Plug[] = [];
/** Rooms with an electric heater: the building, by generator. */
export const HEATED: Record<number, number> = { 0: 0, 2: 2, 4: 9 };
export const hatches: Hatch[] = [
  { id: 0, name: 'Barn hatch', ax: 50, az: 11.6, bx: 48, bz: 10 },
  { id: 1, name: 'Shed hatch', ax: 79, az: -69, bx: 76, bz: -68 },
  { id: 2, name: 'Old well', ax: -44, az: -96.2, bx: -44, bz: -99.5 },
];

/** The ladder under a hatch: where it stands, and which way the wall behind it lies. */
export function ladderAt(h: Hatch) {
  let best = { x: h.bx, z: h.bz, dx: 0, dz: -1, d: 1e9 }; for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { let d = 0; while (d < 6 && dug(h.bx + dx * d, h.bz + dz * d)) d += 0.05; if (d < best.d - 0.01) best = { x: h.bx + dx * (d - 0.34), z: h.bz + dz * (d - 0.34), dx, dz, d }; } return best;
}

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
  // The sawmill only has a back wall and one short side; posts hold up the rest.
  if (b.airy) { wallRun(b, 'x', b.x, b.z - hd, -hw, hw, by('n'), false, [0, -1]); wallRun(b, 'z', b.x + hw, b.z, -hd, 0.6, [], false, [1, 0]); for (const [px, pz] of [[-hw + 0.15, hd - 0.15], [-hw / 3, hd - 0.15], [hw / 3, hd - 0.15], [hw - 0.15, hd - 0.15], [-hw + 0.15, 0]]) boxes.push({ x0: b.x + px - 0.13, x1: b.x + px + 0.13, z0: b.z + pz - 0.13, z1: b.z + pz + 0.13, y0: b.y - 0.6, y1: b.y + b.h, lvl: 0, mat: 'post', see: true }); }
  else { wallRun(b, 'x', b.x, b.z - hd, -hw, hw, by('n'), false, [0, -1]); wallRun(b, 'x', b.x, b.z + hd, -hw, hw, by('s'), false, [0, 1]); }
  if (!b.airy) { wallRun(b, 'z', b.x - hw, b.z, -hd, hd, by('w'), false, [-1, 0]); wallRun(b, 'z', b.x + hw, b.z, -hd, hd, by('e'), false, [1, 0]); }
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
  covered_car: [1.79, 4.38, 1.41], electric_stove: [0.5, 0.65, 0.86], small_lpg_tank: [0.41, 0.41, 0.64], wooden_bucket_01: [0.37, 0.34, 0.55], metal_toolbox: [0.5, 0.25, 0.25], metal_jerrycan: [0.35, 0.18, 0.47], Television_01: [0.6, 0.47, 0.46], bench_vice_01: [0.2, 0.4, 0.27],
};
const NAMES: Record<string, string> = { metal_toolbox: 'Toolbox', vintage_cabinet_01: 'Cabinet', drawer_cabinet: 'Drawers', steel_frame_shelves_01: 'Shelves', Shelf_01: 'Shelf', metal_tool_chest: 'Tool chest', wooden_crate_01: 'Crate', wooden_crate_02: 'Crate', cardboard_box_01: 'Box', Barrel_01: 'Barrel', Barrel_02: 'Barrel', barrel_03: 'Barrel', electric_stove: 'Stove', covered_car: 'Covered car' };
let ctxB = -1, ctxX = 0, ctxZ = 0, ctxY: number | null = null, ctxL: Level = 0, ctxD = 0;
const at = (b: number) => { const q = BUILDINGS[b]; ctxB = b; ctxX = q.x; ctxZ = q.z; ctxY = q.y; ctxL = 0; ctxD = q.danger; };
const below = (danger: number) => { ctxB = -2; ctxX = 0; ctxZ = 0; ctxY = TUNNEL_Y; ctxL = 1; ctxD = danger; };
const outside = (danger: number) => { ctxB = -1; ctxX = 0; ctxZ = 0; ctxY = null; ctxL = 0; ctxD = danger; };
/** The engine or the trunk of a car, where you have to stand to search it. */
function carEnd(c: Container, end: 1 | -1): Container { const p = c.of; return { ...c, end, name: end > 0 ? 'Engine' : 'Trunk', x: p.x + Math.sin(p.ry) * 1.75 * end, z: p.z + Math.cos(p.ry) * 1.75 * end, y: p.y + 0.85 }; }
function put(m: string, x: number, z: number, turn = 0, opt: { loot?: boolean; dy?: number; solid?: boolean; s?: number } = {}): Prop {
  const s = opt.s ?? 1, size = MODEL_SIZE[m], X = ctxX + x, Z = ctxZ + z, y = (ctxY ?? groundY(X, Z)) + (opt.dy ?? 0);
  const p: Prop = { m, x: X, y, z: Z, ry: turn * Math.PI / 2, s, lvl: ctxL, b: ctxB };
  props.push(p);
  if (size && opt.solid !== false && !opt.dy) {
    const flip = Math.round(turn) % 2 !== 0, w = (flip ? size[1] : size[0]) * s / 2, d = (flip ? size[0] : size[1]) * s / 2;
    p.solid = [w * 2, d * 2, size[2] * s];
    boxes.push({ x0: X - w, x1: X + w, z0: Z - d, z1: Z + d, y0: y, y1: y + size[2] * s, lvl: ctxL, mat: 'prop', b: ctxB, see: size[2] < 1.2 });
  }
  if (opt.loot) { const c: Container = { id: containers.length, kind: m, name: NAMES[m] ?? 'Box', x: X, y: y + Math.min(1.2, (size?.[2] ?? 0.5) * 0.7), z: Z, lvl: ctxL, b: ctxB, danger: ctxD, of: p }; containers.push(m === 'covered_car' ? carEnd(c, 1) : c); }
  return p;
}
const hide = (name: string, x: number, z: number, ex: number, ez: number) => hides.push({ id: hides.length, name, x: ctxX + x, z: ctxZ + z, y: ctxY ?? 0, ex: ctxX + ex, ez: ctxZ + ez, lvl: ctxL, b: ctxB, fits: /bed|hay|shelves/i.test(name) ? 2 : 1 });
const pile = (mat: Pile['mat'], x: number, z: number, amount: number) => piles.push({ id: piles.length, mat, x: ctxX + x, z: ctxZ + z, y: ctxY ?? groundY(ctxX + x, ctxZ + z), lvl: ctxL, amount });
const gen = (name: string, x: number, z: number) => { put('portable_generator', x, z); generators.push({ id: generators.length, name, x: ctxX + x, y: ctxY ?? groundY(ctxX + x, ctxZ + z), z: ctxZ + z, b: ctxB }); };
const lamp = (x: number, z: number, h: number, g: number, kind: Lamp['kind'] = 'bulb') => lamps.push({ x: ctxX + x, z: ctxZ + z, y: (ctxY ?? groundY(ctxX + x, ctxZ + z)) + h, b: ctxB, gen: g, kind });
const plug = (k: PlugKind, x: number, z: number, h: number, g: number) => plugs.push({ id: plugs.length, k, x: ctxX + x, y: (ctxY ?? 0) + h, z: ctxZ + z, gen: g, b: ctxB });
const note = (x: number, z: number, h: number) => noteSpots.push({ x: ctxX + x, z: ctxZ + z, y: (ctxY ?? groundY(ctxX + x, ctxZ + z)) + h, lvl: ctxL, b: ctxB });

// Farmhouse. South-west room: parlor. North-west: bedroom. East: kitchen.
at(0);
put('sofa_02', -4.6, 4.3, 2); put('ArmChair_01', -5.8, 1.4, 1); put('WoodenTable_01', -4.4, 2.3); put('Television_01', -4.4, 2.3, 0, { dy: 0.55 }); put('Shelf_01', -4.9, -0.32, 0, { loot: true }); put('Rockingchair_01', 0.1, 3.9, 2);
put('GothicBed_01', -5.4, -3.8, 0); put('drawer_cabinet', -2.6, -4.55, 0, { loot: true }); put('vintage_cabinet_01', -0.35, -4.4, 0, { loot: true }); put('cardboard_box_01', -6, -1.2, 0, { loot: true });
put('round_wooden_table_01', 3.9, 0.7); put('painted_wooden_stool', 3.1, 1.9); put('painted_wooden_stool', 5, -0.4); put('electric_stove', 6.1, 3.2, 3, { loot: true }); put('steel_frame_shelves_01', 6.1, -2.7, 1, { loot: true }); put('wooden_crate_01', 1.7, -4.4, 0, { loot: true }); put('barrel_stove', 1.75, 4.2); put('vintage_oil_lamp', 3.9, 0.7, 0, { dy: 1.01, solid: false });
hide('Under the bed', -5.4, -3.8, -4.2, -2.6); hide('Inside the cabinet', -0.35, -4.4, -0.35, -3.5);
lamp(-3, 2, 2.6, 0); lamp(3.8, 0.6, 2.6, 0); lamp(-3, -2.8, 2.6, 0); note(3.7, 1, 1.03); note(-4.7, 2.4, 0.57);
for (const px of [-3.3, 0.3]) boxes.push({ x0: ctxX + px - 0.07, x1: ctxX + px + 0.07, z0: ctxZ + 6.9 - 0.07, z1: ctxZ + 6.9 + 0.07, y0: BUILDINGS[0].y - 0.5, y1: BUILDINGS[0].y + 2.4, lvl: 0, mat: 'post', see: true });
gen('House generator', 8.2, -3.4); plug('stove', 6.1, 3.2, 0.9, 0); plug('tv', -4.4, 2.3, 0.8, 0); plug('charger', 4.35, 1.05, 1.04, 0); pile('scrap', 8.4, 1.6, 22); pile('wood', -8.2, 2, 26); pile('fuel', 8.3, -1.9, 2);
// Barn.
at(1);
put('covered_car', 0.4, 3.6, 1, { loot: true }); put('wooden_crate_02', -7.8, 4.9, 0, { loot: true }); put('Barrel_01', -6.4, 5.3); put('Barrel_02', -5.8, 4.9, 0, { loot: true }); put('barrel_03', 7.9, -4.9); put('metal_tool_chest', 8.2, -3.4, 1, { loot: true }); put('steel_frame_shelves_01', 5.4, -5.5, 0, { loot: true });
put('wooden_crate_01', -4.4, -5.3, 0, { loot: true }); put('wooden_crate_02', -7.6, -5.2, 0, { loot: true }); put('wooden_bucket_01', -3.6, -4.9); put('small_lpg_tank', 7.9, 5.3); put('wooden_axe', -3.4, 5.72, 0, { dy: 0.05, solid: false });
hide('In the hay', -6, -4, -4.4, -3.6); lamp(0, 0, 4.1, 1); lamp(-6, 0, 4.1, 1); lamp(9.7, 0, 3.8, 1, 'flood'); note(5.4, -5.3, 1.0);
gen('Barn generator', 7.4, -7.2); plug('charger', 8.2, -3.15, 0.67, 1); pile('wood', -6, 7.6, 34); pile('metal', 10.6, 4, 12); pile('fuel', 8.6, -7.2, 2); pile('scrap', -10.6, -4, 24);
// Bunkhouse.
at(2);
put('GothicBed_01', -6.5, -2.2); put('GothicBed_01', -3.8, -2.2); put('GothicBed_01', -1, -2.2); put('drawer_cabinet', -4.6, 3.1, 2, { loot: true }); put('cardboard_box_01', -1.2, 3, 0, { loot: true }); put('barrel_stove', 0.9, 2.6); put('wooden_table_02', 4.6, -0.2); put('painted_wooden_stool', 4.4, 0.8); put('Shelf_01', 6.3, -3.2, 0, { loot: true }); put('wooden_crate_01', 3.4, 3.1, 0, { loot: true }); put('vintage_cabinet_01', 5.8, 3, 2, { loot: true });
hide('Under a bunk', -3.8, -2.2, -2.4, -0.4); hide('Inside the cabinet', 5.8, 3, 5.8, 2); lamp(-3, 0, 2.5, 2); lamp(4.6, 0, 2.5, 2); note(4.6, -0.1, 0.82); note(-4.6, 3, 1.9);
gen('Bunkhouse generator', -1, 5.4); plug('charger', 2.05, 2.3, 1.2, 2); pile('scrap', 6, -5.4, 20); pile('wood', 8.6, -3, 22); pile('fuel', 0.4, 5.4, 1);
// Machine shed.
at(3);
put('old_drill_press', -6.2, -4.2); put('metal_tool_chest', -4.8, -4.6, 0, { loot: true }); put('steel_frame_shelves_01', -2.8, -4.6, 0, { loot: true }); put('WoodenTable_01', 0.4, -4.5); put('bench_vice_01', 0.9, -4.4, 0, { dy: 0.55 }); put('Barrel_01', -6.4, 4.2); put('barrel_03', -5.6, 4.4, 0, { loot: true }); put('wooden_crate_02', 5.4, -4.5, 0, { loot: true }); put('drawer_cabinet', 6.5, 1.8, 3, { loot: true }); put('small_lpg_tank', 1.9, 4.4); put('Drill_01', 0.1, -4.4, 0, { dy: 0.55, solid: false });
hide('Behind the shelves', 6.2, -2.6, 5, -1.6); lamp(-2, 0, 3.2, 3); lamp(4.8, 0, 3.2, 3); lamp(-3, 5.4, 3.2, 3, 'flood'); note(0.2, -4.3, 0.57);
boxes.push({ x0: ctxX - 2.48, x1: ctxX - 0.52, z0: ctxZ + 0.62, z1: ctxZ + 1.9, y0: BUILDINGS[3].y, y1: BUILDINGS[3].y + 1.55, lvl: 0, mat: 'prop', b: 3, see: true });
gen('Shed generator', 8.6, 3); plug('tools', -6.2, -4.2, 0.95, 3); plug('charger', 0, -4.55, 0.57, 3); pile('metal', -9, 2, 20); pile('metal', -8.8, -1, 14); pile('scrap', 3, 7, 26); pile('fuel', 8.6, 1.6, 3);
// Pump house, water tower, well.
at(4);
put('steel_frame_shelves_01', 1.6, -1.8, 0, { loot: true }); put('power_box_01', -2, -1.8); put('metal_tool_chest', -1.9, 1.7, 0, { loot: true }); lamp(0, 0, 2.3, 3); note(1.6, -1.7, 1.0);
outside(0.6);
for (const [dx, dz] of [[-2, -2], [2, -2], [-2, 2], [2, 2]]) { const x = TOWER.x + dx, z = TOWER.z + dz; boxes.push({ x0: x - 0.14, x1: x + 0.14, z0: z - 0.14, z1: z + 0.14, y0: groundY(x, z) - 1, y1: groundY(x, z) + 9, lvl: 0, mat: 'tower' }); }
put('wooden_crate_01', TOWER.x + 0.6, TOWER.z - 0.4, 0, { loot: true }); pile('metal', TOWER.x + 4, TOWER.z + 1, 12); pile('wood', -52, -90, 24);
{ DOCK.z = POND.z + 3; let x = POND.x; while (shoreEdge(x, DOCK.z) < 1.3) x -= 0.1; DOCK.x0 = x; DOCK.x1 = x + 14; DOCK.y = POND.y + 0.5; const q = { y0: POND.y - 2.4, y1: DOCK.y, lvl: 0 as const, mat: 'dock', see: true }, [w, d] = DOCK.end; boxes.push({ ...q, x0: x, x1: DOCK.x1, z0: DOCK.z - DOCK.w / 2, z1: DOCK.z + DOCK.w / 2 }, { ...q, x0: DOCK.x1, x1: DOCK.x1 + w, z0: DOCK.z - d / 2, z1: DOCK.z + d / 2 }, { ...q, x0: x - 0.45, x1: x, z0: DOCK.z - DOCK.w / 2, z1: DOCK.z + DOCK.w / 2, y1: DOCK.y - 0.2 }); }
{ const y = groundY(WELL.x, WELL.z); boxes.push({ x0: WELL.x - 1, x1: WELL.x + 1, z0: WELL.z - 1, z1: WELL.z + 1, y0: y - 1, y1: y + 0.85, lvl: 0, mat: 'well', see: true }); }
put('wooden_bucket_01', WELL.x + 1.5, WELL.z + 0.6); note(WELL.x + 1.02, WELL.z - 0.4, 0.88);
outside(0.05);
boxes.push({ x0: DROPBOX.x - 0.45, x1: DROPBOX.x + 0.45, z0: DROPBOX.z - 0.35, z1: DROPBOX.z + 0.35, y0: groundY(DROPBOX.x, DROPBOX.z), y1: groundY(DROPBOX.x, DROPBOX.z) + 1.15, lvl: 0, mat: 'dropbox', see: true });
note(-3.9, 143, 1.25); pile('wood', -9, 120, 14); pile('scrap', 10, 112, 14);
/** Unfinished camps left by people who came before. */
export const CAMPS = [{ x: -96, z: 66 }, { x: 121, z: 55 }, { x: 104, z: -14 }, { x: 186, z: -190 }, { x: -190, z: 182 }, { x: 206, z: 52 }, { x: -105, z: -80 }, { x: 40, z: -100 }, { x: 114, z: 120 }, { x: -150, z: -61 }];
for (const [i, c] of CAMPS.entries()) { outside(i > 2 ? 0.75 : 0.3); put('wooden_crate_01', c.x + 1.5, c.z + 0.6, 0, { loot: true }); put('barrel_03', c.x - 1.8, c.z - 0.6); note(c.x + 1.5, c.z + 0.6, 0.37); pile('scrap', c.x - 2.4, c.z + 1.8, 16); pile('wood', c.x + 2.6, c.z - 1.6, 14); const y = groundY(c.x, c.z) + 0.1; boxes.push({ x0: c.x - 1, x1: c.x + 1, z0: c.z - 2.28, z1: c.z - 2.12, y0: y - 0.4, y1: y + 2.4, lvl: 0, mat: 'ruin' }, { x0: c.x - 3.08, x1: c.x - 2.92, z0: c.z - 2.2, z1: c.z - 0.2, y0: y - 0.4, y1: y + 1.5, lvl: 0, mat: 'ruin' }); }
// Somebody kept a box out on the island, where nothing could reach it without getting wet.
outside(0.6); put('wooden_crate_01', ISLE.x - 0.6, ISLE.z + 0.4, 0, { loot: true }); note(ISLE.x - 0.6, ISLE.z + 0.4, 0.37);
/** One huge stone: its middle, the lowest point of it, and its size. */
export interface Stone { x: number; y: number; z: number; w: number; h: number; d: number; r: number; /** Only to look at. */ small?: boolean }
/** Every group of stones, caves first. */
export const ROCKS: { x: number; z: number; y: number; stones: Stone[] }[] = [];
for (const [n, c] of CAVES.entries()) {
  const r = new Rng(8100 + n), y = groundY(c.x, c.z), stones: Stone[] = [], turn = c.mx !== 0, at = (u: number, v: number): [number, number] => [c.x + (turn ? 0 : u) - c.mx * v, c.z + (turn ? u : 0) - c.mz * v];
  const put1 = (u: number, v: number, w: number, h: number, d: number, up: number, solid: boolean, small = false) => { const [x, z] = at(u, v), [W, D] = turn ? [d, w] : [w, d]; stones.push({ x, z, y: small ? groundY(x, z) + up : y + up, w: W, h, d: D, r: r.range(-0.12, 0.12) + (r.chance(0.5) ? Math.PI : 0), small }); if (solid) boxes.push({ x0: x - W * 0.42, x1: x + W * 0.42, z0: z - D * 0.42, z1: z + D * 0.42, y0: up > 1 ? y + up + 0.15 : y - 1, y1: y + up + h * 0.86, lvl: 0, mat: 'boulder' }); };
  for (const s of [-1, 1]) { put1(s * 3.9, -0.6, 4, r.range(3.6, 4.3), 5, -0.7, true); put1(s * 3.7, 2.9, 4, r.range(3.8, 4.6), 4.6, -0.7, true); put1(s * r.range(5.6, 6.4), r.range(-2.6, -1), 2.2, 1.5, 2.4, -0.35, false, true); }
  put1(0, 5.6, 7.6, 4.8, 4.2, -0.7, true); put1(0.3, 0.2, 8, 3.1, 5.6, 2.2, true); put1(-0.3, 3.9, 8.2, 3.7, 5.8, 2.15, true); put1(r.range(-1.6, 1.6), 2.6, 5.2, 3.2, 4.6, 3.9, true); for (const s of [-1, 1]) { put1(s * 5.7, 2.2, 4.4, r.range(4.2, 5.2), 6, -0.8, true); put1(s * 3.3, 0.9, 3, 1.9, 6.4, 2.3, false); } for (let i = 0; i < 5; i++) put1(r.range(3, 7) * (i % 2 ? 1 : -1), r.range(-6.5, -3.6), r.range(0.6, 1.3), r.range(0.45, 0.9), r.range(0.6, 1.3), -0.15, false, true);
  ROCKS.push({ x: c.x, z: c.z, y, stones }); outside(0.85); const spot = (u: number, v: number) => at(u, v); { const [x, z] = spot(-1, 2.7); put('wooden_crate_01', x, z, 0, { loot: true }); note(x, z, 0.37); } { const [x, z] = spot(1, 2.5); put(n === 1 ? 'metal_tool_chest' : 'cardboard_box_01', x, z, turn ? 1 : 0, { loot: true }); } { const [x, z] = spot(1.1, 0.4); put('vintage_oil_lamp', x, z, 0, { solid: false }); } { const [x, z] = spot(-1, 0.6); pile(n === 2 ? 'metal' : 'scrap', x, z, 18); }
}
for (const [n, t] of TORS.entries()) {
  const r = new Rng(8200 + n), stones: Stone[] = [], big = 3 + Math.floor(r.next() * 3); for (let i = 0; i < big + 7; i++) { const small = i >= big, a = i * 2.4 + r.range(-0.4, 0.4), s = small ? r.range(0.5, 1.3) : t.s * (i ? r.range(0.42, 0.78) : 1), q = i ? small ? t.s * r.range(0.75, 1.25) : t.s * r.range(0.45, 0.72) : 0, x = t.x + Math.cos(a) * q, z = t.z + Math.sin(a) * q, w = s * r.range(0.8, 1), d = s * r.range(0.8, 1), h = s * (small ? r.range(0.55, 0.9) : r.range(0.85, 1.35)), y = groundY(x, z) - h * 0.17; stones.push({ x, z, y, w, h, d, r: Math.floor(r.next() * 2) * Math.PI + r.range(-0.15, 0.15), small }); if (!small) boxes.push({ x0: x - w * 0.42, x1: x + w * 0.42, z0: z - d * 0.42, z1: z + d * 0.42, y0: y - 1, y1: y + h * 0.88, lvl: 0, mat: 'boulder', see: h < 2.4 }); }
  ROCKS.push({ x: t.x, z: t.z, y: groundY(t.x, t.z), stones });
}
/** Something solid out in the open. */
const block = (x0: number, z0: number, x1: number, z1: number, h: number, mat = 'prop', see = h < 1.3) => { const y = groundY((x0 + x1) / 2, (z0 + z1) / 2); boxes.push({ x0, x1, z0, z1, y0: y - 1, y1: y + h, lvl: 0, mat, see }); };
// Chapel: the pews were dragged against the door, and only one side of the room was slept in.
at(5);
put('drawer_cabinet', -5.4, -2.6, 1, { loot: true }); put('wooden_table_02', -4.4, 0, 1); put('cardboard_box_01', -5.4, 2.7, 0, { loot: true }); put('wooden_crate_01', 2.2, -3.1, 0, { loot: true }); put('barrel_stove', 4.9, 2.7); put('wooden_bucket_01', 3.9, 2.9); put('vintage_oil_lamp', -4.4, 0, 0, { dy: 0.8, solid: false });
hide('Under the front pew', -2.4, 2, -2.4, 0.4); for (const [px, pz, w] of [[-2.4, 2, 2.4], [-2.4, -2, 2.4], [-0.6, -2, 2.4], [1.2, 2.1, 2.2], [5.2, -2.1, 2.4]]) boxes.push({ x0: ctxX + px - 0.28, x1: ctxX + px + 0.28, z0: ctxZ + pz - w / 2, z1: ctxZ + pz + w / 2, y0: BUILDINGS[5].y, y1: BUILDINGS[5].y + 0.9, lvl: 0, mat: 'prop', b: 5, see: true });
for (const g of GRAVES) block(g.x - 0.3, g.z - 0.09, g.x + 0.3, g.z + 0.09, g.h);
// Hunting cabin: someone waited here for it, and it came.
at(6);
put('GothicBed_01', -2.6, 1.5, 0); put('wooden_table_02', 2.6, 2.3); put('painted_wooden_stool', 1.7, 1.6); put('barrel_stove', 3.1, -2.3); put('drawer_cabinet', -2.9, -2.5, 0, { loot: true }); put('wooden_crate_02', -0.9, 2.4, 0, { loot: true }); put('Shelf_01', 0.55, 2.62, 2, { loot: true }); put('vintage_oil_lamp', 2.8, 2.3, 0, { dy: 0.8, solid: false });
hide('Under the bed', -2.6, 1.5, -1.3, 0.2); outside(0.6); pile('wood', -102, -146, 20); block(-103.1, -147.6, -102.5, -144.4, 1.1);
// Sawmill: a log is still on the saw.
at(7);
put('metal_tool_chest', 6.9, -3.8, 0, { loot: true }); put('steel_frame_shelves_01', 5.2, -4, 0, { loot: true }); put('wooden_crate_02', -6.8, -3.9, 0, { loot: true }); put('WoodenTable_01', 2.6, -3.9); put('bench_vice_01', 3.1, -3.8, 0, { dy: 0.55 }); put('Barrel_01', 7.4, -2.6); put('metal_jerrycan', 7.4, -1.9);
boxes.push({ x0: ctxX - 5.6, x1: ctxX + 3.4, z0: ctxZ + 0.2, z1: ctxZ + 1.5, y0: BUILDINGS[7].y, y1: BUILDINGS[7].y + 0.95, lvl: 0, mat: 'prop', b: 7, see: true });
hide('Behind the lumber', -3.4, -3.6, -3.4, -2); boxes.push({ x0: ctxX - 5.2, x1: ctxX - 1.6, z0: ctxZ - 3.1, z1: ctxZ - 2.6, y0: BUILDINGS[7].y, y1: BUILDINGS[7].y + 1.25, lvl: 0, mat: 'prop', b: 7, see: true });
outside(0.55); pile('wood', 45, -163.5, 40); pile('scrap', 60.5, -168, 18); pile('metal', 60.6, -174, 12); block(37.4, -164.6, 43.4, -162.4, 1.4); block(52, -165.4, 57, -163.4, 1.1);
// Root cellar: shelves of jars, and a corner where someone hid for a long while.
// Ranger cabin: the radio room with a desk under the window, and a small room to sleep in.
at(9);
put('wooden_table_02', -1.6, 2.75); put('vintage_radio_transceiver', -1.6, 2.75, 0, { dy: 0.8 }); put('painted_wooden_stool', -1.5, 1.75); put('electric_stove', -3.95, -2.9, 0, { loot: true }); put('Shelf_01', -2.4, -3.05, 0, { loot: true }); put('barrel_stove', 0.7, -2.7); put('ArmChair_01', -3.8, 2.4, 1);
put('GothicBed_01', 3.6, -2.15); put('drawer_cabinet', 2.3, 3, 2, { loot: true }); put('metal_toolbox', 4.1, 2.9, 0, { loot: true }); hide('Under the bed', 3.6, -2.15, 2.4, -0.9); lamp(-1.6, 0, 2.4, 4); lamp(3, 0.4, 2.4, 4); lamp(-5.1, -0.4, 2.3, 4, 'flood'); note(-2.1, 2.8, 0.82);
gen('Cabin generator', 2.4, -4.6); plug('radio', -1.6, 2.75, 0.95, 4); plug('stove', -3.95, -2.9, 0.9, 4); plug('charger', -1.1, 2.9, 0.82, 4); pile('fuel', 1.2, -4.5, 2); pile('wood', 5.6, 1, 24); pile('scrap', 5.5, -1.6, 14);
at(8);
put('Shelf_01', -1.5, -2.1, 0, { loot: true }); put('Shelf_01', -0.3, -2.1, 0, { loot: true }); put('wooden_crate_01', -1.3, 1.9, 0, { loot: true }); put('wooden_bucket_01', 0.2, 2.05); put('Barrel_02', 1.4, -1.9);
hide('Behind the barrel', 1.45, -1.3, 0.6, -0.7);
// Earth is heaped against it on every side but the door's.
for (const [x0, z0, x1, z1] of [[-3, -3.5, -2, 3.5], [-2, -3.5, 2, -2.5], [-2, 2.5, 2, 3.5]]) boxes.push({ x0: ctxX + x0, x1: ctxX + x1, z0: ctxZ + z0, z1: ctxZ + z1, y0: BUILDINGS[8].y - 1.5, y1: BUILDINGS[8].y + 1.5, lvl: 0, mat: 'bank' });
// The truck and the mine.
outside(0.7); put('wooden_crate_02', TRUCK.x - 3.6, TRUCK.z + 3.4, 0, { loot: true }); put('metal_toolbox', TRUCK.x + 5.7, TRUCK.z + 1.7, 0, { loot: true }); pile('fuel', TRUCK.x + 1.2, TRUCK.z + 2.4, 2); pile('metal', TRUCK.x - 0.6, TRUCK.z + 2.7, 14); block(TRUCK.x - 5, TRUCK.z - 1.25, TRUCK.x + 5, TRUCK.z + 1.25, 2.3);
outside(0.85); put('metal_tool_chest', MINE.x + 3.1, MINE.z + 2.2, 0, { loot: true }); put('wooden_crate_01', MINE.x - 3.2, MINE.z + 1.4, 1, { loot: true }); put('Barrel_01', MINE.x - 3.4, MINE.z + 2.5); pile('metal', MINE.x + 4.2, MINE.z + 3.6, 24); pile('wood', MINE.x - 4.4, MINE.z + 4.2, 18); block(MINE.x - 3.6, MINE.z - 5, MINE.x + 3.6, MINE.z - 0.4, 3.4); block(MINE.x - 0.5, MINE.z + 1.1, MINE.x + 0.5, MINE.z + 2.7, 1);
// The bunker: one block, and the walls that hold the earth back on both sides of the door. They step down with the slope.
{ const y = groundY(BUNKER.dx - 0.5, BUNKER.z), a = BUNKER.x - BUNKER.w / 2, c = BUNKER.z - BUNKER.d / 2, d = BUNKER.z + BUNKER.d / 2; boxes.push({ x0: a, x1: BUNKER.x + BUNKER.w / 2, z0: c, z1: d, y0: y - 1, y1: y + BUNKER.h, lvl: 0, mat: 'concrete' }); for (const s of [-1, 1]) for (const [p, q, h] of [[0, 1.3, 2.5], [1.3, 2.6, 1.7], [2.6, 4, 0.9]]) { const e = s < 0 ? c : d; boxes.push({ x0: a + 0.6, x1: a + 0.95, z0: Math.min(e + s * p, e + s * q), z1: Math.max(e + s * p, e + s * q), y0: y - 1, y1: y + h, lvl: 0, mat: 'concrete' }); } boxes.push({ x0: a - 0.64, x1: a - 0.08, z0: BUNKER.z - 2.48, z1: BUNKER.z - 1.92, y0: y - 1, y1: y + 0.86, lvl: 0, mat: 'metal' }); }
// Tunnels.
below(0.85);
for (const [m, x, z] of [['wooden_crate_02', 43.2, 5.5], ['Barrel_02', 49, 5.4], ['wooden_crate_01', 40, -35], ['metal_tool_chest', 52.4, -45.4], ['wooden_crate_02', 40.4, -45.4], ['metal_tool_chest', 71.6, -68.8], ['wooden_crate_01', 1.4, -43.6], ['steel_frame_shelves_01', -3.4, -44.1], ['Barrel_01', -5.6, -36.4]] as const) put(m, x, z, 0, { loot: true });
ctxD = 1;
put('wooden_table_02', -2, -71.6); put('drawer_cabinet', -4.8, -72.6, 0, { loot: true }); put('metal_tool_chest', 1, -72.6, 0, { loot: true }); put('steel_frame_shelves_01', 1.6, -68.6, 1, { loot: true }); put('wooden_crate_01', -45.8, -100, 1, { loot: true });
note(-2.2, -71.5, 0.82); note(43.4, 5.6, 0.48); note(51.9, -45.3, 0.67); note(-3.4, -43.9, 1.0); pile('metal', 74.8, -63.6, 16);
hide('Behind the shelves', -4.9, -43.4, -3.8, -42);

// Trunks come last, so everything else keeps its number.
for (const c of containers.filter((q) => q.end === 1)) containers.push({ ...carEnd(c, -1), id: containers.length });

// Fence around the ranch, with the gate gap to the south.
const F = FENCE;
/** Old rail fences that nobody mended: along the road in, and around what was the horse paddock. Stretches of them are gone. */
export const RAILS: [number, number][][] = [[[6.4, 133], [6.2, 125.6]], [[5.9, 120], [5.4, 112], [4.6, 105]], [[-6.4, 133], [-6.6, 128]], [[-7, 118.6], [-7.8, 111], [-8.9, 103], [-10, 96]], [[58, -3], [66, -5], [74, -5.6]], [[80, -1], [85, 7], [85.6, 14]], [[84, 20], [80, 26], [72, 28]], [[64, 27.6], [58.6, 25], [57.4, 19]]]
  .map((l) => l.flatMap((p, i) => { const q = l[i + 1]; if (!q) return [p]; const n = Math.max(1, Math.round(Math.hypot(q[0] - p[0], q[1] - p[1]) / 2.5)); return Array.from({ length: n }, (_, k): [number, number] => [p[0] + (q[0] - p[0]) * k / n, p[1] + (q[1] - p[1]) * k / n]); }) as [number, number][]);
for (const l of RAILS) for (let i = 0; i + 1 < l.length; i++) { const [x0, z0] = l[i], [x1, z1] = l[i + 1], y = groundY((x0 + x1) / 2, (z0 + z1) / 2); boxes.push({ x0: Math.min(x0, x1) - 0.08, x1: Math.max(x0, x1) + 0.08, z0: Math.min(z0, z1) - 0.08, z1: Math.max(z0, z1) + 0.08, y0: y - 1, y1: y + 1.1, lvl: 0, mat: 'rail', see: true, seg: [x0, z0, x1, z1] }); }
/** What stands about in the yard and by the gate: a hay wagon with a broken wheel, a trough with a hand pump, a swing, a washing line, and a stack of posts for a fence nobody finished. */
export const WAGON = { x: 12.2, z: 128.5 }, TROUGH = { x: -11.4, z: 126.5 }, SWING = { x: -17.4, z: 57.5 }, LINE = { x: -31, z: 29.6 }, STACK = { x: 9.2, z: 138.6 };
block(WAGON.x - 1.9, WAGON.z - 0.85, WAGON.x + 1.9, WAGON.z + 0.85, 1.2); block(TROUGH.x - 1, TROUGH.z - 0.38, TROUGH.x + 1, TROUGH.z + 0.38, 0.62); block(STACK.x - 1.1, STACK.z - 0.5, STACK.x + 1.1, STACK.z + 0.5, 0.7); for (const s of [-1, 1]) { block(SWING.x + s * 1.35 - 0.12, SWING.z - 0.12, SWING.x + s * 1.35 + 0.12, SWING.z + 0.12, 2.6, 'post', true); block(LINE.x + s * 3.2 - 0.09, LINE.z - 0.09, LINE.x + s * 3.2 + 0.09, LINE.z + 0.09, 2.1, 'post', true); }
/** Whether something like that is close by. */
const cluttered = (x: number, z: number, m: number) => [[WAGON, 2.2], [TROUGH, 1.6], [SWING, 2.4], [LINE, 3.6], [STACK, 1.5]].some(([p, r]) => Math.hypot((p as { x: number }).x - x, (p as { z: number }).z - z) < (r as number) + m) || RAILS.some((l) => l.some((p, i) => i > 0 && Math.abs(p[0] - x) < 4 + m && Math.abs(p[1] - z) < 4 + m && segDist(x, z, [l[i - 1], p]) < m));
/** Every standing stretch of fence, as a line of posts about 3 m apart. */
export const FENCES: [number, number][][] = [];
{
  let run: [number, number][] = [[GATE.w / 2 + 0.3, F]]; const end = () => { if (run.length > 1) FENCES.push(run); run = []; };
  for (const [x, z] of FENCE_LINE) { if (Math.abs(x) < 4.4 && z > 100) continue; if (GAPS.some((g) => Math.hypot(g.x - x, g.z - z) < g.w / 2 + 1.1)) end(); else run.push([x, z]); } run.push([-GATE.w / 2 - 0.3, F]); end();
}
for (const l of FENCES) for (let i = 0; i + 1 < l.length; i++) { const [x0, z0] = l[i], [x1, z1] = l[i + 1]; boxes.push({ x0: Math.min(x0, x1) - 0.1, x1: Math.max(x0, x1) + 0.1, z0: Math.min(z0, z1) - 0.1, z1: Math.max(z0, z1) + 0.1, y0: -30, y1: 40, lvl: 0, mat: 'fence', see: true, seg: [x0, z0, x1, z1] }); }
/** Whether a spot belongs to one of the places outside the fence, where nothing else may stand. */
export const taken = (x: number, z: number, m: number) => !!buildingAt(x, z, m + 2.5) || rocky(x, z, m) || Math.abs(x - TRUCK.x) < 6 + m && Math.abs(z - TRUCK.z) < 3.4 + m || Math.abs(x - MINE.x) < 4.6 + m && z > MINE.z - 6 - m && z < MINE.z + 6 + m || x > -82 - m && x < -66 + m && z > 157 - m && z < 170 + m || x > 36 - m && x < 62 + m && z > -168 && z < -161 + m || x > 144.5 - m && x < BUNKER.x + 5 + m && Math.abs(z - BUNKER.z) < 5.6 + m;
const inBed = (x: number, z: number, m: number) => [GARDEN, FIELD].some((g) => Math.abs(x - g.x) < g.w / 2 + m && Math.abs(z - g.z) < g.d / 2 + m);
/** How thick the woods are here outside the fence, 0 to 1. Deepest in the north and west. */
export function woods(x: number, z: number) { let w = (0.5 + 0.5 * smooth(0.36, 0.6, fbm(x / 52 + 3, z / 52 + 60, 140, 3)) + 0.2 * smooth(60, -120, x + z * 0.6)) * trait(x, z, 'trees'); for (const c of CLEARINGS) w *= smooth(c.r * 0.82, c.r + 7, Math.hypot(x - c.x, z - c.z)); for (const p of PEAKS) { const h = 1 - Math.hypot(x - p.x, z - p.z) / 46; if (h > 0) w *= 1 - smooth(0, 0.5, h) * 0.86; } return clamp(w, 0, 1); }

/** Kinds of tree. 0 and 1: firs with branches almost to the ground. 2: dead. 3: a pine whose needles start high up. */
/** What became of a tree: most are ordinary, some are saplings, some are giants, some died, some are tall pines with a bare trunk. Taken from its own turn, so nothing else on the map moves. */
function grown(t: Tree) { const u = (t.r * 53.13) % 1, v = (t.r * 91.7) % 1; if (t.k === 2) { if (u < 0.3) t.s *= 0.5; else if (u > 0.85) t.s = 1.5 + v * 0.4; return; } if (u < 0.17) { t.k = 3; t.s = Math.max(0.95, t.s * (1 + v * 0.4)); } else if (u < 0.21) t.k = 2; else if (u < 0.41) t.s = 0.22 + v * v * 0.33; else if (u < 0.47) { t.s = 1.7 + v * 0.45; if (v < 0.75) t.k = 3; } }
/** How much wood is in a tree: thick and tall ones give more, dry dead ones less. */
export function woodIn(t: Tree) { const [wide, tall] = treeSize(t); return Math.round(clamp(15 * Math.pow(wide, 1.3) * Math.sqrt(tall) * (t.k === 2 ? 0.7 : 1), 2, 48)); }
/** How wide and how tall a tree stands. Every one is different: some shot up thin toward the light, some stayed short and full. The trunk you bump into only follows `s`. */
export function treeSize(t: Tree): [number, number] { const a = (t.r * 7.919) % 1, b = (t.r * 23.37) % 1, c = a * a * (3 - 2 * a); return [t.s * (0.8 + b * 0.42) * (1.1 - c * 0.2), Math.min(2.1, t.s * (0.66 + c * 0.86))]; }
// Trees: thick at the edges, scattered inside, never on roads or by buildings.
{
  const r = new Rng(77123), cell = new Map<string, Tree[]>();
  const add = (x: number, z: number, gap: number, s: number, k: number) => {
    const cx = Math.floor(x / 5), cz = Math.floor(z / 5); for (let a = -1; a <= 1; a++) for (let c = -1; c <= 1; c++) for (const t of cell.get(`${cx + a},${cz + c}`) ?? []) if (Math.hypot(t.x - x, t.z - z) < gap) return;
    const t: Tree = { x, z, y: groundY(x, z) - 0.15, s, r: r.range(0, 6.283), k }; s = (grown(t), t.s); if (pondEdge(x, z) < 1.2 && lakeEdge(x, z) > 2 || rocky(x, z, 0.5) || CAMPS.some((c) => Math.hypot(x - c.x, z - c.z) < 5.5)) return; trees.push(t); const key = `${cx},${cz}`; if (!cell.has(key)) cell.set(key, []); cell.get(key)!.push(t);
    if (reach(x, z) < EDGE + 2) boxes.push(t.box = { x0: x - 0.22 * s, x1: x + 0.22 * s, z0: z - 0.22 * s, z1: z + 0.22 * s, y0: t.y - 1, y1: t.y + 12, lvl: 0, mat: 'tree', see: true });
  };
  for (let i = 0; i < 4200; i++) {
    const x = r.range(-F, F), z = r.range(-F, F), far = reach(x, z);
    const grove = fbm(x / 38, z / 38, 40, 3);
    const p = (smooth(92, 146, far) * 0.55 + (grove > 0.56 ? 0.6 : 0.012)) * (Math.hypot(x + 96, z + 52) < 13 ? 0 : 1);
    if (!r.chance(p) || roadDist(x, z) < 5 || Math.hypot(x - EXITS[1].x, z - EXITS[1].z) < 9 || (Math.abs(x) < 9 && z > 128) || inBed(x, z, 3) || Math.abs(far - F) < 1.6) continue;
    if (buildingAt(x, z, 6) || Math.hypot(x - TOWER.x, z - TOWER.z) < 8 || Math.hypot(x - WELL.x, z - WELL.z) < 6 || CAMPS.some((c) => Math.hypot(x - c.x, z - c.z) < 6) || lakeEdge(x, z) < 2 || cluttered(x, z, 1)) continue;
    add(x, z, grove > 0.56 ? 2.9 : 3.4, r.range(0.75, 1.3), r.chance(0.07) ? 2 : r.int(0, 1));
  }
  // The deep woods outside. Old trees stand among thin young ones, close enough that you cannot see far.
  for (let i = 0; i < 60000; i++) {
    const x = r.range(-LAND + 12, LAND - 12), z = r.range(-LAND + 12, LAND - 12), far = reach(x, z); if (far < F + 1.6) continue; const w = far > EDGE ? 0.55 : woods(x, z);
    if (!r.chance(w * 0.95) || roadDist(x, z) < 2.6 || Math.hypot(x - EXITS[1].x, z - EXITS[1].z) < 9 || (Math.abs(x) < 9 && z > 128) || inBed(x, z, 3) || taken(x, z, 4.2) || CAMPS.some((c) => Math.hypot(x - c.x, z - c.z) < 6)) continue; if (far < EDGE) { const g = slope(x, z); if (Math.hypot(g[0], g[1]) > 1.15) continue; }
    const old = r.chance(0.16), young = trait(x, z, 'young'); add(x, z, far > EDGE ? 5.2 : 4.9 - 2 * w, (old ? r.range(1.3, 1.62) : r.range(0.55, 1.2)) * (1 - 0.38 * young), r.chance(trait(x, z, 'dead')) ? 2 : r.int(0, 1));
  }
  for (const [a, b, q, k] of [[-3.4, -1.6, 0.9, 0], [2.8, 2.4, 0.75, 1], [3.6, -2.2, 0.55, 0], [-1.2, 3.4, 0.6, 2]]) add(ISLE.x + a, ISLE.z + b, 1.8, q, k);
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
  const r = new Rng(55217), clear = (x: number, z: number, m: number) => Math.abs(reach(x, z) - F) > 4 && !taken(x, z, m) && !inBed(x, z, 1.5) && roadDist(x, z) > 2.4 + m && !buildingAt(x, z, 2.5 + m) && pondEdge(x, z) > 1.5 + m && !CAMPS.some((c) => Math.hypot(x - c.x, z - c.z) < 5) && Math.hypot(x - TOWER.x, z - TOWER.z) > 6 && Math.hypot(x - WELL.x, z - WELL.z) > 6 && !boxes.some((b) => b.lvl === 0 && x > b.x0 - m - 0.7 && x < b.x1 + m + 0.7 && z > b.z0 - m - 0.7 && z < b.z1 + m + 0.7) && !piles.some((p) => !p.lvl && Math.hypot(p.x - x, p.z - z) < 3) && !digs.some((d) => Math.hypot(d.x - x, d.z - z) < 14);
  const stone = (x: number, z: number, s: number, gap: number, rich: boolean) => { if (!clear(x, z, s * 0.6) || boulders.some((b) => Math.hypot(b.x - x, b.z - z) < gap)) return; const y = groundY(x, z) - 0.12, b: Box = { x0: x - 0.5 * s, x1: x + 0.5 * s, z0: z - 0.5 * s, z1: z + 0.5 * s, y0: y - 1, y1: y + 0.72 * s, lvl: 0, mat: 'boulder', see: true }; boxes.push(b); boulders.push({ x, z, y, s, r: r.range(0, 6.283), box: b, rich }); };
  for (let i = 0; i < 4000 && boulders.length < 26; i++) stone(r.range(-F, F), r.range(-F, F), r.range(0.95, 1.5), 17, false);
  for (const p of PEAKS) for (let i = 0, n = boulders.length; i < 900 && boulders.length < n + (p.h > 30 ? 13 : 8); i++) { const a = r.range(0, 6.283), d = r.range(7, 46), x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d; if (reach(x, z) > EDGE - 3 || groundY(x, z) < p.h * 0.42) continue; const g = slope(x, z); if (Math.hypot(g[0], g[1]) < 0.8 && [[2.5, 0], [-2.5, 0], [0, 2.5], [0, -2.5]].every(([a, b]) => { const q = slope(x + a, z + b); return Math.hypot(q[0], q[1]) < 0.85; })) stone(x, z, r.range(1, 1.5), 6.5, true); }
  for (let i = 0; i < 4000 && digs.length < 24; i++) { const x = r.range(-F, F), z = r.range(-F, F); if (clear(x, z, 0.6)) digs.push({ x, z, y: groundY(x, z), r: r.range(0, 6.283) }); }
  for (let i = 0; i < 4000 && digs.length < 36; i++) { const x = r.range(-EDGE + 6, EDGE - 6), z = r.range(-EDGE + 6, EDGE - 6), g = slope(x, z); if (reach(x, z) > F + 4 && Math.hypot(g[0], g[1]) < 0.4 && clear(x, z, 0.6)) digs.push({ x, z, y: groundY(x, z), r: r.range(0, 6.283) }); }
}

/** Beds for growing potatoes: rows by the farmhouse, and more in the west clearing. */
export const plots: { x: number; z: number; y: number }[] = [];
for (const g of [GARDEN, FIELD]) for (let j = 0; j < Math.floor(g.d / 1.6); j++) for (let i = 0; i < 4; i++) { const x = g.x + (i - 1.5) * 1.5, z = g.z - g.d / 2 + 0.9 + j * 1.6; plots.push({ x, z, y: groundY(x, z) }); }
/** Berry bushes, mostly around the clearings. */
export const bushes: { x: number; z: number; y: number; s: number; r: number }[] = [];
{
  const r = new Rng(90211); for (let i = 0; i < 5000 && bushes.length < 44; i++) {
    const c = r.pick(CLEARINGS), a = r.range(0, 6.283), d = c.r * r.range(0.62, 1.12), wild = r.chance(0.25), x = wild ? r.range(-EDGE + 8, EDGE - 8) : c.x + Math.cos(a) * d, z = wild ? r.range(-EDGE + 8, EDGE - 8) : c.z + Math.sin(a) * d, g = slope(x, z);
    if (reach(x, z) > EDGE - 4 || Math.abs(reach(x, z) - F) < 3 || Math.hypot(g[0], g[1]) > 0.5 || roadDist(x, z) < 2.6 || taken(x, z, 1) || inBed(x, z, 1.6) || buildingAt(x, z, 2) || pondEdge(x, z) < 1.5 || bushes.some((b) => Math.hypot(b.x - x, b.z - z) < 3) || boxes.some((b) => !b.lvl && x > b.x0 - 0.8 && x < b.x1 + 0.8 && z > b.z0 - 0.8 && z < b.z1 + 0.8)) continue;
    bushes.push({ x, z, y: groundY(x, z), s: r.range(0.8, 1.25), r: r.range(0, 6.283) });
  }
}

/** Quiet spots a little way off the trails, where something may be going on that day. */
export const sites: { x: number; z: number; y: number }[] = [];
{
  const r = new Rng(31871), solid = boxes.filter((b) => !b.lvl && b.x1 - b.x0 < 60); for (let i = 0; i < 9000 && sites.length < 26; i++) {
    const home = sites.length < 6, x = r.range(-1, 1) * (home ? 128 : EDGE - 14), z = r.range(-1, 1) * (home ? 128 : EDGE - 14), far = reach(x, z), d = roadDist(x, z), g = slope(x, z); if (home ? far < 45 : far < FENCE + 9) continue;
    if (d < 6 || d > (home ? 40 : 13.9) || Math.hypot(g[0], g[1]) > 0.35 || z > 120 && Math.abs(x) < 20 || inBed(x, z, 4) || taken(x, z, 8) || buildingAt(x, z, 9) || pondEdge(x, z) < 4 || CAMPS.some((c) => Math.hypot(c.x - x, c.z - z) < 24) || sites.some((q) => Math.hypot(q.x - x, q.z - z) < 40) || bushes.some((b) => Math.hypot(b.x - x, b.z - z) < 3) || digs.some((b) => Math.hypot(b.x - x, b.z - z) < 3) || solid.some((b) => x > b.x0 - 1.7 && x < b.x1 + 1.7 && z > b.z0 - 1.7 && z < b.z1 + 1.7)) continue;
    sites.push({ x, z, y: groundY(x, z) });
  }
}

/** Things to find your way by. A post with a painted board stands where trails meet, and its arrow points to the trail that goes home. Where a trail crosses into another part of the valley something tall or white stands beside it. No words on any of them. */
export type WaymarkKind = 'post' | 'arch' | 'cairn' | 'snag';
/** ry: for a post, the way home. For the rest, the way the trail runs. */
export interface Waymark { k: WaymarkKind; x: number; z: number; ry: number; /** The part of the valley it is seen from. */ reg: number }
export const waymarks: Waymark[] = [];
/** Old things in the emptiest stretches: heaps of rock, trunks that came down long ago, bones, and what is left of an older fence. */
export type RelicKind = 'rocks' | 'trunk' | 'bones' | 'posts';
export const relics: { k: RelicKind; x: number; z: number; y: number; ry: number; s: number }[] = [];
{
  const lines = [ROAD, ...TRACKS], HOME: [number, number] = [-6, 52], pts: { x: number; z: number; l: number; to: number; next: [number, number][] }[] = [], first: number[] = [];
  lines.forEach((l, i) => { first.push(pts.length); l.forEach(([x, z], k) => { const n = pts.length; pts.push({ x, z, l: i, to: 1e9, next: [] }); if (k) { const d = Math.hypot(x - pts[n - 1].x, z - pts[n - 1].z); pts[n].next.push([n - 1, d]); pts[n - 1].next.push([n, d]); } }); });
  // Trails join where one of them ends on another.
  lines.forEach((l, i) => { for (const e of [first[i], first[i] + l.length - 1]) pts.forEach((q, j) => { if (q.l === i) return; const d = Math.hypot(q.x - pts[e].x, q.z - pts[e].z); if (d < 6) { pts[e].next.push([j, d]); q.next.push([e, d]); } }); });
  const start = pts.reduce((a, q, i) => Math.hypot(q.x - HOME[0], q.z - HOME[1]) < Math.hypot(pts[a].x - HOME[0], pts[a].z - HOME[1]) ? i : a, 0); pts[start].to = 0; for (let todo = [start]; todo.length;) { const more: number[] = []; for (const i of todo) for (const [j, d] of pts[i].next) if (pts[i].to + d < pts[j].to) { pts[j].to = pts[i].to + d; more.push(j); } todo = more; }
  // Everything solid, by squares of 8 m, so a spot is only held against what is near it.
  const G = 8, grid = new Map<number, Box[]>(), sq = (x: number, z: number) => Math.floor(x / G) * 1000 + Math.floor(z / G); for (const b of boxes) if (!b.lvl && b.x1 - b.x0 < 60) for (let x = Math.floor((b.x0 - 3) / G); x <= Math.floor((b.x1 + 3) / G); x++) for (let z = Math.floor((b.z0 - 3) / G); z <= Math.floor((b.z1 + 3) / G); z++) { const k = x * 1000 + z, l = grid.get(k); if (l) l.push(b); else grid.set(k, [b]); }
  const clear = (x: number, z: number, m: number) => { if (reach(x, z) > EDGE - 3 || Math.abs(reach(x, z) - FENCE) < 3 || grid.get(sq(x, z))?.some((b) => { const w = m + (b.mat === 'fence' ? 1 : 0.5); return x > b.x0 - w && x < b.x1 + w && z > b.z0 - w && z < b.z1 + w; })) return false; if (taken(x, z, m) || inBed(x, z, 1 + m) || pondEdge(x, z) < 1 + m || digs.some((d) => Math.hypot(d.x - x, d.z - z) < 1.6 + m) || bushes.some((b) => Math.hypot(b.x - x, b.z - z) < 1.4 + m) || piles.some((p) => !p.lvl && Math.hypot(p.x - x, p.z - z) < 2.2 + m) || sites.some((q) => Math.hypot(q.x - x, q.z - z) < 3.5 + m) || EXITS.some((e) => Math.hypot(e.x - x, e.z - z) < 7) || waymarks.some((w) => Math.hypot(w.x - x, w.z - z) < 2.5 + m)) return false; const g = slope(x, z); return Math.hypot(g[0], g[1]) < 0.55; };
  const post = (x: number, z: number, r: number, h: number) => { const y = groundY(x, z); boxes.push({ x0: x - r, x1: x + r, z0: z - r, z1: z + r, y0: y - 1, y1: y + h, lvl: 0, mat: 'mark', see: true }); };
  // Where three ways or more meet, away from the houses, where nobody needs telling.
  const forks: { x: number; z: number }[] = []; pts.forEach((p, i) => { const l = lines[p.l], end = i === first[p.l] || i === first[p.l] + l.length - 1; if (!end || Math.hypot(p.x - HOME[0], p.z - HOME[1]) < 40 || reach(p.x, p.z) > EDGE - 6 || !p.next.some(([j]) => pts[j].l !== p.l) || forks.some((f) => Math.hypot(f.x - p.x, f.z - p.z) < 16)) return; forks.push(p); });
  for (const f of forks) {
    const ways = pts.filter((q) => { const d = Math.hypot(q.x - f.x, q.z - f.z); return d > 5 && d < 11; }); if (!ways.length) continue; const home = ways.reduce((a, q) => q.to < a.to ? q : a), ry = Math.atan2(-(home.x - f.x), -(home.z - f.z)); let best: [number, number] | null = null, q = 1e9;
    for (let i = 0; i < 16; i++) for (const d of [2.6, 3.3, 4.2]) { const a = i / 16 * Math.PI * 2, x = f.x + Math.cos(a) * d, z = f.z + Math.sin(a) * d, r = roadDist(x, z); if (r < 1.7 || !clear(x, z, 0.3)) continue; const s = d + Math.abs(r - 2) * 0.5; if (s < q) { q = s; best = [x, z]; } } if (best) { waymarks.push({ k: 'post', x: best[0], z: best[1], ry, reg: regionAt(f.x, f.z) }); post(best[0], best[1], 0.11, 2.1); }
  }
  // Borders. The kinds take turns, so two that are near each other never look the same.
  const KIND: WaymarkKind[] = ['arch', 'snag', 'cairn']; let turn = 0;
  TRACKS.forEach((l, n) => { if (n < 3) return; for (let i = 2; i + 2 < l.length; i++) {
    const [x, z] = l[i], a = regionAt(...l[i - 1]), b = regionAt(x, z); if (a === b || reach(x, z) < FENCE + 8 || waymarks.some((w) => Math.hypot(w.x - x, w.z - z) < 17)) continue; const dx = l[i + 1][0] - l[i - 1][0], dz = l[i + 1][1] - l[i - 1][1], L = Math.hypot(dx, dz), px = -dz / L, pz = dx / L, ry = Math.atan2(dx, dz), k = KIND[turn % 3];
    if (k === 'arch' && [-1, 1].every((s) => clear(x + px * s * 1.9, z + pz * s * 1.9, 0.1))) { waymarks.push({ k, x, z, ry, reg: b }); for (const s of [-1, 1]) post(x + px * s * 1.9, z + pz * s * 1.9, 0.12, 2.8); turn++; continue; }
    const at = [2.6, -2.6, 3.4, -3.4, 4.4, -4.4].map((d): [number, number] => [x + px * d, z + pz * d]).find(([u, v]) => roadDist(u, v) > 1.9 && clear(u, v, 0.45)); if (!at) continue; const q = k === 'arch' ? 'snag' : k; turn++; waymarks.push({ k: q, x: at[0], z: at[1], ry, reg: b }); post(at[0], at[1], q === 'cairn' ? 0.5 : 0.24, q === 'cairn' ? 1.1 : 6);
  } });
  // The barest ground, furthest from anything at all, a piece at a time.
  const r = new Rng(60611), spots: { x: number; z: number; d: number }[] = [], near = new Map<number, { x: number; z: number }[]>(); for (const q of [...trees, ...boulders, ...bushes, ...digs, ...CAMPS, ...waymarks, ...props.filter((p) => !p.lvl), ...sites, ...piles.filter((p) => !p.lvl)]) { const k = sq(q.x, q.z), l = near.get(k); if (l) l.push(q); else near.set(k, [q]); }
  for (let i = 0; i < 2600; i++) { const x = r.range(-EDGE + 8, EDGE - 8), z = r.range(-EDGE + 8, EDGE - 8); const out = reach(x, z); if (out > EDGE - 6 || roadDist(x, z) < 4.5 || (Math.abs(x) < 12 && z > 118)) continue; let d = 16; for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) for (const q of near.get(sq(x, z) + a * 1000 + b) ?? []) d = Math.min(d, Math.hypot(q.x - x, q.z - z)); if (d > (out < FENCE ? 6 : 4) && clear(x, z, 1.7)) spots.push({ x, z, d }); }
  spots.sort((a, b) => b.d - a.d); const many = REGIONS.map(() => 0); for (const q of spots) { if (relics.length >= 28) break; const g = regionAt(q.x, q.z); if (many[g] >= (g ? 3 : 9) || Math.hypot(q.x - HOME[0], q.z - HOME[1]) < 46 || relics.some((o) => Math.hypot(o.x - q.x, o.z - q.z) < 24)) continue; many[g]++; const k = r.pick<RelicKind>(g === 0 ? ['posts', 'bones', 'rocks', 'trunk'] : g === 3 ? ['bones', 'posts', 'rocks'] : g === 7 || g === 6 ? ['rocks', 'rocks', 'bones'] : ['trunk', 'rocks', 'trunk']), s = r.range(0.85, 1.2), ry = r.range(0, Math.PI); relics.push({ k, x: q.x, z: q.z, y: groundY(q.x, q.z), ry, s }); }
  for (const o of relics) { const y = o.y, c = Math.cos(o.ry), n = Math.sin(o.ry), add = (u: number, v: number, w: number, h: number) => { const x = o.x + c * u + n * v, z = o.z - n * u + c * v; boxes.push({ x0: x - w, x1: x + w, z0: z - w, z1: z + w, y0: y - 1, y1: groundY(x, z) + h, lvl: 0, mat: 'prop', see: true }); }; if (o.k === 'rocks') { add(0, 0, 0.75 * o.s, 1 * o.s); add(1.15 * o.s, 0.35, 0.5 * o.s, 0.6 * o.s); } else if (o.k === 'trunk') for (let u = -2.2; u <= 2.3; u += 0.75) add(u * o.s, 0, 0.3, 0.55); else if (o.k === 'posts') for (const u of [-2.6, 0, 2.6]) add(u, 0, 0.09, 1.1); }
}
/** Trees that were down before anybody came: some lie where the wind left them, and near the camps and the sawmill only stumps are left. Different every run. */
export function fallen(r: Rng): { i: number; a: number; left: number }[] {
  const out: { i: number; a: number; left: number }[] = [], ok = trees.map((t, i) => ({ t, i })).filter(({ t }) => t.box && t.s > 0.7 && t.s < 1.7 && !buildingAt(t.x, t.z, 4)), pick = (l: typeof ok, n: number, gap: number, log: boolean) => { for (let k = 0, got = 0; k < 400 && got < n && l.length; k++) { const { t, i } = l[Math.floor(r.next() * l.length)]; if (out.some((o) => o.i === i || Math.hypot(trees[o.i].x - t.x, trees[o.i].z - t.z) < gap)) continue; const a = r.range(0, 6.283); if (log && [3, 6, 9].some((d) => { const x = t.x + Math.sin(a) * d, z = t.z + Math.cos(a) * d; return buildingAt(x, z, 2) || rocky(x, z, 0) || roadDist(x, z) < 2.4 || Math.abs(groundY(x, z) - t.y) > 1.6; })) continue; out.push({ i, a, left: log ? Math.max(3, Math.round(woodIn(t) * r.range(0.35, 0.58))) : 0 }); got++; } };
  pick(ok, 26, 26, true); for (const c of [...CAMPS, { x: BUILDINGS[7].x, z: BUILDINGS[7].z }]) pick(ok.filter(({ t }) => Math.hypot(t.x - c.x, t.z - c.z) < 19), 4, 2.5, false); return out;
}
