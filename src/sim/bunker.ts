/** The man behind the steel door. He never comes out, he never says his name, and he sells a few things through a slit. */
import { GEAR, type GearId } from '../data/balance';
import { Rng, hash } from '../core/rng';
import { BUNKER } from './layout';
import type { Sim } from './run';
/** One line for each thing he may have. n: how many are on the shelf, least and most. odds: how likely it is there at all. price: only for things that cannot be bought at home. */
export const WARES: { k: GearId; n: [number, number]; odds: number; price?: number }[] = [
  { k: 'bandage', n: [2, 4], odds: 1, price: 20 }, { k: 'medkit', n: [1, 2], odds: 0.75 }, { k: 'batteries', n: [2, 4], odds: 1 }, { k: 'flare', n: [1, 3], odds: 0.85 }, { k: 'lure', n: [1, 2], odds: 0.7, price: 20 },
  { k: 'meal', n: [1, 2], odds: 0.8, price: 25 }, { k: 'seeds', n: [1, 2], odds: 0.5 }, { k: 'axe', n: [1, 1], odds: 0.5 }, { k: 'spade', n: [1, 1], odds: 0.4 }, { k: 'pick', n: [1, 1], odds: 0.4 }, { k: 'flashlight', n: [1, 1], odds: 0.35 },
  { k: 'pistolAmmo', n: [1, 3], odds: 0.85 }, { k: 'shells', n: [1, 2], odds: 0.65 }, { k: 'rifleAmmo', n: [1, 2], odds: 0.5 }, { k: 'pistol', n: [1, 1], odds: 0.3 }, { k: 'shotgun', n: [1, 1], odds: 0.12 },
  { k: 'beans', n: [1, 3], odds: 0.9 }, { k: 'water', n: [1, 3], odds: 0.9 }, { k: 'coffee', n: [1, 2], odds: 0.5 }, { k: 'chocolate', n: [1, 2], odds: 0.4 }, { k: 'longcell', n: [1, 1], odds: 0.35 },
  { k: 'tablets', n: [1, 1], odds: 0.4 }, { k: 'painkiller', n: [1, 1], odds: 0.35 }, { k: 'patch', n: [1, 1], odds: 0.35 }, { k: 'horn', n: [1, 1], odds: 0.45 }, { k: 'banger', n: [1, 2], odds: 0.5, price: 25 }, { k: 'arrows', n: [1, 2], odds: 0.4, price: 20 }, { k: 'knife', n: [1, 1], odds: 0.3 },
];
/** Next to the prices at home: a bit dearer by day, a good deal dearer at night, when he does not like opening up. */
export const MARKUP = { day: 1.3, night: 1.9 }, /** What he gives for loot, next to the drop box. */ TRADE = 0.75, /** How near you must stand, and how near the creature may be before the slit shuts. */ REACH = 3, SCARED = 45;
export interface Stock { k: GearId; left: number; price: number }
const five = (v: number) => Math.max(5, Math.ceil(v / 5 - 1e-9) * 5);
export const bunkerPrice = (k: GearId, night: boolean) => five((GEAR[k].price || WARES.find((w) => w.k === k)?.price || 20) * (GEAR[k].price ? (night ? MARKUP.night : MARKUP.day) : night ? 1.5 : 1));
/** What is on the shelf on one day. The same for everyone, from the seed alone. */
export function stockOn(seed: number, day: number, night = false): Stock[] { const out: Stock[] = []; for (const w of WARES) { const r = new Rng(hash('wares', seed, day, w.k)); if (r.next() < w.odds) out.push({ k: w.k, left: r.int(w.n[0], w.n[1]), price: bunkerPrice(w.k, night) }); } return out; }
export const nearShop = (x: number, z: number, m = REACH) => Math.hypot(x - BUNKER.dx, z - BUNKER.dz) < m;
/** The creature is close enough that he holds his breath. */
export const scared = (s: Sim) => s.rake.active && !s.rake.lvl && Math.hypot(s.rake.x - BUNKER.x, s.rake.z - BUNKER.z) < SCARED;
export const shopOpen = (s: Sim) => s.shut <= 0 && !scared(s);
