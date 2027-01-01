/** Everything about pay in one place: what a night is worth, whose money the pot is, and what goes home with you.
 *
 *  A stay is a row of nights. Each one pays more than the last. Whoever walks out takes their share as it stands and starts again at the first night next time. Whoever dies takes nothing: not the pot, not what they found, not the gear they brought. What was at home before the stay is never touched. */
import { nightPay, type Gear } from '../data/balance';
/** Nights in a row behind you. A stay has no other counter, so putting a run away and picking it up again can never bring one back. */
export const streak = (night: number) => Math.max(0, night - 1);
/** What the coming night adds to the pot, and the one after a fresh start, which is what leaving or dying sets it back to. */
export const nextPay = (night: number) => nightPay(streak(night) + 1), FRESH = nightPay(1);
/** Money made this stay. It is only safe once someone walks out with it. */
export class Pot {
  total = 0; atSunrise = 0; /** What each person already took out of their own share at the bunker. */ spent: Record<number, number> = {};
  add(n: number) { this.total += Math.max(0, Math.round(n)); }
  /** Called at each sunrise, after night pay is added. */
  sunrise() { this.atSunrise = this.total; }
  /** What belongs to this person right now. Everyone gets the same, less what they spent themselves, so nobody can spend a friend's part. The last one left has it all. */
  share(id: number, all: readonly number[], of = this.total): number { if (!all.includes(id)) return 0; if (all.length < 2) return of; const out = all.reduce((n, k) => n + (this.spent[k] ?? 0), 0); return Math.max(0, Math.min(of, Math.floor((of + out) / all.length) - (this.spent[id] ?? 0))); }
  /** What a lost host would pay out: the same, but only from what was there at sunrise. */
  safe(id: number, all: readonly number[]) { return this.share(id, all, Math.min(this.total, this.atSunrise)); }
  /** Somebody new comes in. What is in the pot was earned without them, so their part starts at nothing and nobody else's gets smaller. */
  join(id: number, all: readonly number[]) { if (!all.length) return; const out = all.reduce((n, k) => n + (this.spent[k] ?? 0), 0); this.spent[id] = Math.ceil((this.total + out) / all.length); }
  /** Pays for something out of one person's share. */
  spend(id: number, all: readonly number[], n: number): boolean { if (n < 0 || this.share(id, all) < n) return false; this.total -= n; this.spent[id] = (this.spent[id] ?? 0) + n; return true; }
  /** One person walks out with their share. */
  leave(id: number, all: readonly number[]): number { const n = this.share(id, all); this.total -= n; delete this.spent[id]; return n; }
}
export type Ending = 'left' | 'dead' | 'lost' | 'quit';
/** What comes home. `lost` is when the device running the game went away, which is nobody's fault, so that pays the share from the last sunrise. */
export function comesHome(how: Ending, share: number, gear: Gear): { cash: number; gear: Gear | null } { return how === 'left' || how === 'lost' ? { cash: Math.max(0, Math.floor(share)), gear } : { cash: 0, gear: null }; }
