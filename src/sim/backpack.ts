import { LOOT, MATS, POUCH_WEIGHT, type LootId, type MatId } from '../data/balance';
export const slotsUsed = (items: readonly LootId[]) => items.reduce((n, i) => n + LOOT[i].slots, 0);
export const lootValue = (items: readonly LootId[]) => items.reduce((n, i) => n + LOOT[i].value, 0);
export const canCarry = (items: readonly LootId[], add: LootId, slots: number) => slotsUsed(items) + LOOT[add].slots <= slots;
export function addLoot(items: LootId[], add: LootId, slots: number): boolean { if (!canCarry(items, add, slots)) return false; items.push(add); return true; }
export type Pouch = Record<MatId, number>;
export const pouchWeight = (p: Pouch) => (Object.keys(MATS) as MatId[]).reduce((n, m) => n + p[m] * MATS[m].weight, 0);
/** Adds as much as fits and returns how many were taken. */
export function addMaterial(p: Pouch, m: MatId, n: number): number { const room = Math.floor((POUCH_WEIGHT - pouchWeight(p)) / MATS[m].weight + 1e-6); const take = Math.max(0, Math.min(n, room)); p[m] += take; return take; }
