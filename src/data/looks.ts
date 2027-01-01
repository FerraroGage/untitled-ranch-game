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
export const CLASS_IDS = ['caretaker', 'hand', 'scout', 'medic', 'mechanic', 'hunter'] as const; export type ClassId = typeof CLASS_IDS[number];
/** One line each for what only this class can do, what it is better at, and what it cannot do. The numbers behind them are in perks.ts. */
export const CLASSES: Record<ClassId, { name: string; can: string; plus: string; but: string }> = {
  caretaker: { name: 'Caretaker', can: 'Opens locked doors quietly, without breaking them', plus: '2 more backpack spaces', but: 'No help in a chase' },
  hand: { name: 'Ranch hand', can: 'Builds with 25% less material', plus: 'One more bandage of health, and chops, digs and mines 40% faster', but: 'Pieces are not stronger' },
  scout: { name: 'Scout', can: 'Runs 5% faster', plus: 'Searches 40% faster', but: 'Normal stamina, and a hunting creature is still faster' },
  medic: { name: 'Medic', can: 'Gets up alone once per run, even with nobody around', plus: 'Helps people up twice as fast, bandages heal 50% more', but: 'Getting up takes 12 seconds and uses a bandage' },
  mechanic: { name: 'Mechanic', can: 'Repairs seized generators for 2 metal, twice as fast', plus: 'Makes workbench items anywhere', but: 'Repairs are loud, and work without a bench takes 50% longer' },
  hunter: { name: 'Hunter', can: 'Crouched and still, the compass shows where the creature is within 30 m', plus: 'Hits keep it away 30% longer', but: 'Never shows how far it is' },
};
export const cleanClass = (v: unknown): ClassId => CLASS_IDS.includes(v as ClassId) ? v as ClassId : 'caretaker';
