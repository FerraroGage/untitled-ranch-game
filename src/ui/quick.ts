/** Three things within reach, on top of the backpack, and the little "+3 Metal" notes for whatever just landed in it. */
import { EAT, GEAR, GEAR_IDS, GUNS, GUN_IDS, HEAL, LOOT, MATS, MAT_IDS, THROWS, type Gear, type GearId, type LootId } from '../data/balance';
import type { Self } from '../net/protocol';
export type Slot = GearId | 'torch' | '';
export const QUICK = 3;
const has = (g: Gear, k: string) => k === 'torch' ? !g.flashlight : !!k && (g[k as GearId] ?? 0) > 0;
export const canQuick = (k: string) => k === 'torch' || k === 'flashlight' || ['heal', 'eat', 'light', 'throw', 'boost', 'gun'].includes(GEAR[k as GearId]?.kind) || (THROWS as readonly string[]).includes(k);
/** What sits in the three slots. What you chose stays as long as you own it. Gaps fill themselves: a weapon, a light, something for wounds. */
export function quickSlots(g: Gear, chosen: readonly string[]): Slot[] {
  const out: Slot[] = Array.from({ length: QUICK }, (_, i) => (chosen[i] && canQuick(chosen[i]) && has(g, chosen[i]) ? chosen[i] : '') as Slot), guns = [...GUN_IDS].map((i) => GUNS[i].gear), heal = Object.keys(HEAL).reverse(), eat = Object.keys(EAT);
  // The better light takes the place of the old one.
  for (let i = 0; i < QUICK; i++) if (chosen[i] === 'torch' && g.flashlight && !out.includes('flashlight')) out[i] = 'flashlight';
  const want: string[][] = [guns, [g.flashlight ? 'flashlight' : 'torch'], heal, eat, GEAR_IDS.filter(canQuick)]; for (let i = 0; i < QUICK; i++) { if (out[i]) continue; for (const l of [want[i], ...want]) { const k = l.find((q) => has(g, q) && !out.includes(q as Slot)); if (k) { out[i] = k as Slot; break; } } } return out;
}
/** Puts a thing in one slot, and moves it if it was in another. */
export function putQuick(now: readonly string[], k: string, i: number): string[] { const l = [0, 1, 2].map((q) => now[q] ?? ''), was = l.indexOf(k); if (was >= 0) l[was] = l[i]; l[i] = k; return l; }
type Bag = Pick<Self, 'pouch' | 'gear' | 'items' | 'fuel'>;
/** Everything carried, counted, so two moments can be compared. */
export function tally(b: Bag): Map<string, number> { const m = new Map<string, number>(); for (const k of MAT_IDS) m.set(k, b.pouch[k]); for (const k of GEAR_IDS) m.set(k, b.gear[k]); for (const i of b.items) m.set(i, (m.get(i) ?? 0) + 1); m.set('fuel', b.fuel); return m; }
export const gained = (was: Map<string, number>, now: Map<string, number>): [string, number][] => [...now].map(([k, n]) => [k, n - (was.get(k) ?? 0)] as [string, number]).filter(([, n]) => n > 0);
export const gotName = (k: string) => k === 'fuel' ? 'Fuel can' : k in MATS ? MATS[k as 'wood'].name : k in LOOT ? LOOT[k as LootId].name : GEAR[k as GearId]?.name ?? k;
