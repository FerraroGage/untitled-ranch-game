import { cleanClass, cleanLook, type ClassId, type Look } from '../data/looks';
import { GEAR, NO_GEAR, NO_UPGRADES, TOKEN_PRICE, UPGRADES, UPGRADE_COST, type Gear, type GearId, type UpgradeId, type Upgrades } from '../data/balance';
export const SAVE_VERSION = 2;
export interface Settings { quality: 'auto' | 'lowest' | 'low' | 'medium' | 'high'; sens: number; invert: boolean; lefty: boolean; buttons: number; motion: boolean; captions: boolean; master: number; effects: number; ambience: number; music: number; gamma: number; fps: boolean; /** Most frames a second. 0: the default for this device, 1000: no limit. */ cap: number; /** Wait for the screen between frames. Only the Windows app can turn this off. */ vsync: boolean; grain: boolean; ringing: boolean; full: boolean; seenBright: boolean; taught: string[]; name: string; look: Look; cls: ClassId; /** Last choice for a new group: anyone can join, or only with the code. */ open: boolean }
export const DEFAULT_SETTINGS: Settings = { quality: 'auto', sens: 1, invert: false, lefty: false, buttons: 1, motion: true, captions: false, master: 0.9, effects: 1, ambience: 0.9, music: 0.7, gamma: 1, fps: false, cap: 0, vsync: true, grain: true, ringing: true, full: true, seenBright: false, taught: [], name: '', look: cleanLook(null), cls: 'caretaker', open: false };
export interface SaveData { version: number; cash: number; tokens: number; upgrades: Upgrades; stash: Gear; bestNight: number; runs: number; earned: number; notes: string[]; settings: Settings; /** Gear that is on the ranch right now. Given back if the game closes in the middle of a run. */ out: Gear | null }
export const newSave = (): SaveData => ({ version: SAVE_VERSION, cash: 0, tokens: 0, upgrades: { ...NO_UPGRADES }, stash: { ...NO_GEAR }, bestNight: 0, runs: 0, earned: 0, notes: [], settings: { ...DEFAULT_SETTINGS, taught: [], look: cleanLook(null) }, out: null });
const num = (v: unknown, lo: number, hi: number, d: number) => typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d;
/** Turns anything into a valid save. Older versions are upgraded, bad values are replaced, nothing throws. */
export function loadSave(raw: unknown): SaveData {
  const out = newSave(); if (!raw || typeof raw !== 'object') return out; const s = raw as Record<string, any>;
  out.cash = Math.floor(num(s.cash ?? s.money, 0, 1e9, 0)); out.tokens = Math.floor(num(s.tokens, 0, 1e6, 0)); // version 1 called cash "money"
  for (const k of Object.keys(UPGRADES) as UpgradeId[]) out.upgrades[k] = Math.floor(num(s.upgrades?.[k], 0, UPGRADE_COST.length, 0)); for (const k of Object.keys(GEAR) as GearId[]) out.stash[k] = Math.floor(num(s.stash?.[k], 0, GEAR[k].max, 0));
  out.bestNight = Math.floor(num(s.bestNight, 0, 9999, 0)); out.runs = Math.floor(num(s.runs, 0, 1e6, 0)); out.earned = Math.floor(num(s.earned, 0, 1e9, 0)); if (Array.isArray(s.notes)) out.notes = [...new Set(s.notes.filter((n: unknown): n is string => typeof n === 'string' && /^n\d\d$/.test(n)))] as string[];
  if (s.out && typeof s.out === 'object') { out.out = { ...NO_GEAR }; for (const k of Object.keys(GEAR) as GearId[]) out.out[k] = Math.floor(num(s.out[k], 0, GEAR[k].max, 0)); }
  const g = s.settings ?? {}, d = DEFAULT_SETTINGS; out.settings = { quality: ['auto', 'lowest', 'low', 'medium', 'high'].includes(g.quality) ? g.quality : d.quality, sens: num(g.sens, 0.2, 3, 1), invert: !!g.invert, lefty: !!g.lefty, buttons: num(g.buttons, 0.8, 1.5, 1), motion: g.motion !== false, captions: !!g.captions, master: num(g.master, 0, 1, d.master), effects: num(g.effects, 0, 1, d.effects), ambience: num(g.ambience, 0, 1, d.ambience), music: num(g.music, 0, 1, d.music), gamma: num(g.gamma, 0.6, 1.8, 1), fps: !!g.fps, cap: [30, 60, 90, 120, 144, 240, 1000].includes(g.cap) ? g.cap : 0, vsync: g.vsync !== false, grain: g.grain !== false, ringing: g.ringing !== false, full: g.full !== false, seenBright: !!g.seenBright, taught: Array.isArray(g.taught) ? g.taught.filter((t: unknown) => typeof t === 'string').slice(0, 60) : [], name: typeof g.name === 'string' ? g.name.slice(0, 14) : '', look: cleanLook(g.look ?? { coat: g.color }), cls: cleanClass(g.cls), open: !!g.open };
  return out;
}
export const exportSave = (s: SaveData) => JSON.stringify({ kind: 'ranch-save', ...s });
export function importSave(text: string): SaveData | null { try { const j = JSON.parse(text); return j && j.kind === 'ranch-save' && typeof j.version === 'number' && j.version <= SAVE_VERSION ? loadSave(j) : null; } catch { return null; } }
export function buyGear(s: SaveData, g: GearId): boolean { const d = GEAR[g]; if (d.made || s.cash < d.price || s.stash[g] >= d.max) return false; s.cash -= d.price; s.stash[g] = Math.min(d.max, s.stash[g] + d.gives); return true; }
export function buyTokens(s: SaveData, n = 1): boolean { if (n < 1 || s.cash < n * TOKEN_PRICE) return false; s.cash -= n * TOKEN_PRICE; s.tokens += n; return true; }
export function buyUpgrade(s: SaveData, u: UpgradeId): boolean { const l = s.upgrades[u], c = UPGRADE_COST[l]; if (c === undefined || s.tokens < c) return false; s.tokens -= c; s.upgrades[u]++; return true; }
/** Moves gear from the shelf to the ranch, and back home again. */
export function packOut(s: SaveData, take: Gear): Gear { const g = { ...NO_GEAR }; for (const k of Object.keys(GEAR) as GearId[]) { g[k] = Math.max(0, Math.min(s.stash[k], Math.floor(take[k] ?? 0))); s.stash[k] -= g[k]; } s.out = { ...g }; return g; }
export function bringHome(s: SaveData, g: Gear) { for (const k of Object.keys(GEAR) as GearId[]) s.stash[k] = Math.min(GEAR[k].max, s.stash[k] + Math.max(0, g[k] ?? 0)); s.out = null; }
const DB = 'ranch', STORE = 'save', COPY = 'ranch-save';
/** One stored copy: the save, when it was written, and whether it was started only because the real one could not be read. */
type Stored = SaveData & { at?: number; blank?: boolean };
const good = (v: unknown): v is Stored => !!v && typeof v === 'object' && typeof (v as Stored).version === 'number';
/** The copy to trust: the newest one, but never a blank one while a real one exists. The older snapshot is the last resort. */
export function choose(copies: unknown[], safe?: unknown): Stored | null { const l = copies.filter(good).sort((a, b) => +!!a.blank - +!!b.blank || (b.at ?? 0) - (a.at ?? 0)); return l[0] && !l[0].blank ? l[0] : good(safe) ? safe : l[0] ?? null; }
const open = () => new Promise<IDBDatabase>((ok, no) => { const r = indexedDB.open(DB, 1); r.onupgradeneeded = () => r.result.createObjectStore(STORE); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); r.onblocked = () => no(new Error('blocked')); });
const get = (db: IDBDatabase, k: string) => new Promise<unknown>((ok, no) => { const q = db.transaction(STORE).objectStore(STORE).get(k); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); });
const put = (db: IDBDatabase, k: string, v: unknown) => new Promise<boolean>((ok) => { const t = db.transaction(STORE, 'readwrite', { durability: 'strict' }); t.objectStore(STORE).put(v, k); t.oncomplete = () => ok(true); t.onerror = t.onabort = () => ok(false); });
let blank = false;
/** Reads every copy there is. The first start of a new version also puts away a snapshot of the progress from before it. */
export async function readSave(version = ''): Promise<SaveData> {
  let main: unknown, safe: unknown, copy: unknown, failed = false, db: IDBDatabase | null = null; try { copy = JSON.parse(localStorage.getItem(COPY) ?? 'null'); } catch { /* damaged or not allowed */ }
  for (let i = 0; i < 3; i++) try { db = await open(); main = await get(db, 'main'); safe = await get(db, 'safe'); failed = false; break; } catch { failed = true; await new Promise((r) => setTimeout(r, 250)); }
  const s = choose([main, copy], (safe as { save?: unknown } | undefined)?.save); blank = failed && (!s || !!s.blank); if (db && !failed && s && !s.blank && (safe as { version?: string } | undefined)?.version !== version) await put(db, 'safe', { version, save: s }).catch(() => false);
  void navigator.storage?.persist?.().catch(() => false); return loadSave(s);
}
/** Writes both copies. Either one is enough to get everything back. */
export async function writeSave(s: SaveData): Promise<boolean> {
  const d = { ...JSON.parse(JSON.stringify(s)), at: Date.now(), ...(blank ? { blank: true } : {}) }; let ok = false; try { localStorage.setItem(COPY, JSON.stringify(d)); ok = true; } catch { /* full or not allowed */ }
  if (!blank) try { ok = await put(await open(), 'main', d) || ok; } catch { /* the other copy is there */ } return ok;
}
