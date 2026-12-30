import { GEAR, NO_GEAR, NO_UPGRADES, TOKEN_PRICE, UPGRADES, UPGRADE_COST, type Gear, type GearId, type UpgradeId, type Upgrades } from '../data/balance';
export const SAVE_VERSION = 2;
export interface Settings { quality: 'auto' | 'low' | 'medium' | 'high'; sens: number; invert: boolean; lefty: boolean; buttons: number; motion: boolean; captions: boolean; master: number; effects: number; ambience: number; gamma: number; fps: boolean; grain: boolean; seenBright: boolean; taught: string[]; name: string; color: number }
export const DEFAULT_SETTINGS: Settings = { quality: 'auto', sens: 1, invert: false, lefty: false, buttons: 1, motion: true, captions: false, master: 0.9, effects: 1, ambience: 0.9, gamma: 1, fps: false, grain: true, seenBright: false, taught: [], name: '', color: 0 };
export interface SaveData { version: number; cash: number; tokens: number; upgrades: Upgrades; stash: Gear; bestNight: number; runs: number; earned: number; notes: string[]; settings: Settings; /** Gear that is on the ranch right now. Given back if the game closes in the middle of a run. */ out: Gear | null }
export const newSave = (): SaveData => ({ version: SAVE_VERSION, cash: 0, tokens: 0, upgrades: { ...NO_UPGRADES }, stash: { ...NO_GEAR }, bestNight: 0, runs: 0, earned: 0, notes: [], settings: { ...DEFAULT_SETTINGS, taught: [] }, out: null });
const num = (v: unknown, lo: number, hi: number, d: number) => typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d;
/** Turns anything into a valid save. Older versions are upgraded, bad values are replaced, nothing throws. */
export function loadSave(raw: unknown): SaveData {
  const out = newSave(); if (!raw || typeof raw !== 'object') return out; const s = raw as Record<string, any>;
  out.cash = Math.floor(num(s.cash ?? s.money, 0, 1e9, 0)); out.tokens = Math.floor(num(s.tokens, 0, 1e6, 0)); // version 1 called cash "money"
  for (const k of Object.keys(UPGRADES) as UpgradeId[]) out.upgrades[k] = Math.floor(num(s.upgrades?.[k], 0, UPGRADE_COST.length, 0)); for (const k of Object.keys(GEAR) as GearId[]) out.stash[k] = Math.floor(num(s.stash?.[k], 0, GEAR[k].max, 0));
  out.bestNight = Math.floor(num(s.bestNight, 0, 9999, 0)); out.runs = Math.floor(num(s.runs, 0, 1e6, 0)); out.earned = Math.floor(num(s.earned, 0, 1e9, 0)); if (Array.isArray(s.notes)) out.notes = [...new Set(s.notes.filter((n: unknown): n is string => typeof n === 'string' && /^n\d\d$/.test(n)))] as string[];
  if (s.out && typeof s.out === 'object') { out.out = { ...NO_GEAR }; for (const k of Object.keys(GEAR) as GearId[]) out.out[k] = Math.floor(num(s.out[k], 0, GEAR[k].max, 0)); }
  const g = s.settings ?? {}, d = DEFAULT_SETTINGS; out.settings = { quality: ['auto', 'low', 'medium', 'high'].includes(g.quality) ? g.quality : d.quality, sens: num(g.sens, 0.2, 3, 1), invert: !!g.invert, lefty: !!g.lefty, buttons: num(g.buttons, 0.8, 1.5, 1), motion: g.motion !== false, captions: !!g.captions, master: num(g.master, 0, 1, d.master), effects: num(g.effects, 0, 1, d.effects), ambience: num(g.ambience, 0, 1, d.ambience), gamma: num(g.gamma, 0.6, 1.8, 1), fps: !!g.fps, grain: g.grain !== false, seenBright: !!g.seenBright, taught: Array.isArray(g.taught) ? g.taught.filter((t: unknown) => typeof t === 'string').slice(0, 60) : [], name: typeof g.name === 'string' ? g.name.slice(0, 14) : '', color: Math.floor(num(g.color, 0, 3, 0)) };
  return out;
}
export const exportSave = (s: SaveData) => JSON.stringify({ kind: 'ranch-save', ...s });
export function importSave(text: string): SaveData | null { try { const j = JSON.parse(text); return j && j.kind === 'ranch-save' && typeof j.version === 'number' && j.version <= SAVE_VERSION ? loadSave(j) : null; } catch { return null; } }
export function buyGear(s: SaveData, g: GearId): boolean { const d = GEAR[g]; if (s.cash < d.price || s.stash[g] >= d.max) return false; s.cash -= d.price; s.stash[g] = Math.min(d.max, s.stash[g] + d.gives); return true; }
export function buyTokens(s: SaveData, n = 1): boolean { if (n < 1 || s.cash < n * TOKEN_PRICE) return false; s.cash -= n * TOKEN_PRICE; s.tokens += n; return true; }
export function buyUpgrade(s: SaveData, u: UpgradeId): boolean { const l = s.upgrades[u], c = UPGRADE_COST[l]; if (c === undefined || s.tokens < c) return false; s.tokens -= c; s.upgrades[u]++; return true; }
/** Moves gear from the shelf to the ranch, and back home again. */
export function packOut(s: SaveData, take: Gear): Gear { const g = { ...NO_GEAR }; for (const k of Object.keys(GEAR) as GearId[]) { g[k] = Math.max(0, Math.min(s.stash[k], Math.floor(take[k] ?? 0))); s.stash[k] -= g[k]; } s.out = { ...g }; return g; }
export function bringHome(s: SaveData, g: Gear) { for (const k of Object.keys(GEAR) as GearId[]) s.stash[k] = Math.min(GEAR[k].max, s.stash[k] + Math.max(0, g[k] ?? 0)); s.out = null; }
const DB = 'ranch', STORE = 'save';
const open = () => new Promise<IDBDatabase>((ok, no) => { const r = indexedDB.open(DB, 1); r.onupgradeneeded = () => r.result.createObjectStore(STORE); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
export async function readSave(): Promise<SaveData> { try { const db = await open(); return await new Promise((ok) => { const q = db.transaction(STORE).objectStore(STORE).get('main'); q.onsuccess = () => ok(loadSave(q.result)); q.onerror = () => ok(newSave()); }); } catch { return newSave(); } }
export async function writeSave(s: SaveData): Promise<boolean> { try { const db = await open(); return await new Promise((ok) => { const t = db.transaction(STORE, 'readwrite'); t.objectStore(STORE).put(JSON.parse(JSON.stringify(s)), 'main'); t.oncomplete = () => ok(true); t.onerror = () => ok(false); }); } catch { return false; } }
