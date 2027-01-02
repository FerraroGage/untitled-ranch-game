/** Every number worth tuning lives here. */
import { hash } from '../core/rng';
export const TIME = { day: 480, night: 270 };

export const NIGHT_PAY = [100, 200, 350, 550, 800];
export const NIGHT_PAY_STEP = 250;
export function nightPay(night: number): number {
  if (night < 1) return 0;
  if (night <= NIGHT_PAY.length) return NIGHT_PAY[night - 1];
  return NIGHT_PAY[NIGHT_PAY.length - 1] + NIGHT_PAY_STEP * (night - NIGHT_PAY.length);
}

export type LootId = 'copper' | 'tools' | 'radio' | 'watch' | 'rifle' | 'gold' | 'hide' | 'silver' | 'oldpistol' | 'oldshot' | 'finehide' | 'harepelt' | 'whitepelt';
/** weight: base odds. danger: how much the odds grow with location danger and night. */
export const LOOT: Record<LootId, { name: string; slots: number; value: number; weight: number; danger: number }> = {
  copper: { name: 'Scrap copper', slots: 1, value: 5, weight: 50, danger: -0.25 },
  tools: { name: 'Tools', slots: 2, value: 25, weight: 30, danger: -0.05 },
  radio: { name: 'Old radio', slots: 2, value: 40, weight: 12, danger: 0.25 },
  watch: { name: 'Watch', slots: 1, value: 75, weight: 8, danger: 0.4 },
  rifle: { name: 'Damaged antique rifle', slots: 4, value: 220, weight: 1.6, danger: 1.0 },
  gold: { name: 'Gold bar', slots: 3, value: 400, weight: 0.4, danger: 1.6 },
  // Worth money as they are, and they still fire a few times. Fixed at a workbench they beat anything you can put together yourself.
  oldpistol: { name: 'Damaged pistol', slots: 2, value: 60, weight: 3, danger: 0.45 },
  oldshot: { name: 'Damaged shotgun', slots: 4, value: 120, weight: 1.8, danger: 0.8 },
  // Never lying in a drawer: one comes off an animal, the other out of the rock up on the mountains.
  hide: { name: 'Hide', slots: 3, value: 35, weight: 0, danger: 0 },
  silver: { name: 'Silver', slots: 2, value: 30, weight: 0, danger: 0 },
  // Only a proper knife takes these off in one piece.
  finehide: { name: 'Clean hide', slots: 3, value: 55, weight: 0, danger: 0 },
  harepelt: { name: 'Hare pelt', slots: 1, value: 12, weight: 0, danger: 0 },
  // From the white fox, which only lives where the snow lies.
  whitepelt: { name: 'White fox pelt', slots: 1, value: 110, weight: 0, danger: 0 },
};
export const BACKPACK_SLOTS = 12;

export type MatId = 'scrap' | 'wood' | 'metal' | 'fabric' | 'stone';
/** from: where to look for it, for anyone who is short of it. */
export const MATS: Record<MatId, { name: string; weight: number; from: string }> = {
  scrap: { name: 'Scrap', weight: 1, from: 'scrap heaps, old tires and buckets' }, wood: { name: 'Wood', weight: 1.5, from: 'woodpiles, pallets, crates and trees' }, metal: { name: 'Metal', weight: 2.5, from: 'metal piles, drums, roof sheets and rusty boulders' },
  fabric: { name: 'Fabric', weight: 0.6, from: 'sacks, rags, old chairs and mattresses' }, stone: { name: 'Stone', weight: 2, from: 'cinder blocks, boulders and loose soil' },
};
export const MAT_IDS = Object.keys(MATS) as MatId[];
export type Mats = Record<MatId, number>;
export const NO_MATS: Mats = { scrap: 0, wood: 0, metal: 0, fabric: 0, stone: 0 };
export const POUCH_WEIGHT = 900;

export type GearId = 'rod' | 'fish' | 'trout' | 'axe' | 'spade' | 'pick' | 'knife' | 'flashlight' | 'oldcell' | 'batteries' | 'longcell' | 'flare' | 'rag' | 'bandage' | 'medkit' | 'tablets' | 'painkiller' | 'patch' | 'beans' | 'peaches' | 'jerky' | 'crackers' | 'apple' | 'chocolate' | 'water' | 'cola' | 'coffee' | 'potato' | 'meat' | 'meal' | 'soup' | 'honey' | 'berry' | 'baked' | 'stew' | 'tea' | 'seeds' | 'scent' | 'call' | 'bait' | 'lure' | 'banger' | 'flashpot' | 'horn' | 'spear' | 'bow' | 'crossbow' | 'arrows' | 'pipegun' | 'boltgun' | 'pistol' | 'pistolAmmo' | 'shotgun' | 'shells' | 'rifle' | 'rifleAmmo';
export type GearKind = 'tool' | 'light' | 'heal' | 'boost' | 'eat' | 'hunt' | 'throw' | 'gun';
/** `made` things cannot be bought. You put them together on the ranch, or find them there. `stays` things are rough work: they fall apart before you are home, so only mended guns go with you. */
export const GEAR: Record<GearId, { name: string; price: number; gives: number; max: number; note: string; kind: GearKind; made?: boolean; found?: boolean; stays?: boolean }> = {
  axe: { name: 'Axe', price: 30, gives: 1, max: 1, note: 'Cuts down trees for wood', kind: 'tool' },
  spade: { name: 'Shovel', price: 25, gives: 1, max: 1, note: 'Digs up what is buried, and turns garden beds', kind: 'tool' },
  pick: { name: 'Pickaxe', price: 45, gives: 1, max: 1, note: 'Breaks boulders for metal and stone. High up, for silver', kind: 'tool' },
  rod: { name: 'Fishing rod', price: 25, gives: 1, max: 1, note: 'Cast it into the lake, and pull when the float goes under', kind: 'tool' },
  knife: { name: 'Skinning knife', price: 35, gives: 1, max: 1, note: 'Cleaner hides, more meat, and quicker', kind: 'tool' },
  flashlight: { name: 'Good flashlight', price: 50, gives: 1, max: 1, note: 'Brighter, reaches farther', kind: 'light' },
  oldcell: { name: 'Used batteries', price: 0, gives: 1, max: 27, note: 'Not quite half a charge', kind: 'light', made: true, found: true },
  batteries: { name: 'Batteries', price: 15, gives: 1, max: 27, note: 'One full charge', kind: 'light' },
  longcell: { name: 'Long-life batteries', price: 40, gives: 1, max: 12, note: 'One charge that lasts twice as long', kind: 'light' },
  flare: { name: 'Flare', price: 25, gives: 1, max: 27, note: 'Burns for 40 seconds', kind: 'light' },
  rag: { name: 'Clean rag', price: 0, gives: 1, max: 12, note: 'Gives back half a bandage of health', kind: 'heal', made: true },
  bandage: { name: 'Bandage', price: 0, gives: 1, max: 12, note: 'Gives back one bandage of health', kind: 'heal', made: true },
  medkit: { name: 'Medkit', price: 60, gives: 1, max: 10, note: 'Gives back all three bandages', kind: 'heal' },
  tablets: { name: 'Energy tablets', price: 60, gives: 1, max: 6, note: 'For two minutes, running tires you half as fast', kind: 'boost' },
  painkiller: { name: 'Painkillers', price: 90, gives: 1, max: 6, note: 'One more bandage of health for two minutes', kind: 'boost' },
  patch: { name: 'Recovery patch', price: 80, gives: 1, max: 6, note: 'Gives back one bandage of health over a minute', kind: 'boost' },
  beans: { name: 'Canned beans', price: 12, gives: 1, max: 12, note: 'Fills you nearly halfway', kind: 'eat' },
  peaches: { name: 'Canned peaches', price: 0, gives: 1, max: 12, note: 'A light meal, and sweet enough to run on', kind: 'eat', made: true, found: true },
  jerky: { name: 'Dried meat', price: 16, gives: 1, max: 12, note: 'Keeps for ever. A rack makes it from raw meat', kind: 'eat' },
  crackers: { name: 'Crackers', price: 0, gives: 1, max: 12, note: 'Dry, but it is something', kind: 'eat', made: true, found: true },
  apple: { name: 'Apple', price: 0, gives: 1, max: 18, note: 'A bite to eat', kind: 'eat', made: true, found: true },
  chocolate: { name: 'Chocolate', price: 10, gives: 1, max: 12, note: 'A little food, and your breath back', kind: 'eat' },
  water: { name: 'Bottle of water', price: 8, gives: 1, max: 12, note: 'Your breath back, and it returns faster for a minute', kind: 'eat' },
  cola: { name: 'Can of cola', price: 0, gives: 1, max: 12, note: 'Your breath back, and a little food', kind: 'eat', made: true, found: true },
  coffee: { name: 'Flask of coffee', price: 18, gives: 1, max: 9, note: 'Warms you right through, and your breath returns faster', kind: 'eat' },
  potato: { name: 'Potato', price: 0, gives: 1, max: 36, note: 'Better baked at a fire, or in a stew', kind: 'eat', made: true, found: true },
  meat: { name: 'Raw meat', price: 0, gives: 1, max: 18, note: 'Cook it at a fire. Put down, it draws things that eat meat', kind: 'eat', made: true, found: true },
  fish: { name: 'Raw fish', price: 0, gives: 1, max: 18, note: 'Cook it at a fire', kind: 'eat', made: true },
  trout: { name: 'Grilled fish', price: 0, gives: 1, max: 12, note: 'Hot, and filling', kind: 'eat', made: true },
  meal: { name: 'Cooked meal', price: 0, gives: 1, max: 12, note: 'Fills you up and warms you', kind: 'eat', made: true },
  soup: { name: 'Canned soup', price: 0, gives: 1, max: 12, note: 'Cold, but it goes down well', kind: 'eat', made: true, found: true },
  honey: { name: 'Jar of honey', price: 0, gives: 1, max: 9, note: 'Sweet. Gives your breath back', kind: 'eat', made: true, found: true },
  berry: { name: 'Berries', price: 0, gives: 1, max: 36, note: 'A mouthful. With water they make tea', kind: 'eat', made: true, found: true },
  baked: { name: 'Baked potato', price: 0, gives: 1, max: 18, note: 'Hot, and it fills you up a good way', kind: 'eat', made: true },
  stew: { name: 'Stew', price: 0, gives: 1, max: 9, note: 'The best thing you can eat out here', kind: 'eat', made: true },
  tea: { name: 'Berry tea', price: 0, gives: 1, max: 9, note: 'Warms you, and your breath returns faster', kind: 'eat', made: true },
  seeds: { name: 'Seed potatoes', price: 10, gives: 4, max: 72, note: 'Plants 4 garden beds', kind: 'hunt' },
  scent: { name: 'Pine scent', price: 0, gives: 1, max: 12, note: 'For three minutes, animals notice you far later', kind: 'hunt', made: true },
  call: { name: 'Deer call', price: 0, gives: 1, max: 1, note: 'Blow it, crouch and wait. Deer come to look', kind: 'hunt', made: true },
  bait: { name: 'Bait', price: 0, gives: 1, max: 24, note: 'Put it down. Animals come to eat it', kind: 'hunt', made: true },
  lure: { name: 'Rattle can', price: 0, gives: 1, max: 12, note: 'Throw it. It goes to look', kind: 'throw', made: true },
  banger: { name: 'Firecrackers', price: 0, gives: 1, max: 18, note: 'Throw them. Animals bolt, and close by the Rake may too', kind: 'throw', made: true },
  flashpot: { name: 'Flash powder', price: 0, gives: 1, max: 12, note: 'Throw it. Blinds the Rake if it goes off close by', kind: 'throw', made: true },
  horn: { name: 'Air horn', price: 45, gives: 4, max: 24, note: '4 blasts. Everything near runs, everything far hears it', kind: 'throw' },
  spear: { name: 'Spear', price: 0, gives: 1, max: 1, note: 'Quiet. Keeps it off for a moment. Wears out', kind: 'gun', made: true, stays: true },
  bow: { name: 'Bow', price: 0, gives: 1, max: 1, note: 'Nearly silent. One arrow drops a calm deer. Wears out', kind: 'gun', made: true, stays: true },
  crossbow: { name: 'Crossbow', price: 0, gives: 1, max: 1, note: 'Quiet and strong, slow to load. Wears out', kind: 'gun', made: true, stays: true },
  arrows: { name: 'Arrows', price: 0, gives: 1, max: 96, note: 'For the bow and the crossbow. Pick them up again', kind: 'gun', made: true },
  pipegun: { name: 'Pipe shotgun', price: 0, gives: 1, max: 1, note: 'One shot, short reach, slow to load. Wears out', kind: 'gun', made: true, stays: true },
  boltgun: { name: 'Homemade rifle', price: 0, gives: 1, max: 1, note: 'One shot at a time, not very straight. Wears out', kind: 'gun', made: true, stays: true },
  pistol: { name: 'Pistol', price: 300, gives: 1, max: 1, note: 'Six shots. Drives it off for a while', kind: 'gun' },
  pistolAmmo: { name: 'Pistol ammo', price: 40, gives: 6, max: 192, note: '6 rounds', kind: 'gun' },
  shotgun: { name: 'Shotgun', price: 700, gives: 1, max: 1, note: 'Two shots, very loud. Drives it off for longer', kind: 'gun' },
  shells: { name: 'Shotgun shells', price: 60, gives: 4, max: 128, note: '4 shells', kind: 'gun' },
  rifle: { name: 'Old rifle', price: 0, gives: 1, max: 1, note: 'Five shots, heard everywhere. Drives it off longest', kind: 'gun', made: true },
  rifleAmmo: { name: 'Rifle ammo', price: 80, gives: 5, max: 100, note: '5 rounds', kind: 'gun' },
};
export const GEAR_IDS = Object.keys(GEAR) as GearId[];
export type Gear = Record<GearId, number>;
export const NO_GEAR: Gear = Object.fromEntries(GEAR_IDS.map((k) => [k, 0])) as Gear;

/** 1 to 3 are real guns, bought or mended. 4 to 8 are what you can put together yourself. */
export type GunId = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
export const GUN_IDS: readonly GunId[] = [1, 2, 3, 4, 5, 6, 7, 8];
/** cap: shots before reloading. reload: seconds, plus each for every round put in by hand. gap: seconds between shots. noise: how far it is heard. drive: how long a hit keeps it away. cal: how heavy the hit is, since only a heavier one makes it run longer. deaf: what one shot does to your ears, 0 to 1. life: shots before rough work falls apart, 0 for never. */
export interface GunData { gear: 'pistol' | 'shotgun' | 'rifle' | 'pipegun' | 'boltgun' | 'bow' | 'crossbow' | 'spear'; ammo: 'pistolAmmo' | 'shells' | 'rifleAmmo' | 'arrows' | ''; cap: number; reload: number; each: number; gap: number; draw: number; noise: number; drive: number; cal: number; range: number; spread: number; wide: number; deaf: number; life: number; count: string }
export const GUNS: Record<GunId, GunData> = {
  1: { gear: 'pistol', ammo: 'pistolAmmo', cap: 6, reload: 2.1, each: 0, gap: 0.2, draw: 0.35, noise: 130, drive: 38, cal: 1, range: 45, spread: 0.05, wide: 0.5, deaf: 0.34, life: 0, count: 'rounds' },
  2: { gear: 'shotgun', ammo: 'shells', cap: 2, reload: 2.9, each: 0, gap: 0.42, draw: 0.45, noise: 175, drive: 70, cal: 2, range: 22, spread: 0.1, wide: 0.6, deaf: 0.62, life: 0, count: 'shells' },
  3: { gear: 'rifle', ammo: 'rifleAmmo', cap: 5, reload: 1.5, each: 0.36, gap: 1.2, draw: 0.5, noise: 230, drive: 90, cal: 3, range: 95, spread: 0.022, wide: 0.42, deaf: 0.78, life: 0, count: 'rounds' },
  4: { gear: 'pipegun', ammo: 'shells', cap: 1, reload: 3.6, each: 0, gap: 0.5, draw: 0.6, noise: 175, drive: 46, cal: 1.6, range: 14, spread: 0.13, wide: 0.6, deaf: 0.66, life: 14, count: 'shells' },
  5: { gear: 'boltgun', ammo: 'rifleAmmo', cap: 1, reload: 3, each: 0, gap: 0.5, draw: 0.65, noise: 215, drive: 60, cal: 2.4, range: 60, spread: 0.034, wide: 0.42, deaf: 0.7, life: 20, count: 'rounds' },
  6: { gear: 'bow', ammo: 'arrows', cap: 1, reload: 1.05, each: 0, gap: 0.35, draw: 0.4, noise: 9, drive: 13, cal: 0.5, range: 32, spread: 0.03, wide: 0.42, deaf: 0, life: 40, count: 'arrows' },
  7: { gear: 'crossbow', ammo: 'arrows', cap: 1, reload: 3.3, each: 0, gap: 0.5, draw: 0.55, noise: 15, drive: 25, cal: 0.8, range: 46, spread: 0.022, wide: 0.42, deaf: 0, life: 45, count: 'arrows' },
  8: { gear: 'spear', ammo: '', cap: 0, reload: 0, each: 0, gap: 1.15, draw: 0.35, noise: 11, drive: 11, cal: 0.3, range: 3.1, spread: 0.12, wide: 0.7, deaf: 0, life: 12, count: '' },
};
/** What GUNS a player owns, in the order the change key goes through them. */
export const gunsOf = (g: Gear): GunId[] => GUN_IDS.filter((i) => g[GUNS[i].gear] > 0);
/** A gun that is worn out still fires, but it hurts far less, scares less and takes much longer to load. */
export const BROKEN = { harm: 0.35, load: 2.6 } as const;
/** Shots left are counted per gun. For the real guns, 0 means it came from the shop and never wears, above 0 is how many shots a found or fixed one has left, and below 0 is broken. */
export const isBroken = (life: readonly number[], g: GunId | 0) => !!g && (GUNS[g].life > 0 ? (life[g] ?? GUNS[g].life) <= 0 : (life[g] ?? 0) < 0);
/** How long a gun lasts is luck. A found one has little left, a fixed one a good deal more, and one made from scratch varies around its usual life. */
export const FOUND_SHOTS = [4, 17] as const, FIXED_SHOTS = [26, 58] as const, MADE_LUCK = [0.65, 1.5] as const;
export const madeLife = (g: GunId, r: number) => { const [a, b] = GUNS[g].life ? MADE_LUCK.map((k) => k * GUNS[g].life) : FIXED_SHOTS; return Math.round(a + (b - a) * r); };
/** A real gun that is damaged or broken, and worth fixing. */
export const isWorn = (life: readonly number[], g: GunId | 0) => !!g && !GUNS[g].life && (life[g] ?? 0) !== 0 && life[g] <= FOUND_SHOTS[1];
/** Materials for a recipe. A gun that is broken through takes twice what a damaged one does. */
export const BROKEN_COST = 2;
export const recipeMats = (k: RecipeId, gear: Gear, life: readonly number[]): Partial<Mats> => { const R = RECIPES[k], g = (Object.values(FOUND) as GunId[]).find((q) => GUNS[q].gear === R.gives); return g && gear[R.gives] > 0 && isBroken(life, g) ? Object.fromEntries(Object.entries(R.mats).map(([m, n]) => [m, n! * BROKEN_COST])) : R.mats; };
/** What shape a gun is in, in words. Nobody can count the shots it has left. */
export const shape = (life: readonly number[], g: GunId) => { const n = life[g] ?? GUNS[g].life; if (isBroken(life, g)) return 'Broken'; if (!GUNS[g].life && !n) return ''; const k = n / (GUNS[g].life || FIXED_SHOTS[1]); return k > 0.55 ? 'In good shape' : k > 0.28 ? 'Worn' : 'Could break any time'; };
/** Guns that lie around are damaged. They fire as they are, for a few shots that nobody can count on. */
export const FOUND: Partial<Record<LootId, GunId>> = { oldpistol: 1, oldshot: 2, rifle: 3 };
/** Damaged guns in someone's hands count as the thing that the fixing recipe asks for. */
export const fixables = (gear: Gear, life: readonly number[]): LootId[] => (Object.entries(FOUND) as [LootId, GunId][]).filter(([, g]) => gear[GUNS[g].gear] > 0 && isWorn(life, g)).map(([k]) => k);
/** What counts as owned when something is made: a broken gun can be made again, which fixes it. */
export const unbroken = (gear: Gear, life: readonly number[]): Gear => { const bad = GUN_IDS.filter((g) => gear[GUNS[g].gear] > 0 && (isBroken(life, g) || isWorn(life, g))); if (!bad.length) return gear; const o = { ...gear }; for (const g of bad) o[GUNS[g].gear] = 0; return o; };
export const reloadTime = (g: GunId, n: number, broken = false) => (GUNS[g].reload + GUNS[g].each * n) * (broken ? BROKEN.load : 1);
/** An arrow that hit nothing hard can be used again this often. */
export const ARROW_KEEPS = 0.75;

export type WorkId = 'chop' | 'dig' | 'mine' | 'till';
/** Work with tools. swing: seconds for one stroke. hits: strokes to finish. noise: how far each one is heard. */
export const WORK: Record<WorkId, { gear: 'axe' | 'spade' | 'pick'; n: 1 | 2 | 3; swing: number; hits: number; noise: number; tired: number }> = {
  chop: { gear: 'axe', n: 1, swing: 0.95, hits: 5, noise: 40, tired: 0.045 }, dig: { gear: 'spade', n: 2, swing: 1.25, hits: 4, noise: 13, tired: 0.03 }, mine: { gear: 'pick', n: 3, swing: 1.1, hits: 5, noise: 52, tired: 0.05 },
  till: { gear: 'spade', n: 2, swing: 1.25, hits: 2, noise: 11, tired: 0.025 },
};
/** wood: what one tree gives. fall: seconds from the last stroke to the ground. crash: how far that is heard. */
export const TREE = { wood: 15, fall: 2.3, crash: 85, spots: 7 };
/** 0: anywhere. 1: any workbench, the worn-out ones on the ranch too. 2: only a workbench you built. */
export type BenchLevel = 0 | 1 | 2;
export type RecipeKind = 'tools' | 'heal' | 'light' | 'weapons' | 'ammo' | 'hunt' | 'scare';
export const RECIPE_KINDS: [RecipeKind, string][] = [['heal', 'Healing'], ['weapons', 'Weapons'], ['scare', 'Scare it off'], ['tools', 'Tools'], ['light', 'Light and power'], ['ammo', 'Ammo and arrows'], ['hunt', 'Hunting']];
export interface Recipe { name: string; gives: GearId; n: number; mats: Partial<Record<MatId, number>>; loot: Partial<Record<LootId, number>>; gear?: Partial<Record<GearId, number>>; time: number; bench: BenchLevel; kind: RecipeKind }
const make = (kind: RecipeKind, name: string, gives: GearId, n: number, time: number, bench: BenchLevel, mats: Recipe['mats'], loot: Recipe['loot'] = {}, gear?: Recipe['gear']): Recipe => ({ name, gives, n, mats, loot, time, bench, kind, ...(gear ? { gear } : {}) });
/** Things you can put together on the ranch. Work at a bench can be heard. */
export const RECIPES = {
  axe: make('tools', 'Axe', 'axe', 1, 5, 0, { scrap: 3, wood: 2 }),
  spade: make('tools', 'Shovel', 'spade', 1, 5, 0, { scrap: 3, wood: 2 }),
  pick: make('tools', 'Pickaxe', 'pick', 1, 7, 0, { scrap: 5, wood: 3 }),
  rod: make('tools', 'Fishing rod', 'rod', 1, 5, 0, { wood: 3, fabric: 2, scrap: 1 }),
  knife: make('tools', 'Skinning knife', 'knife', 1, 6, 0, { scrap: 4, wood: 1, stone: 1 }),
  light: make('tools', 'Good flashlight', 'flashlight', 1, 9, 1, { scrap: 6, metal: 2 }, { radio: 1 }),
  rag: make('heal', 'Clean rag', 'rag', 1, 2.5, 0, { fabric: 2 }),
  bandage: make('heal', 'Bandage', 'bandage', 1, 4, 0, { fabric: 3 }),
  medkit: make('heal', 'Medkit', 'medkit', 1, 9, 1, { fabric: 8, scrap: 3 }, { copper: 1 }),
  flare: make('light', 'Flare', 'flare', 1, 5, 0, { scrap: 3, wood: 2 }),
  radio: make('light', 'Batteries from a radio', 'batteries', 3, 5, 0, {}, { radio: 1 }),
  cell: make('light', 'Battery', 'batteries', 1, 6, 1, { scrap: 2 }, { copper: 1 }),
  longcell: make('light', 'Long-life batteries', 'longcell', 1, 8, 2, { scrap: 2, metal: 1 }, { copper: 2 }),
  spear: make('weapons', 'Spear', 'spear', 1, 7, 0, { wood: 4, stone: 2 }),
  bow: make('weapons', 'Bow', 'bow', 1, 10, 0, { wood: 5, fabric: 4 }),
  crossbow: make('weapons', 'Crossbow', 'crossbow', 1, 16, 2, { wood: 6, metal: 4, fabric: 3 }),
  pipegun: make('weapons', 'Pipe shotgun', 'pipegun', 1, 16, 2, { metal: 8, wood: 3, scrap: 4 }),
  boltgun: make('weapons', 'Homemade rifle', 'boltgun', 1, 20, 2, { metal: 12, wood: 4, scrap: 4 }, { tools: 1 }),
  mendpistol: make('weapons', 'Fix the damaged pistol', 'pistol', 1, 12, 2, { metal: 3, scrap: 3 }, { oldpistol: 1, tools: 1 }),
  mendshot: make('weapons', 'Fix the damaged shotgun', 'shotgun', 1, 14, 2, { metal: 5, wood: 3 }, { oldshot: 1, tools: 1 }),
  rifle: make('weapons', 'Fix the antique rifle', 'rifle', 1, 14, 2, { metal: 4, wood: 3 }, { rifle: 1, tools: 1 }),
  arrows: make('ammo', 'Arrows', 'arrows', 4, 5, 0, { wood: 2, stone: 1 }),
  pistolAmmo: make('ammo', 'Pistol ammo', 'pistolAmmo', 4, 7, 2, { metal: 2 }, { copper: 1 }),
  shells: make('ammo', 'Shotgun shells', 'shells', 2, 6, 2, { scrap: 3 }, { copper: 1 }),
  rifleAmmo: make('ammo', 'Rifle ammo', 'rifleAmmo', 3, 8, 2, { metal: 2 }, { copper: 2 }),
  scent: make('hunt', 'Pine scent', 'scent', 1, 4, 0, { wood: 2, fabric: 1 }),
  call: make('hunt', 'Deer call', 'call', 1, 5, 0, { wood: 2, scrap: 2 }),
  bait: make('hunt', 'Bait', 'bait', 2, 3, 0, { scrap: 1 }, {}, { potato: 1 }),
  lure: make('scare', 'Rattle can', 'lure', 1, 4, 0, { scrap: 3 }, { copper: 1 }),
  banger: make('scare', 'Firecrackers', 'banger', 2, 6, 0, { scrap: 4, fabric: 1 }),
  flashpot: make('scare', 'Flash powder', 'flashpot', 1, 7, 1, { scrap: 4, metal: 1 }),
};
export type RecipeId = keyof typeof RECIPES;
/** What is left of things when they are taken apart, for what nobody can make. Everything with a recipe gives back half of what went in. */
export const GEAR_PARTS: Partial<Record<GearId, Partial<Mats>>> = { batteries: { scrap: 1 }, oldcell: { scrap: 1 }, longcell: { scrap: 2 }, horn: {} };
export const LOOT_PARTS: Partial<Record<LootId, Partial<Mats>>> = { copper: { scrap: 3 }, tools: { metal: 2, scrap: 2 }, radio: { scrap: 4, metal: 1 }, watch: { scrap: 1 }, rifle: { metal: 3, wood: 2 }, oldpistol: { metal: 2, scrap: 1 }, oldshot: { metal: 3, wood: 1 }, hide: { fabric: 3 }, finehide: { fabric: 3 }, harepelt: { fabric: 1 }, whitepelt: { fabric: 2 } };
/** What one of something comes apart into. Nothing in it means it cannot be scrapped. */
export function partsOf(w: 'gear' | 'loot', k: string): Partial<Mats> {
  if (w === 'loot') return LOOT_PARTS[k as LootId] ?? {}; if (GEAR_PARTS[k as GearId]) return GEAR_PARTS[k as GearId]!; const R = (Object.values(RECIPES) as { gives: GearId; n: number; mats: Partial<Mats> }[]).find((r) => r.gives === k); if (!R) return {};
  return Object.fromEntries((Object.entries(R.mats) as [MatId, number][]).map(([m, n]) => [m, Math.floor(n / 2 / R.n)]).filter(([, n]) => +n > 0));
}
export const RECIPE_IDS = Object.keys(RECIPES) as RecipeId[];

export const TOKEN_PRICE = 100;
export const UPGRADE_COST = [2, 4, 8, 15, 25];
export type UpgradeId = 'stamina' | 'quiet' | 'battery' | 'builder' | 'hardy' | 'backpack';
export const UPGRADES: Record<UpgradeId, { name: string; per: number; note: string }> = {
  stamina: { name: 'Stamina', per: 0.02, note: '+2% each level' },
  quiet: { name: 'Quieter steps', per: 0.02, note: '2% each level' },
  battery: { name: 'Battery life', per: 0.03, note: '3% slower drain each level' },
  builder: { name: 'Faster building', per: 0.03, note: '3% each level' },
  hardy: { name: 'Cold and hunger', per: 0.02, note: '2% slower each level' },
  backpack: { name: 'Bigger backpack', per: 0, note: '+1 slot at levels 1, 3 and 5' },
};
export type Upgrades = Record<UpgradeId, number>;
export const NO_UPGRADES: Upgrades = { stamina: 0, quiet: 0, battery: 0, builder: 0, hardy: 0, backpack: 0 };
export const backpackSlots = (level: number) => BACKPACK_SLOTS + (level >= 1 ? 1 : 0) + (level >= 3 ? 1 : 0) + (level >= 5 ? 1 : 0);

export const PLAYER = {
  radius: 0.3, height: 1.78, eye: 1.66, crouchEye: 1.0, crouchHeight: 1.15,
  walk: 2.5, sprint: 4.7, crouch: 1.25, step: 0.42, reach: 2.6,
  staminaDrain: 1 / 9, staminaRegen: 1 / 13,
  health: 100, medkit: 100, bandage: 33.34, reviveWindow: 45, reviveTime: 4, reviveHealth: 33.34,
};
/** Health is three bandages. The creature takes a whole one, a long fall, hunger or cold take half. */
export const HALF_BAR = 16.67;
/** Half bandages left, 0 to 6. */
export const halves = (hp: number) => hp <= 0 ? 0 : Math.max(1, Math.min(10, Math.ceil((hp - 0.6) / (100 / 6))));
/** Heat, a second. run: sprinting. fire: standing right at one while already warm. ease: how fast it leaves you at rest. rain, wade: how much faster while it rains on you or you stand in water. chill: what wading takes from your warmth. glow: what sprinting gives back to it. slow: how much of your breath comes back while you burn or freeze. */
export const HEAT = { run: 1 / 80, fire: 1 / 60, ease: 1 / 110, rain: 1 / 30, wade: 1 / 9, chill: 1 / 70, glow: 1 / 420, slow: 0.4 };
/** One number for the thermometer: -1 freezing, 0 comfortable, 1 overheated. */
export const bodyHeat = (warm: number, hot: number) => hot > 0.02 && warm > 0.75 ? hot : warm - 1;
/** How fast breath returns. Too hot or too cold slows it. */
export const breath = (warm: number, hot: number, fresh: boolean) => { const t = Math.abs(bodyHeat(warm, hot)), k = Math.max(0, Math.min(1, (t - 0.45) / 0.5)); return (fresh ? BOOST.fresh : 1) * (1 - k * (1 - HEAT.slow)); };
export const SURVIVAL = {
  coldNight: 1 / 340, coldRain: 1 / 480, /** Being out while it snows, and just being in the cold north. */ coldSnow: 1 / 420, coldNorth: 1 / 900, warmShelter: 1 / 220, warmFire: 1 / 28, coldDamage: 0.5,
  hunger: 1 / 1500, /** Wounds close by themselves, half a bandage at a time: seconds for each half, the food it takes, and how long after the last blow it starts. */ mend: 42, mendFood: 0.11, mendWait: 12, /** With nothing left to burn it takes far longer, and breath returns a little slower. Too winded, and it waits. */ mendEmpty: 170, mendBreath: 0.85, mendStam: 0.15, freeze: 30, drop: 3.2, lowHunger: 0.3, hungryStamina: 0.55, food: 0.45,
  batteryWeak: 1 / 260, batteryGood: 1 / 330, fireBurn: 210, fuelBurn: 260, flareBurn: 40,
};
export type Kind = 0 | 1 | 2 | 3 | 4 | 5;
/** Whether a deer or an elk carries antlers. Its number decides, so that everybody sees the same one. */
export const antlered = (id: number) => hash(id, 'buck') % 3 === 0;
/** wet: how many fronts bring rain or snow. south, drop, high, night: degrees in the south, how much colder the far north is, how much each meter up costs, and how much the night does. pile: snow a second while it falls hard, where 1 is as deep as it gets. melt: a second, for each degree over freezing. settle: a second, always. old: what lies in the coldest places on the first morning. */
export const WEATHER = { wet: 0.5, south: 4.2, drop: 7.5, high: 0.1, night: 1.8, pile: 1 / 105, melt: 1 / 700, settle: 1 / 2600, old: 0.75 };
/** Deer, hares, coyotes, elk, foxes, white foxes. day, night: how many are out. walk, run: meters a second. size, tall: the body. aim, wide, high: where a shot lands and how far off still counts. ears: how sharp they are. rake: how near it may come before they run. prey: whether it kills them. meat, hide: what a body gives. cry: what is heard when one is caught. feet: what running sounds like. */
export const BEASTS = [
  { day: 5, night: 2, walk: 1.1, run: 9.2, size: 0.36, tall: 1.4, hp: 2, aim: 0.95, wide: 0.5, high: 0.5, ears: 1, rake: 48, meat: 3, hide: true, prey: true, cry: 'deer_alarm', feet: 'deer_run' },
  { day: 4, night: 2, walk: 1.5, run: 8, size: 0.17, tall: 0.4, hp: 1, aim: 0.17, wide: 0.26, high: 0.24, ears: 0.6, rake: 36, meat: 1, hide: false, prey: true, cry: 'hare_run', feet: 'hare_run' },
  { day: 0, night: 3, walk: 1.2, run: 9.4, size: 0.2, tall: 0.75, hp: 2, aim: 0.44, wide: 0.36, high: 0.34, ears: 0.9, rake: 55, meat: 0, hide: true, prey: true, cry: 'paws', feet: 'paws' },
  { day: 3, night: 3, walk: 1.2, run: 9, size: 0.5, tall: 1.9, hp: 3, aim: 1.15, wide: 0.75, high: 0.65, ears: 0.9, rake: 54, meat: 5, hide: true, prey: true, cry: 'elk_alarm', feet: 'elk_run' },
  { day: 1, night: 1, walk: 1, run: 9.8, size: 0.16, tall: 0.5, hp: 1, aim: 0.28, wide: 0.28, high: 0.26, ears: 0.95, rake: 46, meat: 0, hide: true, prey: true, cry: 'paws', feet: 'paws' },
  // The same animal in its winter coat. It never leaves the snow.
  { day: 1, night: 1, walk: 1, run: 9.8, size: 0.15, tall: 0.5, hp: 1, aim: 0.28, wide: 0.28, high: 0.26, ears: 0.95, rake: 46, meat: 0, hide: true, prey: true, cry: 'paws', feet: 'paws' },
] as const;
/** Everything alive at once, at most: each guest is sent where they are many times a second. near: nothing appears closer to a player than this. */
export const HERDS = { most: 17, near: 60 };
/** A bull elk. warn: how near makes it stand its ground. charge: how near is too near. hit: the share of a health bar it takes, but never the last of it. push: meters. */
export const BULL = { warn: 13, charge: 5.5, windup: 0.9, run: 8.6, hit: HALF_BAR, push: 2.4 };
/** Coyotes. edge: seconds before dusk they come and after dawn they go. ring: how far off they circle. fire: how far they keep from one. weak: the health below which they dare to bite. */
export const PACK = { edge: 75, ring: 21, fire: 14, light: 24, shy: 5.5, weak: 34, bite: 6, body: 75 };
/** What a hit does. A deer takes two. The shotgun only counts as two up close. */
export const HURTS: Record<GunId, number> = { 1: 1, 2: 2, 3: 2, 4: 2, 5: 2, 6: 1, 7: 2, 8: 2 }, SHOT_CLOSE = 14;
/** Seconds of holding, and how far blood is smelled at night. */
export const DRESS = { time: 2.5, smell: 45, rot: 38 };
/** grow: seconds from planting to ripe in dry weather. rain: how much faster it goes in heavy rain. */
export const FARM = { grow: 390, rain: 1, least: 2, most: 3, seedBack: 0.45 };
/** Food for one meal, how long cooking takes, and what berries are worth. */
export const FOOD = { cook: 3, /** Handfuls on one bush. */ berries: 2 };
/** What a fire can make, best first. */
export const COOKING: { out: EatId; name: string; need: Partial<Record<GearId, number>> }[] = [
  { out: 'stew', name: 'a stew', need: { meat: 1, potato: 1, water: 1 } }, { out: 'meal', name: 'the meat', need: { meat: 1 } }, { out: 'trout', name: 'the fish', need: { fish: 1 } }, { out: 'baked', name: 'a potato', need: { potato: 1 } }, { out: 'tea', name: 'berry tea', need: { berry: 2, water: 1 } },
];
/** Everything you could cook with what you carry. */
export const canCook = (g: Gear) => COOKING.filter((c) => g[c.out] < GEAR[c.out].max && (Object.entries(c.need) as [GearId, number][]).every(([k, n]) => g[k] >= n));
/** Built things that turn one thing into another by themselves. time: seconds for one. holds: how many at once. each: how many come out of one. rain: how much faster in heavy rain. Without `from` it fills up on its own. */
export interface Maker { from?: GearId; out: GearId; time: number; holds: number; each: number; rain: number; put: string; wait: string; empty: string }
export const MAKERS: Partial<Record<PieceKind, Maker>> = {
  rack: { from: 'meat', out: 'jerky', time: 95, holds: 4, each: 1, rain: 0.4, put: 'Hang up', wait: 'drying', empty: 'Raw meat dries here' },
  planter: { from: 'seeds', out: 'potato', time: 130, holds: 4, each: 2, rain: 1.8, put: 'Plant', wait: 'growing', empty: 'Seed potatoes grow here' },
  fishtrap: { out: 'fish', time: 135, holds: 3, each: 1, rain: 0.6, put: '', wait: '', empty: 'Empty. Fish swim in sooner or later' },
  rainbarrel: { out: 'water', time: 110, holds: 4, each: 1, rain: 4, put: '', wait: '', empty: 'Empty. It fills slowly, and fast in the rain' },
};
/** What eating and drinking does. There is no thirst: drinks give your breath back. stam: breath back at once. fresh: seconds in which it returns faster. */
export type EatId = 'beans' | 'peaches' | 'jerky' | 'crackers' | 'apple' | 'chocolate' | 'water' | 'cola' | 'coffee' | 'potato' | 'meal' | 'soup' | 'honey' | 'berry' | 'baked' | 'stew' | 'tea' | 'trout';
export const EAT: Record<EatId, { food: number; warm?: number; stam?: number; fresh?: number }> = {
  meal: { food: 0.85, warm: 0.35 }, beans: { food: 0.45 }, peaches: { food: 0.3, stam: 0.4 }, jerky: { food: 0.35 }, crackers: { food: 0.2 }, apple: { food: 0.14, stam: 0.15 }, chocolate: { food: 0.16, stam: 0.5 }, potato: { food: 0.12 },
  soup: { food: 0.4 }, honey: { food: 0.18, stam: 0.6 }, berry: { food: 0.08 }, baked: { food: 0.42, warm: 0.2 }, stew: { food: 1, warm: 0.6, stam: 0.6, fresh: 60 }, tea: { food: 0.08, warm: 0.45, stam: 0.5, fresh: 90 }, trout: { food: 0.6, warm: 0.3 },
  water: { food: 0, stam: 1, fresh: 60 }, cola: { food: 0.06, stam: 1, fresh: 25 }, coffee: { food: 0, warm: 0.5, stam: 0.5, fresh: 100 },
};
/** Fishing. wait: seconds until a fish bites, at least and at most. bite: how long it holds on. far: how far a line goes. walk: how far you may step from where you cast. A drink gives breath back and cools you down. */
export const FISHING = { wait: [5, 14], bite: 1.7, near: 2.2, far: 13, walk: 1.6, night: 0.6 }, DRINK = { stam: 0.5, cool: 0.45, chill: 0.03 };
/** How much health each kind of dressing gives back, and how long putting it on takes. */
export const HEAL = { rag: 16.67, bandage: 33.34, medkit: 100 };
/** fill: how full the light gets. last: how much longer the charge holds. */
export const CELLS = { oldcell: { fill: 0.4, last: 1 }, batteries: { fill: 1, last: 1 }, longcell: { fill: 1, last: 2 } };
/** Things that work for a while. t: seconds. */
export type BoostId = 'run' | 'tough' | 'mend' | 'fresh' | 'scent';
export const BOOST_IDS: readonly BoostId[] = ['run', 'tough', 'mend', 'fresh', 'scent'];
export const BOOSTS: Record<BoostId, { name: string; t: number }> = { run: { name: 'Energy', t: 120 }, tough: { name: 'Painkillers', t: 120 }, mend: { name: 'Recovery', t: 60 }, fresh: { name: 'Fresh breath', t: 60 }, scent: { name: 'Pine scent', t: 180 } };
/** run: breath spent while running. fresh: how fast breath returns. scent: how far off animals notice you. */
export const BOOST = { run: 0.5, mend: 33.34, fresh: 1.6, scent: 0.55 };
/** Things that frighten. chance: how likely the Rake runs the first time. Every scare in a row works less well, because it learns: `learn` is what is left each time, and a night gives a little back. drive: seconds it stays away. reach: how close it has to be. beasts: how far off animals run. noise: how far it is heard. */
export const SCARE = {
  learn: 0.62, forget: 2,
  flare: { chance: 0.95, drive: 9, reach: 9, beasts: 0, noise: 0 },
  banger: { chance: 0.6, drive: 10, reach: 13, beasts: 70, noise: 75 },
  flashpot: { chance: 0.92, drive: 17, reach: 9, beasts: 40, noise: 40 },
  horn: { chance: 0.7, drive: 12, reach: 16, beasts: 110, noise: 150 },
  flash: { chance: 0.85, drive: 14, reach: 4, beasts: 40, noise: 45 },
};
/** How far each noise carries, in meters, before walls and upgrades. */
/** Going through a shut door at a run: seconds of running it takes, and for a locked one, how close, and what it costs in breath. */
export const BASH = { run: 0.35, lock: 0.9, reach: 0.95, breath: 0.05 };
export const NOISE = { bash: 22, chest: 6, call: 34, crouch: 2.5, walk: 8, sprint: 19, door: 13, force: 30, hammer: 27, search: 7, cans: 32, trap: 26, craft: 12, take: 4, bench: 19, /** From here on the sign in the corner turns red. */ loud: 11.5, lure: 62, generator: 24, radio: 26 };

export type Tier = 0 | 1 | 2;
export const TIERS = [
  { name: 'Scrap', mat: 'scrap' as MatId, hp: 90 },
  { name: 'Wood', mat: 'wood' as MatId, hp: 200 },
  { name: 'Metal', mat: 'metal' as MatId, hp: 420 },
];
export type PieceKind = 'foundation' | 'wall' | 'half' | 'doorway' | 'door' | 'window' | 'roof' | 'stairs' | 'barricade' | 'spikes' | 'cans' | 'beartrap' | 'lantern' | 'floodlight' | 'campfire' | 'workbench' | 'chest' | 'palisade' | 'pit' | 'log' | 'tripline' | 'flash' | 'bell' | 'snare' | 'scarecrow' | 'barrel' | 'rack' | 'cot' | 'frame' | 'rail' | 'gate' | 'wire' | 'stove' | 'rainbarrel' | 'planter' | 'fishtrap'
  | 'bed' | 'bigbed' | 'rug' | 'chair' | 'table' | 'shelf' | 'plant' | 'lamp' | 'curtains' | 'picture' | 'antlers' | 'chimney' | 'vane' | 'eaves' | 'lights';
/** What you can rest beside, and how fast each one heals you. */
export const BEDS: Partial<Record<PieceKind, number>> = { cot: 1, bed: 1.3, bigbed: 1.3 };
/** The pages of the building list. */
export const BUILD_GROUPS: { name: string; list: PieceKind[] }[] = [{ name: 'Shelter', list: ['foundation', 'wall', 'window', 'doorway', 'door', 'half', 'roof', 'stairs', 'frame', 'rail'] }, { name: 'Defense', list: ['barricade', 'palisade', 'gate', 'spikes', 'scarecrow', 'barrel', 'lantern', 'floodlight'] }, { name: 'Traps', list: ['beartrap', 'pit', 'log', 'tripline', 'wire', 'flash', 'cans', 'bell', 'snare'] }, { name: 'Camp', list: ['workbench', 'chest', 'campfire', 'stove', 'rack', 'rainbarrel', 'planter', 'fishtrap', 'cot'] }, { name: 'Beds', list: ['bed', 'bigbed'] }, { name: 'Decor', list: ['rug', 'chair', 'table', 'shelf', 'plant', 'lamp', 'curtains', 'picture', 'antlers'] }, { name: 'Roof', list: ['chimney', 'vane', 'eaves', 'lights'] }];
/** note: one line on what it does. more: what it takes besides the main material. */
export const PIECES: Record<PieceKind, { name: string; cost: number; hp: number; time: number; trap?: boolean; more?: Partial<Record<MatId, number>>; note?: string }> = {
  foundation: { name: 'Floor', cost: 4, hp: 1.6, time: 1.1, note: 'Everything else stands on this' },
  wall: { name: 'Wall', cost: 4, hp: 1, time: 1.0, note: 'Keeps things out, and holds up a roof' },
  half: { name: 'Half wall', cost: 2, hp: 0.6, time: 0.6, note: 'Something to duck behind and shoot over' },
  doorway: { name: 'Doorway', cost: 3, hp: 1, time: 0.9, note: 'A way in. It wants a door' },
  door: { name: 'Door', cost: 3, hp: 0.7, time: 0.8, note: 'Shut it behind you' },
  window: { name: 'Window', cost: 3, hp: 0.75, time: 0.9, note: 'See what is out there. It can see you too' },
  roof: { name: 'Roof', cost: 4, hp: 0.9, time: 1.1, note: 'Keeps the weather off you' },
  stairs: { name: 'Stairs', cost: 5, hp: 0.9, time: 1.3, note: 'For getting up high' },
  barricade: { name: 'Boards', cost: 2, hp: 0.6, time: 0.8, note: 'Buys you time at a window or a door' },
  spikes: { name: 'Stakes', cost: 4, hp: 0.8, time: 1.1, trap: true, note: 'It cuts itself pushing through' },
  cans: { name: 'Noise cans', cost: 2, hp: 0.1, time: 0.6, trap: true, note: 'Rattles when something walks in' },
  beartrap: { name: 'Bear trap', cost: 5, hp: 0.6, time: 0.9, trap: true, note: 'Holds it, and it limps for a while' },
  workbench: { name: 'Workbench', cost: 8, hp: 1.5, time: 2, trap: true, more: { metal: 3 }, note: 'For guns, ammo and everything hard' },
  chest: { name: 'Chest', cost: 6, hp: 1.5, time: 1.6, trap: true, more: { metal: 1 }, note: 'Stores things. Crafting and building nearby use them' },
  palisade: { name: 'Log fence', cost: 5, hp: 2.2, time: 1.6, trap: true, note: 'A strong wall that needs no floor' },
  pit: { name: 'Spike pit', cost: 5, hp: 1, time: 2.6, trap: true, more: { stone: 3 }, note: 'It falls in and gets hurt. Cover it again after' },
  log: { name: 'Swinging log', cost: 7, hp: 0.8, time: 2, trap: true, more: { fabric: 3 }, note: 'Knocks it away. Pull it back up after' },
  tripline: { name: 'Trip line', cost: 2, hp: 0.1, time: 0.6, trap: true, more: { wood: 1 }, note: 'It stumbles, and is slow for a moment' },
  flash: { name: 'Flash trap', cost: 4, hp: 0.2, time: 1, trap: true, more: { metal: 1 }, note: 'Blinds what trips it. Works once' },
  bell: { name: 'Bell line', cost: 2, hp: 0.1, time: 0.7, trap: true, more: { metal: 1 }, note: 'Tells you wherever you are' },
  snare: { name: 'Hare snare', cost: 2, hp: 0.1, time: 0.7, trap: true, more: { wood: 1 }, note: 'Look again in the morning' },
  scarecrow: { name: 'Scarecrow', cost: 4, hp: 0.4, time: 1.4, trap: true, more: { fabric: 4 }, note: 'Animals keep away. It may take it for one of you' },
  barrel: { name: 'Fire barrel', cost: 4, hp: 1, time: 1, trap: true, note: 'Burns twice as long as a campfire, in the rain too' },
  rack: { name: 'Drying rack', cost: 4, hp: 0.4, time: 1, trap: true, more: { fabric: 1 }, note: 'Turns raw meat into dried meat' },
  cot: { name: 'Cot', cost: 6, hp: 0.5, time: 1.2, trap: true, more: { wood: 3 }, note: 'Rest beside it with a fire near, and you heal' },
  lantern: { name: 'Lantern', cost: 3, hp: 0.2, time: 0.6, trap: true, note: 'A little light that stays on' },
  floodlight: { name: 'Floodlight', cost: 6, hp: 0.3, time: 1.2, trap: true, note: 'A lot of light, as long as there is power' },
  campfire: { name: 'Campfire', cost: 4, hp: 0.4, time: 0.9, trap: true, note: 'Warms you, and cooks whatever you bring to it' },
  stove: { name: 'Iron stove', cost: 6, hp: 1.2, time: 1.8, trap: true, more: { stone: 2 }, note: 'Cooks like a campfire, but burns far longer' },
  fishtrap: { name: 'Fish trap', cost: 3, hp: 0.3, time: 1, trap: true, more: { fabric: 2 }, note: 'Goes in shallow water. Fish swim in by themselves' },
  rainbarrel: { name: 'Rain barrel', cost: 5, hp: 0.8, time: 1.2, trap: true, more: { scrap: 2 }, note: 'Catches water to drink and cook with' },
  planter: { name: 'Garden box', cost: 6, hp: 0.6, time: 1.5, trap: true, note: 'Something to eat grows here, if you plant it' },
  frame: { name: 'Open frame', cost: 2, hp: 0.9, time: 0.7, note: 'Holds up a roof and leaves the side open' },
  rail: { name: 'Railing', cost: 1, hp: 0.4, time: 0.5, note: 'Keeps you from walking off an edge' },
  gate: { name: 'Log gate', cost: 6, hp: 2, time: 1.8, trap: true, more: { metal: 1 }, note: 'A log fence that opens' },
  wire: { name: 'Barbed wire', cost: 3, hp: 0.5, time: 0.9, trap: true, more: { wood: 1 }, note: 'It gets caught for a while, and limps after' },
  bed: { name: 'Bed', cost: 8, hp: 0.8, time: 1.6, trap: true, more: { fabric: 4 }, note: 'Rest beside it with a fire near. Heals faster than a cot' },
  bigbed: { name: 'Double bed', cost: 11, hp: 1, time: 2, trap: true, more: { fabric: 6 }, note: 'A wide bed. Rest beside it with a fire near' },
  rug: { name: 'Rug', cost: 2, hp: 0.2, time: 0.6, trap: true, note: 'Makes a floor feel like home' },
  chair: { name: 'Chair', cost: 2, hp: 0.3, time: 0.7, trap: true, note: 'A plain wooden seat' },
  table: { name: 'Table', cost: 3, hp: 0.5, time: 0.9, trap: true, note: 'Somewhere to put your things' },
  shelf: { name: 'Shelf', cost: 4, hp: 0.5, time: 1, trap: true, more: { scrap: 1 }, note: 'Jars, tins and books on show' },
  plant: { name: 'Potted plant', cost: 2, hp: 0.2, time: 0.6, trap: true, note: 'A bit of green indoors' },
  lamp: { name: 'Oil lamp', cost: 2, hp: 0.2, time: 0.6, trap: true, more: { wood: 1 }, note: 'A small warm light on a stool' },
  curtains: { name: 'Curtains', cost: 2, hp: 0.2, time: 0.6, trap: true, note: 'Hang them on a wall or a window' },
  picture: { name: 'Picture', cost: 1, hp: 0.2, time: 0.5, trap: true, more: { fabric: 1 }, note: 'Hangs on a wall' },
  antlers: { name: 'Antlers', cost: 2, hp: 0.3, time: 0.6, trap: true, note: 'Mounted on a wall' },
  chimney: { name: 'Chimney', cost: 5, hp: 0.8, time: 1.4, trap: true, note: 'Stone stack for the roof' },
  vane: { name: 'Weathervane', cost: 2, hp: 0.3, time: 0.8, trap: true, note: 'Sits on the roof and points the way' },
  eaves: { name: 'Roof edge', cost: 2, hp: 0.4, time: 0.7, trap: true, note: 'Trim along the edge of a roof' },
  lights: { name: 'String lights', cost: 2, hp: 0.1, time: 0.6, trap: true, more: { wood: 1 }, note: 'Little lights along a roof edge' },
};
/** Traps always use the same material, whatever tier is picked. */
export const TRAP_MAT: Partial<Record<PieceKind, MatId>> = { spikes: 'wood', lantern: 'scrap', cans: 'scrap', beartrap: 'metal', floodlight: 'metal', campfire: 'wood', workbench: 'wood', chest: 'wood', palisade: 'wood', pit: 'wood', log: 'wood', tripline: 'fabric', flash: 'scrap', bell: 'scrap', snare: 'fabric', scarecrow: 'wood', barrel: 'metal', rack: 'wood', cot: 'fabric', gate: 'wood', wire: 'metal', stove: 'metal', rainbarrel: 'wood', planter: 'wood', fishtrap: 'wood',
  bed: 'wood', bigbed: 'wood', rug: 'fabric', chair: 'wood', table: 'wood', shelf: 'wood', plant: 'scrap', lamp: 'scrap', curtains: 'fabric', picture: 'wood', antlers: 'wood', chimney: 'stone', vane: 'metal', eaves: 'wood', lights: 'scrap' };
/** Everything a piece takes. `less` is for people who build with less. */
export const costOf = (k: PieceKind, t: Tier, less = 1): Partial<Mats> => { const c: Partial<Mats> = { [TRAP_MAT[k] ?? TIERS[t].mat]: Math.ceil(PIECES[k].cost * less) }; for (const [m, n] of Object.entries(PIECES[k].more ?? {}) as [MatId, number][]) c[m] = (c[m] ?? 0) + Math.ceil(n * less); return c; };
export const costText = (c: Partial<Mats>) => (Object.entries(c) as [MatId, number][]).map(([m, n]) => `${n} ${m}`).join(', ');
/** trap: seconds each one holds the Rake, how long it limps after, and how long it stays away. */
export const TRAPS = { pit: { hold: 6, limp: 70, drive: 34 }, log: { drive: 26, limp: 30, noise: 38 }, tripline: { stop: 1.5, limp: 14 }, wire: { stop: 3, limp: 45 }, bell: { noise: 20 }, flash: { limp: 0 }, snare: { chance: 0.55 }, scarecrow: { fooled: [0.9, 0.55, 0.25] } };
/** Everything stored within this many meters counts as if you carried it. A chest holds this much. */
export const CHEST = { near: 12, slots: 24, weight: 2600, each: 30 };
/** Seconds a fire has left before it is worth a warning. */
export const FIRE_LOW = 40, BARREL = 2, /** How much longer a stove somebody built burns. */ STOVE = 2.5;
export type JunkId = 'tire' | 'pallet' | 'drum' | 'crate' | 'sheet' | 'sacks' | 'blocks' | 'chair' | 'rags' | 'bucket' | 'mattress' | 'pipes';
/** Things lying about. Take one apart for what is in it, or lift it and put it where it is in the way. noise: how far taking it apart is heard. hp 0: too soft to be in anyone's way. size: width, height, depth. */
export const JUNK: Record<JunkId, { name: string; gives: Partial<Mats>; hp: number; noise: number; weight: number; size: [number, number, number]; lift: boolean }> = {
  tire: { name: 'Old tire', gives: { scrap: 4 }, hp: 60, noise: 9, weight: 12, size: [0.72, 0.24, 0.72], lift: true },
  pallet: { name: 'Pallet', gives: { wood: 5 }, hp: 70, noise: 20, weight: 12, size: [1.2, 1.1, 0.42], lift: true },
  drum: { name: 'Oil drum', gives: { metal: 4 }, hp: 170, noise: 27, weight: 9, size: [0.6, 0.88, 0.6], lift: true },
  crate: { name: 'Wooden crate', gives: { wood: 4, scrap: 1 }, hp: 90, noise: 20, weight: 10, size: [0.76, 0.62, 0.58], lift: true },
  sheet: { name: 'Roof sheet', gives: { metal: 3 }, hp: 90, noise: 27, weight: 8, size: [1.5, 1.05, 0.5], lift: true },
  sacks: { name: 'Feed sacks', gives: { fabric: 4 }, hp: 60, noise: 7, weight: 11, size: [0.95, 0.5, 0.7], lift: true },
  blocks: { name: 'Cinder blocks', gives: { stone: 5 }, hp: 210, noise: 22, weight: 10, size: [0.85, 0.42, 0.42], lift: true },
  chair: { name: 'Torn armchair', gives: { fabric: 3, wood: 2 }, hp: 80, noise: 12, weight: 7, size: [0.85, 0.85, 0.8], lift: true },
  rags: { name: 'Old clothes', gives: { fabric: 3 }, hp: 0, noise: 5, weight: 9, size: [0.8, 0.12, 0.6], lift: false },
  bucket: { name: 'Bucket of odds and ends', gives: { scrap: 4, metal: 1 }, hp: 0, noise: 14, weight: 11, size: [0.36, 0.34, 0.36], lift: false },
  mattress: { name: 'Mattress', gives: { fabric: 5, scrap: 2 }, hp: 90, noise: 8, weight: 6, size: [1.7, 0.95, 0.4], lift: true },
  pipes: { name: 'Bundle of pipes', gives: { metal: 3, scrap: 1 }, hp: 0, noise: 27, weight: 7, size: [1.5, 0.16, 0.4], lift: false },
};
export const JUNK_IDS = Object.keys(JUNK) as JunkId[];
/** start: how many lie about on the first day. more: how many turn up each morning. most: never more than this. time: seconds to take one apart. */
export const JUNKING = { start: 58, more: 9, most: 80, time: 2.2 };
export const REPAIR_COST = 1, REPAIR_FRACTION = 0.4, REFUND = 0.5, /** Changed your mind? Everything comes back for this many seconds. */ UNDO = 20;
export const GRID = 2, WALL_H = 2.5;

export const RAKE = {
  stalk: 1.7, walk: 2.6, hunt: 5.15, huntPerNight: 0.13, huntMax: 6.0, /** Always quicker than any chase. */ flee: 7.6, pounce: 12.4,
  sight: 21, lightBonus: 1.8, /** Each makes it harder to be seen, and they add up. Standing still or moving slowly, and no light on you at night. */ crouchSight: 0.55, still: 0.62, slow: 0.8, dark: 0.78,
  damage: 33.34, windup: 0.75, reach: 2.1, cooldown: 1.5, /** Straight at you from far away. */ rush: 7.4,
  breakDps: 26, breakPerNight: 5, trapHold: 13,
  /** It does not climb out closer to anybody than this if there is another way. */ minClimb: 22, /** Seen in its home: how much faster it runs, and how much shorter the time between its blows. */ rageRun: 1.17, rageHit: 0.62,
};
/** Boldness from 0 (only watches) to 1 (hunts freely). */
export const boldness = (night: number) => Math.min(1, [0, 0.32, 0.54, 0.73, 0.87, 0.96][night] ?? 1);

// ---- help for the screens ------------------------------------------------------------------------------------------
/** Where to look for things a recipe needs. */
export const LOOT_FROM: Partial<Record<LootId, string>> = { copper: 'drawers, crates and shelves', tools: 'workshops, barns and sheds', radio: 'houses and cabins', rifle: 'the most dangerous places', oldpistol: 'houses and the bunkhouse', oldshot: 'the most dangerous places', watch: 'houses', gold: 'the tunnels' };
/** What to pull out first when somebody just wants to eat, heal, change a battery or throw something. */
export const EAT_FIRST: readonly EatId[] = ['stew', 'meal', 'trout', 'beans', 'baked', 'soup', 'jerky', 'peaches', 'crackers', 'chocolate', 'honey', 'apple', 'potato', 'berry', 'tea', 'coffee', 'water', 'cola'];
export const THROWS: readonly GearId[] = ['lure', 'banger', 'flashpot', 'horn'];
/** Food that fills without wasting much. */
export function bestFood(g: Gear, food: number): EatId | '' { let best: EatId | '' = '', top = -9; for (const k of EAT_FIRST) { if (g[k] <= 0 || !EAT[k].food) continue; const room = 1 - food, v = Math.min(room, EAT[k].food) - Math.max(0, EAT[k].food - room) * 0.6; if (v > top) { top = v; best = k; } } return best; }
export const bestHeal = (g: Gear, hp: number, full: number = PLAYER.health): GearId | '' => { const lost = full - hp, l = (['rag', 'bandage', 'medkit'] as const).filter((k) => g[k] > 0); return l.find((k) => HEAL[k] >= lost - 2) ?? l[l.length - 1] ?? ''; };
export const bestCell = (g: Gear, bat: number): GearId | '' => bat < 0.3 && g.oldcell ? 'oldcell' : g.batteries ? 'batteries' : g.longcell ? 'longcell' : g.oldcell ? 'oldcell' : '';
