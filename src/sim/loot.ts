import { LOOT, type LootId } from '../data/balance';
import { Rng, hash } from '../core/rng';
import { containers } from './layout';

/** What can turn up in containers and in the ground. Some loot only comes from hunting and mining. */
export const LOOT_IDS = (Object.keys(LOOT) as LootId[]).filter((id) => LOOT[id].weight > 0);
/** What a container can hold: loot, or something useful for tonight. */
export type Find = LootId | 'food' | 'batteries' | 'medkit' | 'flare' | 'fuel' | 'pistolAmmo' | 'shells' | 'seeds';
export const lootOdds = (danger: number, night: number) => LOOT_IDS.map((id) => LOOT[id].weight * Math.max(0.05, 1 + LOOT[id].danger * (danger * 5 + Math.min(night, 10) * 0.35)));
export const rollLoot = (r: Rng, danger: number, night: number): LootId => LOOT_IDS[r.weighted(lootOdds(danger, night))];

/** Contents of one container on one night. Depends only on its arguments. */
export function fillContainer(seed: number, id: number, night: number): Find[] {
  const c = containers[id], r = new Rng(hash('loot', seed, id, night)), out: Find[] = [];
  if (night > 0 && r.chance(0.4)) return out; // not everything is restocked
  const n = r.weighted([14, 46, 30, 10 + c.danger * 14]);
  for (let i = 0; i < n; i++) out.push(rollLoot(r, c.danger, night));
  const kitchen = c.kind === 'electric_stove' || c.name === 'Shelves' || c.name === 'Shelf' || c.name === 'Crate';
  if (r.chance(kitchen ? 0.45 : 0.14)) out.push('food');
  if (r.chance(0.2)) out.push(r.pick(['batteries', 'batteries', 'flare', 'fuel', 'medkit'] as const));
  if (r.chance(0.05 + c.danger * 0.05)) out.push(r.pick(['pistolAmmo', 'shells'] as const));
  if (kitchen && r.chance(0.13)) out.push('seeds');
  return out;
}
