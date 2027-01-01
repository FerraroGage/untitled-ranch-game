/** What each class can do that nobody else can. Every number about classes lives here, and the rules only ever ask these functions, so the page that explains a class and the game that plays it cannot drift apart. */
import type { ClassId } from './looks';
import { PLAYER, type BoostId, type WorkId } from './balance';
export interface Perk {
  /** Forces a locked door as quietly as opening one, and leaves it whole. */ locks: boolean; /** Extra backpack spaces. */ slots: number;
  /** Share of the usual material a piece costs, rounded up. */ build: number; /** Times for chopping, digging and mining, searching, helping someone up. Below 1 is quicker. */ work: number; search: number; revive: number;
  /** How fast this one runs next to everyone else. */ pace: number; /** What healing is worth. */ heal: number;
  /** Gets up alone, once a run. */ rises: boolean; /** Mends a seized generator cheaper and faster, and makes workbench things anywhere. */ fixes: boolean; anywhere: boolean;
  /** Meters within which the compass gives the creature away while crouched and still. */ sense: number; /** How long a hit keeps it away. */ scare: number; /** Bandages of health beyond the usual three. */ extra: number;
}
const PLAIN: Perk = { locks: false, slots: 0, build: 1, work: 1, search: 1, revive: 1, pace: 1, heal: 1, rises: false, fixes: false, anywhere: false, sense: 0, scare: 1, extra: 0 };
export const PERKS: Record<ClassId, Perk> = {
  caretaker: { ...PLAIN, locks: true, slots: 2 },
  hand: { ...PLAIN, build: 0.75, work: 0.6, extra: 1 },
  scout: { ...PLAIN, pace: 1.05, search: 0.6 },
  medic: { ...PLAIN, rises: true, revive: 0.5, heal: 1.5 },
  mechanic: { ...PLAIN, fixes: true, anywhere: true },
  hunter: { ...PLAIN, sense: 30, scare: 1.3 },
};
export const perk = (cls: ClassId | undefined): Perk => PERKS[cls ?? 'caretaker'] ?? PERKS.caretaker;
/** All the health somebody can have: three bandages, more for some classes, and one more while painkillers work. */
export const fullHealth = (p: Perk, boost: Partial<Record<BoostId, number>>) => PLAYER.health * (1 + (p.extra + (boost.tough ? 1 : 0)) / 3);
/** What a piece costs this class. Taking it apart pays back a share of this, never of the full price, or building would make material out of nothing. */
export const priceOf = (p: Perk, cost: number) => Math.ceil(cost * p.build - 1e-9);
/** Garden beds are not hard work, so the ranch hand turns soil like anyone else. */
export const workTime = (p: Perk, k: WorkId) => k === 'till' ? 1 : p.work;
/** How good a workbench counts as being here: none, a worn-out one, or one somebody built. */
export const benchFor = (p: Perk, bench: 0 | 1 | 2): 0 | 1 | 2 => p.anywhere ? 2 : bench;
/** Without a bench under it, bench work takes half as long again. Simple things take the same time for everyone. */
export const makeTime = (p: Perk, needs: 0 | 1 | 2, bench: 0 | 1 | 2) => needs > bench && p.anywhere ? 1.5 : 1;
/** Getting up alone: seconds on the ground, and the share of a bandage of health it leaves. */
export const RISE = { time: 12, health: 0.5 };
/** Mending a seized generator. Anybody can, but somebody who knows engines needs far less for it. */
export const MEND = { metal: 6, time: 9 }, mendCost = (p: Pick<Perk, 'fixes'>) => p.fixes ? 2 : MEND.metal, mendTime = (p: Pick<Perk, 'fixes'>) => p.fixes ? 4 : MEND.time;
