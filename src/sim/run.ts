/** One run on the ranch. The host owns this: the world, the Rake, loot and damage. It never touches the screen. */
import type { ClassId } from '../data/looks';
import { mendCost, RISE, fullHealth, benchFor, makeTime, perk, priceOf, workTime, type Perk } from '../data/perks';
import { recipeMats, madeLife, BROKEN, FOUND, FOUND_SHOTS, fixables, isBroken, isWorn, unbroken, BASH, partsOf, GRID, WALL_H, HEAT, breath, HALF_BAR, halves, GEAR, GUNS, LOOT, NOISE, RECIPES, BARREL, COOKING, canCook, MAKERS, STOVE, BEASTS, BOOST, BULL, DRESS, FARM, FOOD, GUN_IDS, HURTS, JUNKING, MAT_IDS, SHOT_CLOSE, reloadTime, type BoostId, type GunId, type JunkId, type Mats, type RecipeId, NO_GEAR, NO_MATS, NO_UPGRADES, PIECES, PLAYER, TRAPS, TREE, WORK, type WorkId, REFUND, UNDO, REPAIR_COST, REPAIR_FRACTION, SURVIVAL, TIERS, TIME, TRAP_MAT, UPGRADES, backpackSlots, costOf, nightPay, type Gear, type GearId, type LootId, type MatId, type PieceKind, type Tier, type Upgrades } from '../data/balance';
import { angDiff, Rng, clamp, hash } from '../core/rng';
import { placesOn } from './finds';
import { type Box, fallen, DROPBOX, EXITS, wayOut, type Level, START, TUNNEL_Y, benches, boulders, buildingAt, bushes, plots, containers, digs, generators, groundY, HEATED, plugs, hatches, hides, ladderAt, lamps, openings, piles, props, trees, wetAt, woodIn } from './layout';
import { Vector3 } from 'three';
import { World } from './world';
import { Build, type Piece, blocksPath, cellCenter, isTrap, maxHp, onGround, pieceBoxes } from './building';
import { addLoot, addMaterial, lootValue, slotsUsed, type Pouch } from './backpack';
import { type Drop, type Junk, JUNK_REF, type Rack, type Store, addJunk, atBench, checkSnares, dropGear, dropMat, emptyStore, frighten, isMat, landArrow, layJunk, letGo, liftJunk, nearby, pay, putJunk, recipeProblem, removeJunk, scrapJunk, spendLoot, spill, stash, stowAll, sumMats, syncJunk, takeFind, takeGear, tickBoosts, tickCamp, useGear } from './goods';
export { atBench, recipeProblem };
import { fillContainer, isFind, rollLoot, type Find } from './loot';
import { Pot } from './pay';
import { atVan, bookVan, standVan, tickVan, vanStock, type Van } from './van';
import { TRADE, nearShop, scared, shopOpen, stockOn, type Stock } from './bunker';
import { Rake } from './rake';
import { Wild, type Dead } from './wildlife';
import { type Input, type Mover, stepMover } from './move';
import { Board, type PingKind } from './board';
import { Fishing, drink } from './fishing';
import { type Phase, strangeEvents, type StrangeEvent } from './sky';
import { calm, frozen, roofAt, weatherAt, type Weather } from './weather';

export interface Player extends Mover {
  id: number; name: string; color: number; hp: number; warm: number; /** Overheated, 0 to 1. */ /** Seconds at a full run, and when they may next run into something that holds. */ dash: number; thudT: number; hot: number; bat: number; light: boolean; items: LootId[]; pouch: Pouch; gear: Gear; fuel: number; state: 'alive' | 'down' | 'dead' | 'left'; downT: number; hide: number; up: Upgrades; held: 0 | GunId; mags: number[]; /** Shots left in whatever was put together by hand. */ life: number[]; /** Seconds left of everything that is working on them. */ boost: Partial<Record<BoostId, number>>; /** How long the batteries in the light last. */ cell: number; /** Junk in their arms, and the shape it is in. */ carry: JunkId | ''; carryHp: number; /** What they are looking into. */ open: { k: 'box' | 'chest'; id: number } | null; nextUse: number; loading: number; wantLoad: boolean; make: { k: RecipeId; t: number; x: number; z: number; beat: number } | null; shots: number; payout: number; budget: number; ack: number; stepT: number; /** How far the last noise carried, and until when it counts. */ loud: number; loudT: number; mods: Perk; cls: ClassId; /** Seconds until this one gets up alone, or 0, and whether that has been used. */ rise: number; risen: boolean; gone: boolean; goneT: number; /** Highest point since the ground was last touched, and time spent freezing. */ peak: number; /** How much of the next half bandage has healed, when the last blow fell, and whether it is healing now. */ mend: number; hurtT: number; mending: boolean; freeze: number; sheltered: boolean; reviveBy: number; reloadT: number; /** The tool in hand, how long it stays there, and when the next stroke may land. */ tool: 0 | 1 | 2 | 3; toolT: number; nextWork: number; /** When these hands may cook or cut up an animal again. */ nextHand: number;
}
export type KeptSim = ReturnType<Sim['keep']>;
/** What the map is made of. A run only fits the map it was played on. */
/** Where people stand when a run begins, from the middle of the track. */
const SPOTS_AT_GATE = [[0, 0], [1.2, 0], [-1.2, 1.4], [2.4, 1.4], [-2.4, 0], [0.5, 1.5], [-0.6, -1.3], [1.8, -1.3]];
export const MAP_KEY = [openings.length, containers.length, piles.length, trees.length, boulders.length, digs.length, plots.length, bushes.length, hides.length, hatches.length].join('.');
export interface Joiner { name: string; color: number; gear: Gear; up: Upgrades; cls?: ClassId }
export interface DoorState { open: boolean; locked: boolean; hp: number; barr: number; barrT: Tier; /** What the boards on it cost whoever put them up. */ paid?: number }
export interface SimEvent { e: string; x?: number; y?: number; z?: number; v?: number; l?: number; p?: number; d?: string | number; to?: number }
export interface Fire { id: number; x: number; y: number; z: number; lvl: Level; t: number; kind: 'camp' | 'stove' | 'flare' | 'barrel' }
export type Cmd =
  | { c: 'light'; on: boolean } | { c: 'door'; id: number } | { c: 'force'; id: number } | { c: 'search'; id: number } | { c: 'take'; id: number; i: number } | { c: 'drop'; i: number } | { c: 'arm'; i: number } | { c: 'dropmat'; m: MatId; n: number } | { c: 'dropgear'; k: GearId; all?: boolean } | { c: 'break'; w: 'gear' | 'loot'; k: string; n: number } | { c: 'close' } | { c: 'chest'; id: number } | { c: 'stash'; id: number; w: 'mat' | 'loot' | 'gear'; k: string; n: number } | { c: 'stow'; id: number } | { c: 'scrap'; id: number } | { c: 'lift'; id: number } | { c: 'put'; x: number; z: number; r: number } | { c: 'rack'; id: number } | { c: 'use'; k: GearId; yaw: number; pitch: number } | { c: 'pile'; id: number } | { c: 'log'; id: number } | { c: 'hatch'; id: number }
  | { c: 'hide'; id: number } | { c: 'unhide' } | { c: 'gen'; id: number } | { c: 'sell' } | { c: 'buy'; k: GearId; n: number } | { c: 'trade' } | { c: 'mend'; id: number } | { c: 'leave' } | { c: 'note'; id: number } | { c: 'revive'; id: number } | { c: 'fire'; id: number } | { c: 'reload' } | { c: 'make'; k: RecipeId } | { c: 'stop' }
  | { c: 'build'; k: PieceKind; t: Tier; gx: number; gz: number; gy: number; r: number } | { c: 'board'; id: number; t: Tier } | { c: 'repair'; id: number } | { c: 'swap'; id: number; k: PieceKind; t: Tier } | { c: 'unbuild'; id: number } | { c: 'pdoor'; id: number } | { c: 'disarm'; id: number } | { c: 'hold'; h: 0 | GunId } | { c: 'shoot'; yaw: number; pitch: number } | { c: 'pickup'; id: number } | { c: 'work'; k: WorkId; id: number }
  | { c: 'mark'; yaw: number; pitch: number; k?: PingKind } | { c: 'unmark'; id: number } | { c: 'coming'; id: number } | { c: 'flag'; x: number; z: number } | { c: 'unflag' }
  | { c: 'dress'; id: number } | { c: 'plant'; id: number } | { c: 'harvest'; id: number } | { c: 'drink' } | { c: 'plug'; id: number } | { c: 'reel' } | { c: 'cast'; x: number; z: number } | { c: 'berries'; id: number } | { c: 'cook'; id: number; /** Which dish. Left out, the best there is. */ k?: GearId };
/** A tree on the ground: which one, the way it fell, and the wood still in it. */
export interface Felled { i: number; a: number; left: number }
export const stoves = props.map((p, i) => ({ p, i })).filter((q) => q.p.m === 'barrel_stove').map(({ p }, i) => ({ id: i, x: p.x, y: p.y, z: p.z }));
const doorHp = { door: 130, barn: 220, window: 35 };
/** Seconds someone may be away before the run goes on without them. */
export const GONE = 150;

/** Electric stoves are asked for by this number plus their own. */
export const STOVES = 20000;
export class Sim {
  world = new World(); build = new Build(); /** When each piece went up. */ private fresh = new Map<number, number>(); pot = new Pot(); players = new Map<number, Player>(); rake: Rake;
  night = 1; phase: Phase = 'day'; phaseT = 0; over = false; time = 0; rev = 1;
  doors: DoorState[]; filled = new Map<number, Find[]>(); pilesLeft: number[]; genOk: boolean[]; genFuel: number[]; fires: Fire[] = []; drops: Drop[] = []; junk: Junk[] = []; /** What is in each chest, and what hangs on each rack, by piece. */ stores = new Map<number, Store>(); racks = new Map<number, Rack>(); private campT = 0; notes: { id: number; note: string; x: number; y: number; z: number; lvl: Level }[] = []; snares: { id: number; x: number; z: number }[] = []; lures: { t: number; n: number; x: number; y: number; z: number; lvl: Level; k?: 'lure' | 'banger' | 'flashpot'; p?: number }[] = [];
  felled: Felled[] = []; rocks: number[] = boulders.map(() => WORK.mine.hits); soil: number[] = digs.map(() => 0); private bark = new Map<number, number>(); private falling: { i: number; a: number; t: number; p: number }[] = [];
  wild: Wild; dead: (Dead & { at: number })[] = []; /** 0 untouched, 1 tilled, 2 to 3 growing, 3 ripe. */ plots: number[] = plots.map(() => 0); bushes: number[] = bushes.map(() => 1); private turned = new Map<number, number>(); private smellT = 20;
  /** Things that run on power and were switched on, like a television. */ on = new Set<number>(); private tuned = -99; fishing: Fishing; events: SimEvent[] = []; strange: StrangeEvent[] = []; carcass: { x: number; z: number } | null = null; quiet = 0; /** For checks: weather set by hand. */ forced: Partial<Weather> | null = null; private air = calm(); private r: Rng; private nextId = 1; private genNoise = 0; private slowT = 0; nightsSurvived = 0;
  /** What the group knows of the map, and the marks on it. */ board = new Board();
  constructor(public seed: number) {
    this.r = new Rng(hash('sim', seed)); this.rake = new Rake(new Rng(hash('rake', seed))); this.wild = new Wild(seed); this.fishing = new Fishing(seed);
    const r = new Rng(hash('setup', seed));
    for (const f of fallen(new Rng(hash('fallen', seed)))) { this.felled.push(f); this.world.clear(trees[f.i].box!); }
    this.doors = openings.map((o) => ({ open: o.kind === 'window' ? false : o.kind === 'barn' ? r.chance(0.35) : r.chance(o.inner ? 0.5 : 0.2), locked: false, hp: doorHp[o.kind], barr: 0, barrT: 0 as Tier }));
    for (const o of openings) if (o.kind === 'door' && !o.inner && o.b > 0 && r.chance(0.45)) { this.doors[o.id].locked = true; this.doors[o.id].open = false; }
    openings.forEach((o) => this.syncDoor(o.id));
    this.pilesLeft = piles.map((p) => Math.round(p.amount * r.range(0.6, 1.25))); this.genOk = generators.map(() => true); /* One or two have seized up. Never the one at the house. */ r.shuffle([1, 2, 3, 4]).slice(0, r.chance(0.5) ? 2 : 1).forEach((i) => { this.genOk[i] = false; }); this.genFuel = generators.map(() => 0);
    this.turnSoil(); bookVan(this, true);
    this.wild.morning(this); this.lay(); layJunk(this, JUNKING.start);
  }
  newId() { return this.nextId++; }
  slots(p: Player) { return backpackSlots(p.up.backpack) + p.mods.slots; }
  /** Everything that makes this run this run, as plain data. Sounds, throws and swings in the air are let go. */
  keep() {
    return { seed: this.seed, night: this.night, phase: this.phase, phaseT: this.phaseT, time: this.time, rev: this.rev, nightsSurvived: this.nightsSurvived, quiet: this.quiet, smellT: this.smellT, nextId: this.nextId, r: this.r.at, pot: { total: this.pot.total, atSunrise: this.pot.atSunrise, spent: this.pot.spent }, bought: this.bought, van: this.van, shut: this.shut, tried: [...this.tried], doors: this.doors, filled: [...this.filled], pilesLeft: this.pilesLeft, genOk: this.genOk, genFuel: this.genFuel, fires: this.fires, drops: this.drops, junk: this.junk, stores: [...this.stores], racks: [...this.racks], laid: this.laid, felled: this.felled, rocks: this.rocks, soil: this.soil, bark: [...this.bark], turned: [...this.turned], dead: this.dead, blood: this.blood, plots: this.plots, bushes: this.bushes, strange: this.strange, carcass: this.carcass, board: this.board.keep(), pieces: [...this.build.pieces.values()], players: [...this.players.values()].map((p) => ({ ...p, make: null, loading: 0, wantLoad: false, reloadT: 0, tool: 0 as const, toolT: 0, ack: 0, peak: -99 })), rake: this.rake.keep(), wild: this.wild.keep() };
  }
  /** Picks a run up where it was put down. */
  static from(k: KeptSim): Sim {
    const s = new Sim(k.seed); const { r, pot, filled, bark, turned, pieces, players, rake, wild, stores, racks, tried, board, ...rest } = k; for (const j of s.junk) s.world.setSolid(JUNK_REF + j.id, null); Object.assign(s, rest); s.van ??= null; standVan(s); s.stores = new Map(stores ?? []); s.racks = new Map(racks ?? []); s.junk ??= []; for (const j of s.junk) syncJunk(s, j); s.tried = new Set(tried ?? []); s.board.wake(board); s.r.at = r; Object.assign(s.pot, pot); s.filled = new Map(filled.map(([i, f]) => [i, f.map((x) => (x as string) === 'food' ? 'beans' : x).filter(isFind)])); s.bark = new Map(bark); s.turned = new Map(turned); s.build.load(pieces); for (const p of pieces) s.syncPiece(p, p.id);
    s.players = new Map(players.map((p) => [p.id, { ...p, mend: p.mend ?? 0, hurtT: p.hurtT ?? -99, mending: false, rise: p.rise ?? 0, risen: !!p.risen, gear: { ...NO_GEAR, ...p.gear, beans: Math.min(GEAR.beans.max, (p.gear.beans ?? 0) + ((p as { cans?: number }).cans ?? 0)) }, pouch: { ...NO_MATS, ...p.pouch }, mags: GUN_IDS.reduce<number[]>((l, g) => { l[g] = p.mags[g] ?? 0; return l; }, [0]), life: GUN_IDS.reduce<number[]>((l, g) => { l[g] = p.life?.[g] ?? GUNS[g].life; return l; }, [0]), boost: p.boost ?? {}, cell: p.cell ?? 1, carry: p.carry ?? '', carryHp: p.carryHp ?? 0, open: null, nextUse: 0, up: { ...NO_UPGRADES, ...p.up }, mods: perk(p.cls) }])); s.rake.wakeFrom(rake); s.wild.wakeFrom(wild);
    for (const f of s.felled) if (trees[f.i]?.box) s.world.clear(trees[f.i].box!); s.rocks.forEach((n, i) => { if (n <= 0) s.world.clear(boulders[i].box); }); openings.forEach((o) => s.syncDoor(o.id)); s.world.gate(s.gateOpen()); return s;
  }
  private laid: number[] = [];
  /** Puts out what the day's crows, smoke and cloth lead to. What nobody took yesterday is gone. */
  private lay() { this.drops = this.drops.filter((d) => !this.laid.includes(d.id)); this.laid = []; for (const p of placesOn(this.seed, this.night)) for (const l of p.loot) { this.laid.push(this.nextId); this.drops.push({ id: this.nextId++, item: l.item, x: l.x, y: l.y, z: l.z, lvl: 0 }); } }
  /** Loot in a container right now. Rolled the first time anyone looks each night, from the seed alone. */
  contents(id: number): Find[] { let f = this.filled.get(id); if (!f) this.filled.set(id, f = fillContainer(this.seed, id, this.night - 1)); return f; }
  addPlayer(id: number, j: Joiner): Player {
    const n = this.players.size, [sx, sz] = SPOTS_AT_GATE[n % SPOTS_AT_GATE.length], x = START.x + sx, z = START.z + sz;
    const p: Player = { id, name: j.name, color: j.color, x, y: groundY(x, z), z, vy: 0, lvl: 0, ground: true, yaw: 0, pitch: 0, stance: 0, stam: 1, food: 1, dash: 0, thudT: 0, tired: false, speed: 0, staminaLevel: j.up.stamina, pace: perk(j.cls).pace, mods: perk(j.cls), rise: 0, risen: false, cls: j.cls ?? 'caretaker', hp: fullHealth(perk(j.cls), {}), warm: 1, hot: 0, bat: 1, light: false, items: [], pouch: { ...NO_MATS }, gear: { ...NO_GEAR, ...j.gear }, fuel: 0, state: 'alive', downT: 0, hide: -1, up: { ...NO_UPGRADES, ...j.up }, held: 0, mags: GUN_IDS.map(() => 0).concat(0), life: GUN_IDS.reduce<number[]>((l, g) => { l[g] = GUNS[g].life; return l; }, [0]), boost: {}, cell: 1, carry: '', carryHp: 0, open: null, nextUse: 0, loading: 0, wantLoad: false, make: null, shots: 0, payout: 0, budget: 0.5, ack: 0, stepT: 0, loud: 0, loudT: 0, gone: false, goneT: 0, peak: -99, mend: 0, hurtT: -99, mending: false, freeze: 0, sheltered: false, reviveBy: 0, reloadT: 0, tool: 0, toolT: 0, nextWork: 0, nextHand: 0 };
    for (const g of GUN_IDS) if (p.gear[GUNS[g].gear]) p.mags[g] = Math.min(GUNS[g].cap, p.gear[GUNS[g].ammo || 'arrows']); this.steady(p); this.players.set(id, p); return p;
  }
  /** Somebody joins while the others are already here. By day they come in at the gate. At night they start beside a friend, because alone out there they would not last. */
  joinLate(id: number, j: Joiner): Player {
    this.pot.join(id, this.group()); const mate = this.living().find((q) => q.hide < 0), p = this.addPlayer(id, j); if (mate && (this.phase === 'night' || mate.lvl)) { p.x = mate.x; p.y = mate.y; p.z = mate.z; p.lvl = mate.lvl; }
    for (const q of this.players.values()) if (q.id !== id) this.say(q.id, `${j.name || 'Somebody'} joined you`); this.rev++; return p;
  }
  /** Makes room for somebody new: whoever is out of the run and gone for good is forgotten. */
  forget(id: number) { const p = this.players.get(id); if (p && p.state !== 'alive' && p.state !== 'down') { this.players.delete(id); this.rev++; } }
  /** Rounds sit in one bag, whichever gun they are for. No gun can hold more than there are. */
  steady(p: Player) { for (const g of GUN_IDS) { const G = GUNS[g]; if (G.ammo) p.mags[g] = p.gear[G.gear] ? Math.min(p.mags[g], p.gear[G.ammo]) : 0; } if (p.held && !p.gear[GUNS[p.held].gear]) { p.held = 0; p.loading = 0; p.wantLoad = false; } }
  living() { return [...this.players.values()].filter((p) => p.state === 'alive' && !p.gone); }
  inRun() { return [...this.players.values()].filter((p) => p.state === 'alive' || p.state === 'down'); }
  private group() { return this.inRun().map((p) => p.id); }
  /** What is this person's right now, and what leaving with everything they carry would pay at the gate nearest to them. */
  share(p: Player): [number, number] { const all = this.group(); if (p.state !== 'alive' && p.state !== 'down') return [0, 0]; const g = EXITS.reduce((a, b) => Math.hypot(b.x - p.x, b.z - p.z) < Math.hypot(a.x - p.x, a.z - p.z) ? b : a); return [this.pot.share(p.id, all), Math.round(this.pot.share(p.id, all, this.pot.total + lootValue(p.items)) * g.pays)]; }
  /** Which way a hunter who keeps still feels the creature is, or null. Never how far. */
  sense(p: Player): number | null { const k = this.rake; if (!p.mods.sense || p.state !== 'alive' || p.stance !== 1 || p.speed > 0.05 || !k.active || k.lvl !== p.lvl || Math.hypot(k.x - p.x, k.z - p.z) > p.mods.sense) return null; return Math.round(Math.atan2(k.x - p.x, -(k.z - p.z)) * 10) / 10; }
  emit(ev: SimEvent) { this.events.push(ev); if (ev.e === 'tripped' && ev.v === 2) this.board.caught(this, ev); }
  sound(e: string, x: number, y: number, z: number, v = 1, l: number = 0) { this.emit({ e, x, y, z, v, l }); }
  say(to: number, d: string) { this.emit({ e: 'say', d, to }); }
  noise(x: number, z: number, lvl: Level, r: number, pid: number) { this.wild.hear(this, x, z, lvl, r, pid); const p = this.players.get(pid); if (p) { if (this.time > p.loudT || r > p.loud) p.loud = r; if (p.loud === r) p.loudT = this.time + 1; } this.rake.hear(this, x, z, lvl, r * (buildingAt(x, z) && lvl === 0 ? 0.72 : 1) * (1 - this.hush(x, z) * 0.3), p?.id ?? -1); }
  /** The weather at one place, now. Always the same object, so read it at once. */
  sky(x: number, z: number): Weather { const w = weatherAt(this.seed, this.night, this.phase, this.phaseT, x, z, this.air); return this.forced ? Object.assign(w, this.forced) : w; }
  /** How much rain or snow muffles what can be heard here. */
  hush(x: number, z: number) { const w = this.sky(x, z); return w.rain + w.snow * 0.7; }

  // ---- movement -------------------------------------------------------------------------------------------------
  input(id: number, i: Input) {
    const p = this.players.get(id); if (!p || i.s <= p.ack) return; p.ack = i.s; i.dt = clamp(i.dt, 0, 0.1); if (p.budget < i.dt) return; p.budget -= i.dt;
    if (p.state !== 'alive') { p.yaw = i.yaw; p.pitch = i.pitch; return; }
    if (p.hide >= 0) { p.yaw = i.yaw; p.pitch = i.pitch; p.speed = 0; p.stam = Math.min(1, p.stam + PLAYER.staminaRegen * i.dt); return; }
    this.ram(p, i, id); const ran = stepMover(this.world, p, i); p.dash = ran && p.speed > PLAYER.sprint * 0.55 ? Math.min(1.5, p.dash + i.dt) : Math.max(0, p.dash - i.dt * 4); if (p.speed > 0.4) { p.stepT -= i.dt * p.speed; if (p.stepT <= 0) { p.stepT = ran ? 2.1 : 1.5; const base = ran ? NOISE.sprint : p.stance ? NOISE.crouch : NOISE.walk, splash = !p.lvl && wetAt(p.x, p.y, p.z) > 0.1 ? 1.5 : 1; this.noise(p.x, p.z, p.lvl, base * splash * (1 - UPGRADES.quiet.per * p.up.quiet), id); } }
    this.checkTraps(p, p.lvl, id);
  }
  /** Running into a shut door with some speed throws it open. A locked one takes a longer run, and boards hold. */
  private ram(p: Player, i: Input, id: number) {
    if (p.lvl || p.dash < BASH.run || !i.sprint || i.crouch) return; const s = Math.sin(i.yaw), c = Math.cos(i.yaw), dx = i.mx * c + i.mz * s, dz = -i.mx * s + i.mz * c, l = Math.hypot(dx, dz); if (l < 0.3) return; const ux = dx / l, uz = dz / l;
    /** Whether a shut doorway is right in front of them. */
    const ahead = (x: number, z: number, along: boolean, w: number) => { const v = along ? uz : ux, gap = along ? z - p.z : x - p.x, t = gap / v; if (Math.abs(v) < 0.55 || t < 0 || Math.abs(gap) > BASH.reach) return false; return Math.abs(along ? p.x + ux * t - x : p.z + uz * t - z) < w / 2 - 0.08; };
    const hit = (x: number, y: number, z: number, v: number, d: string) => { this.emit({ e: 'door_bash', x, y: y + 1, z, v, l: 0, p: id, d }); this.noise(x, z, 0, v === 1 ? NOISE.force : NOISE.bash, id); p.stam = Math.max(0, p.stam - BASH.breath); };
    for (const o of openings) { const d = this.doors[o.id]; if (o.kind === 'window' || d.hp <= 0 || d.open && d.barr <= 0 || Math.abs(o.y - p.y) > 1.2 || !ahead(o.x, o.z, o.axis === 'x', o.w)) continue;
      if (d.barr > 0 || d.locked && p.dash < BASH.lock) { if (this.time < p.thudT) return; p.thudT = this.time + 0.8; p.dash = 0; hit(o.x, o.y, o.z, 0.6, `${o.id},0`); return; }
      const hard = d.locked, away = (o.axis === 'x' ? uz * o.out[1] : ux * o.out[0]) >= 0 ? 1 : -1; d.locked = false; d.open = true; if (hard) d.hp *= 0.6; this.syncDoor(o.id); hit(o.x, o.y, o.z, hard ? 1 : 0.75, `${o.id},${away}`); return; }
    for (const q of this.build.pieces.values()) { if ((q.k !== 'door' && q.k !== 'gate') || q.open || Math.abs(q.y + q.gy * WALL_H - p.y) > 1.2) continue; const along = q.r === 0, x = (q.gx + (along ? 0.5 : 0)) * GRID, z = (q.gz + (along ? 0 : 0.5)) * GRID; if (!ahead(x, z, along, GRID)) continue; q.open = true; this.syncPiece(q, q.id); hit(x, q.y + q.gy * WALL_H, z, 0.75, '-1,0'); return; }
  }
  /** Whatever is underfoot. pid -1 is the Rake. */
  private checkTraps(b: { x: number; y: number; z: number }, lvl: Level, pid: number) {
    if (lvl !== 0) return; const q = this.build.at('cans', Math.floor(b.x / 2), Math.floor(b.z / 2), 0); if (!q || q.open) return; const k = q.k, rake = pid < 0, p = this.players.get(pid), [cx, cz] = cellCenter(q.gx, q.gz), y = q.y + 0.3;
    const line = k === 'cans' || k === 'tripline' || k === 'bell' || k === 'log' || k === 'flash' || k === 'wire', across = q.r % 2 === 0 ? Math.abs(b.z - cz) : Math.abs(b.x - cx), d = Math.hypot(b.x - cx, b.z - cz); if (line ? across > (rake ? 0.7 : 0.35) : d > (k === 'pit' ? 0.8 : rake ? 0.95 : 0.5)) return;
    const trip = (v?: number) => { q.open = true; this.rev++; if (rake) this.emit({ e: 'tripped', x: cx, y, z: cz, l: 0, ...(v ? { v } : {}) }); };
    switch (k) {
      case 'cans': if (p?.stance === 1) return; trip(); q.hp = 100; this.sound('cans', cx, y, cz, 1, 0); this.noise(cx, cz, 0, NOISE.cans, pid); setT(this, q, 4); if (rake) this.rake.startle(this); return;
      case 'beartrap': trip(2); this.sound('trap', cx, q.y + 0.1, cz, 1, 0); this.noise(cx, cz, 0, NOISE.trap, pid); if (rake) this.rake.trap(this); else if (p) { this.hurt(p, HALF_BAR, false); this.say(pid, 'You stepped in your own trap'); } return;
      case 'pit': if (p?.stance === 1) return; trip(2); this.sound('break_wood', cx, y, cz, 1, 0); this.noise(cx, cz, 0, NOISE.trap, pid); if (rake) { this.rake.x = cx; this.rake.z = cz; this.rake.trap(this, TRAPS.pit.hold, TRAPS.pit.limp, TRAPS.pit.drive); } else if (p) { this.hurt(p, HALF_BAR, false); this.say(pid, 'You fell into your own pit'); } return;
      case 'log': if (!rake) return; trip(2); this.sound('hit_wood', cx, y + 1, cz, 1, 0); this.sound('tree_crack', cx, y + 1.5, cz, 0.7, 0); this.noise(cx, cz, 0, TRAPS.log.noise, -1); this.emit({ e: 'rake_hit', x: this.rake.x, y: this.rake.y + 1.3, z: this.rake.z, l: 0 }); this.rake.limp = Math.max(this.rake.limp, TRAPS.log.limp); this.rake.drive(this, TRAPS.log.drive); return;
      case 'tripline': if (!rake) return; trip(); this.sound('twig', cx, y, cz, 1, 0); this.rake.stumble(this, TRAPS.tripline.stop, TRAPS.tripline.limp); return;
      case 'wire': if (!rake) return; trip(); this.sound('hit_metal', cx, y, cz, 0.7, 0); this.rake.stumble(this, TRAPS.wire.stop, TRAPS.wire.limp); return;
      case 'bell': if (p?.stance === 1) return; trip(); this.sound('ring', cx, y, cz, 1, 0); this.noise(cx, cz, 0, TRAPS.bell.noise, pid); setT(this, q, 12); if (rake) for (const w of this.living()) this.say(w.id, `A bell line rang ${where(w, cx, cz)}`); return;
      case 'flash': if (!rake) return; this.emit({ e: 'tripped', x: cx, y, z: cz, l: 0 }); this.emit({ e: 'flashpot', x: cx, y, z: cz, v: 1, l: 0 }); frighten(this, 'flash', cx, cz, 0, -1); this.breakPiece(q.id, false); return;
    }
  }
  // ---- doors, pieces -------------------------------------------------------------------------------------------
  syncDoor(id: number) {
    const o = openings[id], d = this.doors[id], solid = o.kind === 'window' ? d.hp > 0 || d.barr > 0 : (!d.open && d.hp > 0) || d.barr > 0; this.rev++;
    if (!solid) { this.world.setSolid(1000 + id, null); return; }
    const t = 0.06, w = o.w / 2, b: Box = o.axis === 'x' ? { x0: o.x - w, x1: o.x + w, z0: o.z - t, z1: o.z + t, y0: o.y, y1: o.y + o.h, lvl: 0, mat: 'door' } : { x0: o.x - t, x1: o.x + t, z0: o.z - w, z1: o.z + w, y0: o.y, y1: o.y + o.h, lvl: 0, mat: 'door' }; b.see = o.kind === 'window' || (d.open && d.barr > 0); this.world.setSolid(1000 + id, [b]);
  }
  syncPiece(p: Piece | undefined, id: number) { this.rev++; if (!p) { this.world.setSolid(10000 + id, null); return; } const b = pieceBoxes(p); this.world.setSolid(10000 + id, b.length ? b : null, blocksPath(p.k)); }
  strength(ref: number): number { if (ref >= JUNK_REF) return this.junk.find((j) => j.id === ref - JUNK_REF)?.hp ?? 0; if (ref >= 10000) return this.build.pieces.get(ref - 10000)?.hp ?? 0; const d = this.doors[ref - 1000]; if (!d) return 0; const o = openings[ref - 1000]; return d.barr + (o.kind === 'window' ? d.hp : d.open ? 0 : d.hp * (d.locked ? 1.3 : 1)); }
  isOpenable(ref: number) { if (ref >= 10000) return false; const o = openings[ref - 1000], d = this.doors[ref - 1000]; return !!o && o.kind !== 'window' && o.inner && d.barr <= 0; }
  nudgeOpen(ref: number) { const d = this.doors[ref - 1000], o = openings[ref - 1000]; if (d && !d.open) { d.open = true; this.syncDoor(ref - 1000); this.sound('door_slow', o.x, o.y + 1, o.z, 1, 0); } }
  damageRef(ref: number, n: number, quiet: boolean) {
    if (ref >= JUNK_REF) { const j = this.junk.find((q) => q.id === ref - JUNK_REF); if (!j) return; const before = Math.floor(j.hp / 22), metal = j.k === 'drum' || j.k === 'sheet'; j.hp -= n; if (j.hp <= 0) { removeJunk(this, j); this.sound(metal ? 'break_metal' : 'break_wood', j.x, j.y + 0.5, j.z, 1, 0); } else if (!quiet && Math.floor(j.hp / 22) !== before) this.sound(metal ? 'hit_metal' : 'hit_wood', j.x, j.y + 0.5, j.z, 1, 0); return; }
    if (ref >= 10000) { const p = this.build.pieces.get(ref - 10000); if (!p) return; const [x, z] = cellCenter(p.gx, p.gz), before = Math.floor(p.hp / 22); p.hp -= n; /* It cuts itself on the stakes, and gives up sooner. */ if (p.k === 'spikes' && !quiet) this.rake.gored(this, n); if (!quiet && Math.floor(p.hp / 22) !== before) this.sound(p.t === 2 ? 'hit_metal' : 'hit_wood', x, p.y + 1.2, z, 1, 0); if (p.hp <= 0) this.breakPiece(p.id, true); else this.slowT = Math.min(this.slowT, 0.2); return; }
    const id = ref - 1000, d = this.doors[id], o = openings[id]; if (!d) return; const before = Math.floor((d.barr + d.hp) / 22);
    if (d.barr > 0) { d.barr -= n; if (d.barr <= 0) { d.barr = 0; this.sound('break_wood', o.x, o.y + 1, o.z, 1, 0); this.syncDoor(id); } }
    else { d.hp -= n; if (d.hp <= 0) { d.hp = 0; d.open = true; d.locked = false; this.sound(o.kind === 'window' ? 'glass' : 'break_wood', o.x, o.y + 0.6, o.z, 1, 0); this.syncDoor(id); return; } }
    if (!quiet && Math.floor((d.barr + d.hp) / 22) !== before) this.sound(o.kind === 'window' && d.barr <= 0 ? 'glass_tap' : 'hit_wood', o.x, o.y + 1, o.z, 1, 0);
  }
  /** What stands on the ground goes down with a floor that is taken away, and up with one that is laid under it. */
  private settle(gx: number, gz: number) { const [x, z] = cellCenter(gx, gz), y = this.build.at('foundation', gx, gz, 0)?.y ?? buildingAt(x, z)?.y ?? groundY(x, z); for (const q of this.build.pieces.values()) { if (q.gx !== gx || q.gz !== gz || !onGround(q.k) || Math.abs(q.y - y) < 0.01) continue; q.y = y; this.syncPiece(q, q.id); const f = this.fires.find((a) => a.id === q.id + 100); if (f) f.y = y; } }
  breakPiece(id: number, loud: boolean) { const gone = this.build.remove(id); for (const q of gone) if (q.k === 'foundation') this.settle(q.gx, q.gz); for (const q of gone) { this.syncPiece(undefined, q.id); if (q.k === 'chest') spill(this, q); const M = MAKERS[q.k]; if (M) { const k = this.racks.get(q.id); this.racks.delete(q.id); const [x, z] = cellCenter(q.gx, q.gz); if (k?.raw && M.from) dropGear(this, M.from, k.raw, x, q.y, z, 0); if (k?.done) dropGear(this, M.out, k.done * M.each, x + 0.4, q.y, z, 0); } this.fires = this.fires.filter((f) => f.id !== q.id + 100); const [x, z] = cellCenter(q.gx, q.gz); if (loud || q.id !== id) this.sound(q.t === 2 ? 'break_metal' : 'break_wood', x, q.y + q.gy * 2.5 + 1, z, 1, 0); } return gone; }

  // ---- harm ----------------------------------------------------------------------------------------------------
  hurt(p: Player, n: number, byRake: boolean) {
    if (p.state !== 'alive') return; p.make = null; p.hurtT = this.time; p.mend = 0; p.hp -= n; this.emit({ e: byRake ? 'clawed' : 'hurt', p: p.id, x: p.x, y: p.y + 1.2, z: p.z, v: n / 40, l: p.lvl });
    if (p.hp > 0) return; p.hp = 0; p.hide = -1; p.light = false; p.open = null; letGo(this, p);
    // A medic gets up again by themselves, once, if there is a bandage to do it with.
    if (p.mods.rises && !p.risen && p.gear.bandage > 0) { p.risen = true; p.rise = RISE.time; }
    if (p.rise > 0 || this.living().some((q) => q.id !== p.id)) { p.state = 'down'; p.downT = PLAYER.reviveWindow; this.emit({ e: 'down', p: p.id, d: p.name }); } else this.die(p);
    this.lastOnes();
  }
  /** With nobody left on their feet there is no one to help, unless someone is about to get up alone. */
  private lastOnes() { if (this.living().length || [...this.players.values()].some((q) => q.state === 'down' && q.rise > 0)) return; for (const q of this.players.values()) if (q.state === 'down') this.die(q); }
  private getUp(p: Player) { p.state = 'alive'; p.rise = 0; p.gear.bandage = Math.max(0, p.gear.bandage - 1); p.hp = PLAYER.bandage * RISE.health; p.peak = -99; this.sound('bandage', p.x, p.y + 0.6, p.z, 0.8, p.lvl); this.emit({ e: 'revived', p: p.id, d: p.name }); }
  die(p: Player) { p.rise = 0; p.state = 'dead'; p.items = []; p.gear = { ...NO_GEAR }; p.payout = 0; this.emit({ e: 'died', p: p.id, d: p.name }); this.checkOver(); }
  checkOver() { if (!this.inRun().length) { this.over = true; this.pot.total = 0; } }
  pullOut(p: Player) { const h = hides[p.hide]; p.hide = -1; if (h) { p.x = h.ex; p.z = h.ez; } this.emit({ e: 'pulled', p: p.id }); }
  /** How bright a spot is, from fires, flares and powered lamps. 0 is moonlight, 1 is right beside a fire. */
  lightAt(x: number, z: number, lvl: Level): number {
    let v = 0; for (const f of this.fires) if (f.lvl === lvl) v = Math.max(v, 1 - Math.hypot(f.x - x, f.z - z) / (f.kind === 'flare' ? 9 : 7));
    if (lvl === 0) { for (const l of lamps) if (this.genFuel[l.gen] > 0) v = Math.max(v, 1.1 - Math.hypot(l.x - x, l.z - z) / (l.kind === 'flood' ? 13 : 7)); for (const q of this.build.pieces.values()) if (q.k === 'floodlight' && this.powered(q)) { const [cx, cz] = cellCenter(q.gx, q.gz); v = Math.max(v, 1.15 - Math.hypot(cx - x, cz - z) / 14); } else if (q.k === 'lantern' || q.k === 'lamp') { const [cx, cz] = cellCenter(q.gx, q.gz); v = Math.max(v, 0.95 - Math.hypot(cx - x, cz - z) / 6); } }
    return clamp(v, 0, 1);
  }
  powered(q: Piece) { const [x, z] = cellCenter(q.gx, q.gz); return generators.some((g) => this.genFuel[g.id] > 0 && Math.hypot(g.x - x, g.z - z) < 45); }

  // ---- commands ------------------------------------------------------------------------------------------------
  command(id: number, m: Cmd) {
    const p = this.players.get(id); if (!p || p.state !== 'alive' || this.over) return;
    // Marks can be put down from anywhere, a hiding place too.
    if (m.c === 'mark') return this.board.look(this, p, m.yaw, m.pitch, m.k); if (m.c === 'unmark') return this.board.unmark(this, p, m.id); if (m.c === 'coming') return this.board.coming(this, p, m.id); if (m.c === 'flag') return this.board.flag(this, p, m.x, m.z); if (m.c === 'unflag') return this.board.unflag(this, p);
    if (p.hide >= 0 && m.c !== 'unhide' && m.c !== 'use') return; if (p.carry && ['hatch', 'hide', 'search', 'chest', 'make', 'work', 'build', 'dress'].includes(m.c)) { this.say(id, 'Put that down first'); return; }
    const close = (x: number, z: number, r = PLAYER.reach + 0.9) => Math.hypot(p.x - x, p.z - z) < r, loud = (r: number) => this.noise(p.x, p.z, p.lvl, r, id);
    switch (m.c) {
      case 'light': p.light = m.on && p.bat > 0; this.sound('click', p.x, p.y + 1.2, p.z, 0.5, p.lvl); break;
      case 'door': { const o = openings[m.id], d = this.doors[m.id]; if (!o || o.kind === 'window' || p.lvl || !close(o.x, o.z, 3.8) || d.barr > 0 || d.hp <= 0) break; if (d.locked) { this.sound('locked', o.x, o.y + 1, o.z, 1, 0); this.say(id, p.mods.locks ? 'Locked. Hold to open it with your keys.' : 'Locked. Hold to force it. It will be loud.'); break; } d.open = !d.open; this.syncDoor(m.id); this.sound(o.kind === 'barn' ? 'barn_door' : d.open ? 'door_open' : 'door_close', o.x, o.y + 1, o.z, 1, 0); this.noise(o.x, o.z, 0, NOISE.door, id); break; }
      case 'force': { const o = openings[m.id], d = this.doors[m.id]; if (!o || !d.locked || !close(o.x, o.z, 3.8)) break; const soft = p.mods.locks; d.locked = false; d.open = true; if (!soft) d.hp *= 0.6; this.syncDoor(m.id); this.sound(soft ? 'door_open' : 'force', o.x, o.y + 1, o.z, 1, 0); this.noise(o.x, o.z, 0, soft ? NOISE.door : NOISE.force, id); break; }
      case 'search': { const c = containers[m.id]; if (!c || c.lvl !== p.lvl || !close(c.x, c.z)) break; const first = !this.filled.has(m.id); this.contents(m.id); p.open = { k: 'box', id: m.id }; this.sound(first ? 'search' : 'rustle', c.x, c.y, c.z, first ? 0.8 : 0.5, c.lvl); if (first) loud(NOISE.search); this.rev++; break; }
      case 'take': { const c = containers[m.id]; if (!c || c.lvl !== p.lvl || !close(c.x, c.z) || !this.filled.has(m.id)) break; const f = this.contents(m.id), got: [string, number][] = [], full = f.length; if (m.i >= 0) { const g = takeFind(this, p, f, m.i); if (g) got.push(g); } else for (let i = f.length - 1; i >= 0; i--) { const g = takeFind(this, p, f, i); if (g) got.push(g); } if (got.length) { this.emit({ e: 'found', to: id, d: JSON.stringify(got), v: m.id }); this.sound('take', c.x, c.y, c.z, 0.7, c.lvl); loud(NOISE.take); } if (got.length < (m.i >= 0 ? 1 : full)) this.say(id, got.length ? 'No room for the rest. Open your backpack to drop something.' : 'No room'); this.rev++; break; }
      case 'close': p.open = null; break;
      case 'chest': { const q = this.build.pieces.get(m.id); if (!q || q.k !== 'chest' || p.lvl) break; const [x, z] = cellCenter(q.gx, q.gz); if (!close(x, z)) break; p.open = { k: 'chest', id: m.id }; this.sound('door_slow', x, q.y + 0.6, z, 0.4, 0); loud(NOISE.chest); break; }
      case 'stash': if (p.open?.k === 'chest' && p.open.id === m.id) stash(this, p, m.id, m.w, m.k, m.n); break; case 'stow': if (p.open?.k === 'chest' && p.open.id === m.id) stowAll(this, p, m.id); break;
      case 'scrap': scrapJunk(this, p, m.id); break; case 'lift': liftJunk(this, p, m.id); break; case 'put': putJunk(this, p, m.x, m.z, m.r); break; case 'use': useGear(this, p, m.k, m.yaw, m.pitch); break;
      case 'rack': { const q = this.build.pieces.get(m.id), k = this.racks.get(m.id); if (!q || !k || p.lvl) break; const [x, z] = cellCenter(q.gx, q.gz); if (!close(x, z)) break; const M = MAKERS[q.k]!, name = GEAR[M.out].name.toLowerCase(); if (k.done) { const n = Math.min(k.done, Math.ceil((GEAR[M.out].max - p.gear[M.out]) / M.each)); if (n <= 0) { this.say(id, `You cannot carry more ${name}`); break; } k.done -= n; if (!M.from) k.raw += n; const got = Math.min(n * M.each, GEAR[M.out].max - p.gear[M.out]); p.gear[M.out] += got; } else if (M.from) { const n = Math.min(M.holds - k.raw, p.gear[M.from]); if (n <= 0) { this.say(id, k.raw ? `Still ${M.wait}` : `You have no ${GEAR[M.from].name.toLowerCase()}`); break; } k.raw += n; p.gear[M.from] -= n; } else { this.say(id, M.empty); break; } q.on = k.raw + k.done * 10; this.rev++; this.sound('cloth', x, q.y + 1, z, 0.8, 0); break; }
      // A found gun is ready to fire as it is, for a few shots. A broken one of the same kind makes way for it.
      case 'arm': { const it = p.items[m.i], g = it && FOUND[it]; if (!g) break; const k = GUNS[g].gear; if (p.gear[k] > 0 && !isBroken(p.life, g)) { this.say(id, 'You already have one'); break; } p.items.splice(m.i, 1); p.gear[k] = 1; p.life[g] = FOUND_SHOTS[0] + Math.floor(this.r.range(0, FOUND_SHOTS[1] - FOUND_SHOTS[0] + 0.99)); p.mags[g] = 0; this.steady(p); this.rev++; this.sound('take', p.x, p.y + 1, p.z, 0.7, p.lvl); break; }
      case 'drop': { const it = p.items[m.i]; if (!it) break; p.items.splice(m.i, 1); this.drops.push({ id: this.nextId++, item: it, x: p.x - Math.sin(p.yaw) * 0.7, y: p.y, z: p.z - Math.cos(p.yaw) * 0.7, lvl: p.lvl }); this.rev++; this.sound('drop', p.x, p.y, p.z, 0.7, p.lvl); loud(NOISE.search); break; }
      case 'dropmat': { const n = Math.min(m.n, p.pouch[m.m]); if (n <= 0) break; p.pouch[m.m] -= n; dropMat(this, m.m, n, p.x - Math.sin(p.yaw) * 0.8, p.z - Math.cos(p.yaw) * 0.8, p.lvl, p.y); this.sound(MAT_SOUND[m.m], p.x, p.y, p.z, 0.7, p.lvl); break; }
      case 'break': { const P = Object.entries(partsOf(m.w, m.k)) as [MatId, number][], own = m.w === 'gear' ? p.gear[m.k as GearId] : p.items.filter((q) => q === m.k).length, n = Math.min(m.n, own || 0); if (n <= 0) break; if (!P.length) { this.say(id, 'There is nothing useful in that'); break; }
        if (m.w === 'gear') { p.gear[m.k as GearId] -= n; this.steady(p); } else for (let i = 0; i < n; i++) p.items.splice(p.items.indexOf(m.k as LootId), 1);
        /* What no longer fits lies at your feet. */ for (const [k, q] of P) { const left = q * n - addMaterial(p.pouch, k, q * n); if (left > 0) dropMat(this, k, left, p.x - Math.sin(p.yaw) * 0.8, p.z - Math.cos(p.yaw) * 0.8, p.lvl, p.y); } this.rev++; this.sound('gather_metal', p.x, p.y + 0.6, p.z, 0.8, p.lvl); loud(NOISE.search); break; }
      case 'dropgear': { const G = GEAR[m.k], n = m.all ? p.gear[m.k] : Math.min(G.gives, p.gear[m.k]); if (n <= 0) break; const g = GUN_IDS.find((q) => GUNS[q].gear === m.k); p.gear[m.k] -= n; this.steady(p); dropGear(this, m.k, n, p.x - Math.sin(p.yaw) * 0.8, p.y, p.z - Math.cos(p.yaw) * 0.8, p.lvl, g && (GUNS[g].life || p.life[g]) ? p.life[g] : undefined); if (g && !GUNS[g].life) p.life[g] = 0; this.sound('drop', p.x, p.y, p.z, 0.7, p.lvl); break; }
      case 'pickup': { const i = this.drops.findIndex((d) => d.id === m.id), d = this.drops[i]; if (!d || d.lvl !== p.lvl || !close(d.x, d.z)) break; if (d.g) { takeGear(this, p, d); break; }
        if (isMat(d.item)) { const got = addMaterial(p.pouch, d.item, d.n ?? 1); if (!got) { this.say(id, 'Your pouch is as heavy as you can carry'); break; } d.n = (d.n ?? 1) - got; if (d.n <= 0) this.drops.splice(i, 1); this.rev++; this.sound(MAT_SOUND[d.item], p.x, p.y + 0.4, p.z, 0.8, p.lvl); break; }
        if (!addLoot(p.items, d.item as LootId, this.slots(p))) { this.say(id, 'Backpack is full'); break; } this.drops.splice(i, 1); this.rev++; this.sound('take', p.x, p.y + 0.5, p.z, 0.7, p.lvl); break; }
      case 'pile': { const q = piles[m.id]; if (!q || q.lvl !== p.lvl || !close(q.x, q.z, 3.9) || this.pilesLeft[m.id] <= 0) break; if (q.mat === 'fuel') { if (p.fuel >= 2) { this.say(id, 'You can carry two fuel cans'); break; } p.fuel++; this.pilesLeft[m.id]--; } else { const got = addMaterial(p.pouch, q.mat, Math.min(6, this.pilesLeft[m.id])); if (!got) { this.say(id, 'Your pouch is as heavy as you can carry'); break; } this.pilesLeft[m.id] -= got; } this.rev++; this.sound(q.mat === 'metal' ? 'gather_metal' : q.mat === 'fuel' ? 'gather_fuel' : 'gather_wood', q.x, q.y + 0.4, q.z, 0.8, q.lvl); loud(NOISE.search); break; }
      case 'work': this.work(p, m.k, m.id); break;
      case 'dress': this.dress(p, m.id); break; case 'cook': this.cook(p, m.id, m.k); break;
      case 'plant': { const q = plots[m.id]; if (!q || p.lvl || !close(q.x, q.z) || this.plots[m.id] !== 1) break; if (p.gear.seeds < 1) { this.say(id, 'You have no seed potatoes'); break; } p.gear.seeds--; this.plots[m.id] = 2; this.rev++; this.sound('plant', q.x, q.y + 0.1, q.z, 0.9, 0); loud(NOISE.search); break; }
      case 'harvest': { const q = plots[m.id]; if (!q || p.lvl || !close(q.x, q.z) || this.plots[m.id] < 3) break; if (p.gear.potato >= GEAR.potato.max) { this.say(id, 'You cannot carry more potatoes'); break; } const r = new Rng(hash('crop', this.seed, this.night, m.id, Math.floor(this.time))), n = Math.min(r.int(FARM.least, FARM.most), GEAR.potato.max - p.gear.potato), back = r.chance(FARM.seedBack) && p.gear.seeds < GEAR.seeds.max; p.gear.potato += n; if (back) p.gear.seeds++; this.plots[m.id] = 1; this.rev++; this.sound('harvest', q.x, q.y + 0.1, q.z, 1, 0); loud(NOISE.search); break; }
      case 'plug': this.plug(p, m.id); break; case 'drink': drink(this, p); break; case 'cast': this.fishing.cast(this, p, m.x, m.z); break; case 'reel': this.fishing.reel(this, p); break;
      case 'berries': { const q = bushes[m.id]; if (!q || p.lvl || !close(q.x, q.z) || !this.bushes[m.id]) break; const n = Math.min(FOOD.berries, GEAR.berry.max - p.gear.berry); if (n <= 0) { this.say(id, 'You cannot carry more berries'); break; } this.bushes[m.id] = 0; this.rev++; p.gear.berry += n; this.sound('pick_berries', q.x, q.y + 0.6, q.z, 0.9, 0); loud(NOISE.search); break; }
      case 'log': { const f = this.felled.find((q) => q.i === m.id), t = trees[m.id]; if (!f || p.lvl || f.left <= 0 || this.falling.some((q) => q.i === m.id)) break; const d = clamp((p.x - t.x) * Math.sin(f.a) + (p.z - t.z) * Math.cos(f.a), 0, 8), x = t.x + Math.sin(f.a) * d, z = t.z + Math.cos(f.a) * d; if (!close(x, z, 3.4)) break; const got = addMaterial(p.pouch, 'wood', Math.min(5, f.left)); if (!got) { this.say(id, 'Your pouch is as heavy as you can carry'); break; } f.left -= got; this.rev++; this.sound('gather_wood', x, t.y + 0.4, z, 0.9, 0); loud(NOISE.search); break; }
      case 'hatch': { const h = hatches[m.id]; if (!h) break; const down = p.lvl === 0; const L = ladderAt(h); if (!close(down ? h.ax : L.x, down ? h.az : L.z)) break; p.lvl = down ? 1 : 0; const f = this.world.nearestFree(down ? h.bx : h.ax, down ? h.bz : h.az, p.lvl) ?? [h.bx, h.bz]; p.x = f[0]; p.z = f[1]; p.y = this.world.floorAt(p.x, p.z, down ? TUNNEL_Y : groundY(p.x, p.z) + 1, p.lvl); this.sound('hatch', p.x, p.y + 1, p.z, 1, p.lvl); loud(NOISE.door); break; }
      case 'hide': { const h = hides[m.id]; if (!h || h.lvl !== p.lvl || !close(h.x, h.z, 3)) break; const inside = [...this.players.values()].filter((q) => q.hide === m.id && q.id !== id); if (inside.length >= h.fits) { this.say(id, inside.length > 1 ? 'No room. Two people are already in there' : `Taken. ${inside[0].name} is already in there`); break; }
        p.hide = m.id; p.x = h.x + (h.fits > 1 ? (inside.some((q) => q.x < h.x) ? 0.24 : -0.24) : 0); p.z = h.z; p.light = false; p.speed = 0; if (this.phase === 'night') { this.rake.hideMemory.set(m.id, (this.rake.hideMemory.get(m.id) ?? 0) + 1); if (this.rake.lvl === p.lvl && Math.hypot(this.rake.x - p.x, this.rake.z - p.z) < 14 && this.world.sees(this.rake.x, this.rake.y + 1.7, this.rake.z, p.x, p.y + 1, p.z, p.lvl)) this.rake.hideMemory.set(m.id, 5); } this.sound('cloth', p.x, p.y + 0.5, p.z, 0.8, p.lvl); break; }
      case 'unhide': { const h = hides[p.hide]; if (!h) break; p.hide = -1; p.x = h.ex; p.z = h.ez; this.sound('cloth', p.x, p.y + 0.5, p.z, 0.8, p.lvl); break; }
      case 'gen': { const g = generators[m.id]; if (!g || p.lvl || !close(g.x, g.z)) break; if (!this.genOk[m.id]) { this.sound('gen_fail', g.x, g.y + 0.4, g.z, 1, 0); this.noise(g.x, g.z, 0, NOISE.door, id); this.say(id, `Seized. Hold to repair it with ${mendCost(p.mods)} metal.`); this.tried.add(m.id); this.rev++; break; } if (p.fuel < 1) { this.say(id, 'It turns over, but it needs fuel'); this.sound('gen_fail', g.x, g.y + 0.4, g.z, 1, 0); break; } p.fuel--; this.genFuel[m.id] += SURVIVAL.fuelBurn; this.rev++; this.sound('gen_start', g.x, g.y + 0.4, g.z, 1, 0); break; }
      case 'mend': { const g = generators[m.id]; if (!g || p.lvl || !close(g.x, g.z) || this.genOk[m.id]) break; const cost = mendCost(p.mods); if (p.pouch.metal < cost) { this.say(id, `Needs ${cost} metal`); break; } p.pouch.metal -= cost; this.genOk[m.id] = true; this.rev++; this.sound('hammer_metal', g.x, g.y + 0.4, g.z, 1, 0); this.noise(g.x, g.z, 0, NOISE.hammer, id); this.say(id, 'It turns freely again. Now it needs fuel.'); break; }
      case 'buy': this.buy(p, m.k, m.n); break;
      case 'trade': { if (p.lvl || !atVan(this, p.x, p.z) && (!nearShop(p.x, p.z) || !shopOpen(this))) break; const v = Math.floor(lootValue(p.items) * TRADE); if (!v) { this.say(id, 'You have nothing he wants'); break; } p.items = []; this.pot.add(v); this.emit({ e: 'sold', p: id, v, x: p.x, y: p.y + 1, z: p.z, l: 0 }); this.rev++; break; }
      case 'sell': { if (this.phase !== 'day' || p.lvl || !close(DROPBOX.x, DROPBOX.z)) break; const v = lootValue(p.items); if (!v) { this.say(id, 'Nothing to sell'); break; } p.items = []; this.pot.add(v); this.emit({ e: 'sold', p: id, v, x: DROPBOX.x, y: p.y + 1, z: DROPBOX.z, l: 0 }); break; }
      case 'leave': { const way = p.lvl ? null : wayOut(p.x, p.z, 4); if (!way) break; for (const k of fixables(p.gear, p.life)) { const g = FOUND[k]!; p.items.push(k); p.gear[GUNS[g].gear] = 0; p.life[g] = 0; } this.pot.add(lootValue(p.items)); p.items = []; p.payout = Math.round(this.pot.leave(id, this.group()) * way.pays); p.state = 'left'; this.emit({ e: 'left', p: id, v: p.payout, d: p.name }); this.lastOnes(); this.checkOver(); break; }
      case 'revive': { const q = this.players.get(m.id); if (!q || q.state !== 'down' || q.lvl !== p.lvl || !close(q.x, q.z)) break; q.state = 'alive'; q.rise = 0; q.hp = PLAYER.reviveHealth; this.emit({ e: 'revived', p: q.id, d: q.name }); break; }
      case 'fire': { const st = stoves[m.id]; if (m.id < 100) { if (!st || p.lvl || !close(st.x, st.z)) break; this.feed(p, id, st.id, st, 'stove'); } else { const q = this.build.pieces.get(m.id - 100); if (!q || (q.k !== 'campfire' && q.k !== 'barrel' && q.k !== 'stove')) break; const [x, z] = cellCenter(q.gx, q.gz); if (close(x, z)) this.feed(p, id, m.id, { x, y: q.y, z }, q.k === 'barrel' ? 'barrel' : q.k === 'stove' ? 'stove' : 'camp'); } break; }
      case 'make': this.startMaking(p, m.k); break; case 'stop': p.make = null; break;
      case 'board': { const o = openings[m.id], d = this.doors[m.id]; if (!o || p.lvl || !close(o.x, o.z, 3.8) || d.barr > 0) break; if (!TIERS[m.t] || !pay(this, p, costOf('barricade', m.t, this.less(p)))) break; if (o.kind !== 'window') d.open = d.hp <= 0; d.barr = maxHp('barricade', m.t); d.barrT = m.t; d.paid = costOf('barricade', m.t, this.less(p))[TIERS[m.t].mat] ?? 0; this.syncDoor(m.id); this.sound('hammer', o.x, o.y + 1, o.z, 1, 0); this.noise(o.x, o.z, 0, NOISE.hammer, id); break; }
      case 'build': {
        if (p.lvl || !PIECES[m.k] || !TIERS[m.t]) break; const [cx, cz] = cellCenter(m.gx, m.gz); if (!close(cx, cz, 6.5)) break; const mat = TRAP_MAT[m.k] ?? TIERS[m.t].mat, cost = costOf(m.k, m.t, this.less(p)), c = this.build.check(m.k, m.gx, m.gz, m.gy, m.r, [p.x, p.z]); if (!c.ok) { this.say(id, c.why); break; }
        const boxes = pieceBoxes({ ...c.piece, id: 0, t: m.t, hp: 1 }); if (m.k !== 'foundation' && m.k !== 'roof' && [...this.players.values()].some((q) => q.state === 'alive' && !q.lvl && boxes.some((b) => q.x + 0.28 > b.x0 && q.x - 0.28 < b.x1 && q.z + 0.28 > b.z0 && q.z - 0.28 < b.z1 && b.y1 > q.y + 0.4 && b.y0 < q.y + 1.7))) { this.say(id, 'Someone is standing there'); break; }
        if (!pay(this, p, cost)) break; const q = this.build.add(c.piece, isTrap(m.k) ? 0 : m.t); q.paid = cost; if (m.k === 'chest') this.stores.set(q.id, emptyStore()); if (MAKERS[m.k]) { const raw = MAKERS[m.k]!.from ? 0 : MAKERS[m.k]!.holds; this.racks.set(q.id, { raw, done: 0, t: 0 }); q.on = raw; } this.fresh.set(q.id, this.time); this.syncPiece(q, q.id); if (m.k === 'foundation') this.settle(q.gx, q.gz); if (m.k === 'foundation') for (const w of this.players.values()) if (!w.lvl && Math.abs(w.x - cx) < 1.3 && Math.abs(w.z - cz) < 1.3) w.y = Math.max(w.y, q.y); this.sound(mat === 'metal' ? 'hammer_metal' : 'hammer', cx, q.y + 1, cz, 1, 0); this.noise(cx, cz, 0, NOISE.hammer * (isTrap(m.k) ? 0.5 : 1), id); break;
      }
      case 'swap': {
        const q = this.build.pieces.get(m.id); if (!q || p.lvl || !PIECES[m.k] || !TIERS[m.t]) break; const [x, z] = cellCenter(q.gx, q.gz); if (!close(x, z, 6.5)) break; const why = this.build.swap(q.id, m.k, m.t); if (why) { this.say(id, why); break; }
        const mat = TIERS[m.t].mat, cost = costOf(m.k, m.t, this.less(p)); if (!pay(this, p, cost)) break; this.refund(p, q, REFUND); q.paid = cost; q.k = m.k; q.t = m.t; q.hp = maxHp(q.k, q.t); this.fresh.delete(q.id); this.syncPiece(q, q.id); this.sound(mat === 'metal' ? 'hammer_metal' : 'hammer', x, q.y + q.gy * 2.5 + 1, z, 1, 0); this.noise(x, z, 0, NOISE.hammer, id); break;
      }
      case 'pdoor': { const q = this.build.pieces.get(m.id); if (!q || (q.k !== 'door' && q.k !== 'gate') || p.lvl) break; const [x, z] = cellCenter(q.gx, q.gz); if (!close(x, z, 4)) break; q.open = !q.open; this.syncPiece(q, q.id); this.sound(q.open ? 'door_open' : 'door_close', x, q.y + 1, z, 1, 0); this.noise(x, z, 0, NOISE.door, id); break; }
      case 'repair': {
        if (m.id >= 10000) { const q = this.build.pieces.get(m.id - 10000); if (!q || p.lvl) break; const [x, z] = cellCenter(q.gx, q.gz), full = maxHp(q.k, q.t), mat = TRAP_MAT[q.k] ?? TIERS[q.t].mat; if (!close(x, z, 6.5) || q.hp >= full || !pay(this, p, { [mat]: REPAIR_COST })) break; q.hp = Math.min(full, q.hp + full * REPAIR_FRACTION); this.rev++; this.sound(q.t === 2 ? 'hammer_metal' : 'hammer', x, q.y + 1, z, 1, 0); this.noise(x, z, 0, NOISE.hammer, id); }
        else { const o = openings[m.id - 1000], d = this.doors[m.id - 1000]; if (!o || p.lvl || !close(o.x, o.z, 3.8)) break; const mat = d.barr > 0 ? TIERS[d.barrT].mat : 'wood'; if (d.barr <= 0 && o.kind === 'window' || !pay(this, p, { [mat]: REPAIR_COST })) break; if (d.barr > 0) d.barr = Math.min(maxHp('barricade', d.barrT), d.barr + maxHp('barricade', d.barrT) * REPAIR_FRACTION); else if (o.kind !== 'window') d.hp = Math.min(doorHp[o.kind], d.hp + doorHp[o.kind] * REPAIR_FRACTION); this.syncDoor(m.id - 1000); this.sound('hammer', o.x, o.y + 1, o.z, 1, 0); this.noise(o.x, o.z, 0, NOISE.hammer, id); }
        break;
      }
      case 'unbuild': { if (m.id < 10000) { const o = openings[m.id - 1000], d = this.doors[m.id - 1000]; if (o && d.barr > 0 && close(o.x, o.z, 3.8)) { d.barr = 0; addMaterial(p.pouch, TIERS[d.barrT].mat, Math.floor((d.paid ?? PIECES.barricade.cost) * REFUND)); this.syncDoor(m.id - 1000); this.sound('pry', o.x, o.y + 1, o.z, 1, 0); this.noise(o.x, o.z, 0, NOISE.door, id); } break; } const q = this.build.pieces.get(m.id - 10000); if (!q || p.lvl) break; const [x, z] = cellCenter(q.gx, q.gz); if (!close(x, z, 6.5)) break; this.refund(p, q, this.time - (this.fresh.get(q.id) ?? -99) < UNDO && q.hp >= maxHp(q.k, q.t) ? 1 : REFUND); this.fresh.delete(q.id); for (const g of this.breakPiece(q.id, false)) if (g !== q) this.refund(p, g, REFUND); this.sound('pry', x, q.y + 1, z, 1, 0); this.noise(x, z, 0, NOISE.door, id); break; }
      case 'disarm': { const q = this.build.pieces.get(m.id); if (!q || !q.open || !RESET.includes(q.k)) break; const [x, z] = cellCenter(q.gx, q.gz); if (!close(x, z)) break; if (q.k === 'pit' && this.rake.state === 'trapped' && Math.hypot(this.rake.x - x, this.rake.z - z) < 1.5) break; if (q.k === 'snare' && q.on) { q.on = 0; p.gear.meat = Math.min(GEAR.meat.max, p.gear.meat + 1); this.sound('butcher', x, q.y + 0.2, z, 0.8, 0); if (p.gear.knife) this.give(p, 'harepelt', { x, y: q.y, z }, 'A hare. The pelt came off clean.', 'A hare. The pelt does not fit in your backpack'); else this.say(id, 'A hare. 1 raw meat'); } q.open = false; this.rev++; this.sound(q.k === 'beartrap' ? 'trap_set' : q.k === 'pit' || q.k === 'log' ? 'gather_wood' : 'cloth', x, q.y, z, 1, 0); break; }
      case 'hold': { const h = m.h; if (h === p.held || p.carry || (h && !p.gear[GUNS[h].gear])) break; p.held = h; p.loading = 0; p.wantLoad = false; if (h) { p.reloadT = GUNS[h].draw; p.wantLoad = !!GUNS[h].ammo && p.mags[h] <= 0; this.sound(h > 5 ? 'cloth' : 'gun_ready', p.x, p.y + 1.2, p.z, 0.7, p.lvl); } break; }
      case 'reload': if (p.held && p.reloadT <= 0) this.reload(p); break;
      case 'shoot': this.shoot(p, m.yaw, m.pitch); break;
    }
  }
  private feed(p: Player, id: number, fid: number, at: { x: number; y: number; z: number }, kind: 'stove' | 'camp' | 'barrel') {
    const have = this.within(p).mats, burn = SURVIVAL.fireBurn * (kind === 'barrel' ? BARREL : kind === 'stove' && fid >= 100 ? STOVE : 1); if (have.wood < 1 && have.scrap < 2) { this.say(id, 'Needs 1 wood or 2 scrap to burn'); return; } pay(this, p, have.wood >= 1 ? { wood: 1 } : { scrap: 2 });
    const key = kind === 'stove' ? fid : fid, f = this.fires.find((q) => q.id === key && q.kind === kind); if (f) f.t = Math.min(f.t + burn, burn * 2.5); else this.fires.push({ id: key, x: at.x, y: at.y, z: at.z, lvl: 0, t: burn, kind }); this.rev++; this.sound('match', at.x, at.y + 0.4, at.z, 0.9, 0);
  }
  /** What share of the materials somebody needs to build something. */
  private less(p: Player) { return p.mods.build; }
  /** Everything a person can work with: what they carry and what is stored close by. */
  within(p: Player): { mats: Mats; items: LootId[] } { const n = nearby(this, p); return { mats: sumMats(p.pouch, n.mats), items: [...p.items, ...n.items, ...fixables(p.gear, p.life)] }; }
  /** Gives back a share of what was paid. What does not fit stays on the ground. */
  private refund(p: Player, q: Piece, share: number) { const paid = q.paid ?? costOf(q.k, q.t); for (const m of MAT_IDS) { const n = Math.floor((paid[m] ?? 0) * share), got = n ? addMaterial(p.pouch, m, n) : 0; if (got < n) dropMat(this, m, n - got, p.x, p.z, 0, p.y); } }
  // ---- guns ----------------------------------------------------------------------------------------------------
  /** Starts filling the gun in hand. The rounds only count once the hands are done. */
  private reload(p: Player) {
    if (!p.held || p.loading) return; const G = GUNS[p.held]; if (!G.ammo) return; const have = Math.min(G.cap, p.gear[G.ammo]), n = have - p.mags[p.held]; if (n <= 0) return; p.loading = p.held; const bad = isBroken(p.life, p.held); p.reloadT = reloadTime(p.held, n, bad); p.make = null; this.emit({ e: 'reload', p: p.id, x: p.x, y: p.y + 1.2, z: p.z, v: 1, l: p.lvl, d: `${p.held},${n},${p.mags[p.held] <= 0 ? 1 : 0},${bad ? 1 : 0}` });
  }
  /** Whether people can hurt each other. Whoever runs the game decides. */ ff = true;
  /** The nearest person standing where this would hit. */
  private inLine(p: Player, yaw: number, pitch: number, g: GunId): { q: Player; d: number } | null {
    const G = GUNS[g], ey = p.y + (p.stance ? PLAYER.crouchEye : PLAYER.eye); let best: { q: Player; d: number } | null = null; for (const q of this.living()) { const d = Math.hypot(q.x - p.x, q.z - p.z), m = Math.max(0.6, d), tall = q.stance ? 0.65 : 0.95; if (q === p || q.gone || q.lvl !== p.lvl || q.hide >= 0 || d > G.range || (best && d > best.d)) continue;
      if (Math.abs(angDiff(yaw, Math.atan2(-(q.x - p.x), -(q.z - p.z)))) > Math.min(0.9, G.spread * 0.6 + 0.32 / m) || Math.abs(Math.atan2(q.y + tall - ey, d) - pitch) > Math.min(1.1, G.spread * 0.6 + tall / m)) continue; if (this.world.sees(p.x, ey, p.z, q.x, q.y + tall, q.z, p.lvl)) best = { q, d }; }
    return best;
  }
  private shoot(p: Player, yaw: number, pitch: number) {
    if (!p.held || p.loading || p.reloadT > 0.07) return; const g = p.held, G = GUNS[g], bad = isBroken(p.life, g), harm = bad ? BROKEN.harm : 1; p.make = null; const arrow = G.ammo === 'arrows'; if (G.ammo && (p.gear[G.ammo] <= 0 || p.mags[g] <= 0)) { this.sound('gun_empty', p.x, p.y + 1.4, p.z, 0.8, p.lvl); p.reloadT = 0.25; p.wantLoad = true; return; }
    if (G.ammo) { p.gear[G.ammo]--; p.mags[g]--; this.steady(p); } else p.stam = Math.max(0, p.stam - 0.09); if (g !== 8) p.shots++; const last = !!G.ammo && p.mags[g] <= 0; p.reloadT = last ? 0.45 : G.gap; p.wantLoad = last; this.emit({ e: G.gear, p: p.id, x: p.x, y: p.y + 1.45, z: p.z, v: 1, l: p.lvl, d: `${yaw.toFixed(3)},${pitch.toFixed(3)}` });
    const k = this.rake, before = k.state; let hit = false; if (k.active && k.lvl === p.lvl) { const dx = k.x - p.x, dz = k.z - p.z, d = Math.hypot(dx, dz), ang = Math.atan2(-dx, -dz), off = Math.abs(((ang - yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI), spread = G.spread + G.wide / Math.max(1, d), dy = Math.abs(Math.atan2(k.y + 1.2 - (p.y + 1.5), d) - pitch); if (d < G.range && off < spread && dy < spread + 0.7 / Math.max(1, d) && this.world.sees(p.x, p.y + 1.5, p.z, k.x, k.y + 1.2, k.z, p.lvl)) hit = true; }
    // Whichever is nearer stops the shot.
    let a = this.wild.aim(this, p, yaw, pitch, g); let struck = false; const mate = this.ff ? this.inLine(p, yaw, pitch, g) : null; if (mate && (!hit || mate.d < Math.hypot(k.x - p.x, k.z - p.z)) && (!a || mate.d < a.d)) {
      struck = true; hit = false; a = null; const far = (g === 2 || g === 4) && mate.d > SHOT_CLOSE * (g === 4 ? 0.6 : 1); this.say(mate.q.id, `${p.name} hit you`); this.hurt(mate.q, HALF_BAR * (far ? 1 : HURTS[g] + 1) * harm, false); if (arrow) landArrow(this, p, yaw, pitch, G.range, mate.q);
    }
    if (a && (!hit || a.d < Math.hypot(k.x - p.x, k.z - p.z))) { hit = false; const body = this.wild.hit(this, a.b, (g === 2 || g === 4) && a.d > SHOT_CLOSE * (g === 4 ? 0.6 : 1) ? 1 : (arrow || g === 8) && a.b.s < 3 ? bad ? 1 : 2 : HURTS[g] * harm, p); if (arrow) landArrow(this, p, yaw, pitch, G.range, a.b); if (body) { this.dead.push({ ...body, at: this.time }); this.rev++; } }
    if (hit) { this.emit({ e: 'rake_hit', x: k.x, y: k.y + 1.3, z: k.z, l: k.lvl }); const day = this.phase === 'day'; k.drive(this, G.drive * p.mods.scare * harm, G.cal * harm); if (arrow) landArrow(this, p, yaw, pitch, G.range, k); if (day && k.driven > 0) p.shots++; this.wild.hear(this, p.x, p.z, p.lvl, G.noise, p.id); } else { this.noise(p.x, p.z, p.lvl, G.noise, p.id); if (G.noise > 60) k.shotAt(this, p, G.noise, before); if (arrow && !a && !struck) landArrow(this, p, yaw, pitch, G.range); }
    // Rough work gives out in the end. A spear only wears when it meets something.
    if ((G.life || p.life[g] > 0) && (g !== 8 || hit || a || struck) && !bad && --p.life[g] <= 0) { p.life[g] = G.life ? 0 : -1; this.rev++; this.sound('break_wood', p.x, p.y + 1.2, p.z, 0.8, p.lvl); this.say(p.id, `Your ${GEAR[G.gear].name.toLowerCase()} is broken. It is weak and slow to load. ${G.life ? 'Craft it again' : 'Use a workbench'} to fix it`); }
  }
  // ---- work with tools -----------------------------------------------------------------------------------------
  /** Fresh patches of loose soil each morning. Nobody knows what turns it over. */
  private turnSoil() { const r = new Rng(hash('soil', this.seed, this.night)); this.soil = digs.map(() => 0); r.shuffle(digs.map((_, i) => i)).slice(0, TREE.spots).forEach((i) => { this.soil[i] = WORK.dig.hits; }); }
  private work(p: Player, k: WorkId, id: number) {
    const W = WORK[k], at = k === 'chop' ? trees[id] : k === 'mine' ? boulders[id] : k === 'till' ? plots[id] : digs[id]; if (!at || p.lvl || p.gear[W.gear] < 1 || Math.hypot(p.x - at.x, p.z - at.z) > 3.4 || this.time < p.nextWork) return;
    if (k === 'till' ? this.plots[id] !== 0 : k === 'chop' ? !trees[id].box || this.felled.some((f) => f.i === id) || this.falling.some((f) => f.i === id) : (k === 'mine' ? this.rocks : this.soil)[id] <= 0) return;
    p.nextWork = this.time + W.swing * 0.8 * workTime(p.mods, k); p.make = null; p.stam = Math.max(0, p.stam - W.tired); p.tool = W.n; p.toolT = W.swing + 0.5; this.sound(k, at.x, k === 'chop' ? p.y + 1 : at.y + 0.3, at.z, 1, 0); this.noise(at.x, at.z, 0, W.noise, p.id); this.rev++;
    if (k === 'mine' || k === 'dig') addMaterial(p.pouch, 'stone', k === 'mine' && this.rocks[id] <= 1 ? 3 : 1);
    if (k === 'chop') {
      const n = (this.bark.get(id) ?? Math.round(W.hits * clamp(trees[id].s, 0.3, 2))) - 1; this.bark.set(id, n); if (n > 0) return;
      const a = Math.atan2(at.x - p.x, at.z - p.z) + this.r.range(-0.25, 0.25); this.falling.push({ i: id, a, t: TREE.fall, p: p.id }); this.world.clear(trees[id].box!); this.emit({ e: 'tree_crack', x: at.x, y: at.y + 1, z: at.z, v: 1, l: 0 }); this.felled.push({ i: id, a: Math.round(a * 1000) / 1000, left: woodIn(trees[id]) }); return;
    }
    if (k === 'till') { const n = (this.turned.get(id) ?? 0) + 1; this.turned.set(id, n); if (n >= W.hits) { this.plots[id] = 1; this.turned.delete(id); } return; }
    if (k === 'mine') { const rich = boulders[id].rich, n = --this.rocks[id], got = addMaterial(p.pouch, 'metal', (n % 2 ? 1 : 2) + (rich ? 1 : 0)) + addMaterial(p.pouch, 'scrap', 1); if (!got) this.say(p.id, 'Your pouch is as heavy as you can carry'); if (n <= 0) { this.world.clear(boulders[id].box); this.sound('rock_break', at.x, at.y + 0.3, at.z, 1, 0); addMaterial(p.pouch, 'metal', rich ? 4 : 2); if (rich) this.give(p, 'silver', at, '', 'There was silver in it, but your backpack is full'); } return; }
    if (--this.soil[id] > 0) return; const r = new Rng(hash('buried', this.seed, this.night, id)); addMaterial(p.pouch, 'scrap', r.int(3, 6)); if (!r.chance(0.6)) return;
    const it = rollLoot(r, 0.55, this.night); this.give(p, it, at, '', 'Something was buried here, but your backpack is full');
  }
  /** Into the backpack, or onto the ground if it is full. */
  private give(p: Player, it: LootId, at: { x: number; y: number; z: number }, yes: string, full: string) { if (addLoot(p.items, it, (backpackSlots(p.up.backpack) + p.mods.slots))) { if (yes) this.say(p.id, yes); } else { this.drops.push({ id: this.nextId++, item: it, x: at.x, y: at.y, z: at.z, lvl: 0 }); this.say(p.id, full); } }
  // ---- food ----------------------------------------------------------------------------------------------------
  /** Takes the meat and the hide off a dead animal. Nobody eats a coyote or a fox, but the pelt is worth money. At night the smell carries. */
  private dress(p: Player, id: number) {
    const d = this.dead.find((q) => q.id === id); if (!d || !d.left || p.lvl || this.time < p.nextHand || Math.hypot(p.x - d.x, p.z - d.z) > 3.2) return; const knife = p.gear.knife > 0, B = BEASTS[d.kind], n = Math.min(B.meat + (knife && B.meat > 1 ? 1 : 0), GEAR.meat.max - p.gear.meat); if (!n && !B.hide && !knife) { this.say(p.id, 'You cannot carry more meat'); return; }
    p.nextHand = this.time + DRESS.time * 0.8; p.make = null; d.left = 0; p.gear.meat += n; this.rev++; this.sound('butcher', d.x, groundY(d.x, d.z) + 0.3, d.z, 1, 0); this.noise(d.x, d.z, 0, NOISE.search, p.id); if (this.phase === 'night') this.rake.hear(this, d.x, d.z, 0, DRESS.smell, p.id);
    const at = { x: d.x + 0.6, y: groundY(d.x + 0.6, d.z), z: d.z }, meat = n ? '' : 'No room for the meat', lost = (w: string) => `${meat ? meat + '. ' : ''}The ${w} does not fit in your backpack`; if (!B.hide && (!knife || d.torn)) { if (meat) this.say(p.id, meat); } else if (!B.hide) this.give(p, 'harepelt', at, meat, lost('pelt')); else if (!B.meat) this.give(p, d.kind === 5 ? 'whitepelt' : 'hide', at, '', lost('pelt')); else this.give(p, knife && !d.torn ? 'finehide' : 'hide', at, meat, lost('hide'));
  }
  /** One thing at a time, over any fire that is burning. The best there is goes first, unless somebody asks for another. */
  /** Uses something that runs on power. */
  private plug(p: Player, id: number) {
    const q = plugs[id]; if (!q || p.lvl || Math.hypot(q.x - p.x, q.z - p.z) > PLAYER.reach + 0.9 || this.time < p.nextHand) return; if (this.genFuel[q.gen] <= 0) { this.say(p.id, `No power. Start the ${generators[q.gen].name.toLowerCase()}`); return; } p.nextHand = this.time + 0.4;
    if (q.k === 'charger') { p.bat = 1; this.sound('click', q.x, q.y, q.z, 0.6, 0); this.say(p.id, 'Your flashlight is full'); }
    else if (q.k === 'tv') { if (!this.on.delete(id)) this.on.add(id); this.rev++; this.sound('click', q.x, q.y, q.z, 0.7, 0); this.genNoise = Math.min(this.genNoise, 0.5); }
    else if (q.k === 'radio') {
      if (this.time - this.tuned < 45) { this.say(p.id, 'Only static now. Try again in a little while'); return; } this.tuned = this.time; this.sound('radio', q.x, q.y, q.z, 0.8, 0); this.noise(q.x, q.z, 0, NOISE.craft, p.id); this.board.trails(this);
      const R = this.rake; if (R.active && this.phase === 'night') this.board.heard(this, R.x + this.r.range(-14, 14), R.z + this.r.range(-14, 14), R.lvl); this.emit({ e: 'say', d: R.active && this.phase === 'night' ? 'A voice on the radio reads out where it was seen' : 'A voice on the radio describes the trails', to: p.id });
    }
  }
  private cook(p: Player, id: number, k?: GearId) {
    const e = id >= STOVES ? plugs[id - STOVES] : null, f = e ? e.k === 'stove' && this.genFuel[e.gen] > 0 ? { x: e.x, y: e.y - 0.4, z: e.z, lvl: 0 as Level } : null : this.fires.find((q) => q.id === id && q.kind !== 'flare'); if (!f || f.lvl !== p.lvl || this.time < p.nextHand || Math.hypot(f.x - p.x, f.z - p.z) > PLAYER.reach + 0.9) return; const g = p.gear, l = canCook(g), dish = l.find((q) => q.out === k) ?? l[0]; if (!dish) { this.say(p.id, COOKING.some((q) => g[q.out] >= GEAR[q.out].max) ? 'You cannot carry more meals' : 'Needs raw meat, a potato, or berries and water'); return; }
    for (const [q, n] of Object.entries(dish.need) as [GearId, number][]) g[q] -= n; g[dish.out]++; p.nextHand = this.time + FOOD.cook * 0.8; p.make = null; this.sound('cook', f.x, f.y + 0.4, f.z, 1, f.lvl); this.noise(f.x, f.z, f.lvl, NOISE.search, p.id); this.say(p.id, `${GEAR[dish.out].name}. It is in your backpack`);
  }
  /** Blood on the ground: x, z and how much, oldest first. */
  blood: [number, number, number][] = [];
  bleed(x: number, z: number, n: number, lvl: Level = this.rake.lvl) { if (lvl) return; const l = this.blood[this.blood.length - 1]; if (l && Math.hypot(l[0] - x, l[1] - z) < 0.85 + 0.5 * this.r.next()) return; this.blood.push([Math.round((x + this.r.range(-0.2, 0.2)) * 100) / 100, Math.round((z + this.r.range(-0.2, 0.2)) * 100) / 100, Math.round(n * this.r.range(0.6, 1.15) * 100) / 100]); if (this.blood.length > 150) this.blood.shift(); this.rev++; }
  /** The Rake has caught an animal. Returns the body. */
  slay(b: Wild['list'][number]): number { this.fell(b); for (const q of this.wild.list) if (Math.hypot(q.x - b.x, q.z - b.z) < 45) this.wild.bolt(this, q, b.x, b.z, this.r.range(9, 15), false); return b.id; }
  /** Something with teeth has killed an animal. A fox does it without much noise. */
  fell(b: Wild['list'][number], soft = false) { this.wild.list = this.wild.list.filter((q) => q !== b); this.sound(BEASTS[b.kind].cry, b.x, b.y + 0.6, b.z, 1, 0); this.sound('butcher', b.x, b.y + 0.4, b.z, soft ? 0.5 : 1, 0); if (!soft) this.emit({ e: 'slain', x: b.x, y: b.y + 0.5, z: b.z, l: 0 }); this.dead.push({ id: b.id, kind: b.kind, x: b.x, z: b.z, yaw: b.yaw, left: 1, torn: 1, at: this.time }); this.bleed(b.x, b.z, soft ? 0.5 : 1.5, 0); this.rev++; }
  /** Antlers and the weight of a bull behind them. It hurts, but it is never the end of anybody. */
  knock(p: Player, dx: number, dz: number) { const n = Math.min(BULL.hit, p.hp - 1); this.sound('knock', p.x, p.y + 1, p.z, 1, 0); if (n > 0) this.hurt(p, n, false); for (let i = 0; i < 6; i++) this.world.move(p, dx * BULL.push / 6, dz * BULL.push / 6, 1 / 60, PLAYER.radius, PLAYER.height); this.say(p.id, 'The bull knocked you down. Keep away from it'); }
  private grow(dt: number) { for (let i = 0; i < this.plots.length; i++) { const a = this.plots[i]; if (a < 2 || a >= 3) continue; const v = dt / FARM.grow * (1 + this.sky(plots[i].x, plots[i].z).rain * FARM.rain), b = this.plots[i] = Math.min(3, a + v); if (Math.floor(b * 10) !== Math.floor(a * 10)) this.rev++; } }
  /** Now and then the smell of a body left in the dark reaches it. */
  private tickBlood(dt: number) { if (this.phase !== 'night' || (this.smellT -= dt) > 0) return; this.smellT = this.r.range(20, 34); for (const d of this.dead) if (d.left) this.rake.hear(this, d.x, d.z, 0, DRESS.rot, -1); }
  /** Trees on their way down. Everything hears them land, and it does not like being under one. */
  private tickTrees(dt: number) {
    for (const f of this.falling) { f.t -= dt; if (f.t > 0) continue; const t = trees[f.i], dx = Math.sin(f.a), dz = Math.cos(f.a), k = this.rake; this.sound('tree_fall', t.x + dx * 4, t.y + 0.5, t.z + dz * 4, 1, 0); this.noise(t.x + dx * 4, t.z + dz * 4, 0, TREE.crash, f.p); if (k.active && !k.lvl) { const ax = k.x - t.x, az = k.z - t.z, along = ax * dx + az * dz, off = Math.abs(ax * dz - az * dx); if (along > 0.5 && along < 9.5 * t.s && off < 1.3) { this.emit({ e: 'rake_hit', x: k.x, y: k.y + 1.3, z: k.z, l: 0 }); k.drive(this, 45); } } } if (this.falling.length) this.falling = this.falling.filter((f) => f.t > 0);
  }
  // ---- making things -------------------------------------------------------------------------------------------
  /** Why a thing cannot be made right now, or an empty string. */
  cannotMake(p: Player, k: RecipeId): string { const w = this.within(p); return recipeProblem(w.mats, w.items, unbroken(p.gear, p.life), k, benchFor(p.mods, atBench(this.build, p.x, p.z, p.lvl, this.genFuel)), recipeMats(k, p.gear, p.life)); }
  private startMaking(p: Player, k: RecipeId) { const R = RECIPES[k]; if (!R || p.make || p.loading) return; const why = this.cannotMake(p, k); if (why) { this.say(p.id, why); return; } p.make = { k, t: 0, x: p.x, z: p.z, beat: 0.25 }; }
  private tickMaking(p: Player, dt: number) {
    const m = p.make!, R = RECIPES[m.k]; if (p.state !== 'alive' || p.hide >= 0 || Math.hypot(p.x - m.x, p.z - m.z) > 0.6) { p.make = null; if (p.state === 'alive') this.say(p.id, 'You stopped working on it'); return; }
    m.t += dt / (1 - UPGRADES.builder.per * p.up.builder) / makeTime(p.mods, R.bench, atBench(this.build, p.x, p.z, p.lvl, this.genFuel)); m.beat -= dt; if (m.beat <= 0 && m.t < R.time - 0.4) { m.beat = R.bench ? 0.85 + this.r.range(0, 0.5) : 1.2 + this.r.range(0, 0.5); this.sound(R.bench ? 'work' : 'fiddle', p.x, p.y + 1, p.z, R.bench ? 0.75 : 0.6, p.lvl); this.noise(p.x, p.z, p.lvl, R.bench ? NOISE.bench : NOISE.craft, p.id); }
    if (m.t < R.time) return; p.make = null; const why = this.cannotMake(p, m.k); if (why) { this.say(p.id, why); return; }
    pay(this, p, recipeMats(m.k, p.gear, p.life)); const own = fixables(p.gear, p.life); for (const [k, n] of Object.entries(R.loot) as [LootId, number][]) if (!own.includes(k)) spendLoot(this, p, k, n); for (const [k, n] of Object.entries(R.gear ?? {}) as [GearId, number][]) p.gear[k] -= n; const gun = GUN_IDS.find((g) => GUNS[g].gear === R.gives); if (gun) p.life[gun] = madeLife(gun, this.r.range(0, 1)); if (gun && p.gear[R.gives]) this.sound('work', p.x, p.y + 1, p.z, 0.6, p.lvl); p.gear[R.gives] = Math.min(GEAR[R.gives].max, p.gear[R.gives] + R.n); this.emit({ e: 'made', to: p.id, d: m.k, v: R.n }); this.sound(R.gives === 'rifle' ? 'bolt_close' : 'take', p.x, p.y + 1, p.z, 0.8, p.lvl);
  }
  // ---- the bunker ----------------------------------------------------------------------------------------------
  /** What was bought there today, for everyone together, and how long the slit stays shut after the creature was close. */
  bought: Partial<Record<GearId, number>> = {}; shut = 0; /** Generators someone found out will not run. */ tried = new Set<number>(); private wares: [string, Stock[]] = ['', []];
  /** Today's shelf, with what is left of it and what it costs at this hour. */
  /** The armored van, while there is one. */ van: Van | null = null;
  shelf(): Stock[] { const key = `${this.night},${this.phase}`; if (this.wares[0] !== key) this.wares = [key, stockOn(this.seed, this.night, this.phase === 'night')]; return this.wares[1].map((w) => ({ ...w, left: Math.max(0, w.left - (this.bought[w.k] ?? 0)) })); }
  private buy(p: Player, k: GearId, n: number) {
    const van = p.lvl ? null : atVan(this, p.x, p.z);
    if (van) {
      const w = vanStock(this.seed, this.night, this.van!.sold).find((q) => q.k === k), G = GEAR[k]; if (!w || w.left < n) { this.say(p.id, 'Sold out'); return; } if (!this.pot.spend(p.id, this.group(), w.price * n)) { this.say(p.id, 'You do not have enough money'); return; }
      this.van!.sold[k] = (this.van!.sold[k] ?? 0) + n; const { x, z } = van.out; this.drops.push({ id: this.nextId++, item: k, g: 1, n: G.gives * n, box: 1, x, y: groundY(x, z), z, lvl: 0 }); this.rev++; this.emit({ e: 'bought', p: p.id, x: van.x, y: groundY(x, z) + 1.3, z: van.z, l: 0, d: 'box', v: n }); return;
    }
    if (p.lvl || !nearShop(p.x, p.z)) return; if (!shopOpen(this)) { this.say(p.id, 'The shop is closed'); return; } const w = this.shelf().find((q) => q.k === k), G = GEAR[k]; if (!w || w.left < n) { this.say(p.id, 'He has no more of that today'); return; }
    if (p.gear[k] + G.gives * (n - 1) >= G.max) { this.say(p.id, 'You cannot carry more of that'); return; } if (!this.pot.spend(p.id, this.group(), w.price * n)) { this.say(p.id, 'You do not have enough money'); return; }
    p.gear[k] = Math.min(G.max, p.gear[k] + G.gives * n); this.bought[k] = (this.bought[k] ?? 0) + n; const g = GUN_IDS.find((q) => GUNS[q].gear === k); if (g) p.mags[g] = Math.min(GUNS[g].cap, p.gear[GUNS[g].ammo as GearId]); this.rev++; this.emit({ e: 'bought', p: p.id, x: p.x, y: p.y + 1.1, z: p.z, l: 0, d: k, v: n });
  }  /** Nobody locks it. Walking far enough down the road is what ends a stay. */ gateOpen() { return true; }

  // ---- time ----------------------------------------------------------------------------------------------------
  update(dt: number) {
    this.world.gate(this.gateOpen());
    if (this.over) return; this.time += dt; this.phaseT += dt;
    if (this.phase === 'day' && this.phaseT >= TIME.day) this.dusk(); else if (this.phase === 'night' && this.phaseT >= TIME.night) this.dawn();
    if (this.falling.length) this.tickTrees(dt); for (const p of this.players.values()) { if (p.tool && (p.toolT -= dt) <= 0) p.tool = 0; this.tickPlayer(p, dt); }
    for (const f of this.fires) { const was = f.t; f.t -= dt * (f.kind === 'camp' && f.lvl === 0 && this.hush(f.x, f.z) > 0.2 ? 1.8 : 1); if (f.kind !== 'flare' && Math.floor(was / 10) !== Math.floor(f.t / 10)) this.rev++; } if (this.fires.some((f) => f.t <= 0)) { this.fires = this.fires.filter((f) => f.t > 0); this.rev++; }
    this.genNoise -= dt; for (const g of generators) if (this.genFuel[g.id] > 0) { this.genFuel[g.id] -= dt; if (this.genFuel[g.id] <= 0) { this.genFuel[g.id] = 0; this.rev++; this.sound('gen_stop', g.x, g.y + 0.4, g.z, 1, 0); } else if (this.genNoise < 0) this.noise(g.x, g.z, 0, NOISE.generator, -1); } if (this.genNoise < 0) { /* A television nobody watches still talks. */ for (const i of this.on) if (this.genFuel[plugs[i].gen] > 0) this.noise(plugs[i].x, plugs[i].z, 0, NOISE.radio, -1); this.genNoise = 6; }
    for (const s of [...timers.get(this) ?? []]) { s.t -= dt; if (s.t <= 0) { s.p.open = false; timers.get(this)!.delete(s); } }
    for (const l of this.lures) { l.t -= dt; if (l.t <= 0 && l.n > 0) { l.n--; if (l.k && l.k !== 'lure') { this.emit({ e: l.k, x: l.x, y: l.y + 0.1, z: l.z, v: 1, l: l.lvl }); frighten(this, l.k, l.x, l.z, l.lvl, l.p ?? -1); continue; } l.t = this.r.range(1.1, 2.4); this.sound('cans', l.x, l.y + 0.1, l.z, l.n === 4 ? 1 : 0.7, l.lvl); this.noise(l.x, l.z, l.lvl, NOISE.lure, -1); this.rake.lured(this); } } this.lures = this.lures.filter((l) => l.n > 0);
    this.quiet = Math.max(0, this.quiet - dt); while (this.phase === 'night' && this.strange.length && this.phaseT > this.strange[0].t) this.happen(this.strange.shift()!);
    this.board.update(this, dt); this.grow(dt); if (this.dead.length) this.tickBlood(dt); this.rake.update(this, dt); this.wild.update(this, dt); this.fishing.update(this, dt); if (this.rake.active && this.rake.state !== 'trapped') this.checkTraps(this.rake, this.rake.lvl, -1);
    if ((this.campT -= dt) <= 0) { this.campT = 0.5; tickCamp(this, 0.5); }
    tickVan(this, dt); { const was = this.shut > 0; this.shut = scared(this) ? 14 : Math.max(0, this.shut - dt); if (was !== this.shut > 0) this.rev++; }
    this.slowT -= dt; if (this.slowT <= 0) { this.slowT = 1; if (this.rake.clawing >= 0) this.rev++; }
  }
  private happen(e: StrangeEvent) {
    this.emit({ e: 'strange', d: e.kind, x: e.x, z: e.z, y: groundY(e.x, e.z) }); if (e.kind === 'silence') this.quiet = 40;
    if (e.kind === 'carcass') { const ps = this.living(); for (let i = 0; i < 14; i++) { const p = ps[0]; if (!p) break; const a = this.r.range(0, 6.28), x = p.x + Math.cos(a) * 20, z = p.z + Math.sin(a) * 20, f = this.world.nearestFree(x, z, 0); if (f && !buildingAt(f[0], f[1], 1) && !ps.some((q) => this.world.sees(q.x, q.y + 1.6, q.z, f[0], groundY(f[0], f[1]) + 0.5, f[1], 0))) { this.carcass = { x: f[0], z: f[1] }; this.rev++; break; } } }
    if (e.kind === 'radios') { const p = this.living()[0]; if (p) this.noise(p.x, p.z, p.lvl, NOISE.radio, p.id); }
  }
  private dusk() { this.phase = 'night'; this.phaseT = 0; this.strange = strangeEvents(this.seed, this.night); this.carcass = null; this.wild.evening(); this.rake.wake(this); this.emit({ e: 'dusk', v: this.night }); this.rev++; }
  private dawn() {
    this.nightsSurvived++; const pay = nightPay(this.night); this.pot.add(pay); this.pot.sunrise(); this.phase = 'day'; this.phaseT = 0; this.night++; this.bought = {}; if (!this.van || this.van.s === 0) bookVan(this); this.filled.clear(); this.turnSoil(); this.bushes.fill(1); this.dead = this.dead.filter((d) => d.left && this.time - d.at < (d.torn ? 700 : 150)); this.blood = this.blood.slice(-90); this.wild.morning(this); this.lay(); layJunk(this, JUNKING.more); checkSnares(this); this.rake.sleep(); this.rake.hunts = 0; const r = new Rng(hash('restock', this.seed, this.night)); piles.forEach((q, i) => { this.pilesLeft[i] = Math.min(Math.round(q.amount * 1.25), this.pilesLeft[i] + Math.round(q.amount * r.range(0.15, 0.4))); }); this.emit({ e: 'dawn', v: pay, d: this.night - 1 }); this.rev++;
  }
  private tickPlayer(p: Player, dt: number) {
    p.budget = Math.min(0.4, p.budget + dt * 1.06); p.reloadT = Math.max(0, p.reloadT - dt); if (p.reloadT <= 0) { if (p.loading) { const G = GUNS[p.loading as GunId]; p.mags[p.loading as GunId] = G.ammo ? Math.min(G.cap, p.gear[G.ammo]) : 0; p.loading = 0; } else if (p.wantLoad) { p.wantLoad = false; this.reload(p); } } for (const g of [1, 2, 3] as const) if (p.life[g] && !p.gear[GUNS[g].gear]) p.life[g] = 0; if (p.make) this.tickMaking(p, dt); if (p.state === 'alive') tickBoosts(this, p, dt);
    if (p.open) { const c = p.open.k === 'box' ? containers[p.open.id] : this.build.pieces.get(p.open.id), [x, z] = !c ? [1e9, 0] : 'gx' in c ? cellCenter(c.gx, c.gz) : [c.x, c.z]; if (Math.hypot(x - p.x, z - p.z) > PLAYER.reach + 1.4) p.open = null; }
    if (p.gone) { p.goneT += dt; if (p.goneT > GONE && p.state === 'alive') { p.state = 'dead'; this.checkOver(); } if (p.state === 'alive') return; }
    if (p.state === 'down') { if (p.rise > 0 && (p.rise -= dt) <= 0) { this.getUp(p); return; } p.downT -= dt; if (p.downT <= 0) { this.die(p); this.lastOnes(); } return; } if (p.state !== 'alive') return;
    const hardy = 1 - UPGRADES.hardy.per * p.up.hardy, inside = p.lvl === 1 || !!buildingAt(p.x, p.z) || !!this.build.at('roof', Math.floor(p.x / 2), Math.floor(p.z / 2), 0); p.sheltered = inside;
    let fire = 0; for (const f of this.fires) if (f.lvl === p.lvl) fire = Math.max(fire, 1 - Math.hypot(f.x - p.x, f.z - p.z) / 5.5);
    const w = this.sky(p.x, p.z); let cold = (this.phase === 'night' ? SURVIVAL.coldNight : 0) * (inside ? 0.4 : 1) + (inside ? 0 : (p.y + 1 < roofAt(p.x, p.z) ? 0 : w.rain * SURVIVAL.coldRain * 1.6 + w.snow * SURVIVAL.coldSnow) + frozen(w.temp + 1.5) * SURVIVAL.coldNorth); if (this.phase === 'day' && w.rain + w.snow < 0.15) cold -= SURVIVAL.warmShelter; if (inside && !p.lvl && generators.some((g) => this.genFuel[g.id] > 0 && HEATED[g.id] === buildingAt(p.x, p.z)?.i)) cold -= SURVIVAL.coldNight * 1.6; const deep = p.lvl ? 0 : Math.min(1, wetAt(p.x, p.y, p.z) * 2.2), wet = inside || p.y + 1 < roofAt(p.x, p.z) ? 0 : w.rain + w.snow * 0.6, runs = p.speed > PLAYER.walk * 1.3 && !p.tired; cold += deep * HEAT.chill - (runs ? HEAT.glow : 0); p.warm = clamp(p.warm - cold * hardy * dt + fire * SURVIVAL.warmFire * dt, 0, 1);
    p.hot = p.warm < 0.9 ? Math.max(0, p.hot - HEAT.rain * dt) : clamp(p.hot + ((runs ? HEAT.run : -HEAT.ease) + Math.max(0, fire - 0.6) * 2.5 * HEAT.fire - wet * HEAT.rain - deep * HEAT.wade - Math.max(0, -w.temp) * 0.0006) * dt, 0, 1); p.rest = breath(p.warm, p.hot, !!p.boost.fresh);
    if (p.warm > 0 && p.hot < 1) p.freeze = 0; else if ((p.freeze += dt) > SURVIVAL.freeze) { p.freeze = 0; this.say(p.id, p.hot >= 1 ? 'You are overheating. Rest, or cool off in water.' : 'You are freezing. Get to a fire.'); this.hurt(p, HALF_BAR, false); if (p.state !== 'alive') return; }
    /* Wounds close on food, and when that is gone on breath, far slower. A half is only given when it is whole, so a scratch of healing never turns away a blow. */
    const full = fullHealth(p.mods, {}), fed = p.food > 0; p.mending = p.hp < full - 0.6 && this.time - p.hurtT > SURVIVAL.mendWait && p.warm > 0 && p.hot < 1 && (fed || p.stam > SURVIVAL.mendStam);
    if (p.hp >= full - 0.6) p.mend = 0; else if (p.mending) { p.mend += dt / (fed ? SURVIVAL.mend : SURVIVAL.mendEmpty); if (fed) p.food = Math.max(0, p.food - SURVIVAL.mendFood * dt / SURVIVAL.mend); if (p.mend >= 1) { p.mend = 0; p.hp = Math.min(full, p.hp + HALF_BAR); } } if (p.mending && !fed) p.rest = (p.rest ?? 1) * SURVIVAL.mendBreath;
    // A long way down costs half a bandage. Hatches and ladders do not count.
    if (p.peak < -90 || p.hide >= 0 || Math.abs(p.peak - p.y) > 30) p.peak = p.y; else if (p.ground) { const drop = p.peak - p.y; p.peak = p.y; if (drop > SURVIVAL.drop) { this.hurt(p, HALF_BAR, false); if (p.state !== 'alive') return; } } else p.peak = Math.max(p.peak, p.y);
    p.food = Math.max(0, p.food - SURVIVAL.hunger * hardy * dt * (p.speed > 3.5 ? 1.8 : 1));
    if (p.light) { p.bat -= (p.gear.flashlight ? SURVIVAL.batteryGood : SURVIVAL.batteryWeak) * (1 - UPGRADES.battery.per * p.up.battery) / p.cell * dt; if (p.bat <= 0) { p.bat = 0; p.light = false; this.sound('click', p.x, p.y + 1.2, p.z, 0.5, p.lvl); } } else p.bat = Math.min(p.gear.flashlight ? 0.12 : 0.3, p.bat) === p.bat && p.bat < (p.gear.flashlight ? 0.12 : 0.3) ? p.bat + dt / 240 : p.bat;
  }
  carried(p: Player) { return slotsUsed(p.items); }
}
const MAT_SOUND: Record<MatId, string> = { scrap: 'gather_metal', metal: 'gather_metal', wood: 'gather_wood', fabric: 'cloth', stone: 'rock_break' };
/** Traps that have to be set again by hand. */
const RESET: readonly PieceKind[] = ['beartrap', 'pit', 'log', 'tripline', 'snare', 'wire'];
/** In words, from where somebody stands. */
const where = (p: Player, x: number, z: number) => { const d = Math.hypot(x - p.x, z - p.z); return `${Math.max(5, Math.round(d / 5) * 5)} meters ${['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'][(Math.round(Math.atan2(x - p.x, p.z - z) / (Math.PI / 4)) + 8) % 8]} of you`; };
const timers = new WeakMap<Sim, Set<{ p: Piece; t: number }>>();
function setT(s: Sim, p: Piece, t: number) { if (!timers.has(s)) timers.set(s, new Set()); timers.get(s)!.add({ p, t }); s.rev++; }
