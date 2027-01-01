import { GEAR, LOOT, MATS, type GearId, type LootId, type MatId } from '../data/balance';
import { Rng, hash } from '../core/rng';
import { containers } from './layout';

/** What can turn up in containers and in the ground. Some loot only comes from hunting and mining. */
export const LOOT_IDS = (Object.keys(LOOT) as LootId[]).filter((id) => LOOT[id].weight > 0);
/** What a container can hold: loot, or something useful for tonight. */
export type Find = LootId | MatId | 'fuel' | Exclude<GearId, 'rifle'>;
export const isFind = (k: unknown): k is Find => typeof k === 'string' && (k === 'fuel' || Object.hasOwn(LOOT, k) || Object.hasOwn(MATS, k) || Object.hasOwn(GEAR, k));
/** What a kitchen shelf holds, and how often. */
const PANTRY: [Find, number][] = [['beans', 5], ['peaches', 3], ['crackers', 3], ['water', 4], ['cola', 2], ['jerky', 2], ['apple', 2], ['chocolate', 2], ['coffee', 1], ['soup', 4], ['honey', 1]];
export const lootOdds = (danger: number, night: number) => LOOT_IDS.map((id) => LOOT[id].weight * Math.max(0.05, 1 + LOOT[id].danger * (danger * 5 + Math.min(night, 10) * 0.35)));
export const rollLoot = (r: Rng, danger: number, night: number): LootId => LOOT_IDS[r.weighted(lootOdds(danger, night))];

/** Contents of one container on one night. Depends only on its arguments. */
export function fillContainer(seed: number, id: number, night: number): Find[] {
  const c = containers[id], r = new Rng(hash('loot', seed, id, night)), out: Find[] = [];
  if (night > 0 && r.chance(0.4)) return out; // not everything is restocked
  const n = r.weighted([14, 46, 30, 10 + c.danger * 14]);
  for (let i = 0; i < n; i++) out.push(rollLoot(r, c.danger, night));
  const kitchen = c.kind === 'electric_stove' || c.name === 'Shelves' || c.name === 'Shelf' || c.name === 'Crate';
  if (r.chance(kitchen ? 0.6 : 0.17)) out.push(PANTRY[r.weighted(PANTRY.map((q) => q[1]))][0]);
  if (r.chance(0.26)) out.push(r.pick(['batteries', 'oldcell', 'oldcell', 'flare', 'fuel', 'medkit', 'rag', 'rag', 'tablets', 'painkiller'] as const));
  if (!kitchen && r.chance(0.2)) out.push('fabric');
  if (r.chance(0.05 + c.danger * 0.05)) out.push(r.pick(['pistolAmmo', 'shells'] as const));
  if (kitchen && r.chance(0.13)) out.push('seeds');
  return out;
}
