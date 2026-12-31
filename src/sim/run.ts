/** One run on the ranch. The host owns this: the world, the Rake, loot and damage. It never touches the screen. */
import type { ClassId } from '../data/looks';
import { MEND, RISE, canBench, makeTime, perk, priceOf, workTime, type Perk } from '../data/perks';
import { HALF_BAR, halves, GEAR, GUNS, LOOT, NOISE, RECIPES, BEASTS, DRESS, FARM, FOOD, HURTS, SHOT_CLOSE, reloadTime, type GunId, type RecipeId, NO_GEAR, NO_UPGRADES, PIECES, PLAYER, TREE, WORK, type WorkId, REFUND, UNDO, REPAIR_COST, REPAIR_FRACTION, SURVIVAL, TIERS, TIME, TRAP_MAT, UPGRADES, backpackSlots, nightPay, type Gear, type GearId, type LootId, type MatId, type PieceKind, type Tier, type Upgrades } from '../data/balance';
import { Rng, clamp, hash } from '../core/rng';
import { placesOn } from './finds';
import { type Box, DROPBOX, EXITS, type Level, START, TUNNEL_Y, benches, boulders, buildingAt, bushes, plots, containers, digs, generators, groundY, hatches, hides, lamps, openings, piles, props, trees, waterDepth } from './layout';
import { Vector3 } from 'three';
import { World } from './world';
import { Build, type Piece, blocksPath, cellCenter, isTrap, maxHp, pieceBoxes } from './building';
import { addLoot, addMaterial, lootValue, slotsUsed, type Pouch } from './backpack';
import { fillContainer, rollLoot, type Find } from './loot';
import { Pot } from './pay';
import { TRADE, nearShop, scared, shopOpen, stockOn, type Stock } from './bunker';
import { Rake } from './rake';
import { Wild, type Dead } from './wildlife';
import { type Input, type Mover, stepMover } from './move';
import { type Phase, strangeEvents, type StrangeEvent, weatherAt } from './sky';

export interface Player extends Mover {
  id: number; name: string; color: number; hp: number; warm: number; bat: number; light: boolean; items: LootId[]; pouch: Pouch; gear: Gear; fuel: number; cans: number; state: 'alive' | 'down' | 'dead' | 'left'; downT: number; hide: number; up: Upgrades; held: 0 | GunId; mags: [number, number, number, number]; loading: number; wantLoad: boolean; make: { k: RecipeId; t: number; x: number; z: number; beat: number } | null; shots: number; payout: number; budget: number; ack: number; stepT: number; mods: Perk; cls: ClassId; /** Seconds until this one gets up alone, or 0, and whether that has been used. */ rise: number; risen: boolean; gone: boolean; goneT: number; /** Highest point since the ground was last touched, and time spent starving and freezing. */ peak: number; starve: number; freeze: number; sheltered: boolean; reviveBy: number; reloadT: number; /** The tool in hand, how long it stays there, and when the next stroke may land. */ tool: 0 | 1 | 2 | 3; toolT: number; nextWork: number; /** When these hands may cook or cut up an animal again. */ nextHand: number;
}
export type KeptSim = ReturnType<Sim['keep']>;
/** What the map is made of. A run only fits the map it was played on. */
export const MAP_KEY = [openings.length, containers.length, piles.length, trees.length, boulders.length, digs.length, plots.length, bushes.length, hides.length, hatches.length].join('.');
export interface Joiner { name: string; color: number; gear: Gear; up: Upgrades; cls?: ClassId }
export interface DoorState { open: boolean; locked: boolean; hp: number; barr: number; barrT: Tier; /** What the boards on it cost whoever put them up. */ paid?: number }
export interface SimEvent { e: string; x?: number; y?: number; z?: number; v?: number; l?: number; p?: number; d?: string | number; to?: number }
export interface Fire { id: number; x: number; y: number; z: number; lvl: Level; t: number; kind: 'camp' | 'stove' | 'flare' }
export type Cmd =
  | { c: 'light'; on: boolean } | { c: 'door'; id: number } | { c: 'force'; id: number } | { c: 'search'; id: number } | { c: 'take'; id: number; i: number } | { c: 'drop'; i: number } | { c: 'dropmat'; m: 'scrap' | 'wood' | 'metal'; n: number } | { c: 'pile'; id: number } | { c: 'log'; id: number } | { c: 'hatch'; id: number }
  | { c: 'hide'; id: number } | { c: 'unhide' } | { c: 'gen'; id: number } | { c: 'sell' } | { c: 'buy'; k: GearId; n: number } | { c: 'trade' } | { c: 'mend'; id: number } | { c: 'leave' } | { c: 'note'; id: number } | { c: 'revive'; id: number } | { c: 'fire'; id: number } | { c: 'med' } | { c: 'eat' } | { c: 'battery' } | { c: 'flare' } | { c: 'bandage' } | { c: 'lure'; yaw: number; pitch: number } | { c: 'reload' } | { c: 'make'; k: RecipeId } | { c: 'stop' }
  | { c: 'build'; k: PieceKind; t: Tier; gx: number; gz: number; gy: number; r: number } | { c: 'board'; id: number; t: Tier } | { c: 'repair'; id: number } | { c: 'swap'; id: number; k: PieceKind; t: Tier } | { c: 'unbuild'; id: number } | { c: 'pdoor'; id: number } | { c: 'disarm'; id: number } | { c: 'hold'; h: 0 | GunId } | { c: 'shoot'; yaw: number; pitch: number } | { c: 'pickup'; id: number } | { c: 'work'; k: WorkId; id: number }
  | { c: 'dress'; id: number } | { c: 'plant'; id: number } | { c: 'harvest'; id: number } | { c: 'berries'; id: number } | { c: 'cook'; id: number };
/** A tree on the ground: which one, the way it fell, and the wood still in it. */
export interface Felled { i: number; a: number; left: number }
export const stoves = props.map((p, i) => ({ p, i })).filter((q) => q.p.m === 'barrel_stove').map(({ p }, i) => ({ id: i, x: p.x, y: p.y, z: p.z }));
const doorHp = { door: 130, barn: 220, window: 35 };
const BATTERY_MAX = 1;
/** Seconds someone may be away before the run goes on without them. */
export const GONE = 150;

export class Sim {
  world = new World(); build = new Build(); /** When each piece went up. */ private fresh = new Map<number, number>(); pot = new Pot(); players = new Map<number, Player>(); rake: Rake;
  night = 1; phase: Phase = 'day'; phaseT = 0; over = false; time = 0; rev = 1;
  doors: DoorState[]; filled = new Map<number, Find[]>(); pilesLeft: number[]; genOk: boolean[]; genFuel: number[]; fires: Fire[] = []; drops: { id: number; item: LootId | 'scrap' | 'wood' | 'metal'; /** How many, for materials. */ n?: number; x: number; y: number; z: number; lvl: Level }[] = []; notes: { id: number; note: string; x: number; y: number; z: number; lvl: Level }[] = []; snares: { id: number; x: number; z: number }[] = []; lures: { t: number; n: number; x: number; y: number; z: number; lvl: Level }[] = [];
  felled: Felled[] = []; rocks: number[] = boulders.map(() => WORK.mine.hits); soil: number[] = digs.map(() => 0); private bark = new Map<number, number>(); private falling: { i: number; a: number; t: number; p: number }[] = [];
  wild: Wild; dead: (Dead & { at: number })[] = []; /** 0 untouched, 1 tilled, 2 to 3 growing, 3 ripe. */ plots: number[] = plots.map(() => 0); bushes: number[] = bushes.map(() => 1); private turned = new Map<number, number>(); private smellT = 20;
  events: SimEvent[] = []; strange: StrangeEvent[] = []; carcass: { x: number; z: number } | null = null; quiet = 0; fog = 0; rain = 0; private r: Rng; private nextId = 1; private genNoise = 0; private slowT = 0; nightsSurvived = 0;
  constructor(public seed: number) {
    this.r = new Rng(hash('sim', seed)); this.rake = new Rake(new Rng(hash('rake', seed))); this.wild = new Wild(seed);
    const r = new Rng(hash('setup', seed));
    this.doors = openings.map((o) => ({ open: o.kind === 'window' ? false : o.kind === 'barn' ? r.chance(0.35) : r.chance(o.inner ? 0.5 : 0.2), locked: false, hp: doorHp[o.kind], barr: 0, barrT: 0 as Tier }));
    for (const o of openings) if (o.kind === 'door' && !o.inner && o.b > 0 && r.chance(0.45)) { this.doors[o.id].locked = true; this.doors[o.id].open = false; }
    openings.forEach((o) => this.syncDoor(o.id));
    this.pilesLeft = piles.map((p) => Math.round(p.amount * r.range(0.6, 1.25))); this.genOk = generators.map(() => false); r.shuffle([0, 1, 2, 3]).slice(0, r.chance(0.35) ? 2 : 1).forEach((i) => { this.genOk[i] = true; }); this.genFuel = generators.map(() => 0);
    this.turnSoil();
    this.wild.morning(this); this.lay();
  }
  /** Everything that makes this run this run, as plain data. Sounds, throws and swings in the air are let go. */
  keep() {
    return { seed: this.seed, night: this.night, phase: this.phase, phaseT: this.phaseT, time: this.time, rev: this.rev, nightsSurvived: this.nightsSurvived, quiet: this.quiet, smellT: this.smellT, nextId: this.nextId, r: this.r.at, pot: { total: this.pot.total, atSunrise: this.pot.atSunrise, spent: this.pot.spent }, bought: this.bought, shut: this.shut, tried: [...this.tried], doors: this.doors, filled: [...this.filled], pilesLeft: this.pilesLeft, genOk: this.genOk, genFuel: this.genFuel, fires: this.fires, drops: this.drops, laid: this.laid, felled: this.felled, rocks: this.rocks, soil: this.soil, bark: [...this.bark], turned: [...this.turned], dead: this.dead, blood: this.blood, plots: this.plots, bushes: this.bushes, strange: this.strange, carcass: this.carcass, pieces: [...this.build.pieces.values()], players: [...this.players.values()].map((p) => ({ ...p, make: null, loading: 0, wantLoad: false, reloadT: 0, tool: 0 as const, toolT: 0, ack: 0, peak: -99 })), rake: this.rake.keep(), wild: this.wild.keep() };
  }
  /** Picks a run up where it was put down. */
  static from(k: KeptSim): Sim {
    const s = new Sim(k.seed); const { r, pot, filled, bark, turned, pieces, players, rake, wild, tried, ...rest } = k; Object.assign(s, rest); s.tried = new Set(tried ?? []); s.r.at = r; Object.assign(s.pot, pot); s.filled = new Map(filled); s.bark = new Map(bark); s.turned = new Map(turned); s.build.load(pieces); for (const p of pieces) s.syncPiece(p, p.id);
    s.players = new Map(players.map((p) => [p.id, { ...p, rise: p.rise ?? 0, risen: !!p.risen, gear: { ...NO_GEAR, ...p.gear }, up: { ...NO_UPGRADES, ...p.up }, mods: perk(p.cls) }])); s.rake.wakeFrom(rake); s.wild.wakeFrom(wild);
    for (const f of s.felled) if (trees[f.i]?.box) s.world.clear(trees[f.i].box!); s.rocks.forEach((n, i) => { if (n <= 0) s.world.clear(boulders[i].box); }); openings.forEach((o) => s.syncDoor(o.id)); s.world.gate(s.gateOpen()); return s;
  }
  private laid: number[] = [];
  /** Puts out what the day's crows, smoke and cloth lead to. What nobody took yesterday is gone. */
  private lay() { this.drops = this.drops.filter((d) => !this.laid.includes(d.id)); this.laid = []; for (const p of placesOn(this.seed, this.night)) for (const l of p.loot) { this.laid.push(this.nextId); this.drops.push({ id: this.nextId++, item: l.item, x: l.x, y: l.y, z: l.z, lvl: 0 }); } }
  /** Loot in a container right now. Rolled the first time anyone looks each night, from the seed alone. */
  contents(id: number): Find[] { let f = this.filled.get(id); if (!f) this.filled.set(id, f = fillContainer(this.seed, id, this.night - 1)); return f; }
  addPlayer(id: number, j: Joiner): Player {
    const n = this.players.size, x = START.x + (n % 2 ? 1.2 : -1.2) * Math.ceil(n / 2), z = START.z + (n > 1 ? 1.4 : 0);
    const p: Player = { id, name: j.name, color: j.color, x, y: groundY(x, z), z, vy: 0, lvl: 0, ground: true, yaw: 0, pitch: 0, stance: 0, stam: 1, food: 1, tired: false, speed: 0, staminaLevel: j.up.stamina, pace: perk(j.cls).pace, mods: perk(j.cls), rise: 0, risen: false, cls: j.cls ?? 'caretaker', hp: PLAYER.health, warm: 1, bat: 1, light: false, items: [], pouch: { scrap: 0, wood: 0, metal: 0 }, gear: { ...NO_GEAR, ...j.gear }, fuel: 0, cans: 0, state: 'alive', downT: 0, hide: -1, up: { ...NO_UPGRADES, ...j.up }, held: 0, mags: [0, 0, 0, 0], loading: 0, wantLoad: false, make: null, shots: 0, payout: 0, budget: 0.5, ack: 0, stepT: 0, gone: false, goneT: 0, peak: -99, starve: 0, freeze: 0, sheltered: false, reviveBy: 0, reloadT: 0, tool: 0, toolT: 0, nextWork: 0, nextHand: 0 };
    for (const g of [1, 2, 3] as GunId[]) p.mags[g] = Math.min(GUNS[g].cap, p.gear[GUNS[g].ammo]); this.players.set(id, p); return p;
  }
  living() { return [...this.players.values()].filter((p) => p.state === 'alive' && !p.gone); }
  inRun() { return [...this.players.values()].filter((p) => p.state === 'alive' || p.state === 'down'); }
  private group() { return this.inRun().map((p) => p.id); }
  /** What is this person's right now, and what leaving with everything they carry would pay at the gate nearest to them. */
  share(p: Player): [number, number] { const all = this.group(); if (p.state !== 'alive' && p.state !== 'down') return [0, 0]; const g = EXITS.reduce((a, b) => Math.hypot(b.x - p.x, b.z - p.z) < Math.hypot(a.x - p.x, a.z - p.z) ? b : a); return [this.pot.share(p.id, all), Math.round(this.pot.share(p.id, all, this.pot.total + lootValue(p.items)) * g.pays)]; }
  /** Which way a hunter who keeps still feels the creature is, or null. Never how far. */
  sense(p: Player): number | null { const k = this.rake; if (!p.mods.sense || p.state !== 'alive' || p.stance !== 1 || p.speed > 0.05 || !k.active || k.lvl !== p.lvl || Math.hypot(k.x - p.x, k.z - p.z) > p.mods.sense) return null; return Math.round(Math.atan2(k.x - p.x, -(k.z - p.z)) * 10) / 10; }
  emit(ev: SimEvent) { this.events.push(ev); }
  sound(e: string, x: number, y: number, z: number, v = 1, l: number = 0) { this.emit({ e, x, y, z, v, l }); }
  say(to: number, d: string) { this.emit({ e: 'say', d, to }); }
  noise(x: number, z: number, lvl: Level, r: number, pid: number) { this.wild.hear(this, x, z, lvl, r, pid); const p = this.players.get(pid); this.rake.hear(this, x, z, lvl, r * (buildingAt(x, z) && lvl === 0 ? 0.72 : 1) * (1 - this.rain * 0.3), p?.id ?? -1); }

  // ---- movement -------------------------------------------------------------------------------------------------
  input(id: number, i: Input) {
    const p = this.players.get(id); if (!p || i.s <= p.ack) return; p.ack = i.s; i.dt = clamp(i.dt, 0, 0.1); if (p.budget < i.dt) return; p.budget -= i.dt;
    if (p.state !== 'alive') { p.yaw = i.yaw; p.pitch = i.pitch; return; }
    if (p.hide >= 0) { p.yaw = i.yaw; p.pitch = i.pitch; p.speed = 0; p.stam = Math.min(1, p.stam + PLAYER.staminaRegen * i.dt); return; }
    const ran = stepMover(this.world, p, i); if (p.speed > 0.4) { p.stepT -= i.dt * p.speed; if (p.stepT <= 0) { p.stepT = ran ? 2.1 : 1.5; const base = ran ? NOISE.sprint : p.stance ? NOISE.crouch : NOISE.walk, splash = !p.lvl && waterDepth(p.x, p.z) > 0.1 ? 1.5 : 1; this.noise(p.x, p.z, p.lvl, base * splash * (1 - UPGRADES.quiet.per * p.up.quiet), id); } }
    this.checkTraps(p, p.lvl, id);
  }
  private checkTraps(b: { x: number; y: number; z: number }, lvl: Level, pid: number) {
    if (lvl !== 0) return; for (const k of ['cans', 'beartrap'] as const) {
      const q = this.build.at(k, Math.floor(b.x / 2), Math.floor(b.z / 2), 0); if (!q || q.k !== k) continue; const [cx, cz] = cellCenter(q.gx, q.gz);
      if (k === 'cans') { const across = q.r % 2 === 0 ? Math.abs(b.z - cz) : Math.abs(b.x - cx); if (across < (pid < 0 ? 0.7 : 0.35) && !q.open && !(pid >= 0 && this.players.get(pid)?.stance === 1)) { q.open = true; q.hp = 100; this.sound('cans', cx, q.y + 0.3, cz, 1, 0); this.noise(cx, cz, 0, NOISE.cans, pid); setT(this, q, 4); if (pid < 0) { this.emit({ e: 'tripped', x: cx, y: q.y + 0.3, z: cz, l: 0 }); this.rake.startle(this); } } }
      else if (!q.open && Math.hypot(b.x - cx, b.z - cz) < (pid < 0 ? 0.95 : 0.5)) { q.open = true; this.rev++; this.sound('trap', cx, q.y + 0.1, cz, 1, 0); this.noise(cx, cz, 0, NOISE.trap, pid); if (pid < 0) { this.rake.trap(this); this.emit({ e: 'tripped', x: cx, y: q.y + 0.3, z: cz, l: 0, v: 2 }); } else { const p = this.players.get(pid)!; this.hurt(p, HALF_BAR, false); this.say(pid, 'You stepped in your own trap'); } }
    }
  }
  // ---- doors, pieces -------------------------------------------------------------------------------------------
  syncDoor(id: number) {
    const o = openings[id], d = this.doors[id], solid = o.kind === 'window' ? d.hp > 0 || d.barr > 0 : (!d.open && d.hp > 0) || d.barr > 0; this.rev++;
    if (!solid) { this.world.setSolid(1000 + id, null); return; }
    const t = 0.06, w = o.w / 2, b: Box = o.axis === 'x' ? { x0: o.x - w, x1: o.x + w, z0: o.z - t, z1: o.z + t, y0: o.y, y1: o.y + o.h, lvl: 0, mat: 'door' } : { x0: o.x - t, x1: o.x + t, z0: o.z - w, z1: o.z + w, y0: o.y, y1: o.y + o.h, lvl: 0, mat: 'door' }; b.see = o.kind === 'window' || (d.open && d.barr > 0); this.world.setSolid(1000 + id, [b]);
  }
  syncPiece(p: Piece | undefined, id: number) { this.rev++; if (!p) { this.world.setSolid(10000 + id, null); return; } const b = pieceBoxes(p); this.world.setSolid(10000 + id, b.length ? b : null, blocksPath(p.k)); }
  strength(ref: number): number { if (ref >= 10000) return this.build.pieces.get(ref - 10000)?.hp ?? 0; const d = this.doors[ref - 1000]; if (!d) return 0; const o = openings[ref - 1000]; return d.barr + (o.kind === 'window' ? d.hp : d.open ? 0 : d.hp * (d.locked ? 1.3 : 1)); }
  isOpenable(ref: number) { if (ref >= 10000) return false; const o = openings[ref - 1000], d = this.doors[ref - 1000]; return !!o && o.kind !== 'window' && o.inner && d.barr <= 0; }
  nudgeOpen(ref: number) { const d = this.doors[ref - 1000], o = openings[ref - 1000]; if (d && !d.open) { d.open = true; this.syncDoor(ref - 1000); this.sound('door_slow', o.x, o.y + 1, o.z, 1, 0); } }
  damageRef(ref: number, n: number, quiet: boolean) {
    if (ref >= 10000) { const p = this.build.pieces.get(ref - 10000); if (!p) return; const [x, z] = cellCenter(p.gx, p.gz), before = Math.floor(p.hp / 22); p.hp -= n; /* It cuts itself on the stakes, and gives up sooner. */ if (p.k === 'spikes' && !quiet) this.rake.gored(this, n); if (!quiet && Math.floor(p.hp / 22) !== before) this.sound(p.t === 2 ? 'hit_metal' : 'hit_wood', x, p.y + 1.2, z, 1, 0); if (p.hp <= 0) this.breakPiece(p.id, true); else this.slowT = Math.min(this.slowT, 0.2); return; }
    const id = ref - 1000, d = this.doors[id], o = openings[id]; if (!d) return; const before = Math.floor((d.barr + d.hp) / 22);
    if (d.barr > 0) { d.barr -= n; if (d.barr <= 0) { d.barr = 0; this.sound('break_wood', o.x, o.y + 1, o.z, 1, 0); this.syncDoor(id); } }
    else { d.hp -= n; if (d.hp <= 0) { d.hp = 0; d.open = true; d.locked = false; this.sound(o.kind === 'window' ? 'glass' : 'break_wood', o.x, o.y + 0.6, o.z, 1, 0); this.syncDoor(id); return; } }
    if (!quiet && Math.floor((d.barr + d.hp) / 22) !== before) this.sound(o.kind === 'window' && d.barr <= 0 ? 'glass_tap' : 'hit_wood', o.x, o.y + 1, o.z, 1, 0);
  }
  breakPiece(id: number, loud: boolean) { const gone = this.build.remove(id); for (const q of gone) { this.syncPiece(undefined, q.id); const [x, z] = cellCenter(q.gx, q.gz); if (loud || q.id !== id) this.sound(q.t === 2 ? 'break_metal' : 'break_wood', x, q.y + q.gy * 2.5 + 1, z, 1, 0); } return gone; }

  // ---- harm ----------------------------------------------------------------------------------------------------
  hurt(p: Player, n: number, byRake: boolean) {
    if (p.state !== 'alive') return; p.make = null; p.hp -= n; this.emit({ e: byRake ? 'clawed' : 'hurt', p: p.id, x: p.x, y: p.y + 1.2, z: p.z, v: n / 40, l: p.lvl });
    if (p.hp > 0) return; p.hp = 0; p.hide = -1; p.light = false;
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
    if (lvl === 0) { for (const l of lamps) if (this.genFuel[l.gen] > 0) v = Math.max(v, 1.1 - Math.hypot(l.x - x, l.z - z) / (l.kind === 'flood' ? 13 : 7)); for (const q of this.build.pieces.values()) if (q.k === 'floodlight' && this.powered(q)) { const [cx, cz] = cellCenter(q.gx, q.gz); v = Math.max(v, 1.15 - Math.hypot(cx - x, cz - z) / 14); } else if (q.k === 'lantern') { const [cx, cz] = cellCenter(q.gx, q.gz); v = Math.max(v, 0.95 - Math.hypot(cx - x, cz - z) / 6); } }
    return clamp(v, 0, 1);
  }
  powered(q: Piece) { const [x, z] = cellCenter(q.gx, q.gz); return generators.some((g) => this.genFuel[g.id] > 0 && Math.hypot(g.x - x, g.z - z) < 45); }

  // ---- commands ------------------------------------------------------------------------------------------------
  command(id: number, m: Cmd) {
    const p = this.players.get(id); if (!p || p.state !== 'alive' || this.over) return;
    if (p.hide >= 0 && m.c !== 'unhide' && m.c !== 'med' && m.c !== 'eat' && m.c !== 'battery' && m.c !== 'bandage') return;
    const close = (x: number, z: number, r = PLAYER.reach + 0.9) => Math.hypot(p.x - x, p.z - z) < r, loud = (r: number) => this.noise(p.x, p.z, p.lvl, r, id);
    switch (m.c) {
      case 'light': p.light = m.on && p.bat > 0; this.sound('click', p.x, p.y + 1.2, p.z, 0.5, p.lvl); break;
      case 'door': { const o = openings[m.id], d = this.doors[m.id]; if (!o || o.kind === 'window' || p.lvl || !close(o.x, o.z, 3.8) || d.barr > 0 || d.hp <= 0) break; if (d.locked) { this.sound('locked', o.x, o.y + 1, o.z, 1, 0); this.say(id, p.mods.locks ? 'Locked. Hold to open it with your keys.' : 'Locked. Hold to force it. It will be loud.'); break; } d.open = !d.open; this.syncDoor(m.id); this.sound(o.kind === 'barn' ? 'barn_door' : d.open ? 'door_open' : 'door_close', o.x, o.y + 1, o.z, 1, 0); this.noise(o.x, o.z, 0, NOISE.door, id); break; }
      case 'force': { const o = openings[m.id], d = this.doors[m.id]; if (!o || !d.locked || !close(o.x, o.z, 3.8)) break; const soft = p.mods.locks; d.locked = false; d.open = true; if (!soft) d.hp *= 0.6; this.syncDoor(m.id); this.sound(soft ? 'door_open' : 'force', o.x, o.y + 1, o.z, 1, 0); this.noise(o.x, o.z, 0, soft ? NOISE.door : NOISE.force, id); break; }
      case 'search': { const c = containers[m.id]; if (!c || c.lvl !== p.lvl || !close(c.x, c.z)) break; const f = this.contents(m.id); this.sound('search', c.x, c.y, c.z, 0.8, c.lvl); loud(NOISE.search); this.emit({ e: 'found', to: id, d: JSON.stringify(f), v: m.id }); for (let i = f.length - 1; i >= 0; i--) this.takeFind(p, f, i, true); if (f.length) this.say(id, 'No room for the rest. Open your backpack to drop something.'); this.rev++; break; }
      case 'take': { const c = containers[m.id]; if (c && c.lvl === p.lvl && close(c.x, c.z)) { this.takeFind(p, this.contents(m.id), m.i, false); this.rev++; } break; }
      case 'drop': { const it = p.items[m.i]; if (!it) break; p.items.splice(m.i, 1); this.drops.push({ id: this.nextId++, item: it, x: p.x - Math.sin(p.yaw) * 0.7, y: p.y, z: p.z - Math.cos(p.yaw) * 0.7, lvl: p.lvl }); this.rev++; this.sound('drop', p.x, p.y, p.z, 0.7, p.lvl); break; }
      case 'dropmat': {
        const n = Math.min(m.n, p.pouch[m.m]); if (n <= 0) break; p.pouch[m.m] -= n; const x = p.x - Math.sin(p.yaw) * 0.8, z = p.z - Math.cos(p.yaw) * 0.8, near = this.drops.find((d) => d.item === m.m && d.lvl === p.lvl && Math.hypot(d.x - x, d.z - z) < 1.3);
        if (near) near.n = (near.n ?? 0) + n; else this.drops.push({ id: this.nextId++, item: m.m, n, x, y: p.y, z, lvl: p.lvl }); this.rev++; this.sound(m.m === 'wood' ? 'gather_wood' : 'gather_metal', p.x, p.y, p.z, 0.7, p.lvl); break;
      }
      case 'pickup': { const i = this.drops.findIndex((d) => d.id === m.id), d = this.drops[i]; if (!d || d.lvl !== p.lvl || !close(d.x, d.z)) break;
        if (d.item === 'wood' || d.item === 'scrap' || d.item === 'metal') { const got = addMaterial(p.pouch, d.item, d.n ?? 1); if (!got) { this.say(id, 'Your pouch is as heavy as you can carry'); break; } d.n = (d.n ?? 1) - got; if (d.n <= 0) this.drops.splice(i, 1); this.rev++; this.sound(d.item === 'wood' ? 'gather_wood' : 'gather_metal', p.x, p.y + 0.4, p.z, 0.8, p.lvl); break; }
        if (!addLoot(p.items, d.item, (backpackSlots(p.up.backpack) + p.mods.slots))) { this.say(id, 'Backpack is full'); break; } this.drops.splice(i, 1); this.rev++; this.sound('take', p.x, p.y + 0.5, p.z, 0.7, p.lvl); break; }
      case 'pile': { const q = piles[m.id]; if (!q || q.lvl !== p.lvl || !close(q.x, q.z, 3.9) || this.pilesLeft[m.id] <= 0) break; if (q.mat === 'fuel') { if (p.fuel >= 2) { this.say(id, 'You can carry two fuel cans'); break; } p.fuel++; this.pilesLeft[m.id]--; } else { const got = addMaterial(p.pouch, q.mat, Math.min(6, this.pilesLeft[m.id])); if (!got) { this.say(id, 'Your pouch is as heavy as you can carry'); break; } this.pilesLeft[m.id] -= got; } this.rev++; this.sound(q.mat === 'metal' ? 'gather_metal' : q.mat === 'fuel' ? 'gather_fuel' : 'gather_wood', q.x, q.y + 0.4, q.z, 0.8, q.lvl); loud(NOISE.search); break; }
      case 'work': this.work(p, m.k, m.id); break;
      case 'dress': this.dress(p, m.id); break; case 'cook': this.cook(p, m.id); break;
      case 'plant': { const q = plots[m.id]; if (!q || p.lvl || !close(q.x, q.z) || this.plots[m.id] !== 1) break; if (p.gear.seeds < 1) { this.say(id, 'You have no seed potatoes'); break; } p.gear.seeds--; this.plots[m.id] = 2; this.rev++; this.sound('plant', q.x, q.y + 0.1, q.z, 0.9, 0); break; }
      case 'harvest': { const q = plots[m.id]; if (!q || p.lvl || !close(q.x, q.z) || this.plots[m.id] < 3) break; if (p.gear.potato >= GEAR.potato.max) { this.say(id, 'You cannot carry more potatoes'); break; } const r = new Rng(hash('crop', this.seed, this.night, m.id, Math.floor(this.time))), n = Math.min(r.int(FARM.least, FARM.most), GEAR.potato.max - p.gear.potato), back = r.chance(FARM.seedBack) && p.gear.seeds < GEAR.seeds.max; p.gear.potato += n; if (back) p.gear.seeds++; this.plots[m.id] = 1; this.rev++; this.sound('harvest', q.x, q.y + 0.1, q.z, 1, 0); loud(NOISE.search); this.say(id, `${n} potato${n > 1 ? 'es' : ''}${back ? ', and one to plant again' : ''}`); break; }
      case 'berries': { const q = bushes[m.id]; if (!q || p.lvl || !close(q.x, q.z) || !this.bushes[m.id]) break; if (p.food > 0.98) { this.say(id, 'You are not hungry'); break; } this.bushes[m.id] = 0; this.rev++; p.food = Math.min(1, p.food + FOOD.berries); this.sound('pick_berries', q.x, q.y + 0.6, q.z, 0.9, 0); loud(NOISE.search); break; }
      case 'log': { const f = this.felled.find((q) => q.i === m.id), t = trees[m.id]; if (!f || p.lvl || f.left <= 0 || this.falling.some((q) => q.i === m.id)) break; const d = clamp((p.x - t.x) * Math.sin(f.a) + (p.z - t.z) * Math.cos(f.a), 0, 8), x = t.x + Math.sin(f.a) * d, z = t.z + Math.cos(f.a) * d; if (!close(x, z, 3.4)) break; const got = addMaterial(p.pouch, 'wood', Math.min(5, f.left)); if (!got) { this.say(id, 'Your pouch is as heavy as you can carry'); break; } f.left -= got; this.rev++; this.sound('gather_wood', x, t.y + 0.4, z, 0.9, 0); loud(NOISE.search); break; }
      case 'hatch': { const h = hatches[m.id]; if (!h) break; const down = p.lvl === 0; if (!close(down ? h.ax : h.bx, down ? h.az : h.bz)) break; p.lvl = down ? 1 : 0; const f = this.world.nearestFree(down ? h.bx : h.ax, down ? h.bz : h.az, p.lvl) ?? [h.bx, h.bz]; p.x = f[0]; p.z = f[1]; p.y = this.world.floorAt(p.x, p.z, down ? TUNNEL_Y : groundY(p.x, p.z) + 1, p.lvl); this.sound('hatch', p.x, p.y + 1, p.z, 1, p.lvl); loud(NOISE.door); break; }
      case 'hide': { const h = hides[m.id]; if (!h || h.lvl !== p.lvl || !close(h.x, h.z, 3)) break; const inside = [...this.players.values()].filter((q) => q.hide === m.id && q.id !== id); if (inside.length >= h.fits) { this.say(id, inside.length > 1 ? 'No room. Two people are already in there' : `Taken. ${inside[0].name} is already in there`); break; }
        p.hide = m.id; p.x = h.x + (h.fits > 1 ? (inside.some((q) => q.x < h.x) ? 0.24 : -0.24) : 0); p.z = h.z; p.light = false; p.speed = 0; if (this.phase === 'night') { this.rake.hideMemory.set(m.id, (this.rake.hideMemory.get(m.id) ?? 0) + 1); if (this.rake.lvl === p.lvl && Math.hypot(this.rake.x - p.x, this.rake.z - p.z) < 14 && this.world.sees(this.rake.x, this.rake.y + 1.7, this.rake.z, p.x, p.y + 1, p.z, p.lvl)) this.rake.hideMemory.set(m.id, 5); } this.sound('cloth', p.x, p.y + 0.5, p.z, 0.8, p.lvl); break; }
      case 'unhide': { const h = hides[p.hide]; if (!h) break; p.hide = -1; p.x = h.ex; p.z = h.ez; this.sound('cloth', p.x, p.y + 0.5, p.z, 0.8, p.lvl); break; }
      case 'gen': { const g = generators[m.id]; if (!g || p.lvl || !close(g.x, g.z)) break; if (!this.genOk[m.id]) { this.sound('gen_fail', g.x, g.y + 0.4, g.z, 1, 0); this.noise(g.x, g.z, 0, NOISE.door, id); this.say(id, p.mods.fixes ? `Seized. Hold to repair it with ${MEND.metal} metal.` : 'Seized. Only a mechanic could get this running.'); this.tried.add(m.id); this.rev++; break; } if (p.fuel < 1) { this.say(id, 'It turns over, but it needs fuel'); this.sound('gen_fail', g.x, g.y + 0.4, g.z, 1, 0); break; } p.fuel--; this.genFuel[m.id] += SURVIVAL.fuelBurn; this.rev++; this.sound('gen_start', g.x, g.y + 0.4, g.z, 1, 0); break; }
      case 'mend': { const g = generators[m.id]; if (!g || p.lvl || !close(g.x, g.z) || !p.mods.fixes || this.genOk[m.id]) break; if (p.pouch.metal < MEND.metal) { this.say(id, `Needs ${MEND.metal} metal`); break; } p.pouch.metal -= MEND.metal; this.genOk[m.id] = true; this.rev++; this.sound('hammer_metal', g.x, g.y + 0.4, g.z, 1, 0); this.noise(g.x, g.z, 0, NOISE.hammer, id); this.say(id, 'It turns freely again. Now it needs fuel.'); break; }
      case 'buy': this.buy(p, m.k, m.n); break;
      case 'trade': { if (p.lvl || !nearShop(p.x, p.z) || !shopOpen(this)) break; const v = Math.floor(lootValue(p.items) * TRADE); if (!v) { this.say(id, 'You have nothing he wants'); break; } p.items = []; this.pot.add(v); this.emit({ e: 'sold', p: id, v, x: p.x, y: p.y + 1, z: p.z, l: 0 }); this.rev++; break; }
      case 'sell': { if (this.phase !== 'day' || p.lvl || !close(DROPBOX.x, DROPBOX.z)) break; const v = lootValue(p.items); if (!v) { this.say(id, 'Nothing to sell'); break; } p.items = []; this.pot.add(v); this.emit({ e: 'sold', p: id, v, x: DROPBOX.x, y: p.y + 1, z: DROPBOX.z, l: 0 }); break; }
      case 'leave': { if (!this.gateOpen() || p.lvl || !EXITS.some((g) => close(g.x, g.z, 5.5))) break; this.pot.add(lootValue(p.items)); p.items = []; p.payout = Math.round(this.pot.leave(id, this.group()) * EXITS.find((g) => close(g.x, g.z, 5.5))!.pays); p.state = 'left'; this.emit({ e: 'left', p: id, v: p.payout, d: p.name }); this.lastOnes(); this.checkOver(); break; }
      case 'revive': { const q = this.players.get(m.id); if (!q || q.state !== 'down' || q.lvl !== p.lvl || !close(q.x, q.z)) break; q.state = 'alive'; q.rise = 0; q.hp = PLAYER.reviveHealth; this.emit({ e: 'revived', p: q.id, d: q.name }); break; }
      case 'fire': { const st = stoves[m.id]; if (m.id < 100) { if (!st || p.lvl || !close(st.x, st.z)) break; this.feed(p, id, st.id, st, 'stove'); } else { const q = this.build.pieces.get(m.id - 100); if (!q || q.k !== 'campfire') break; const [x, z] = cellCenter(q.gx, q.gz); if (close(x, z)) this.feed(p, id, m.id, { x, y: q.y, z }, 'camp'); } break; }
      case 'med': if (p.gear.medkit > 0 && p.hp < PLAYER.health) { p.gear.medkit--; p.hp = Math.min(PLAYER.health, p.hp + PLAYER.medkit * p.mods.heal); this.sound('bandage', p.x, p.y + 1, p.z, 0.8, p.lvl); } break;
      case 'bandage': if (p.gear.bandage > 0 && p.hp < PLAYER.health) { p.gear.bandage--; p.hp = Math.min(PLAYER.health, p.hp + PLAYER.bandage * p.mods.heal); this.sound('bandage', p.x, p.y + 1, p.z, 0.8, p.lvl); } break;
      case 'lure': this.throwLure(p, m.yaw, m.pitch); break; case 'make': this.startMaking(p, m.k); break; case 'stop': p.make = null; break;
      case 'eat': {
        // The best thing in the bag goes first.
        const what = p.gear.meal > 0 ? 'meal' : p.cans > 0 ? 'can' : p.gear.potato > 0 ? 'potato' : ''; if (!what) { this.say(id, p.gear.meat > 0 ? 'Raw meat has to be cooked first' : 'You have nothing to eat'); break; } if (p.food > 0.98) { this.say(id, 'You are not hungry'); break; }
        if (what === 'meal') { p.gear.meal--; p.warm = Math.min(1, p.warm + FOOD.warmth); } else if (what === 'can') p.cans--; else p.gear.potato--; p.food = Math.min(1, p.food + (what === 'meal' ? FOOD.meal : what === 'can' ? SURVIVAL.food : FOOD.potato)); this.sound('eat', p.x, p.y + 1.4, p.z, 0.8, p.lvl); break;
      }
      case 'battery': if (p.gear.batteries > 0 && p.bat < 0.9) { p.gear.batteries--; p.bat = BATTERY_MAX; this.sound('click', p.x, p.y + 1.2, p.z, 0.8, p.lvl); } break;
      case 'flare': if (p.gear.flare > 0) { p.gear.flare--; this.fires.push({ id: 5000 + this.nextId++, x: p.x - Math.sin(p.yaw) * 1.6, y: p.y, z: p.z - Math.cos(p.yaw) * 1.6, lvl: p.lvl, t: SURVIVAL.flareBurn, kind: 'flare' }); this.sound('flare', p.x, p.y + 0.3, p.z, 1, p.lvl); if (this.rake.lvl === p.lvl && Math.hypot(this.rake.x - p.x, this.rake.z - p.z) < 9 && this.rake.active) this.rake.drive(this, 9); } break;
      case 'board': { const o = openings[m.id], d = this.doors[m.id]; if (!o || p.lvl || !close(o.x, o.z, 3.8) || d.barr > 0) break; const mat = TIERS[m.t]?.mat, cost = priceOf(p.mods, PIECES.barricade.cost); if (!mat || p.pouch[mat] < cost) { this.say(id, `Needs ${cost} ${TIERS[m.t].name.toLowerCase()}`); break; } p.pouch[mat] -= cost; if (o.kind !== 'window') d.open = d.hp <= 0; d.barr = maxHp('barricade', m.t); d.barrT = m.t; d.paid = cost; this.syncDoor(m.id); this.sound('hammer', o.x, o.y + 1, o.z, 1, 0); this.noise(o.x, o.z, 0, NOISE.hammer, id); break; }
      case 'build': {
        if (p.lvl || !PIECES[m.k] || !TIERS[m.t]) break; const [cx, cz] = cellCenter(m.gx, m.gz); if (!close(cx, cz, 6.5)) break; const mat = TRAP_MAT[m.k] ?? TIERS[m.t].mat, cost = priceOf(p.mods, PIECES[m.k].cost); if (p.pouch[mat] < cost) { this.say(id, `Needs ${cost} ${mat}`); break; } const c = this.build.check(m.k, m.gx, m.gz, m.gy, m.r); if (!c.ok) { this.say(id, c.why); break; }
        const boxes = pieceBoxes({ ...c.piece, id: 0, t: m.t, hp: 1 }); if (m.k !== 'foundation' && m.k !== 'roof' && [...this.players.values()].some((q) => q.state === 'alive' && !q.lvl && boxes.some((b) => q.x + 0.28 > b.x0 && q.x - 0.28 < b.x1 && q.z + 0.28 > b.z0 && q.z - 0.28 < b.z1 && b.y1 > q.y + 0.4 && b.y0 < q.y + 1.7))) { this.say(id, 'Someone is standing there'); break; }
        p.pouch[mat] -= cost; const q = this.build.add(c.piece, isTrap(m.k) ? 0 : m.t); q.paid = cost; this.fresh.set(q.id, this.time); this.syncPiece(q, q.id); if (m.k === 'foundation') for (const w of this.players.values()) if (!w.lvl && Math.abs(w.x - cx) < 1.3 && Math.abs(w.z - cz) < 1.3) w.y = Math.max(w.y, q.y); this.sound(mat === 'metal' ? 'hammer_metal' : 'hammer', cx, q.y + 1, cz, 1, 0); this.noise(cx, cz, 0, NOISE.hammer * (isTrap(m.k) ? 0.5 : 1), id); break;
      }
      case 'swap': {
        const q = this.build.pieces.get(m.id); if (!q || p.lvl || !PIECES[m.k] || !TIERS[m.t]) break; const [x, z] = cellCenter(q.gx, q.gz); if (!close(x, z, 6.5)) break; const why = this.build.swap(q.id, m.k, m.t); if (why) { this.say(id, why); break; }
        const mat = TIERS[m.t].mat, cost = priceOf(p.mods, PIECES[m.k].cost); if (p.pouch[mat] < cost) { this.say(id, `Needs ${cost} ${mat}`); break; } p.pouch[mat] -= cost; addMaterial(p.pouch, TIERS[q.t].mat, Math.floor(paidFor(q) * REFUND)); q.paid = cost; q.k = m.k; q.t = m.t; q.hp = maxHp(q.k, q.t); this.fresh.delete(q.id); this.syncPiece(q, q.id); this.sound(mat === 'metal' ? 'hammer_metal' : 'hammer', x, q.y + q.gy * 2.5 + 1, z, 1, 0); this.noise(x, z, 0, NOISE.hammer, id); break;
      }
      case 'pdoor': { const q = this.build.pieces.get(m.id); if (!q || q.k !== 'door' || p.lvl) break; const [x, z] = cellCenter(q.gx, q.gz); if (!close(x, z, 4)) break; q.open = !q.open; this.syncPiece(q, q.id); this.sound(q.open ? 'door_open' : 'door_close', x, q.y + 1, z, 1, 0); this.noise(x, z, 0, NOISE.door, id); break; }
      case 'repair': {
        if (m.id >= 10000) { const q = this.build.pieces.get(m.id - 10000); if (!q || p.lvl) break; const [x, z] = cellCenter(q.gx, q.gz), full = maxHp(q.k, q.t), mat = TRAP_MAT[q.k] ?? TIERS[q.t].mat; if (!close(x, z, 6.5) || q.hp >= full) break; if (p.pouch[mat] < REPAIR_COST) { this.say(id, `Needs ${REPAIR_COST} ${mat}`); break; } p.pouch[mat] -= REPAIR_COST; q.hp = Math.min(full, q.hp + full * REPAIR_FRACTION); this.rev++; this.sound(q.t === 2 ? 'hammer_metal' : 'hammer', x, q.y + 1, z, 1, 0); this.noise(x, z, 0, NOISE.hammer, id); }
        else { const o = openings[m.id - 1000], d = this.doors[m.id - 1000]; if (!o || p.lvl || !close(o.x, o.z, 3.8)) break; const mat = d.barr > 0 ? TIERS[d.barrT].mat : 'wood'; if (p.pouch[mat] < REPAIR_COST) { this.say(id, `Needs ${REPAIR_COST} ${mat}`); break; } if (d.barr > 0) d.barr = Math.min(maxHp('barricade', d.barrT), d.barr + maxHp('barricade', d.barrT) * REPAIR_FRACTION); else if (o.kind !== 'window') d.hp = Math.min(doorHp[o.kind], d.hp + doorHp[o.kind] * REPAIR_FRACTION); else break; p.pouch[mat] -= REPAIR_COST; this.syncDoor(m.id - 1000); this.sound('hammer', o.x, o.y + 1, o.z, 1, 0); this.noise(o.x, o.z, 0, NOISE.hammer, id); }
        break;
      }
      case 'unbuild': { if (m.id < 10000) { const o = openings[m.id - 1000], d = this.doors[m.id - 1000]; if (o && d.barr > 0 && close(o.x, o.z, 3.8)) { d.barr = 0; addMaterial(p.pouch, TIERS[d.barrT].mat, Math.floor((d.paid ?? PIECES.barricade.cost) * REFUND)); this.syncDoor(m.id - 1000); this.sound('pry', o.x, o.y + 1, o.z, 1, 0); this.noise(o.x, o.z, 0, NOISE.door, id); } break; } const q = this.build.pieces.get(m.id - 10000); if (!q || p.lvl) break; const [x, z] = cellCenter(q.gx, q.gz); if (!close(x, z, 6.5)) break; addMaterial(p.pouch, TRAP_MAT[q.k] ?? TIERS[q.t].mat, this.time - (this.fresh.get(q.id) ?? -99) < UNDO && q.hp >= maxHp(q.k, q.t) ? paidFor(q) : Math.floor(paidFor(q) * REFUND)); this.fresh.delete(q.id); this.fires = this.fires.filter((f) => f.id !== q.id + 100); this.breakPiece(q.id, false); this.sound('pry', x, q.y + 1, z, 1, 0); this.noise(x, z, 0, NOISE.door, id); break; }
      case 'disarm': { const q = this.build.pieces.get(m.id); if (!q || q.k !== 'beartrap' || !q.open) break; const [x, z] = cellCenter(q.gx, q.gz); if (close(x, z)) { q.open = false; this.rev++; this.sound('trap_set', x, q.y, z, 1, 0); } break; }
      case 'hold': { const h = m.h; if (h === p.held || (h && !p.gear[GUNS[h].gear])) break; p.held = h; p.loading = 0; p.wantLoad = false; if (h) { p.reloadT = GUNS[h].draw; p.wantLoad = p.mags[h] <= 0; this.sound('gun_ready', p.x, p.y + 1.2, p.z, 0.7, p.lvl); } break; }
      case 'reload': if (p.held && p.reloadT <= 0) this.reload(p); break;
      case 'shoot': this.shoot(p, m.yaw, m.pitch); break;
    }
  }
  private feed(p: Player, id: number, fid: number, at: { x: number; y: number; z: number }, kind: 'stove' | 'camp') {
    if (p.pouch.wood < 1 && p.pouch.scrap < 2) { this.say(id, 'Needs 1 wood or 2 scrap to burn'); return; } if (p.pouch.wood >= 1) p.pouch.wood--; else p.pouch.scrap -= 2;
    const key = kind === 'stove' ? fid : fid, f = this.fires.find((q) => q.id === key && q.kind === kind); if (f) f.t = Math.min(f.t + SURVIVAL.fireBurn, SURVIVAL.fireBurn * 2.5); else this.fires.push({ id: key, x: at.x, y: at.y, z: at.z, lvl: 0, t: SURVIVAL.fireBurn, kind }); this.rev++; this.sound('match', at.x, at.y + 0.4, at.z, 0.9, 0);
  }
  private takeFind(p: Player, f: Find[], i: number, quiet: boolean) {
    const it = f[i]; if (!it) return; let ok = true;
    if (it in LOOT) ok = addLoot(p.items, it as LootId, (backpackSlots(p.up.backpack) + p.mods.slots)); else if (it === 'food') { ok = p.cans < 4; if (ok) p.cans++; } else if (it === 'fuel') { ok = p.fuel < 2; if (ok) p.fuel++; } else { const g = it as GearId; ok = p.gear[g] < GEAR[g].max; if (ok) p.gear[g] += GEAR[g].gives > 1 ? Math.ceil(GEAR[g].gives / 2) : 1; }
    if (ok) f.splice(i, 1); else if (!quiet) this.say(p.id, 'No room');
  }
  // ---- guns ----------------------------------------------------------------------------------------------------
  /** Starts filling the gun in hand. The rounds only count once the hands are done. */
  private reload(p: Player) {
    if (!p.held || p.loading) return; const G = GUNS[p.held], have = Math.min(G.cap, p.gear[G.ammo]), n = have - p.mags[p.held]; if (n <= 0) return; p.loading = p.held; p.reloadT = reloadTime(p.held, n); p.make = null; this.emit({ e: 'reload', p: p.id, x: p.x, y: p.y + 1.2, z: p.z, v: 1, l: p.lvl, d: `${p.held},${n},${p.mags[p.held] <= 0 ? 1 : 0}` });
  }
  private shoot(p: Player, yaw: number, pitch: number) {
    if (!p.held || p.loading || p.reloadT > 0.07) return; const g = p.held, G = GUNS[g]; p.make = null; if (p.gear[G.ammo] <= 0 || p.mags[g] <= 0) { this.sound('gun_empty', p.x, p.y + 1.4, p.z, 0.8, p.lvl); p.reloadT = 0.25; p.wantLoad = true; return; }
    p.gear[G.ammo]--; p.mags[g]--; p.shots++; const last = p.mags[g] <= 0; p.reloadT = last ? 0.45 : G.gap; p.wantLoad = last; this.emit({ e: G.gear, p: p.id, x: p.x, y: p.y + 1.45, z: p.z, v: 1, l: p.lvl, d: `${yaw.toFixed(3)},${pitch.toFixed(3)}` });
    const k = this.rake, before = k.state; let hit = false; if (k.active && k.lvl === p.lvl) { const dx = k.x - p.x, dz = k.z - p.z, d = Math.hypot(dx, dz), ang = Math.atan2(-dx, -dz), off = Math.abs(((ang - yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI), spread = G.spread + G.wide / Math.max(1, d), dy = Math.abs(Math.atan2(k.y + 1.2 - (p.y + 1.5), d) - pitch); if (d < G.range && off < spread && dy < spread + 0.7 / Math.max(1, d) && this.world.sees(p.x, p.y + 1.5, p.z, k.x, k.y + 1.2, k.z, p.lvl)) hit = true; }
    // Whichever is nearer stops the shot.
    const a = this.wild.aim(this, p, yaw, pitch, g); if (a && (!hit || a.d < Math.hypot(k.x - p.x, k.z - p.z))) { hit = false; const body = this.wild.hit(this, a.b, g === 2 && a.d > SHOT_CLOSE ? 1 : HURTS[g], p); if (body) { this.dead.push({ ...body, at: this.time }); this.rev++; } }
    if (hit) { this.emit({ e: 'rake_hit', x: k.x, y: k.y + 1.3, z: k.z, l: k.lvl }); const day = this.phase === 'day'; k.drive(this, G.drive * p.mods.scare, g); if (day && k.driven > 0) p.shots++; this.wild.hear(this, p.x, p.z, p.lvl, G.noise, p.id); } else { this.noise(p.x, p.z, p.lvl, G.noise, p.id); k.shotAt(this, p, G.noise, before); }
  }
  // ---- work with tools -----------------------------------------------------------------------------------------
  /** Fresh patches of loose soil each morning. Nobody knows what turns it over. */
  private turnSoil() { const r = new Rng(hash('soil', this.seed, this.night)); this.soil = digs.map(() => 0); r.shuffle(digs.map((_, i) => i)).slice(0, TREE.spots).forEach((i) => { this.soil[i] = WORK.dig.hits; }); }
  private work(p: Player, k: WorkId, id: number) {
    const W = WORK[k], at = k === 'chop' ? trees[id] : k === 'mine' ? boulders[id] : k === 'till' ? plots[id] : digs[id]; if (!at || p.lvl || p.gear[W.gear] < 1 || Math.hypot(p.x - at.x, p.z - at.z) > 3.4 || this.time < p.nextWork) return;
    if (k === 'till' ? this.plots[id] !== 0 : k === 'chop' ? !trees[id].box || this.felled.some((f) => f.i === id) || this.falling.some((f) => f.i === id) : (k === 'mine' ? this.rocks : this.soil)[id] <= 0) return;
    p.nextWork = this.time + W.swing * 0.8 * workTime(p.mods, k); p.make = null; p.stam = Math.max(0, p.stam - W.tired); p.tool = W.n; p.toolT = W.swing + 0.5; this.sound(k, at.x, k === 'chop' ? p.y + 1 : at.y + 0.3, at.z, 1, 0); this.noise(at.x, at.z, 0, W.noise, p.id); this.rev++;
    if (k === 'chop') {
      const n = (this.bark.get(id) ?? Math.round(W.hits * clamp(trees[id].s, 0.8, 1.3))) - 1; this.bark.set(id, n); if (n > 0) return;
      const a = Math.atan2(at.x - p.x, at.z - p.z) + this.r.range(-0.25, 0.25); this.falling.push({ i: id, a, t: TREE.fall, p: p.id }); this.world.clear(trees[id].box!); this.emit({ e: 'tree_crack', x: at.x, y: at.y + 1, z: at.z, v: 1, l: 0 }); this.felled.push({ i: id, a: Math.round(a * 1000) / 1000, left: Math.round(TREE.wood * trees[id].s) }); return;
    }
    if (k === 'till') { const n = (this.turned.get(id) ?? 0) + 1; this.turned.set(id, n); if (n >= W.hits) { this.plots[id] = 1; this.turned.delete(id); } return; }
    if (k === 'mine') { const rich = boulders[id].rich, n = --this.rocks[id], got = addMaterial(p.pouch, 'metal', (n % 2 ? 1 : 2) + (rich ? 1 : 0)) + addMaterial(p.pouch, 'scrap', 1); if (!got) this.say(p.id, 'Your pouch is as heavy as you can carry'); if (n <= 0) { this.world.clear(boulders[id].box); this.sound('rock_break', at.x, at.y + 0.3, at.z, 1, 0); addMaterial(p.pouch, 'metal', rich ? 4 : 2); if (rich) this.give(p, 'silver', at, 'A piece of silver', 'There was silver in it, but your backpack is full'); } return; }
    if (--this.soil[id] > 0) return; const r = new Rng(hash('buried', this.seed, this.night, id)); addMaterial(p.pouch, 'scrap', r.int(3, 6)); if (!r.chance(0.6)) { this.say(p.id, 'Only scrap down here'); return; }
    const it = rollLoot(r, 0.55, this.night); this.give(p, it, at, `Buried here: ${LOOT[it].name.toLowerCase()}`, 'Something was buried here, but your backpack is full');
  }
  /** Into the backpack, or onto the ground if it is full. */
  private give(p: Player, it: LootId, at: { x: number; y: number; z: number }, yes: string, full: string) { if (addLoot(p.items, it, (backpackSlots(p.up.backpack) + p.mods.slots))) this.say(p.id, yes); else { this.drops.push({ id: this.nextId++, item: it, x: at.x, y: at.y, z: at.z, lvl: 0 }); this.say(p.id, full); } }
  // ---- food ----------------------------------------------------------------------------------------------------
  /** Takes the meat off a dead animal, and the hide off a deer. At night the smell carries. */
  private dress(p: Player, id: number) {
    const d = this.dead.find((q) => q.id === id); if (!d || !d.left || p.lvl || this.time < p.nextHand || Math.hypot(p.x - d.x, p.z - d.z) > 3.2) return; const n = Math.min(BEASTS[d.kind].meat, GEAR.meat.max - p.gear.meat); if (!n && d.kind) { this.say(p.id, 'You cannot carry more meat'); return; }
    p.nextHand = this.time + DRESS.time * 0.8; p.make = null; d.left = 0; p.gear.meat += n; this.rev++; this.sound('butcher', d.x, groundY(d.x, d.z) + 0.3, d.z, 1, 0); this.noise(d.x, d.z, 0, NOISE.search, p.id); if (this.phase === 'night') this.rake.hear(this, d.x, d.z, 0, DRESS.smell, p.id);
    const at = { x: d.x + 0.6, y: groundY(d.x + 0.6, d.z), z: d.z }, meat = n ? `${n} raw meat` : 'No room for the meat'; if (d.kind) this.say(p.id, meat); else this.give(p, 'hide', at, `${meat}, and the hide`, `${meat}. The hide does not fit in your backpack`);
  }
  /** One meal at a time, over any fire that is burning. Meat goes first. */
  private cook(p: Player, id: number) {
    const f = this.fires.find((q) => q.id === id && q.kind !== 'flare'); if (!f || f.lvl !== p.lvl || this.time < p.nextHand || Math.hypot(f.x - p.x, f.z - p.z) > PLAYER.reach + 0.9) return; const g = p.gear; if (g.meal >= GEAR.meal.max) { this.say(p.id, 'You cannot carry more meals'); return; } if (g.meat >= FOOD.meat) g.meat -= FOOD.meat; else if (g.potato >= FOOD.potatoes) g.potato -= FOOD.potatoes; else { this.say(p.id, `Needs raw meat or ${FOOD.potatoes} potatoes`); return; }
    p.nextHand = this.time + FOOD.cook * 0.8; p.make = null; g.meal++; this.sound('cook', f.x, f.y + 0.4, f.z, 1, f.lvl); this.noise(f.x, f.z, f.lvl, NOISE.search, p.id); this.say(p.id, 'A hot meal. It is in your backpack');
  }
  /** Blood on the ground: x, z and how much, oldest first. */
  blood: [number, number, number][] = [];
  bleed(x: number, z: number, n: number) { if (this.rake.lvl) return; const l = this.blood[this.blood.length - 1]; if (l && Math.hypot(l[0] - x, l[1] - z) < 0.85 + 0.5 * this.r.next()) return; this.blood.push([Math.round((x + this.r.range(-0.2, 0.2)) * 100) / 100, Math.round((z + this.r.range(-0.2, 0.2)) * 100) / 100, Math.round(n * this.r.range(0.6, 1.15) * 100) / 100]); if (this.blood.length > 150) this.blood.shift(); this.rev++; }
  /** The Rake has caught an animal. Returns the body. */
  slay(b: Wild['list'][number]): number { this.wild.list = this.wild.list.filter((q) => q !== b); this.sound(b.kind ? 'hare_run' : 'deer_alarm', b.x, b.y + 0.6, b.z, 1, 0); this.sound('butcher', b.x, b.y + 0.4, b.z, 1, 0); this.emit({ e: 'slain', x: b.x, y: b.y + 0.5, z: b.z, l: 0 }); this.dead.push({ id: b.id, kind: b.kind, x: b.x, z: b.z, yaw: b.yaw, left: 1, torn: 1, at: this.time }); this.bleed(b.x, b.z, 1.5); this.rev++; for (const q of this.wild.list) if (Math.hypot(q.x - b.x, q.z - b.z) < 45) this.wild.bolt(this, q, b.x, b.z, this.r.range(9, 15), false); return b.id; }
  private grow(dt: number) { const v = dt / FARM.grow * (1 + this.rain * FARM.rain); for (let i = 0; i < this.plots.length; i++) { const a = this.plots[i]; if (a < 2 || a >= 3) continue; const b = this.plots[i] = Math.min(3, a + v); if (Math.floor(b * 10) !== Math.floor(a * 10)) this.rev++; } }
  /** Now and then the smell of a body left in the dark reaches it. */
  private tickBlood(dt: number) { if (this.phase !== 'night' || (this.smellT -= dt) > 0) return; this.smellT = this.r.range(20, 34); for (const d of this.dead) if (d.left) this.rake.hear(this, d.x, d.z, 0, DRESS.rot, -1); }
  /** Trees on their way down. Everything hears them land, and it does not like being under one. */
  private tickTrees(dt: number) {
    for (const f of this.falling) { f.t -= dt; if (f.t > 0) continue; const t = trees[f.i], dx = Math.sin(f.a), dz = Math.cos(f.a), k = this.rake; this.sound('tree_fall', t.x + dx * 4, t.y + 0.5, t.z + dz * 4, 1, 0); this.noise(t.x + dx * 4, t.z + dz * 4, 0, TREE.crash, f.p); if (k.active && !k.lvl) { const ax = k.x - t.x, az = k.z - t.z, along = ax * dx + az * dz, off = Math.abs(ax * dz - az * dx); if (along > 0.5 && along < 9.5 * t.s && off < 1.3) { this.emit({ e: 'rake_hit', x: k.x, y: k.y + 1.3, z: k.z, l: 0 }); k.drive(this, 45); } } } if (this.falling.length) this.falling = this.falling.filter((f) => f.t > 0);
  }
  // ---- making things -------------------------------------------------------------------------------------------
  /** Why a thing cannot be made right now, or an empty string. */
  cannotMake(p: Player, k: RecipeId): string { return recipeProblem(p.pouch, p.items, p.gear, k, canBench(p.mods, atBench(this.build, p.x, p.z, p.lvl))); }
  private startMaking(p: Player, k: RecipeId) { const R = RECIPES[k]; if (!R || p.make || p.loading) return; const why = this.cannotMake(p, k); if (why) { this.say(p.id, why); return; } p.make = { k, t: 0, x: p.x, z: p.z, beat: 0.25 }; }
  private tickMaking(p: Player, dt: number) {
    const m = p.make!, R = RECIPES[m.k]; if (p.state !== 'alive' || p.hide >= 0 || Math.hypot(p.x - m.x, p.z - m.z) > 0.6) { p.make = null; if (p.state === 'alive') this.say(p.id, 'You stopped working on it'); return; }
    m.t += dt / (1 - UPGRADES.builder.per * p.up.builder) / makeTime(p.mods, R.bench, atBench(this.build, p.x, p.z, p.lvl)); m.beat -= dt; if (m.beat <= 0 && m.t < R.time - 0.4) { m.beat = R.bench ? 0.85 + this.r.range(0, 0.5) : 1.2 + this.r.range(0, 0.5); this.sound(R.bench ? 'work' : 'fiddle', p.x, p.y + 1, p.z, R.bench ? 0.75 : 0.6, p.lvl); this.noise(p.x, p.z, p.lvl, R.bench ? NOISE.bench : NOISE.craft, p.id); }
    if (m.t < R.time) return; p.make = null; const why = this.cannotMake(p, m.k); if (why) { this.say(p.id, why); return; }
    for (const [k, n] of Object.entries(R.mats) as [MatId, number][]) p.pouch[k] -= n; for (const [k, n] of Object.entries(R.loot) as [LootId, number][]) for (let i = 0; i < n; i++) p.items.splice(p.items.indexOf(k), 1); p.gear[R.gives] = Math.min(GEAR[R.gives].max, p.gear[R.gives] + R.n); this.emit({ e: 'made', to: p.id, d: m.k, v: R.n }); this.sound(R.gives === 'rifle' ? 'bolt_close' : 'take', p.x, p.y + 1, p.z, 0.8, p.lvl);
  }
  /** A tin with bolts in it. It lands, rattles on for a while, and anything listening goes to see. */
  private throwLure(p: Player, yaw: number, pitch: number) {
    if (p.gear.lure <= 0) return; p.gear.lure--; p.make = null; const up = clamp(pitch, -0.6, 0.7), dir = new Vector3(-Math.sin(yaw), 0, -Math.cos(yaw)), reach = clamp(13 + up * 16, 3, 22), eye = new Vector3(p.x, p.y + 1.5, p.z), d = Math.max(0.4, Math.min(reach, this.world.ray(eye, dir.clone(), reach + 0.4, p.lvl) - 0.4)), x = p.x + dir.x * d, z = p.z + dir.z * d, y = this.world.floorAt(x, z, p.y + 1.4, p.lvl);
    this.lures.push({ t: 0.35 + d * 0.045, n: 5, x, y, z, lvl: p.lvl }); this.emit({ e: 'throw', p: p.id, x: p.x, y: p.y + 1.45, z: p.z, l: p.lvl, d: `${x.toFixed(2)},${y.toFixed(2)},${z.toFixed(2)}` });
  }
  // ---- the bunker ----------------------------------------------------------------------------------------------
  /** What was bought there today, for everyone together, and how long the slit stays shut after the creature was close. */
  bought: Partial<Record<GearId, number>> = {}; shut = 0; /** Generators someone found out will not run. */ tried = new Set<number>(); private wares: [string, Stock[]] = ['', []];
  /** Today's shelf, with what is left of it and what it costs at this hour. */
  shelf(): Stock[] { const key = `${this.night},${this.phase}`; if (this.wares[0] !== key) this.wares = [key, stockOn(this.seed, this.night, this.phase === 'night')]; return this.wares[1].map((w) => ({ ...w, left: Math.max(0, w.left - (this.bought[w.k] ?? 0)) })); }
  private buy(p: Player, k: GearId, n: number) {
    if (p.lvl || !nearShop(p.x, p.z)) return; if (!shopOpen(this)) { this.say(p.id, 'The slit is shut'); return; } const w = this.shelf().find((q) => q.k === k), G = GEAR[k]; if (!w || w.left < n) { this.say(p.id, 'He has no more of that today'); return; }
    if (p.gear[k] + G.gives * (n - 1) >= G.max) { this.say(p.id, 'You cannot carry more of that'); return; } if (!this.pot.spend(p.id, this.group(), w.price * n)) { this.say(p.id, 'Your share of the pot does not cover that'); return; }
    p.gear[k] = Math.min(G.max, p.gear[k] + G.gives * n); this.bought[k] = (this.bought[k] ?? 0) + n; const g = ([1, 2, 3] as GunId[]).find((q) => GUNS[q].gear === k); if (g) p.mags[g] = Math.min(GUNS[g].cap, p.gear[GUNS[g].ammo]); this.rev++; this.emit({ e: 'bought', p: p.id, x: p.x, y: p.y + 1.1, z: p.z, l: 0, d: k, v: n });
  }
  gateOpen() { return this.phase === 'day' && this.night > 1; }

  // ---- time ----------------------------------------------------------------------------------------------------
  update(dt: number) {
    this.world.gate(this.gateOpen());
    if (this.over) return; this.time += dt; this.phaseT += dt; const w = weatherAt(this.seed, this.night, this.phase, this.phaseT); this.fog = w.fog; this.rain = w.rain;
    if (this.phase === 'day' && this.phaseT >= TIME.day) this.dusk(); else if (this.phase === 'night' && this.phaseT >= TIME.night) this.dawn();
    if (this.falling.length) this.tickTrees(dt); for (const p of this.players.values()) { if (p.tool && (p.toolT -= dt) <= 0) p.tool = 0; this.tickPlayer(p, dt); }
    for (const f of this.fires) f.t -= dt * (f.kind === 'camp' && this.rain > 0.2 ? 1.8 : 1); if (this.fires.some((f) => f.t <= 0)) { this.fires = this.fires.filter((f) => f.t > 0); this.rev++; }
    this.genNoise -= dt; for (const g of generators) if (this.genFuel[g.id] > 0) { this.genFuel[g.id] -= dt; if (this.genFuel[g.id] <= 0) { this.genFuel[g.id] = 0; this.rev++; this.sound('gen_stop', g.x, g.y + 0.4, g.z, 1, 0); } else if (this.genNoise < 0) this.noise(g.x, g.z, 0, NOISE.generator, -1); } if (this.genNoise < 0) this.genNoise = 6;
    for (const s of [...timers.get(this) ?? []]) { s.t -= dt; if (s.t <= 0) { s.p.open = false; timers.get(this)!.delete(s); } }
    for (const l of this.lures) { l.t -= dt; if (l.t <= 0 && l.n > 0) { l.n--; l.t = this.r.range(1.1, 2.4); this.sound('cans', l.x, l.y + 0.1, l.z, l.n === 4 ? 1 : 0.7, l.lvl); this.noise(l.x, l.z, l.lvl, NOISE.lure, -1); this.rake.lured(this); } } this.lures = this.lures.filter((l) => l.n > 0);
    this.quiet = Math.max(0, this.quiet - dt); while (this.phase === 'night' && this.strange.length && this.phaseT > this.strange[0].t) this.happen(this.strange.shift()!);
    this.grow(dt); if (this.dead.length) this.tickBlood(dt); this.rake.update(this, dt); this.wild.update(this, dt); if (this.rake.active && this.rake.state !== 'trapped') this.checkTraps(this.rake, this.rake.lvl, -1);
    { const was = this.shut > 0; this.shut = scared(this) ? 14 : Math.max(0, this.shut - dt); if (was !== this.shut > 0) this.rev++; }
    this.slowT -= dt; if (this.slowT <= 0) { this.slowT = 1; if (this.rake.clawing >= 0) this.rev++; }
  }
  private happen(e: StrangeEvent) {
    this.emit({ e: 'strange', d: e.kind, x: e.x, z: e.z, y: groundY(e.x, e.z) }); if (e.kind === 'silence') this.quiet = 40;
    if (e.kind === 'carcass') { const ps = this.living(); for (let i = 0; i < 14; i++) { const p = ps[0]; if (!p) break; const a = this.r.range(0, 6.28), x = p.x + Math.cos(a) * 20, z = p.z + Math.sin(a) * 20, f = this.world.nearestFree(x, z, 0); if (f && !buildingAt(f[0], f[1], 1) && !ps.some((q) => this.world.sees(q.x, q.y + 1.6, q.z, f[0], groundY(f[0], f[1]) + 0.5, f[1], 0))) { this.carcass = { x: f[0], z: f[1] }; this.rev++; break; } } }
    if (e.kind === 'radios') { const p = this.living()[0]; if (p) this.noise(p.x, p.z, p.lvl, NOISE.radio, p.id); }
  }
  private dusk() { this.phase = 'night'; this.phaseT = 0; this.strange = strangeEvents(this.seed, this.night); this.carcass = null; this.wild.evening(); this.rake.wake(this); this.emit({ e: 'dusk', v: this.night }); this.rev++; }
  private dawn() {
    this.nightsSurvived++; const pay = nightPay(this.night); this.pot.add(pay); this.pot.sunrise(); this.phase = 'day'; this.phaseT = 0; this.night++; this.bought = {}; this.filled.clear(); this.turnSoil(); this.bushes.fill(1); this.dead = this.dead.filter((d) => d.left && this.time - d.at < (d.torn ? 700 : 150)); this.blood = this.blood.slice(-90); this.wild.morning(this); this.lay(); this.rake.sleep(); this.rake.hunts = 0; const r = new Rng(hash('restock', this.seed, this.night)); piles.forEach((q, i) => { this.pilesLeft[i] = Math.min(Math.round(q.amount * 1.25), this.pilesLeft[i] + Math.round(q.amount * r.range(0.15, 0.4))); }); this.emit({ e: 'dawn', v: pay, d: this.night - 1 }); this.rev++;
  }
  private tickPlayer(p: Player, dt: number) {
    p.budget = Math.min(0.4, p.budget + dt * 1.06); p.reloadT = Math.max(0, p.reloadT - dt); if (p.reloadT <= 0) { if (p.loading) { const G = GUNS[p.loading as GunId]; p.mags[p.loading as GunId] = Math.min(G.cap, p.gear[G.ammo]); p.loading = 0; } else if (p.wantLoad) { p.wantLoad = false; this.reload(p); } } if (p.make) this.tickMaking(p, dt);
    if (p.gone) { p.goneT += dt; if (p.goneT > GONE && p.state === 'alive') { p.state = 'dead'; this.checkOver(); } if (p.state === 'alive') return; }
    if (p.state === 'down') { if (p.rise > 0 && (p.rise -= dt) <= 0) { this.getUp(p); return; } p.downT -= dt; if (p.downT <= 0) { this.die(p); this.lastOnes(); } return; } if (p.state !== 'alive') return;
    const hardy = 1 - UPGRADES.hardy.per * p.up.hardy, inside = p.lvl === 1 || !!buildingAt(p.x, p.z) || !!this.build.at('roof', Math.floor(p.x / 2), Math.floor(p.z / 2), 0); p.sheltered = inside;
    let fire = 0; for (const f of this.fires) if (f.lvl === p.lvl) fire = Math.max(fire, 1 - Math.hypot(f.x - p.x, f.z - p.z) / 5.5);
    let cold = (this.phase === 'night' ? SURVIVAL.coldNight : 0) * (inside ? 0.4 : 1) + (inside ? 0 : this.rain * SURVIVAL.coldRain * 1.6); if (this.phase === 'day' && this.rain < 0.15) cold -= SURVIVAL.warmShelter; p.warm = clamp(p.warm - cold * hardy * dt + fire * SURVIVAL.warmFire * dt, 0, 1); if (p.warm > 0) p.freeze = 0; else if ((p.freeze += dt) > SURVIVAL.freeze) { p.freeze = 0; this.say(p.id, 'You are freezing. Get to a fire.'); this.hurt(p, HALF_BAR, false); if (p.state !== 'alive') return; }
    if (p.food > 0) p.starve = 0; else if ((p.starve += dt) > SURVIVAL.starve) { p.starve = 0; if (halves(p.hp) > 1) { this.say(p.id, 'You are starving. Eat something.'); this.hurt(p, HALF_BAR, false); } }
    // A long way down costs half a bandage. Hatches and ladders do not count.
    if (p.peak < -90 || p.hide >= 0 || Math.abs(p.peak - p.y) > 30) p.peak = p.y; else if (p.ground) { const drop = p.peak - p.y; p.peak = p.y; if (drop > SURVIVAL.drop) { this.hurt(p, HALF_BAR, false); if (p.state !== 'alive') return; } } else p.peak = Math.max(p.peak, p.y);
    p.food = Math.max(0, p.food - SURVIVAL.hunger * hardy * dt * (p.speed > 3.5 ? 1.8 : 1));
    if (p.light) { p.bat -= (p.gear.flashlight ? SURVIVAL.batteryGood : SURVIVAL.batteryWeak) * (1 - UPGRADES.battery.per * p.up.battery) * dt; if (p.bat <= 0) { p.bat = 0; p.light = false; this.sound('click', p.x, p.y + 1.2, p.z, 0.5, p.lvl); } } else p.bat = Math.min(p.gear.flashlight ? 0.12 : 0.3, p.bat) === p.bat && p.bat < (p.gear.flashlight ? 0.12 : 0.3) ? p.bat + dt / 240 : p.bat;
  }
  carried(p: Player) { return slotsUsed(p.items); }
}
/** What a piece cost whoever put it up. Pieces from before this was written down count as full price. */
export const paidFor = (q: Piece) => q.paid ?? PIECES[q.k].cost;
/** Shared by the host, which decides, and the backpack page, which explains. */
/** Beside a workbench: one that was always there, or one somebody built. */
export function atBench(build: Build, x: number, z: number, lvl: number): boolean { if (benches.some((b) => b.lvl === lvl && Math.hypot(b.x - x, b.z - z) < 3)) return true; if (lvl) return false; const gx = Math.floor(x / 2), gz = Math.floor(z / 2); for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) { if (!build.at('workbench', gx + i, gz + j, 0)) continue; const [cx, cz] = cellCenter(gx + i, gz + j); if (Math.hypot(cx - x, cz - z) < 3) return true; } return false; }
export function recipeProblem(pouch: Pouch, items: readonly string[], gear: Gear, k: RecipeId, bench: boolean): string {
  const R = RECIPES[k]; if (gear[R.gives] >= GEAR[R.gives].max) return GEAR[R.gives].max === 1 ? 'You already have one' : 'You cannot carry more'; if (R.bench && !bench) return 'Needs the workbench';
  for (const [m, n] of Object.entries(R.mats) as [MatId, number][]) if (pouch[m] < n) return `Needs ${n} ${m}`; for (const [l, n] of Object.entries(R.loot) as [LootId, number][]) if (items.filter((i) => i === l).length < n) return `Needs ${n > 1 ? n + ' ' : ''}${LOOT[l].name.toLowerCase()}`; return '';
}
const timers = new WeakMap<Sim, Set<{ p: Piece; t: number }>>();
function setT(s: Sim, p: Piece, t: number) { if (!timers.has(s)) timers.set(s, new Set()); timers.get(s)!.add({ p, t }); s.rev++; }
