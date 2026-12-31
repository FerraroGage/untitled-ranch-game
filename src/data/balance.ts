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

export type LootId = 'copper' | 'tools' | 'radio' | 'watch' | 'rifle' | 'gold' | 'hide' | 'silver';
/** weight: base odds. danger: how much the odds grow with location danger and night. */
export const LOOT: Record<LootId, { name: string; slots: number; value: number; weight: number; danger: number }> = {
  copper: { name: 'Scrap copper', slots: 1, value: 5, weight: 50, danger: -0.25 },
  tools: { name: 'Tools', slots: 2, value: 25, weight: 30, danger: -0.05 },
  radio: { name: 'Old radio', slots: 2, value: 40, weight: 12, danger: 0.25 },
  watch: { name: 'Watch', slots: 1, value: 75, weight: 8, danger: 0.4 },
  rifle: { name: 'Broken antique rifle', slots: 4, value: 220, weight: 1.6, danger: 1.0 },
  gold: { name: 'Gold bar', slots: 3, value: 400, weight: 0.4, danger: 1.6 },
  // Never lying in a drawer: one comes off an animal, the other out of the rock up on the mountains.
  hide: { name: 'Hide', slots: 3, value: 35, weight: 0, danger: 0 },
  silver: { name: 'Silver', slots: 2, value: 30, weight: 0, danger: 0 },
};
export const BACKPACK_SLOTS = 12;

export type MatId = 'scrap' | 'wood' | 'metal';
export const MATS: Record<MatId, { name: string; weight: number }> = {
  scrap: { name: 'Scrap', weight: 1 }, wood: { name: 'Wood', weight: 1.5 }, metal: { name: 'Metal', weight: 2.5 },
};
export const POUCH_WEIGHT = 90;

export type GearId = 'axe' | 'spade' | 'pick' | 'flashlight' | 'batteries' | 'medkit' | 'bandage' | 'flare' | 'lure' | 'pistol' | 'pistolAmmo' | 'shotgun' | 'shells' | 'rifle' | 'rifleAmmo' | 'seeds' | 'potato' | 'meat' | 'meal';
/** `made` things cannot be bought. You put them together on the ranch, or find them there. */
export const GEAR: Record<GearId, { name: string; price: number; gives: number; max: number; note: string; made?: boolean; found?: boolean }> = {
  axe: { name: 'Axe', price: 30, gives: 1, max: 1, note: 'Cuts down trees for wood' },
  spade: { name: 'Shovel', price: 25, gives: 1, max: 1, note: 'Digs up what is buried, and turns garden beds' },
  pick: { name: 'Pickaxe', price: 45, gives: 1, max: 1, note: 'Breaks boulders for metal. High up, for silver' },
  flashlight: { name: 'Good flashlight', price: 50, gives: 1, max: 1, note: 'Brighter, reaches farther' },
  batteries: { name: 'Batteries', price: 15, gives: 1, max: 9, note: 'One full charge' },
  medkit: { name: 'Medkit', price: 60, gives: 1, max: 5, note: 'Gives back all three bandages' },
  bandage: { name: 'Bandage', price: 0, gives: 1, max: 6, note: 'Gives back one bandage of health', made: true },
  flare: { name: 'Flare', price: 25, gives: 1, max: 9, note: 'Burns for 40 seconds' },
  lure: { name: 'Rattle can', price: 0, gives: 1, max: 4, note: 'Throw it. It goes to look', made: true },
  pistol: { name: 'Pistol', price: 300, gives: 1, max: 1, note: 'Six shots. Drives it off for a while' },
  pistolAmmo: { name: 'Pistol rounds', price: 40, gives: 6, max: 48, note: '6 rounds' },
  shotgun: { name: 'Shotgun', price: 700, gives: 1, max: 1, note: 'Two shots, very loud. Drives it off for longer' },
  shells: { name: 'Shotgun shells', price: 60, gives: 4, max: 32, note: '4 shells' },
  rifle: { name: 'Old rifle', price: 0, gives: 1, max: 1, note: 'Five shots, heard everywhere. Drives it off longest', made: true },
  rifleAmmo: { name: 'Rifle rounds', price: 80, gives: 5, max: 25, note: '5 rounds' },
  seeds: { name: 'Seed potatoes', price: 10, gives: 4, max: 24, note: 'Plants 4 garden beds' },
  potato: { name: 'Potato', price: 0, gives: 1, max: 12, note: 'Two make a meal at a fire', made: true, found: true },
  meat: { name: 'Raw meat', price: 0, gives: 1, max: 6, note: 'One makes a meal at a fire', made: true, found: true },
  meal: { name: 'Cooked meal', price: 0, gives: 1, max: 4, note: 'Fills you up and warms you', made: true },
};
export type Gear = Record<GearId, number>;
export const NO_GEAR: Gear = { axe: 0, spade: 0, pick: 0, flashlight: 0, batteries: 0, medkit: 0, bandage: 0, flare: 0, lure: 0, pistol: 0, pistolAmmo: 0, shotgun: 0, shells: 0, rifle: 0, rifleAmmo: 0, seeds: 0, potato: 0, meat: 0, meal: 0 };

export type GunId = 1 | 2 | 3;
/** cap: shots before reloading. reload: seconds, plus each for every round put in by hand. gap: seconds between shots. noise: how far it is heard. drive: how long a hit keeps it away. deaf: what one shot does to your ears, 0 to 1. */
export const GUNS: Record<GunId, { gear: 'pistol' | 'shotgun' | 'rifle'; ammo: 'pistolAmmo' | 'shells' | 'rifleAmmo'; cap: number; reload: number; each: number; gap: number; draw: number; noise: number; drive: number; range: number; spread: number; wide: number; deaf: number; count: string }> = {
  1: { gear: 'pistol', ammo: 'pistolAmmo', cap: 6, reload: 2.1, each: 0, gap: 0.2, draw: 0.35, noise: 130, drive: 38, range: 45, spread: 0.05, wide: 0.5, deaf: 0.34, count: 'rounds' },
  2: { gear: 'shotgun', ammo: 'shells', cap: 2, reload: 2.9, each: 0, gap: 0.42, draw: 0.45, noise: 175, drive: 70, range: 22, spread: 0.1, wide: 0.6, deaf: 0.62, count: 'shells' },
  3: { gear: 'rifle', ammo: 'rifleAmmo', cap: 5, reload: 1.5, each: 0.36, gap: 1.2, draw: 0.5, noise: 230, drive: 90, range: 95, spread: 0.022, wide: 0.42, deaf: 0.78, count: 'rounds' },
};
export const reloadTime = (g: GunId, n: number) => GUNS[g].reload + GUNS[g].each * n;

export type WorkId = 'chop' | 'dig' | 'mine' | 'till';
/** Work with tools. swing: seconds for one stroke. hits: strokes to finish. noise: how far each one is heard. */
export const WORK: Record<WorkId, { gear: 'axe' | 'spade' | 'pick'; n: 1 | 2 | 3; swing: number; hits: number; noise: number; tired: number }> = {
  chop: { gear: 'axe', n: 1, swing: 0.95, hits: 5, noise: 40, tired: 0.045 }, dig: { gear: 'spade', n: 2, swing: 1.25, hits: 4, noise: 13, tired: 0.03 }, mine: { gear: 'pick', n: 3, swing: 1.1, hits: 5, noise: 52, tired: 0.05 },
  till: { gear: 'spade', n: 2, swing: 1.25, hits: 2, noise: 11, tired: 0.025 },
};
/** wood: what one tree gives. fall: seconds from the last stroke to the ground. crash: how far that is heard. */
export const TREE = { wood: 15, fall: 2.3, crash: 85, spots: 7 };
export type RecipeId = 'axe' | 'spade' | 'pick' | 'bandage' | 'lure' | 'flare' | 'radio' | 'cell' | 'pistolAmmo' | 'shells' | 'rifleAmmo' | 'rifle' | 'medkit' | 'light';
/** Things you can put together on the ranch. bench: only at a workbench, and it can be heard. */
export const RECIPES: Record<RecipeId, { name: string; gives: GearId; n: number; mats: Partial<Record<MatId, number>>; loot: Partial<Record<LootId, number>>; time: number; bench: boolean }> = {
  axe: { name: 'Axe', gives: 'axe', n: 1, mats: { scrap: 3, wood: 2 }, loot: {}, time: 5, bench: false },
  spade: { name: 'Shovel', gives: 'spade', n: 1, mats: { scrap: 3, wood: 2 }, loot: {}, time: 5, bench: false },
  pick: { name: 'Pickaxe', gives: 'pick', n: 1, mats: { scrap: 5, wood: 3 }, loot: {}, time: 7, bench: false },
  bandage: { name: 'Bandage', gives: 'bandage', n: 1, mats: { scrap: 3 }, loot: {}, time: 4, bench: false },
  lure: { name: 'Rattle can', gives: 'lure', n: 1, mats: { scrap: 3 }, loot: { copper: 1 }, time: 4, bench: false },
  flare: { name: 'Flare', gives: 'flare', n: 1, mats: { scrap: 3, wood: 2 }, loot: {}, time: 5, bench: false },
  radio: { name: 'Batteries from a radio', gives: 'batteries', n: 3, mats: {}, loot: { radio: 1 }, time: 5, bench: false },
  medkit: { name: 'Medkit', gives: 'medkit', n: 1, mats: { scrap: 9 }, loot: { copper: 1 }, time: 9, bench: true },
  light: { name: 'Good flashlight', gives: 'flashlight', n: 1, mats: { scrap: 6, metal: 2 }, loot: { radio: 1 }, time: 9, bench: true },
  cell: { name: 'Battery', gives: 'batteries', n: 1, mats: { scrap: 2 }, loot: { copper: 1 }, time: 6, bench: true },
  pistolAmmo: { name: 'Pistol rounds', gives: 'pistolAmmo', n: 4, mats: { metal: 2 }, loot: { copper: 1 }, time: 7, bench: true },
  shells: { name: 'Shotgun shells', gives: 'shells', n: 2, mats: { scrap: 3 }, loot: { copper: 1 }, time: 6, bench: true },
  rifleAmmo: { name: 'Rifle rounds', gives: 'rifleAmmo', n: 3, mats: { metal: 2 }, loot: { copper: 2 }, time: 8, bench: true },
  rifle: { name: 'Mend the antique rifle', gives: 'rifle', n: 1, mats: { metal: 4, wood: 3 }, loot: { rifle: 1, tools: 1 }, time: 14, bench: true },
};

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
export const halves = (hp: number) => hp <= 0 ? 0 : Math.max(1, Math.min(6, Math.ceil((hp - 0.6) / (100 / 6))));
export const SURVIVAL = {
  coldNight: 1 / 340, coldRain: 1 / 480, warmShelter: 1 / 220, warmFire: 1 / 28, coldDamage: 0.5,
  hunger: 1 / 1500, starve: 40, freeze: 30, drop: 3.2, lowHunger: 0.3, hungryStamina: 0.55, food: 0.45,
  batteryWeak: 1 / 260, batteryGood: 1 / 330, fireBurn: 210, fuelBurn: 260, flareBurn: 40,
};
export type Kind = 0 | 1 | 2 | 3 | 4;
/** Whether a deer or an elk carries antlers. Its number decides, so that everybody sees the same one. */
export const antlered = (id: number) => hash(id, 'buck') % 3 === 0;
/** Deer, hares, coyotes, elk, foxes. day, night: how many are out. walk, run: meters a second. size, tall: the body. aim, wide, high: where a shot lands and how far off still counts. ears: how sharp they are. rake: how near it may come before they run. prey: whether it kills them. meat, hide: what a body gives. cry: what is heard when one is caught. feet: what running sounds like. */
export const BEASTS = [
  { day: 5, night: 2, walk: 1.1, run: 9.2, size: 0.36, tall: 1.4, hp: 2, aim: 0.95, wide: 0.5, high: 0.5, ears: 1, rake: 48, meat: 3, hide: true, prey: true, cry: 'deer_alarm', feet: 'deer_run' },
  { day: 4, night: 2, walk: 1.5, run: 8, size: 0.17, tall: 0.4, hp: 1, aim: 0.17, wide: 0.26, high: 0.24, ears: 0.6, rake: 36, meat: 1, hide: false, prey: true, cry: 'hare_run', feet: 'hare_run' },
  { day: 0, night: 3, walk: 1.2, run: 9.4, size: 0.2, tall: 0.75, hp: 2, aim: 0.44, wide: 0.36, high: 0.34, ears: 0.9, rake: 55, meat: 0, hide: true, prey: true, cry: 'paws', feet: 'paws' },
  { day: 3, night: 3, walk: 1.2, run: 9, size: 0.5, tall: 1.9, hp: 3, aim: 1.15, wide: 0.75, high: 0.65, ears: 0.9, rake: 54, meat: 5, hide: true, prey: true, cry: 'elk_alarm', feet: 'elk_run' },
  { day: 1, night: 1, walk: 1, run: 9.8, size: 0.16, tall: 0.5, hp: 1, aim: 0.28, wide: 0.28, high: 0.26, ears: 0.95, rake: 46, meat: 0, hide: true, prey: true, cry: 'paws', feet: 'paws' },
] as const;
/** Everything alive at once, at most: each guest is sent where they are many times a second. near: nothing appears closer to a player than this. */
export const HERDS = { most: 16, near: 60 };
/** A bull elk. warn: how near makes it stand its ground. charge: how near is too near. hit: the share of a health bar it takes, but never the last of it. push: meters. */
export const BULL = { warn: 13, charge: 5.5, windup: 0.9, run: 8.6, hit: HALF_BAR, push: 2.4 };
/** Coyotes. edge: seconds before dusk they come and after dawn they go. ring: how far off they circle. fire: how far they keep from one. weak: the health below which they dare to bite. */
export const PACK = { edge: 75, ring: 21, fire: 14, light: 24, shy: 5.5, weak: 34, bite: 6, body: 75 };
/** What a hit does. A deer takes two. The shotgun only counts as two up close. */
export const HURTS: Record<GunId, number> = { 1: 1, 2: 2, 3: 2 }, SHOT_CLOSE = 14;
/** Seconds of holding, and how far blood is smelled at night. */
export const DRESS = { time: 2.5, smell: 45, rot: 38 };
/** grow: seconds from planting to ripe in dry weather. rain: how much faster it goes in heavy rain. */
export const FARM = { grow: 390, rain: 1, least: 2, most: 3, seedBack: 0.45 };
/** Food for one meal, how long cooking takes, and what each kind of eating is worth. A tin is SURVIVAL.food. */
export const FOOD = { cook: 3, meat: 1, potatoes: 2, meal: 0.85, warmth: 0.35, potato: 0.12, berries: 0.08 };
/** How far each noise carries, in meters, before walls and upgrades. */
export const NOISE = { crouch: 2.5, walk: 8, sprint: 19, door: 13, force: 30, hammer: 27, search: 7, cans: 32, trap: 26, craft: 7, bench: 17, lure: 62, generator: 24, radio: 26 };

export type Tier = 0 | 1 | 2;
export const TIERS = [
  { name: 'Scrap', mat: 'scrap' as MatId, hp: 90 },
  { name: 'Wood', mat: 'wood' as MatId, hp: 200 },
  { name: 'Metal', mat: 'metal' as MatId, hp: 420 },
];
export type PieceKind = 'foundation' | 'wall' | 'half' | 'doorway' | 'door' | 'window' | 'roof' | 'stairs' | 'barricade' | 'spikes' | 'cans' | 'beartrap' | 'lantern' | 'floodlight' | 'campfire' | 'workbench';
/** The three pages of the building list. */
export const BUILD_GROUPS: { name: string; list: PieceKind[] }[] = [{ name: 'Shelter', list: ['foundation', 'wall', 'window', 'doorway', 'door', 'half', 'roof', 'stairs'] }, { name: 'Defense', list: ['barricade', 'spikes', 'cans', 'beartrap'] }, { name: 'Camp', list: ['workbench', 'campfire', 'lantern', 'floodlight'] }];
export const PIECES: Record<PieceKind, { name: string; cost: number; hp: number; time: number; trap?: boolean }> = {
  foundation: { name: 'Floor', cost: 4, hp: 1.6, time: 1.1 },
  wall: { name: 'Wall', cost: 4, hp: 1, time: 1.0 },
  half: { name: 'Half wall', cost: 2, hp: 0.6, time: 0.6 },
  doorway: { name: 'Doorway', cost: 3, hp: 1, time: 0.9 },
  door: { name: 'Door', cost: 3, hp: 0.7, time: 0.8 },
  window: { name: 'Window', cost: 3, hp: 0.75, time: 0.9 },
  roof: { name: 'Roof', cost: 4, hp: 0.9, time: 1.1 },
  stairs: { name: 'Stairs', cost: 5, hp: 0.9, time: 1.3 },
  barricade: { name: 'Boards', cost: 2, hp: 0.6, time: 0.8 },
  spikes: { name: 'Stakes', cost: 4, hp: 0.8, time: 1.1, trap: true },
  cans: { name: 'Noise cans', cost: 2, hp: 0.1, time: 0.6, trap: true },
  beartrap: { name: 'Bear trap', cost: 5, hp: 0.6, time: 0.9, trap: true },
  workbench: { name: 'Workbench', cost: 8, hp: 1.5, time: 2, trap: true },
  lantern: { name: 'Lantern', cost: 3, hp: 0.2, time: 0.6, trap: true },
  floodlight: { name: 'Floodlight', cost: 6, hp: 0.3, time: 1.2, trap: true },
  campfire: { name: 'Campfire', cost: 4, hp: 0.4, time: 0.9, trap: true },
};
/** Traps always use the same material, whatever tier is picked. */
export const TRAP_MAT: Partial<Record<PieceKind, MatId>> = { spikes: 'wood', lantern: 'scrap', cans: 'scrap', beartrap: 'metal', floodlight: 'metal', campfire: 'wood', workbench: 'wood' };
export const REPAIR_COST = 1, REPAIR_FRACTION = 0.4, REFUND = 0.5, /** Changed your mind? Everything comes back for this many seconds. */ UNDO = 20;
export const GRID = 2, WALL_H = 2.5;

export const RAKE = {
  stalk: 1.7, walk: 2.6, hunt: 5.15, huntPerNight: 0.13, huntMax: 6.0, /** Always quicker than any chase. */ flee: 7.6, pounce: 12.4,
  sight: 21, lightBonus: 1.8, crouchSight: 0.55, darkStill: 0.75,
  damage: 33.34, windup: 0.75, reach: 2.1, cooldown: 1.5, /** Straight at you from far away. */ rush: 7.4,
  breakDps: 26, breakPerNight: 5, trapHold: 13,
  minSpawn: 55,
};
/** Boldness from 0 (only watches) to 1 (hunts freely). */
export const boldness = (night: number) => Math.min(1, [0, 0.3, 0.48, 0.64, 0.78, 0.88][night] ?? 0.88 + (night - 5) * 0.05);
