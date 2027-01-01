/** Everything on the map that has a name. A spot is only drawn in ink, with its name, once somebody in the group has been there. */
import { BUILDINGS, BUNKER, CAMPS, CAVES, TORS, DROPBOX, EXITS, FENCE, FIELD, GARDEN, GATE, MINE, PEAKS, POND, REGIONS, TOWER, TRUCK, WELL, reach, regionAt } from './layout';
export type SpotKind = 'gate' | 'out' | 'house' | 'barn' | 'bunk' | 'shed' | 'pump' | 'chapel' | 'cabin' | 'mill' | 'cellar' | 'mine' | 'truck' | 'tower' | 'well' | 'pond' | 'garden' | 'camp' | 'cave' | 'rocks' | 'peak' | 'box' | 'bunker' | 'region';
/** r: how close counts as having been there. rank: who gets the room when names are in each other's way, 0 first. */
export interface Spot { id: number; k: SpotKind; name: string; x: number; z: number; r: number; rank: number; /** Known from the start, so nobody gets lost. */ known?: boolean; /** Which building, or which part of the valley. */ i?: number }
const KIND: SpotKind[] = ['house', 'barn', 'bunk', 'shed', 'pump', 'chapel', 'cabin', 'mill', 'cellar', 'cabin'], list: Omit<Spot, 'id'>[] = [
  { k: 'gate', name: 'Gate', x: GATE.x, z: GATE.z, r: 9, rank: 0, known: true }, { k: 'house', name: BUILDINGS[0].name, x: BUILDINGS[0].x, z: BUILDINGS[0].z, r: 14, rank: 0, known: true, i: 0 },
  { k: 'out', name: 'Old road out', x: EXITS[1].x, z: EXITS[1].z, r: 14, rank: 1, known: true }, { k: 'box', name: 'Drop box', x: DROPBOX.x, z: DROPBOX.z, r: 6, rank: 1, known: true },
  ...BUILDINGS.slice(1).map((b) => ({ k: KIND[b.i], name: b.name, x: b.x, z: b.z, r: Math.max(b.w, b.d) / 2 + 6, rank: b.i === 1 || b.i === 5 || b.i === 7 ? 2 : 3, known: b.i === 5 || b.i === 7, i: b.i })),
  { k: 'tower', name: 'Water tower', x: TOWER.x, z: TOWER.z, r: 11, rank: 3 }, { k: 'well', name: 'Old well', x: WELL.x, z: WELL.z, r: 10, rank: 4 }, { k: 'mine', name: 'Old mine', x: MINE.x, z: MINE.z, r: 13, rank: 3 }, { k: 'truck', name: 'Wrecked truck', x: TRUCK.x, z: TRUCK.z, r: 13, rank: 3 },
  { k: 'pond', name: 'Stillwater', x: POND.x, z: POND.z, r: POND.r * 1.2 + 6, rank: 3 }, { k: 'garden', name: 'Garden', x: GARDEN.x, z: GARDEN.z, r: 9, rank: 6 }, { k: 'garden', name: 'Old field', x: FIELD.x, z: FIELD.z, r: 10, rank: 4 },
  ...CAMPS.map((c) => { const p = PEAKS.find((q) => Math.hypot(q.x - c.x, q.z - c.z) < 12); return { k: (p ? 'peak' : 'camp') as SpotKind, name: p ? (REGIONS.some((q) => q.name === p.name) ? 'Summit' : p.name) : 'Camp', x: c.x, z: c.z, r: 11, rank: p ? 4 : 5 }; }),
  ...CAVES.map((c) => ({ k: 'cave' as SpotKind, name: c.name, x: c.x, z: c.z, r: 10, rank: 4 })), ...TORS.map((c) => ({ k: 'rocks' as SpotKind, name: c.name, x: c.x, z: c.z, r: 12, rank: 6 })),
  { k: 'bunker', name: 'Bunker', x: BUNKER.dx, z: BUNKER.dz, r: 13, rank: 2 },
  ...REGIONS.map((q, i) => ({ k: 'region' as SpotKind, name: q.name, x: q.x, z: q.z, r: 0, rank: 2, known: i === 0, i })),
];
export const SPOTS: Spot[] = list.map((s, id) => ({ ...s, id }));
const REGION0 = SPOTS.findIndex((s) => s.k === 'region');
/** The spot that stands for a part of the valley. */
export const regionSpot = (i: number) => REGION0 + i;
/** Every spot somebody standing here has been to. A border only counts once you are properly across. */
export function spotsAt(x: number, z: number): number[] { const out: number[] = []; for (const s of SPOTS) if (s.r && Math.abs(s.x - x) < s.r && Math.abs(s.z - z) < s.r && Math.hypot(s.x - x, s.z - z) < s.r) out.push(s.id); if (reach(x, z) > FENCE + 5) out.push(regionSpot(regionAt(x, z))); return out; }
