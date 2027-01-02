/** What lies about, what is put away, and what things do when you use them. Only the host runs this, apart from the small checks at the end that the screen uses to explain. */
import { fullHealth } from '../data/perks';
import { isWorn, BEDS, breath, ARROW_KEEPS, BOOST, BOOSTS, CELLS, CHEST, EAT, FARM, GEAR, GUNS, HEAL, JUNK, JUNKING, JUNK_IDS, LOOT, MATS, MAT_IDS, NOISE, NO_MATS, PLAYER, RECIPES, SCARE, SURVIVAL, TRAPS, BEASTS, MAKERS, HALF_BAR, type BenchLevel, type BoostId, type EatId, type Gear, type GearId, type GunId, type JunkId, type LootId, type MatId, type Mats, type RecipeId } from '../data/balance';
import { Rng, clamp, hash } from '../core/rng';
import { BUILDINGS, CLEARINGS, DROPBOX, EXITS, FENCE, START, benches, buildingAt, containers, groundY, hatches, openings, plugs, pondEdge, reach, slope, waterDepth, type Box, type Level } from './layout';
import { Vector3 } from 'three';
import { addLoot, addMaterial, slotsUsed, type Pouch } from './backpack';
import { type Build, type Piece, cellCenter } from './building';
import type { Find } from './loot';
import type { Player, Sim } from './run';

/** r: quarter turns. */
export interface Junk { id: number; k: JunkId; x: number; y: number; z: number; r: number; hp: number }
export interface Store { mats: Mats; items: LootId[]; gear: Partial<Gear> }
export interface Rack { raw: number; done: number; t: number }
export interface Drop { /** Still in the box it was sold in. */ box?: 1; id: number; item: LootId | MatId | GearId; /** How many, for anything that comes in numbers. */ n?: number; /** Gear, not something to sell. */ g?: 1; /** Shots left in rough work. */ w?: number; /** Food put down for animals: seconds until they find it. */ bait?: number; x: number; y: number; z: number; lvl: Level }
export const JUNK_REF = 20000;
export const isMat = (k: string): k is MatId => Object.hasOwn(MATS, k);
const say = (sim: Sim, p: Player, d: string) => sim.say(p.id, d);

// ---- junk --------------------------------------------------------------------------------------------------------
/** The room one piece of junk takes up. Soft or flat things are in nobody's way. */
export function junkBoxes(j: Pick<Junk, 'k' | 'x' | 'y' | 'z' | 'r'>): Box[] | null { const J = JUNK[j.k]; if (!J.hp) return null; const [w, h, d] = J.size, a = (j.r % 2 ? d : w) / 2, b = (j.r % 2 ? w : d) / 2; return [{ x0: j.x - a, x1: j.x + a, z0: j.z - b, z1: j.z + b, y0: j.y, y1: j.y + h, lvl: 0, mat: 'junk', see: h < 0.8 }]; }
/** Whether it is a decent spot for something to have been dumped: flat, dry, and not in anyone's way. */
function dump(sim: Sim, x: number, z: number, wide: number) {
  if (sim.junk.some((j) => Math.hypot(j.x - x, j.z - z) < 1.9) || containers.some((c) => !c.lvl && Math.hypot(c.x - x, c.z - z) < 1.3)) return false;
  if (buildingAt(x, z, 0.35 + wide / 2) || pondEdge(x, z) < 2 || reach(x, z) > FENCE + 60) return false; const g = slope(x, z); if (Math.hypot(g[0], g[1]) > 0.4) return false;
  for (const [a, b] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) { const f = sim.world.nearestFree(x + a * wide * 0.6, z + b * wide * 0.6, 0, 0.6); if (!f || f[0] !== x + a * wide * 0.6 || f[1] !== z + b * wide * 0.6) return false; }
  if (openings.some((o) => o.kind !== 'window' && Math.hypot(o.x - x, o.z - z) < 2.6) || hatches.some((h) => Math.hypot(h.ax - x, h.az - z) < 2.6) || Math.hypot(START.x - x, START.z - z) < 6 || Math.hypot(DROPBOX.x - x, DROPBOX.z - z) < 3.5 || EXITS.some((e) => Math.hypot(e.x - x, e.z - z) < 6)) return false;
  return true;
}
/** Things turn up in yards and along the way. Where and what comes from the seed and the day. */
export function layJunk(sim: Sim, n: number) {
  const r = new Rng(hash('junk', sim.seed, sim.night)), ps = sim.living(), kinds = JUNK_IDS.map((k) => JUNK[k].weight), inside = BUILDINGS.filter((b) => reach(b.x, b.z) < FENCE); let left = Math.min(n, JUNKING.most - sim.junk.length);
  for (let i = 0; i < n * 40 && left > 0; i++) {
    const k = JUNK_IDS[r.weighted(kinds)], b = r.pick(r.chance(0.8) ? inside : BUILDINGS), c = r.pick(CLEARINGS), yard = r.chance(0.78); let x: number, z: number;
    if (yard) { const side = r.int(0, 3), off = r.range(0.9, 7), along = r.range(-0.6, 0.6); x = b.x + (side < 2 ? along * b.w : (side === 2 ? -1 : 1) * (b.w / 2 + off)); z = b.z + (side < 2 ? (side ? 1 : -1) * (b.d / 2 + off) : along * b.d); } else { const a = r.range(0, 6.283), d = r.range(0, c.r); x = c.x + Math.cos(a) * d; z = c.z + Math.sin(a) * d; }
    x = Math.round(x * 100) / 100; z = Math.round(z * 100) / 100; const turn = r.int(0, 3); if (!dump(sim, x, z, Math.max(JUNK[k].size[0], JUNK[k].size[2])) || (sim.night > 1 && ps.some((p) => Math.hypot(p.x - x, p.z - z) < 18))) continue; left--;
    addJunk(sim, k, x, Math.round(groundY(x, z) * 100) / 100, z, turn);
  }
}
export function addJunk(sim: Sim, k: JunkId, x: number, y: number, z: number, r: number): Junk { const j: Junk = { id: sim.newId(), k, x, y, z, r, hp: JUNK[k].hp }; sim.junk.push(j); syncJunk(sim, j); return j; }
export function syncJunk(sim: Sim, j: Junk) { sim.rev++; sim.world.setSolid(JUNK_REF + j.id, junkBoxes(j)); }
export function removeJunk(sim: Sim, j: Junk) {
  sim.junk = sim.junk.filter((q) => q !== j); sim.world.setSolid(JUNK_REF + j.id, null); sim.rev++; const [w, , d] = JUNK[j.k].size, far = Math.max(w, d) + 1;
  // Whatever stood on it comes down.
  for (const q of sim.junk.filter((q) => q.y > j.y + 0.1 && Math.hypot(q.x - j.x, q.z - j.z) < far).sort((a, b) => a.y - b.y)) { sim.world.setSolid(JUNK_REF + q.id, null); const y = sim.world.floorAt(q.x, q.z, q.y, 0, 0.12); if (y < q.y - 0.05) { q.y = y; sim.sound('drop', q.x, y, q.z, 0.9, 0); } syncJunk(sim, q); }
}
const JUNK_SOUND = (k: JunkId) => { const g = JUNK[k].gives; return g.metal ? 'break_metal' : g.wood ? 'break_wood' : g.fabric ? 'cloth' : g.stone ? 'rock_break' : 'fiddle'; };
/** Takes it apart. What does not fit in the pouch stays on the ground. */
export function scrapJunk(sim: Sim, p: Player, id: number) {
  const j = sim.junk.find((q) => q.id === id); if (!j || p.lvl || p.carry || sim.time < p.nextHand || Math.hypot(p.x - j.x, p.z - j.z) > PLAYER.reach + 1.1) return; const J = JUNK[j.k]; p.nextHand = sim.time + JUNKING.time * 0.8; p.make = null;
  sim.sound(JUNK_SOUND(j.k), j.x, j.y + 0.4, j.z, 0.9, 0); sim.noise(j.x, j.z, 0, J.noise, p.id); removeJunk(sim, j); const over: string[] = [];
  for (const [m, n] of Object.entries(J.gives) as [MatId, number][]) { const got = addMaterial(p.pouch, m, n); if (got < n) { dropMat(sim, m, n - got, j.x, j.z, 0); over.push(m); } } sim.emit({ e: 'found', to: p.id, d: JSON.stringify(Object.entries(J.gives).map(([m, n]) => [m, n])) }); if (over.length) say(sim, p, 'Your pouch is full. The rest is on the ground.');
}
export function liftJunk(sim: Sim, p: Player, id: number) { const j = sim.junk.find((q) => q.id === id); if (!j || p.lvl || p.carry || !JUNK[j.k].lift || Math.hypot(p.x - j.x, p.z - j.z) > PLAYER.reach + 1.1) return; removeJunk(sim, j); p.carry = j.k; p.carryHp = j.hp; p.held = 0; p.loading = 0; p.wantLoad = false; p.make = null; sim.sound('drop', p.x, p.y + 0.8, p.z, 0.7, 0); }
/** Where something carried would go, or why it cannot. The screen draws the same answer. */
export function putAt(world: Sim['world'], p: { x: number; y: number; z: number; lvl: number }, k: JunkId, x: number, z: number, r: number): { ok: true; y: number } | { ok: false; why: string } {
  if (p.lvl) return { ok: false, why: 'Not down here' }; const d = Math.hypot(p.x - x, p.z - z); if (d > 3.4) return { ok: false, why: 'Too far away' }; const y = world.floorAt(x, z, p.y + 1.05, 0, 0.2); if (Math.abs(y - p.y) > 1.75) return { ok: false, why: 'Too high' }; if (waterDepth(x, z) > 0.5) return { ok: false, why: 'Too wet here' };
  const [w, h, dd] = JUNK[k].size, a = (r % 2 ? dd : w) / 2 - 0.05, b = (r % 2 ? w : dd) / 2 - 0.05; if (world.blocked(x - a, x + a, z - b, z + b, y + 0.12, y + h, 0)) return { ok: false, why: 'Something is in the way' }; return { ok: true, y };
}
export function putJunk(sim: Sim, p: Player, x: number, z: number, r: number) {
  if (!p.carry) return; const c = putAt(sim.world, p, p.carry, x, z, r); if (!c.ok) { say(sim, p, c.why); return; } const b = junkBoxes({ k: p.carry, x, y: c.y, z, r })?.[0];
  if (b && [...sim.players.values()].some((q) => q.state === 'alive' && !q.lvl && q.x + 0.26 > b.x0 && q.x - 0.26 < b.x1 && q.z + 0.26 > b.z0 && q.z - 0.26 < b.z1 && b.y1 > q.y + 0.3 && b.y0 < q.y + 1.7)) { say(sim, p, 'Someone is standing there'); return; }
  const j = addJunk(sim, p.carry, x, c.y, z, r); if (p.carryHp > 0) j.hp = p.carryHp; p.carry = ''; sim.sound('drop', x, c.y + 0.2, z, 1, 0); sim.noise(x, z, 0, NOISE.search, p.id);
}
/** Lets go of whatever it is, right here. */
export function letGo(sim: Sim, p: Player) { if (!p.carry) return; const j = addJunk(sim, p.carry, p.x, sim.world.floorAt(p.x, p.z, p.y + 0.3, 0), p.z, 0); if (p.carryHp > 0) j.hp = p.carryHp; p.carry = ''; }

// ---- things on the ground ----------------------------------------------------------------------------------------
export function dropMat(sim: Sim, m: MatId, n: number, x: number, z: number, lvl: Level, y = lvl ? sim.world.floorAt(x, z, -6, 1) : groundY(x, z)) { const near = sim.drops.find((d) => d.item === m && !d.g && d.lvl === lvl && Math.hypot(d.x - x, d.z - z) < 1.3); if (near) near.n = (near.n ?? 0) + n; else sim.drops.push({ id: sim.newId(), item: m, n, x, y, z, lvl }); sim.rev++; }
export function dropGear(sim: Sim, k: GearId, n: number, x: number, y: number, z: number, lvl: Level, w?: number) { const near = w === undefined ? sim.drops.find((d) => d.g && d.item === k && d.lvl === lvl && d.bait === undefined && Math.hypot(d.x - x, d.z - z) < 0.7) : undefined; if (near) near.n = (near.n ?? 1) + n; else sim.drops.push({ id: sim.newId(), item: k, g: 1, n, ...(w === undefined ? {} : { w }), x, y, z, lvl }); sim.rev++; }
/** Picks up gear that somebody put down. */
export function takeGear(sim: Sim, p: Player, d: Drop): boolean {
  // A good gun takes the place of a damaged one, which stays behind.
  const k = d.item as GearId, has = gunFor(k); if (has && d.w === undefined && p.gear[k] > 0 && isWorn(p.life, has)) { p.gear[k] = 0; dropGear(sim, k, 1, p.x, p.y, p.z, p.lvl, p.life[has]); p.life[has] = 0; }
  const room = GEAR[k].max - p.gear[k]; if (room <= 0) { say(sim, p, GEAR[k].max === 1 ? 'You already have one' : 'You cannot carry more'); return false; } const n = Math.min(room, d.n ?? 1); p.gear[k] += n; if (d.w !== undefined) { const g = gunFor(k); if (g) p.life[g] = d.w; }
  if ((d.n = (d.n ?? 1) - n) <= 0) sim.drops = sim.drops.filter((q) => q !== d); sim.rev++; sim.sound('take', p.x, p.y + 0.5, p.z, 0.7, p.lvl); return true;
}
export const gunFor = (k: GearId): GunId | 0 => (Number(Object.keys(GUNS).find((g) => GUNS[+g as GunId].gear === k) ?? 0)) as GunId | 0;

// ---- chests ------------------------------------------------------------------------------------------------------
export const emptyStore = (): Store => ({ mats: { ...NO_MATS }, items: [], gear: {} });
const storeWeight = (s: Store) => MAT_IDS.reduce((n, m) => n + s.mats[m] * MATS[m].weight, 0);
/** Every chest close enough to work out of. */
export function chestsNear(sim: Sim, x: number, z: number, lvl: Level): [number, Store][] { if (lvl || !sim.stores.size) return []; return [...sim.stores].filter(([id]) => { const q = sim.build.pieces.get(id); if (!q) return false; const [cx, cz] = cellCenter(q.gx, q.gz); return Math.hypot(cx - x, cz - z) < CHEST.near; }); }
/** What is stored close by: materials and things to sell. */
export function nearby(sim: Sim, p: Player): { mats: Mats; items: LootId[] } { const out = { mats: { ...NO_MATS }, items: [] as LootId[] }; for (const [, s] of chestsNear(sim, p.x, p.z, p.lvl)) { for (const m of MAT_IDS) out.mats[m] += s.mats[m]; out.items.push(...s.items); } return out; }
export const sumMats = (a: Mats, b: Partial<Mats>): Mats => { const o = { ...a }; for (const m of MAT_IDS) o[m] += b[m] ?? 0; return o; };
/** What is missing, in words, or nothing. */
export const short = (have: Mats, cost: Partial<Mats>) => (Object.entries(cost) as [MatId, number][]).filter(([m, n]) => have[m] < n).map(([m, n]) => `${n} ${m}`).join(' and ');
/** Pays from the pouch first, then out of the chests nearby. Says what is missing if it cannot. */
export function pay(sim: Sim, p: Player, cost: Partial<Mats>): boolean {
  const near = chestsNear(sim, p.x, p.z, p.lvl), why = short(near.reduce((a, [, s]) => sumMats(a, s.mats), { ...p.pouch } as Mats), cost); if (why) { say(sim, p, `Needs ${why}`); return false; }
  for (const [m, n] of Object.entries(cost) as [MatId, number][]) { let left = n; const a = Math.min(left, p.pouch[m]); p.pouch[m] -= a; left -= a; for (const [, s] of near) { const b = Math.min(left, s.mats[m]); s.mats[m] -= b; left -= b; } } return true;
}
/** Uses up things meant for selling, from the backpack first. */
export function spendLoot(sim: Sim, p: Player, k: LootId, n: number) { for (const list of [p.items, ...chestsNear(sim, p.x, p.z, p.lvl).map(([, s]) => s.items)]) while (n > 0 && list.includes(k)) { list.splice(list.indexOf(k), 1); n--; } }
/** Moves things between a person and a chest. n above zero puts in, below zero takes out. */
export function stash(sim: Sim, p: Player, id: number, w: 'mat' | 'loot' | 'gear', k: string, n: number, quiet = false) {
  const s = sim.stores.get(id); if (!s) return; let moved = 0;
  if (w === 'mat' && isMat(k)) { if (n > 0) { const room = Math.floor((CHEST.weight - storeWeight(s)) / MATS[k].weight + 1e-6); moved = Math.max(0, Math.min(n, p.pouch[k], room)); p.pouch[k] -= moved; s.mats[k] += moved; if (!moved && room <= 0 && !quiet) say(sim, p, 'The chest is full'); } else { moved = addMaterial(p.pouch, k, Math.min(-n, s.mats[k])); s.mats[k] -= moved; if (!moved && !quiet) say(sim, p, 'Your pouch is as heavy as you can carry'); } }
  else if (w === 'loot' && Object.hasOwn(LOOT, k)) { const l = k as LootId, from = n > 0 ? p.items : s.items, to = n > 0 ? s.items : p.items, i = from.indexOf(l); if (i < 0) return; if (!addLoot(to, l, n > 0 ? CHEST.slots : sim.slots(p))) { if (!quiet) say(sim, p, n > 0 ? 'The chest is full' : 'Backpack is full'); return; } from.splice(i, 1); moved = 1; }
  else if (w === 'gear' && Object.hasOwn(GEAR, k)) { const g = k as GearId; if (GEAR[g].stays || n > 0 && !!p.life[gunFor(g)]) { say(sim, p, 'Keep that on you'); return; } const has = s.gear[g] ?? 0; if (n > 0) { moved = Math.min(n, p.gear[g], CHEST.each - has); if (moved <= 0) return; p.gear[g] -= moved; s.gear[g] = has + moved; } else { moved = Math.min(-n, has, GEAR[g].max - p.gear[g]); if (moved <= 0) { if (has && !quiet) say(sim, p, 'You cannot carry more'); return; } p.gear[g] += moved; s.gear[g] = has - moved; if (!s.gear[g]) delete s.gear[g]; } sim.steady(p); }
  if (moved && !quiet) sim.sound(w === 'mat' ? k === 'wood' ? 'gather_wood' : k === 'fabric' ? 'cloth' : 'gather_metal' : 'take', p.x, p.y + 0.7, p.z, 0.6, p.lvl);
}
/** Puts away everything that is not needed in hand. */
export function stowAll(sim: Sim, p: Player, id: number) { for (const m of MAT_IDS) if (p.pouch[m]) stash(sim, p, id, 'mat', m, p.pouch[m], true); for (const l of [...p.items]) stash(sim, p, id, 'loot', l, 1, true); sim.sound('drop', p.x, p.y + 0.7, p.z, 0.7, p.lvl); if (p.items.length || MAT_IDS.some((m) => p.pouch[m])) say(sim, p, 'The chest is full'); }
/** A chest that breaks spills everything. */
export function spill(sim: Sim, q: Piece) { const s = sim.stores.get(q.id); if (!s) return; sim.stores.delete(q.id); const [x, z] = cellCenter(q.gx, q.gz); let i = 0; const at = () => { const a = i++ * 2.4, d = 0.35 + i * 0.05; return [x + Math.cos(a) * d, z + Math.sin(a) * d]; }; for (const m of MAT_IDS) if (s.mats[m]) { const [a, b] = at(); dropMat(sim, m, s.mats[m], a * 1, b, 0, q.y); } for (const l of s.items) { const [a, b] = at(); sim.drops.push({ id: sim.newId(), item: l, x: a, y: q.y, z: b, lvl: 0 }); } for (const [g, n] of Object.entries(s.gear) as [GearId, number][]) if (n) { const [a, b] = at(); dropGear(sim, g, n, a, q.y, b, 0); } }

// ---- containers --------------------------------------------------------------------------------------------------
/** Takes one thing out of a container, if there is room. */
export function takeFind(sim: Sim, p: Player, f: Find[], i: number): [string, number] | null {
  const it = f[i]; if (!it) return null; let ok = true, n = 1;
  if (it === 'fuel') { ok = p.fuel < 2; if (ok) p.fuel++; } else if (isMat(it)) { n = addMaterial(p.pouch, it, 2); ok = n > 0; } else if (it in LOOT) ok = addLoot(p.items, it as LootId, sim.slots(p)); else { const g = it as GearId; ok = p.gear[g] < GEAR[g].max; n = GEAR[g].gives > 1 ? Math.ceil(GEAR[g].gives / 2) : 1; if (ok) p.gear[g] = Math.min(GEAR[g].max, p.gear[g] + n); }
  if (!ok) return null; f.splice(i, 1); return [it, n];
}

// ---- using things ------------------------------------------------------------------------------------------------
/** What would change if you ate or drank it, each from 0 to 1. */
export function eatEffect(p: { food: number; warm: number; stam: number }, k: EatId) { const e = EAT[k]; return { food: Math.min(1, p.food + e.food), warm: Math.min(1, p.warm + (e.warm ?? 0)), stam: Math.max(p.stam, Math.min(1, p.stam + (e.stam ?? 0))), fresh: e.fresh ?? 0 }; }
/** Why using it now would be a waste, or nothing. */
export function useProblem(p: { hp: number; food: number; warm: number; stam: number; bat: number; gear: Gear; boost?: Partial<Record<BoostId, number>> }, k: GearId, /** All the health there is to have. */ full: number = PLAYER.health): string {
  if (p.gear[k] <= 0) return 'You have none left'; if (k in EAT) { const e = EAT[k as EatId], a = eatEffect(p, k as EatId); return e.fresh || a.food - p.food > 0.02 || a.warm - p.warm > 0.05 || a.stam - p.stam > 0.05 ? '' : 'You are not hungry'; }
  if (k in HEAL) return p.hp >= full ? 'You are not hurt' : ''; if (k === 'patch') return p.hp >= full ? 'You are not hurt' : p.boost?.mend ? 'One is already working' : ''; if (k in CELLS) return p.bat > (k === 'oldcell' ? CELLS.oldcell.fill - 0.05 : 0.9) ? 'Your light has enough' : ''; if (k === 'meat') return ''; return '';
}
export const USABLE = (k: GearId) => k in EAT || k in HEAL || k in CELLS || ['patch', 'tablets', 'painkiller', 'scent', 'flare', 'lure', 'banger', 'flashpot', 'horn', 'call', 'bait', 'meat'].includes(k);
/** What can be used from inside a hiding place. */
const QUIET = (k: GearId) => k in EAT || k in HEAL || k in CELLS || k === 'patch' || k === 'tablets' || k === 'painkiller' || k === 'scent';
export function useGear(sim: Sim, p: Player, k: GearId, yaw: number, pitch: number) {
  if (!USABLE(k) || (p.hide >= 0 && !QUIET(k)) || p.gear[k] <= 0 || sim.time < p.nextUse) return; const why = useProblem(p, k, fullHealth(p.mods, p.boost)); if (why) { say(sim, p, why); return; }
  p.nextUse = sim.time + 0.3; p.gear[k]--; p.make = null; const snd = (e: string, v = 0.8, h = 1.2) => sim.sound(e, p.x, p.y + h, p.z, v, p.lvl), on = (b: BoostId, t: number = BOOSTS[b].t) => { p.boost[b] = Math.max(p.boost[b] ?? 0, t); };
  if (k in EAT) { const a = eatEffect(p, k as EatId); p.food = a.food; p.warm = a.warm; p.stam = Math.max(p.stam, a.stam); if (a.stam >= 0.22) p.tired = false; if (a.fresh) on('fresh', a.fresh); snd('eat', 0.8, 1.4); return; }
  if (k in HEAL) { p.hp = Math.min(fullHealth(p.mods, p.boost), p.hp + HEAL[k as keyof typeof HEAL] * p.mods.heal); snd('bandage', 0.8, 1); return; }
  if (k in CELLS) { const c = CELLS[k as keyof typeof CELLS]; p.bat = c.fill; p.cell = c.last; snd('click'); return; }
  switch (k) {
    case 'patch': on('mend'); snd('bandage', 0.6); return; case 'tablets': on('run'); snd('eat', 0.5, 1.4); return; case 'painkiller': if (!p.boost.tough) p.hp += PLAYER.health / 3; on('tough'); snd('eat', 0.5, 1.4); return; case 'scent': on('scent'); snd('rustle', 0.7); return;
    case 'flare': sim.fires.push({ id: 5000 + sim.newId(), x: p.x - Math.sin(p.yaw) * 1.6, y: p.y, z: p.z - Math.cos(p.yaw) * 1.6, lvl: p.lvl, t: SURVIVAL.flareBurn, kind: 'flare' }); sim.rev++; snd('flare', 1, 0.3); frighten(sim, 'flare', p.x, p.z, p.lvl, p.id); return;
    case 'horn': sim.sound('horn', p.x, p.y + 1.4, p.z, 1, p.lvl); frighten(sim, 'horn', p.x, p.z, p.lvl, p.id); return;
    case 'call': p.gear.call++; p.nextUse = sim.time + 6; sim.sound('deer_call', p.x, p.y + 1.4, p.z, 0.8, p.lvl); sim.noise(p.x, p.z, p.lvl, NOISE.call, p.id); callDeer(sim, p); return;
    case 'bait': case 'meat': { const x = p.x - Math.sin(p.yaw) * 0.9, z = p.z - Math.cos(p.yaw) * 0.9; sim.drops.push({ id: sim.newId(), item: k, g: 1, n: 1, bait: 8, x, y: sim.world.floorAt(x, z, p.y + 0.4, p.lvl), z, lvl: p.lvl }); sim.rev++; snd('rustle', 0.6, 0.3); return; }
    case 'lure': case 'banger': case 'flashpot': toss(sim, p, k, yaw, pitch); return;
  }
}
/** Throws something where they look. It lands on whatever is there. */
function toss(sim: Sim, p: Player, k: 'lure' | 'banger' | 'flashpot', yaw: number, pitch: number) {
  const up = clamp(pitch, -0.6, 0.7), dir = new Vector3(-Math.sin(yaw), 0, -Math.cos(yaw)), far = clamp(13 + up * 16, 3, 22), eye = new Vector3(p.x, p.y + 1.5, p.z), d = Math.max(0.4, Math.min(far, sim.world.ray(eye, dir.clone(), far + 0.4, p.lvl) - 0.4)), x = p.x + dir.x * d, z = p.z + dir.z * d, y = sim.world.floorAt(x, z, p.y + 1.4, p.lvl), air = 0.35 + d * 0.045;
  sim.lures.push({ t: k === 'lure' ? air : air + 0.8, n: k === 'lure' ? 5 : 1, x, y, z, lvl: p.lvl, k, p: p.id }); sim.emit({ e: 'throw', p: p.id, x: p.x, y: p.y + 1.45, z: p.z, l: p.lvl, d: `${x.toFixed(2)},${y.toFixed(2)},${z.toFixed(2)},${k}` });
}
/** Something loud or bright goes off. Animals run. The Rake may, and gets used to it. */
export function frighten(sim: Sim, k: 'flare' | 'banger' | 'flashpot' | 'horn' | 'flash', x: number, z: number, lvl: Level, pid: number): boolean {
  const S = SCARE[k], R = sim.rake; if (S.noise) sim.noise(x, z, lvl, S.noise, pid); if (S.beasts && !lvl) for (const b of sim.wild.list) { const d = Math.hypot(b.x - x, b.z - z); if (d < S.beasts) sim.wild.bolt(sim, b, x, z, 9 + (b.id % 5), d < 40); }
  return R.active && R.lvl === lvl && Math.hypot(R.x - x, R.z - z) < S.reach && R.scare(sim, S.chance, S.drive);
}
/** Deer that hear it come to look, as long as nothing has scared them. */
function callDeer(sim: Sim, p: Player) { let n = 0; for (const b of sim.wild.list) { const d = Math.hypot(b.x - p.x, b.z - p.z); if (b.kind || b.s > 1 || d > 95 || d < 9 || b.leaving) continue; if (++n > 2) break; const r = new Rng(hash('call', sim.seed, b.id, Math.floor(sim.time))); if (!r.chance(0.75)) continue; lead(b, p.x + (b.x - p.x) / d * r.range(9, 14), p.z + (b.z - p.z) / d * r.range(9, 14)); } }
/** Sends an animal somewhere at a walk, and makes it want to stay there. */
function lead(b: Sim['wild']['list'][number], x: number, z: number) { b.home = { x, z, r: 6 }; if (b.s > 1) return; b.s = 1; b.tx = x; b.tz = z; b.t = Math.hypot(b.x - x, b.z - z) / BEASTS[b.kind].walk + 4; }

// ---- every step --------------------------------------------------------------------------------------------------
/** Food left out, racks, scarecrows and cots. Runs a few times a second at most. */
export function tickCamp(sim: Sim, dt: number) {
  // Nobody is coming back for the first of three hundred things on the ground.
  while (sim.drops.length > 300) { const i = sim.drops.findIndex((d) => d.n !== undefined); sim.drops.splice(Math.max(0, i), 1); sim.rev++; }
  for (const d of [...sim.drops]) if (d.bait !== undefined && (d.bait -= dt) <= 0) {
    d.bait = 7; const R = sim.rake; for (const b of sim.wild.list) { const far = Math.hypot(b.x - d.x, b.z - d.z); if (far > 80 || b.s > 1 || b.leaving || (d.item === 'meat' && b.kind < 2)) continue; if (far < 2.2) { if (sim.time % 3 < 1) { sim.drops = sim.drops.filter((q) => q !== d); sim.rev++; } break; } lead(b, d.x, d.z); }
    // Meat smells. At night it brings something else.
    if (d.item === 'meat' && sim.phase === 'night' && !d.lvl) sim.rake.hear(sim, d.x, d.z, 0, 60, -1); if (d.item === 'meat' && R.active && R.lvl === d.lvl && Math.hypot(R.x - d.x, R.z - d.z) < 2.4) { sim.drops = sim.drops.filter((q) => q !== d); sim.sound('eat', d.x, d.y + 0.3, d.z, 1, d.lvl); sim.rev++; }
  }
  for (const [id, k] of sim.racks) { if (k.raw <= 0) continue; const q = sim.build.pieces.get(id), M = q && MAKERS[q.k]; if (!q || !M || k.done >= 9) continue; const [x, z] = cellCenter(q.gx, q.gz); if ((k.t += dt * (sim.hush(x, z) > 0.3 ? M.rain : 1)) < M.time) continue; k.t = 0; k.raw--; k.done++; q.on = k.raw + k.done * 10; sim.rev++; }
  const R = sim.rake; for (const q of sim.build.pieces.values()) {
    const crow = q.k === 'scarecrow'; if (!crow && q.k !== 'barrel') continue; const [x, z] = cellCenter(q.gx, q.gz); if (!crow && !sim.fires.some((f) => f.id === q.id + 100)) continue;
    for (const b of sim.wild.list) if (b.s < 2 && Math.hypot(b.x - x, b.z - z) < 13) sim.wild.bolt(sim, b, x, z, 3, false);
    // It takes a scarecrow for one of you, until it has looked at it from close by a few times.
    if (!crow || !R.active || R.lvl || R.driven > 0) continue; const d = Math.hypot(R.x - x, R.z - z), seen = (q.on ?? 0) >= 10, n = (q.on ?? 0) % 10; if (d < 2.3 && seen) { q.on = n + 1; sim.rev++; sim.damageRef(10000 + q.id, 24, false); R.set('retreat', 5); R.calm = Math.max(R.calm, 8); continue; }
    if (d < 24 && !seen && (R.state === 'stalk' || R.state === 'distant' || R.state === 'watch') && !sim.living().some((p) => R.canSee(sim, p)) && sim.world.sees(R.x, R.y + 1.7, R.z, x, q.y + 1.3, z, 0)) { const r = new Rng(hash('crow', sim.seed, q.id, Math.floor(sim.time))); if (r.chance(TRAPS.scarecrow.fooled[n] ?? 0)) { q.on = n + 10; R.drawn(x, z); } }
    else if (seen && d > 40) q.on = n;
  }
}
/** Morning: snares may have caught something. */
export function checkSnares(sim: Sim) { const r = new Rng(hash('snares', sim.seed, sim.night)); for (const q of sim.build.pieces.values()) if (q.k === 'snare' && !q.open && r.chance(TRAPS.snare.chance)) { q.open = true; q.on = 1; sim.rev++; } }
/** Everything that is working on somebody right now. */
export function tickBoosts(sim: Sim, p: Player, dt: number) {
  if (p.boost.mend) p.hp = Math.min(fullHealth(p.mods, p.boost), p.hp + BOOST.mend / BOOSTS.mend.t * dt); for (const k of Object.keys(p.boost) as BoostId[]) if ((p.boost[k] = p.boost[k]! - dt) <= 0) delete p.boost[k]; p.hp = Math.min(p.hp, fullHealth(p.mods, p.boost)); p.rest = breath(p.warm, p.hot, !!p.boost.fresh); p.ease = p.boost.run ? BOOST.run : 1; p.laden = !!p.carry;
  // A cot or a bed with a fire beside it.
  if (!p.lvl && p.speed < 0.2 && p.hp < PLAYER.health * 0.67 && p.hide < 0) { const gx = Math.floor(p.x / 2), gz = Math.floor(p.z / 2); let bed = 0; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const q = sim.build.at('cot', gx + i, gz + j, 0); if (q) bed = Math.max(bed, BEDS[q.k] ?? 0); } if (bed && sim.fires.some((f) => !f.lvl && f.kind !== 'flare' && Math.hypot(f.x - p.x, f.z - p.z) < 6)) p.hp = Math.min(PLAYER.health * 0.67, p.hp + HALF_BAR / 28 * bed * dt); }
}
/** Where an arrow ends up. Most can be used again. */
export function landArrow(sim: Sim, p: Player, yaw: number, pitch: number, range: number, at?: { x: number; y: number; z: number }) {
  const r = new Rng(hash('arrow', sim.seed, p.id, Math.floor(sim.time * 10))); if (!r.chance(ARROW_KEEPS)) return; let x: number, z: number; if (at) { x = at.x + r.range(-0.5, 0.5); z = at.z + r.range(-0.5, 0.5); } else { const c = Math.cos(pitch), dir = new Vector3(-Math.sin(yaw) * c, Math.sin(pitch) - 0.045, -Math.cos(yaw) * c).normalize(), d = Math.max(0.5, Math.min(range, sim.world.ray(new Vector3(p.x, p.y + 1.5, p.z), dir, range, p.lvl)) - 0.35); x = p.x + dir.x * d; z = p.z + dir.z * d; }
  dropGear(sim, 'arrows', 1, x, sim.world.floorAt(x, z, p.y + 1, p.lvl), z, p.lvl);
}

// ---- shared with the screen --------------------------------------------------------------------------------------
/** How good the nearest workbench is: 0 none, 1 one of the worn-out ones on the ranch, 2 one that somebody built. */
/** fuel: what is left in each generator. The machines in the shed do the work of a workbench while they have power. */
export function atBench(build: Build, x: number, z: number, lvl: number, fuel: readonly number[] = []): BenchLevel {
  if (!lvl && plugs.some((q) => q.k === 'tools' && fuel[q.gen] > 0 && Math.hypot(q.x - x, q.z - z) < 3.4)) return 2;
  if (!lvl) { const gx = Math.floor(x / 2), gz = Math.floor(z / 2); for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) { if (build.at('workbench', gx + i, gz + j, 0)?.k !== 'workbench') continue; const [cx, cz] = cellCenter(gx + i, gz + j); if (Math.hypot(cx - x, cz - z) < 3) return 2; } } return benches.some((b) => b.lvl === lvl && Math.hypot(b.x - x, b.z - z) < 3) ? 1 : 0;
}
export interface Lack { k: string; what: 'mat' | 'loot' | 'gear'; have: number; need: number }
/** Everything a recipe takes, and how much of it is there. */
export function needs(pouch: Pouch, items: readonly string[], gear: Gear, k: RecipeId, cost: Partial<Mats> = RECIPES[k].mats): Lack[] {
  const R = RECIPES[k]; return [...Object.entries(cost).map(([m, n]) => ({ k: m, what: 'mat' as const, have: pouch[m as MatId], need: n! })), ...Object.entries(R.loot).map(([l, n]) => ({ k: l, what: 'loot' as const, have: items.filter((i) => i === l).length, need: n! })), ...Object.entries(R.gear ?? {}).map(([g, n]) => ({ k: g, what: 'gear' as const, have: gear[g as GearId], need: n! }))];
}
export const nameOf = (k: string) => isMat(k) ? MATS[k].name : k in LOOT ? LOOT[k as LootId].name : k in GEAR ? GEAR[k as GearId].name : k;
export const BENCH_NEEDS = ['', 'Needs a workbench', 'Needs a workbench you built'];
/** Why something cannot be made right now, or nothing. Pass what is stored nearby along with what is carried. */
export function recipeProblem(pouch: Pouch, items: readonly string[], gear: Gear, k: RecipeId, bench: BenchLevel, cost?: Partial<Mats>): string {
  const R = RECIPES[k]; if (gear[R.gives] >= GEAR[R.gives].max) return GEAR[R.gives].max === 1 ? 'You already have one' : 'You cannot carry more'; const l = needs(pouch, items, gear, k, cost).filter((q) => q.have < q.need); if (R.bench > bench) return BENCH_NEEDS[R.bench];
  return l.length ? `Needs ${l.map((q) => `${q.need > 1 || q.what === 'mat' ? q.need + ' ' : ''}${nameOf(q.k).toLowerCase()}`).join(' and ')}` : '';
}
export { slotsUsed, FARM };
