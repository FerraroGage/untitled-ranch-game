/** Messages between devices. Everything that arrives is checked here before the game sees it. */
import { MIST, isPing } from '../sim/board';
import type { Line } from '../sim/fishing';
import { MOST_PLAYERS } from '../config';
import { BOOSTS, type Kind, GEAR, JUNK, LOOT, MATS, PIECES, RECIPES, UPGRADES, WORK, type BoostId, type GunId, type JunkId, type LootId, type MatId, type Mats, type WorkId, type RecipeId, type Gear, type GearId, type UpgradeId, type Upgrades } from '../data/balance';
import { CLASS_IDS, PARTS, WEAR, cleanClass, cleanLook, type ClassId, type Look } from '../data/looks';
import type { Cmd, SimEvent, Joiner, Fire, DoorState, Felled } from '../sim/run';
import { HALF, boulders, bushes, digs, plots, trees } from '../sim/layout';
import type { Input } from '../sim/move';
import type { Piece } from '../sim/building';
import type { Drop, Junk } from '../sim/goods';
import type { Mark } from '../sim/board';
import { SPOTS } from '../sim/spots';
import type { Dead } from '../sim/wildlife';
export type { Dead };

/** Letters that are hard to confuse when read aloud or off a screen. */
export const LETTERS = 'ABCDEFGHJKMNPQRTUVWXY';
export const makeCode = (rand = Math.random) => Array.from({ length: 4 }, () => LETTERS[Math.floor(rand() * LETTERS.length)]).join('');
export const cleanCode = (s: string) => { const c = s.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4); return c.length === 4 && [...c].every((l) => LETTERS.includes(l)) ? c : null; };

export type Num = number;
export interface PlayerView { id: number; name: string; color: number; x: Num; y: Num; z: Num; lvl: 0 | 1; yaw: Num; pitch: Num; speed: Num; st: 'alive' | 'down' | 'dead' | 'left'; crouch: boolean; light: boolean; good: boolean; held: number; hide: boolean; downT: Num; gone: boolean; bat: Num }
/** What somebody carries. */
export interface Bag { items: string[]; pouch: Mats; gear: Gear; fuel: Num; /** Shots left in rough work, by gun. */ life: Num[]; /** Stored close enough to work with. */ near: { mats: Mats; items: LootId[] } | null; /** What they are looking into: a container and its contents, or a chest. */ open: { k: 'box' | 'chest'; id: Num; items: string[]; mats?: Mats; gear?: Partial<Gear> } | null }
export type Self = Me & Bag;
export interface Me { hp: Num; warm: Num; hot: Num; food: Num; stam: Num; tired: boolean; bat: Num; light: boolean; /** How far what you are doing can be heard, in meters. */ loud: Num; held: 0 | GunId; mag: Num; /** Whole seconds left of everything that is working. */ boost: Partial<Record<BoostId, Num>>; carry: JunkId | ''; make: { k: RecipeId; t: Num } | null; hide: Num; payout: Num; ack: Num; x: Num; y: Num; z: Num; vy: Num; lvl: 0 | 1; st: PlayerView['st']; downT: Num; sheltered: boolean; ground: boolean; reload: Num; /** My part of the pot, and what walking out right now would pay with what I carry. */ share: Num; take: Num; /** Seconds until I get up by myself, or 0. */ rise: Num; /** Where the creature is, for a hunter keeping still. */ sense: Num | null }
export interface RakeView { x: Num; y: Num; z: Num; yaw: Num; lvl: 0 | 1; s: Num; speed: Num; crouch: boolean; claw: boolean }
/** kind: 0 deer, 1 hare, 2 coyote, 3 elk, 4 fox. s: 0 grazing, 1 walking, 2 head up and frozen, 3 running away, 4 head low (only those that charge or eat bodies). */
export interface BeastView { id: Num; kind: Kind; x: Num; z: Num; yaw: Num; s: 0 | 1 | 2 | 3 | 4 }
export interface Fast { t: 'fast'; n: Num; seed: Num; night: Num; phase: 'day' | 'night'; pt: Num; pot: Num; sun: Num; quiet: Num; rev: Num; players: PlayerView[]; rake: RakeView; /** Animals near this player. */ beasts: BeastView[]; /** The armored van: where, which way, and 1 standing, 2 about to go, 3 driving. */ van: [Num, Num, Num, Num] | null; me: Me; over: boolean }
export interface Slow { t: 'slow'; rev: Num; doors: DoorState[]; pieces: Piece[]; piles: Num[]; gens: Num[]; fires: Fire[]; drops: Drop[]; junk: Junk[]; /** Blood on the ground: x, z, how much. */ blood: [Num, Num, Num][]; notes: { id: Num; note: string; x: Num; y: Num; z: Num; lvl: 0 | 1 }[]; carcass: { x: Num; z: Num } | null; /** Containers somebody has looked into, and how many things are still in there. */ searched: [Num, Num][]; felled: Felled[]; rocks: Num[]; soil: Num[]; dead: Dead[]; /** 0 untouched, 1 tilled, 2 to 3 growing, 3 ripe. */ plots: Num[]; /** 1 has berries. */ bushes: Num[]; /** Generators somebody found to be seized. */ seized: Num[]; /** The bunker: whether the slit is open, and what is left at what price. */ shop: { open: boolean; list: [GearId, Num, Num][] }; /** What the van sells: what, how many are left, and the price. */ goods: [GearId, Num, Num][]; /** Places somebody has been to, by number. */ seen: Num[]; /** The map, uncovered squares as bits. */ fog: Num[]; /** Things on power that are switched on. */ on: Num[]; /** Fishing lines: whose, where the float is, and whether a fish has it. */ lines: Line[]; /** Marks put down for each other. */ marks: Omit<Mark, 'until'>[] }
export interface LobbyPlayer { id: Num; name: string; color: Num; look: Look; cls: ClassId; score: Num; phone: boolean; ready: boolean; /** Reached through a relay, not directly. */ relay: boolean }
export type ToHost = { t: 'hello'; v: Num; name: string; look: Look; cls: ClassId; score: Num; phone: boolean; token: string } | { t: 'gear'; gear: Gear; up: Upgrades } | { t: 'wear'; look: Look; cls: ClassId } | { t: 'in'; list: Input[] } | { t: 'cmd'; c: Cmd } | { t: 'ping'; n: Num } | { t: 'bye' };
/** Only the parts that changed. The first one has them all. */
export type SlowPart = { t: 'slow'; rev: Num } & Partial<Slow>;
export type ToClient = Fast | SlowPart | { t: 'bag'; bag: Bag } | { t: 'ev'; list: SimEvent[] } | { t: 'welcome'; id: Num; seed: Num; running: boolean; /** New to a run that is already going. */ late: boolean } | { t: 'lobby'; players: LobbyPlayer[]; host: Num; /** Whether people can hurt each other. */ ff: boolean } | { t: 'start'; seed: Num } | { t: 'move'; code: string; host: Num; open: boolean } | { t: 'no'; why: string } | { t: 'pong'; n: Num } | { t: 'end'; share: Num } | { t: 'rest' } | { t: 'again'; seed: Num };

type O = Record<string, any>;
const obj = (v: unknown): v is O => !!v && typeof v === 'object' && !Array.isArray(v);
const n = (v: unknown, lo = -1e6, hi = 1e6): v is number => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
const int = (v: unknown, lo = 0, hi = 1e9): v is number => n(v, lo, hi) && Number.isInteger(v);
const b = (v: unknown): v is boolean => typeof v === 'boolean';
const str = (v: unknown, max: number): v is string => typeof v === 'string' && v.length <= max;
export const cleanName = (s: unknown) => (typeof s === 'string' ? s.replace(/[^\p{L}\p{N} _.'-]/gu, '').trim().slice(0, 14) : '') || 'Stranger';
export function cleanGear(v: unknown): Gear { const o = obj(v) ? v : {}; return Object.fromEntries((Object.keys(GEAR) as GearId[]).map((k) => [k, int(o[k], 0, GEAR[k].max) ? o[k] : 0])) as Gear; }
export function cleanUp(v: unknown): Upgrades { const o = obj(v) ? v : {}; return Object.fromEntries((Object.keys(UPGRADES) as UpgradeId[]).map((k) => [k, int(o[k], 0, 5) ? o[k] : 0])) as Upgrades; }
const input = (v: unknown): v is Input => obj(v) && int(v.s) && n(v.mx, -1.01, 1.01) && n(v.mz, -1.01, 1.01) && n(v.yaw, -1e4, 1e4) && n(v.pitch, -1.6, 1.6) && b(v.sprint) && b(v.crouch) && n(v.dt, 0, 0.11);
const has = (o: object, k: unknown): k is string => typeof k === 'string' && Object.hasOwn(o, k);
const withId = ['door', 'force', 'search', 'pile', 'log', 'hatch', 'hide', 'gen', 'note', 'revive', 'fire', 'repair', 'unbuild', 'pdoor', 'disarm', 'pickup', 'dress', 'plant', 'harvest', 'berries', 'cook', 'chest', 'stow', 'scrap', 'lift', 'rack', 'mend', 'plug', 'unmark', 'coming'], plain = ['unhide', 'sell', 'trade', 'leave', 'reload', 'stop', 'close', 'unflag', 'drink', 'reel'];
export function validCmd(v: unknown): Cmd | null {
  if (!obj(v) || typeof v.c !== 'string') return null; const c = v.c;
  if (c === 'cast') return n(v.x, -HALF, HALF) && n(v.z, -HALF, HALF) ? { c, x: v.x, z: v.z } : null;
  if (c === 'cook' && v.k !== undefined) return int(v.id) && has(GEAR, v.k) ? { c, id: v.id, k: v.k } as Cmd : null;
  if (withId.includes(c)) return int(v.id) ? { c, id: v.id } as Cmd : null; if (plain.includes(c)) return { c } as Cmd;
  if (c === 'light') return b(v.on) ? { c, on: v.on } : null; if (c === 'take') return int(v.id) && int(v.i, -1, 40) ? { c, id: v.id, i: v.i } : null; if (c === 'drop' || c === 'arm') return int(v.i, 0, 40) ? { c, i: v.i } : null; if (c === 'dropmat') return has(MATS, v.m) && int(v.n, 1, 999) ? { c, m: v.m as MatId, n: v.n } : null;
  if (c === 'dropgear') return has(GEAR, v.k) ? { c, k: v.k as GearId, all: v.all === true } : null; if (c === 'break') return (v.w === 'gear' ? has(GEAR, v.k) : v.w === 'loot' && has(LOOT, v.k)) && int(v.n, 1, 999) ? { c, w: v.w as 'gear' | 'loot', k: v.k as string, n: v.n as number } : null; if (c === 'buy') return has(GEAR, v.k) && int(v.n, 1, 9) ? { c, k: v.k as GearId, n: v.n } : null; if (c === 'put') return n(v.x, -300, 300) && n(v.z, -300, 300) && int(v.r, 0, 3) ? { c, x: v.x, z: v.z, r: v.r } : null;
  if (c === 'use') return has(GEAR, v.k) && n(v.yaw, -1e4, 1e4) && n(v.pitch, -1.6, 1.6) ? { c, k: v.k as GearId, yaw: v.yaw, pitch: v.pitch } : null;
  if (c === 'stash') return int(v.id) && (v.w === 'mat' ? has(MATS, v.k) : v.w === 'loot' ? has(LOOT, v.k) : v.w === 'gear' && has(GEAR, v.k)) && int(v.n, -999, 999) && v.n !== 0 ? { c, id: v.id, w: v.w, k: v.k, n: v.n } : null;
  if (c === 'make') return typeof v.k === 'string' && Object.hasOwn(RECIPES, v.k) ? { c, k: v.k as RecipeId } : null;
  if (c === 'work') return typeof v.k === 'string' && Object.hasOwn(WORK, v.k) && int(v.id, 0, 1e5) ? { c, k: v.k as WorkId, id: v.id } : null;
  if (c === 'mark') return n(v.yaw, -1e4, 1e4) && n(v.pitch, -1.6, 1.6) && (v.k === undefined || isPing(v.k)) ? { c, yaw: v.yaw, pitch: v.pitch, ...(isPing(v.k) ? { k: v.k } : {}) } : null; if (c === 'flag') return n(v.x, -HALF, HALF) && n(v.z, -HALF, HALF) ? { c, x: v.x, z: v.z } : null;
  if (c === 'hold') return int(v.h, 0, 8) ? { c, h: v.h as 0 } : null; if (c === 'shoot') return n(v.yaw, -1e4, 1e4) && n(v.pitch, -1.6, 1.6) ? { c, yaw: v.yaw, pitch: v.pitch } : null; if (c === 'board') return int(v.id) && int(v.t, 0, 2) ? { c, id: v.id, t: v.t as 0 } : null;
  if (c === 'swap') return int(v.id) && typeof v.k === 'string' && Object.hasOwn(PIECES, v.k) && int(v.t, 0, 2) ? { c, id: v.id, k: v.k as 'wall', t: v.t as 0 } : null;
  if (c === 'build') return typeof v.k === 'string' && Object.hasOwn(PIECES, v.k) && int(v.t, 0, 2) && int(v.gx, -130, 130) && int(v.gz, -130, 130) && int(v.gy, 0, 3) && int(v.r, 0, 3) ? { c, k: v.k as 'wall', t: v.t as 0, gx: v.gx, gz: v.gz, gy: v.gy, r: v.r } : null;
  return null;
}
/** Checks a message from a guest. Returns null for anything malformed. */
export function fromClient(v: unknown): ToHost | null {
  if (!obj(v)) return null;
  switch (v.t) {
    case 'hello': return int(v.v) && n(v.score, 0, 1e9) && b(v.phone) && str(v.token, 40) ? { t: 'hello', v: v.v, name: cleanName(v.name), look: cleanLook(v.look), cls: cleanClass(v.cls), score: v.score, phone: v.phone, token: v.token } : null;
    case 'gear': return { t: 'gear', gear: cleanGear(v.gear), up: cleanUp(v.up) };
    case 'wear': return { t: 'wear', look: cleanLook(v.look), cls: cleanClass(v.cls) };
    case 'in': return Array.isArray(v.list) && v.list.length <= 40 && v.list.every(input) ? { t: 'in', list: v.list.map((i: Input) => ({ s: i.s, mx: i.mx, mz: i.mz, yaw: i.yaw, pitch: i.pitch, sprint: i.sprint, crouch: i.crouch, dt: i.dt })) } : null;
    case 'cmd': { const c = validCmd(v.c); return c ? { t: 'cmd', c } : null; }
    case 'ping': return n(v.n, 0, 1e15) ? { t: 'ping', n: v.n } : null; case 'bye': return { t: 'bye' };
  }
  return null;
}
const pos = (v: unknown) => obj(v) && n(v.x, -500, 500) && n(v.y, -100, 200) && n(v.z, -500, 500) && int(v.lvl, 0, 1);
const MOST = WEAR.coat.list.length - 1, worn = (v: unknown) => obj(v) && PARTS.every((k) => int(v[k], 0, WEAR[k].list.length - 1));
const pv = (v: unknown) => pos(v) && obj(v) && int(v.id) && str(v.name, 14) && int(v.color, 0, MOST) && n(v.yaw, -1e4, 1e4) && n(v.pitch, -2, 2) && n(v.speed, 0, 200) && ['alive', 'down', 'dead', 'left'].includes(v.st) && int(v.held, 0, 40);
const mats = (v: unknown) => obj(v) && Object.keys(MATS).every((k) => n(v[k], 0, 1e5)), names = (v: unknown, max: number) => Array.isArray(v) && v.length < max && v.every((i: unknown) => str(i, 12));
const opened = (v: unknown) => v === null || (obj(v) && (v.k === 'box' || v.k === 'chest') && int(v.id) && names(v.items, 200) && (v.mats === undefined || mats(v.mats)) && (v.gear === undefined || (obj(v.gear) && Object.entries(v.gear).every(([k, q]) => has(GEAR, k) && int(q, 0, 999)))));
const bag = (v: unknown) => obj(v) && n(v.fuel) && names(v.items, 64) && mats(v.pouch) && list(v.life, 12, (q) => n(q, -1, 999)) && (v.near === null || (obj(v.near) && mats(v.near.mats) && names(v.near.items, 400))) && opened(v.open) && obj(v.gear) && Object.keys(GEAR).every((k) => int(v.gear[k], 0, 999));
const self = (v: unknown) => pos(v) && obj(v) && [v.hp, v.warm, v.hot, v.loud, v.food, v.stam, v.bat, v.mag, v.hide, v.payout, v.ack, v.downT, v.vy, v.reload, v.share, v.take, v.rise].every((q) => n(q, -1e6, 1e9)) && (v.sense === null || n(v.sense, -4, 4)) && int(v.held, 0, 8) && obj(v.boost) && Object.entries(v.boost).every(([k, q]) => has(BOOSTS, k) && int(q, 0, 999)) && (v.carry === '' || has(JUNK, v.carry)) && (v.make === null || (obj(v.make) && Object.hasOwn(RECIPES, String(v.make.k)) && n(v.make.t, 0, 1.01))) && ['alive', 'down', 'dead', 'left'].includes(v.st);
const animal = (v: unknown) => obj(v) && int(v.id) && int(v.kind, 0, 5) && n(v.x, -500, 500) && n(v.z, -500, 500) && n(v.yaw, -10, 10);
const list = (v: unknown, max: number, f: (q: any) => boolean) => Array.isArray(v) && v.length <= max && v.every(f);
/** Every part of the slow state, and what a good one looks like. */
const PARTS_OF: Record<string, (q: unknown) => boolean> = {
  doors: (q) => list(q, 200, (d) => obj(d) && b(d.open) && b(d.locked) && n(d.hp) && n(d.barr)),
  pieces: (q) => list(q, 1500, (p) => obj(p) && int(p.id) && Object.hasOwn(PIECES, String(p.k)) && int(p.t, 0, 2) && int(p.gx, -130, 130) && int(p.gz, -130, 130) && int(p.gy, 0, 3) && int(p.r, 0, 3) && n(p.y, -100, 100) && n(p.hp)),
  piles: (q) => list(q, 200, (v) => n(v)),
  gens: (q) => list(q, 20, (v) => n(v)),
  fires: (q) => list(q, 200, (f) => pos(f) && n(f.t) && str(f.kind, 8)),
  drops: (q) => list(q, 400, (d) => pos(d) && int(d.id) && str(d.item, 12) && (d.n === undefined || int(d.n, 0, 1e5)) && (d.box === undefined || d.box === 1) && (d.g === undefined ? has(LOOT, d.item) || has(MATS, d.item) : has(GEAR, d.item))),
  junk: (q) => list(q, 200, (j) => obj(j) && int(j.id) && has(JUNK, j.k) && n(j.x, -500, 500) && n(j.y, -100, 200) && n(j.z, -500, 500) && int(j.r, 0, 3) && n(j.hp)),
  notes: (q) => list(q, 40, (d) => pos(d) && str(d.note, 6)),
  carcass: (q) => q === null || (obj(q) && n(q.x) && n(q.z)),
  searched: (q) => list(q, 400, (v) => Array.isArray(v) && v.length === 2 && int(v[0]) && int(v[1], 0, 99)),
  felled: (q) => list(q, 5000, (f) => obj(f) && int(f.i, 0, trees.length - 1) && n(f.a, -20, 20) && n(f.left, 0, 99)),
  rocks: (q) => list(q, boulders.length, (v) => int(v, 0, 99)),
  soil: (q) => list(q, digs.length, (v) => int(v, 0, 99)),
  dead: (q) => list(q, 60, (v) => animal(v) && int(v.left, 0, 1)),
  blood: (q) => list(q, 200, (v) => Array.isArray(v) && v.length === 3 && n(v[0], -500, 500) && n(v[1], -500, 500) && n(v[2], 0, 9)),
  plots: (q) => list(q, plots.length, (v) => n(v, 0, 3)) && (q as unknown[]).length === plots.length,
  seen: (q) => list(q, SPOTS.length, (v) => int(v, 0, SPOTS.length - 1)),
  fog: (q) => list(q, MIST.n, (v) => int(v, -2147483648, 2147483647)) && (q as unknown[]).length === MIST.n,
  on: (q) => list(q, 20, (v) => int(v, 0, 99)),
  lines: (q) => list(q, 8, (m) => int(m.id) && n(m.x, -HALF, HALF) && n(m.z, -HALF, HALF) && int(m.b, 0, 1)),
  marks: (q) => list(q, 40, (m) => pos(m) && int(m.id) && int(m.p) && (['look', 'flag', 'caught'].includes(m.k) || isPing(m.k)) && str(m.w, 24)),
  bushes: (q) => list(q, bushes.length, (v) => int(v, 0, 1)) && (q as unknown[]).length === bushes.length,
  seized: (q) => list(q, 20, (v) => int(v, 0, 99)),
  goods: (q) => list(q, 60, (w) => Array.isArray(w) && w.length === 3 && typeof w[0] === 'string' && Object.hasOwn(GEAR, w[0]) && int(w[1], 0, 99) && int(w[2], 0, 1e5)),
  shop: (q) => obj(q) && b(q.open) && list(q.list, 60, (w) => Array.isArray(w) && w.length === 3 && typeof w[0] === 'string' && Object.hasOwn(GEAR, w[0]) && int(w[1], 0, 99) && int(w[2], 0, 1e5)),
};
/** Checks a message from the host. */
export function fromHost(v: unknown): ToClient | null {
  if (!obj(v)) return null; let ok = false;
  switch (v.t) {
    case 'fast': ok = int(v.n) && int(v.seed, 0, 2 ** 32) && int(v.night, 1, 9999) && (v.phase === 'day' || v.phase === 'night') && n(v.pt, 0, 1e5) && n(v.pot, 0, 1e9) && n(v.sun, 0, 1e9) && n(v.quiet, 0, 1e5) && int(v.rev) && list(v.players, MOST_PLAYERS, pv) && pos(v.rake) && int(v.rake.s, 0, 20) && n(v.rake.yaw, -1e5, 1e5) && list(v.beasts, 40, (q) => animal(q) && int(q.s, 0, q.kind > 1 ? 4 : 3)) && (v.van === null || Array.isArray(v.van) && v.van.length === 4 && n(v.van[0], -400, 400) && n(v.van[1], -400, 400) && n(v.van[2], -1e4, 1e4) && int(v.van[3], 1, 3)) && self(v.me) && b(v.over); break;
    case 'bag': ok = bag(v.bag); break;
    case 'slow': ok = int(v.rev) && Object.keys(v).every((k) => k === 't' || k === 'rev' || Object.hasOwn(PARTS_OF, k) && PARTS_OF[k](v[k])); break;
    case 'ev': ok = list(v.list, 400, (e) => obj(e) && str(e.e, 24) && (e.d === undefined || str(e.d, 900) || n(e.d, -1e9, 1e9)) && [e.x, e.y, e.z, e.v, e.l, e.p, e.to].every((q) => q === undefined || n(q, -1e9, 1e9))); break;
    case 'welcome': ok = int(v.id) && int(v.seed, 0, 2 ** 32) && b(v.running) && b(v.late); break; case 'lobby': ok = int(v.host) && b(v.ff) && list(v.players, MOST_PLAYERS, (p) => obj(p) && int(p.id) && str(p.name, 14) && int(p.color, 0, MOST) && worn(p.look) && CLASS_IDS.includes(p.cls) && n(p.score, 0, 1e9) && b(p.phone) && b(p.relay)); break;
    case 'start': ok = int(v.seed, 0, 2 ** 32); break; case 'move': ok = typeof v.code === 'string' && cleanCode(v.code) === v.code && int(v.host) && b(v.open); break; case 'no': ok = str(v.why, 200); break; case 'pong': ok = n(v.n, 0, 1e15); break; case 'end': ok = n(v.share, 0, 1e9); break; case 'rest': ok = true; break; case 'again': ok = int(v.seed, 0, 2 ** 32); break;
  }
  return ok ? v as ToClient : null;
}
/** Prefer computers over phones, then the faster device. */
export const bestHost = (list: LobbyPlayer[]) => [...list].sort((a, c) => (a.phone ? 1 : 0) - (c.phone ? 1 : 0) || c.score - a.score)[0]?.id ?? 0;
export type { Joiner };
