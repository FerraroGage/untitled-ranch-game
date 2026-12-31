/** What a player wears and what they are good at. Everything here is a small whole number, so it is quick to send and easy to check. */
export interface Look { /** Coat color, also the color of your name. */ coat: number; print: number; legs: number; hat: number; mask: number; pack: number }
export const PARTS = ['coat', 'print', 'legs', 'hat', 'mask', 'pack'] as const; export type Part = typeof PARTS[number];
type Swatch = { name: string; css?: string };
export const WEAR: Record<Part, { name: string; list: Swatch[] }> = {
  coat: { name: 'Coat', list: [{ name: 'Orange', css: '#c96a1b' }, { name: 'Blue', css: '#2b6fa8' }, { name: 'Red', css: '#8f2f2a' }, { name: 'Green', css: '#7d8a3a' }, { name: 'Tan', css: '#b5996a' }, { name: 'Black', css: '#3c3e42' }, { name: 'Gray', css: '#8d9296' }, { name: 'Plum', css: '#6d3f5c' }] },
  print: { name: 'Pattern', list: [{ name: 'Plain' }, { name: 'Plaid' }, { name: 'Camouflage' }, { name: 'Reflective stripes' }] },
  legs: { name: 'Pants', list: [{ name: 'Work navy', css: '#2f3644' }, { name: 'Denim', css: '#3f5877' }, { name: 'Khaki', css: '#8a7650' }, { name: 'Olive', css: '#4d5233' }, { name: 'Charcoal', css: '#26272a' }, { name: 'Brown', css: '#5a4030' }] },
  hat: { name: 'Hat', list: [{ name: 'Just the hood' }, { name: 'Cap' }, { name: 'Ranch hat' }, { name: 'Wool hat' }, { name: 'Hard hat' }, { name: 'Headlamp band' }] },
  mask: { name: 'Mask', list: [{ name: 'Black', css: '#25272a' }, { name: 'Olive', css: '#59603a' }, { name: 'Bone', css: '#c9bfa6' }, { name: 'Rust', css: '#8a4a2a' }] },
  pack: { name: 'Backpack', list: [{ name: 'Canvas', css: '#8d8255' }, { name: 'Black', css: '#2b2c2e' }, { name: 'Red', css: '#7c2a22' }, { name: 'Navy', css: '#2c3d57' }] },
};
/** Whole outfits, one tap each. */
export const OUTFITS: { name: string; look: Look }[] = [
  { name: 'Caretaker', look: { coat: 0, print: 0, legs: 0, hat: 0, mask: 0, pack: 0 } }, { name: 'Old rancher', look: { coat: 4, print: 1, legs: 1, hat: 2, mask: 3, pack: 0 } }, { name: 'Hunter', look: { coat: 3, print: 2, legs: 3, hat: 1, mask: 1, pack: 0 } }, { name: 'Road crew', look: { coat: 0, print: 3, legs: 4, hat: 4, mask: 0, pack: 1 } },
  { name: 'Lumberjack', look: { coat: 2, print: 1, legs: 5, hat: 3, mask: 0, pack: 1 } }, { name: 'Night shift', look: { coat: 5, print: 0, legs: 4, hat: 5, mask: 0, pack: 1 } }, { name: 'Surveyor', look: { coat: 1, print: 3, legs: 2, hat: 4, mask: 2, pack: 3 } }, { name: 'Drifter', look: { coat: 7, print: 1, legs: 0, hat: 2, mask: 2, pack: 2 } },
];
export const cleanLook = (v: unknown): Look => { const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>; return Object.fromEntries(PARTS.map((k) => { const n = o[k]; return [k, typeof n === 'number' && Number.isInteger(n) && n >= 0 && n < WEAR[k].list.length ? n : 0]; })) as unknown as Look; };
/** The small ways one job differs from another. Times are multiplied, so below 1 is quicker. */
export interface Mods { /** Extra stamina training. */ stam: number; noise: number; work: number; build: number; search: number; make: number; heal: number; revive: number; battery: number; cold: number; slots: number; dress: number; fuel: number }
const NONE: Mods = { stam: 0, noise: 1, work: 1, build: 1, search: 1, make: 1, heal: 1, revive: 1, battery: 1, cold: 1, slots: 0, dress: 1, fuel: 1 };
export const CLASS_IDS = ['caretaker', 'hand', 'scout', 'medic', 'mechanic', 'hunter'] as const; export type ClassId = typeof CLASS_IDS[number];
export const CLASSES: Record<ClassId, { name: string; line: string; perks: string[]; mods: Mods }> = {
  caretaker: { name: 'Caretaker', line: 'Used to long nights on their own', perks: ['One more backpack space', 'Cold and hunger 15% slower'], mods: { ...NONE, slots: 1, cold: 0.85 } },
  hand: { name: 'Ranch hand', line: 'Good with an axe and a hammer', perks: ['Builds 30% faster', 'Chops, digs and mines 20% faster'], mods: { ...NONE, build: 0.7, work: 0.8 } },
  scout: { name: 'Scout', line: 'In, out, and gone', perks: ['Searches 40% faster', '16% more stamina'], mods: { ...NONE, search: 0.6, stam: 8 } },
  medic: { name: 'Medic', line: 'Gets people back on their feet', perks: ['Helps people up twice as fast', 'Bandages and medkits heal 30% more'], mods: { ...NONE, revive: 0.5, heal: 1.3 } },
  mechanic: { name: 'Mechanic', line: 'Keeps the lights on', perks: ['Fuel lasts 40% longer in generators', 'Flashlight lasts 25% longer', 'Makes things 30% faster'], mods: { ...NONE, fuel: 1.4, battery: 0.75, make: 0.7 } },
  hunter: { name: 'Hunter', line: 'Knows how to stay unheard', perks: ['Footsteps 20% quieter', 'Cuts meat twice as fast'], mods: { ...NONE, noise: 0.8, dress: 0.5 } },
};
export const cleanClass = (v: unknown): ClassId => CLASS_IDS.includes(v as ClassId) ? v as ClassId : 'caretaker';
