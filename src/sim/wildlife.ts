/** Deer, hares, elk, foxes and coyotes. They feed, listen and run, and they know about the Rake long before anyone else does. When all of them go quiet and run, something is close.
 *  Most of them only want to get away. A bull elk stands its ground, and coyotes come to look at what is weak or left lying about. */
import { BEASTS, BOOST, BULL, HERDS, PACK, TIME, type GunId, GUNS, type Kind, PLAYER, UPGRADES, antlered } from '../data/balance';
import { Rng, angDiff, clamp, hash } from '../core/rng';
import { CLEARINGS, EDGE, FENCE, PEAKS, type Level, STEEP, buildingAt, groundY, lakeEdge, reach, shoreAt, shoreEdge, slope, waterDepth } from './layout';
import { type Body, type World, cellOf } from './world';
import type { Player, Sim } from './run';

/** A dead animal on the ground. `left` is 1 until someone has taken what it gives, or something has eaten it. */
export interface Dead { id: number; kind: Kind; x: number; z: number; yaw: number; left: 0 | 1; /** Killed by something with claws. */ torn?: 1 }
interface Spot { x: number; z: number; r: number }
/** What a hunter or a bull is busy with. Everything else just lives. */
type Job = '' | 'prowl' | 'steal' | 'haul' | 'eat' | 'snap' | 'hunt' | 'warn' | 'charge';
/** s: 0 grazing, 1 walking, 2 head up and frozen, 3 running away, 4 head low: a bull about to charge, or teeth in a body. */
export interface Beast extends Body { id: number; kind: Kind; yaw: number; s: 0 | 1 | 2 | 3 | 4; t: number; hp: number; home: Spot; /** Where it is going, or what it runs from or stares at. */ tx: number; tz: number; fear: number; head: number; think: number; lag: number; hoof: number; leaving: boolean; far: number; job: Job; /** Seconds left of the job, who or what it is about, and seconds until it wants another. */ jt: number; mark: number; rest: number }
const OUT: Spot[] = CLEARINGS.filter((c) => reach(c.x, c.z) > FENCE), IN: Spot[] = [...CLEARINGS.filter((c) => reach(c.x, c.z) < FENCE), { x: 64, z: 104, r: 16 }, { x: -62, z: 100, r: 16 }, { x: 100, z: 26, r: 14 }], HOMES = [...OUT, ...IN];
/** Elk keep to the north and the hills. */
const HILLS: Spot[] = [{ x: -60, z: -192, r: 24 }, { x: 62, z: -160, r: 16 }, { x: -110, z: -166, r: 16 }, { x: 146, z: -152, r: 18 }, { x: -150, z: 150, r: 16 }, { x: -150, z: -120, r: 16 }];
/** Where the snow lies all year, far up north: the only place for a white fox. */
export const SNOWS: Spot[] = [{ x: -60, z: -192, r: 24 }, { x: 62, z: -160, r: 16 }, { x: -110, z: -166, r: 16 }, { x: 146, z: -152, r: 18 }];
const homes = (k: Kind) => k === 3 ? HILLS : k === 5 ? SNOWS : HOMES, fox = (k: Kind) => k > 3, dog = (k: Kind) => k === 2 || k > 3, bull = (b: Beast) => b.kind === 3 && antlered(b.id);
/** Ways to turn when something is in front, the smallest first. */
const TURNS = [0, 0.35, -0.35, 0.75, -0.75, 1.15, -1.15, 1.6, -1.6, 2.2, -2.2, 3.1];
const flat = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z), toward = (b: { x: number; z: number }, x: number, z: number) => Math.atan2(-(x - b.x), -(z - b.z));
/** Ground an animal will set foot on: no walls, trees, steep slopes, deep water or rooms. The grid does not know the banks right at the fence, so those are measured. */
export const roams = (w: World, x: number, z: number) => { const c = cellOf(x, z); if (!w.walkable(c, 0) || w.portals[0].has(c) || buildingAt(x, z, 0.8) || waterDepth(x, z) >= (shoreEdge(x, z) > 1 ? 0.6 : 0.25)) return false; /* They wade through creeks. */ const far = reach(x, z), edge = Math.abs(far - FENCE); if (far > EDGE - 3) return false; if (edge > 6 && !PEAKS.some((p) => Math.abs(p.x - x) < 70 && Math.abs(p.z - z) < 70)) return true; const g = slope(x, z); return Math.hypot(g[0], g[1]) < (edge > 6 ? 1.2 : STEEP); };

export class Wild {
  list: Beast[] = []; private r: Rng; private nextId = 1; /** Seconds until the next look at who should be out, until coyotes may come back, and until something calls. */ private rosterT = 4; private packT = 0; private callT = 20;
  constructor(private seed: number) { this.r = new Rng(hash('wild', seed)); }

  keep() { return { list: this.list, next: this.nextId, r: this.r.at, rosterT: this.rosterT, packT: this.packT, callT: this.callT }; }
  /** Runs put away before there were coyotes and elk know nothing of jobs. */
  wakeFrom(k: { list: Beast[]; next: number; r: number; rosterT?: number; packT?: number; callT?: number }) { this.list = k.list.map((b) => ({ ...b, job: b.job ?? '', jt: b.jt ?? 0, mark: b.mark ?? -1, rest: b.rest ?? 0 })); this.nextId = k.next; this.r.at = k.r; this.rosterT = k.rosterT ?? 4; this.packT = k.packT ?? 0; this.callT = k.callT ?? 20; }

  // ---- coming and going
  /** Brings the numbers up to a full day's worth. Nothing appears close to a player. */
  morning(sim: Sim) {
    const r = new Rng(hash('beasts', this.seed, sim.night)), out = r.shuffle([...OUT]), inn = r.shuffle([...IN]); for (const b of this.list) b.leaving = false;
    for (const kind of [3, 0, 1, 4, 5] as const) { let n = BEASTS[kind].day - this.count(kind), g: number = kind > 3 ? 1 : kind; const together = [2, 1, 1, 3, 1, 1][kind], hill = kind === 3 ? this.hill(sim, r) : kind === 5 ? r.pick(SNOWS) : null; while (n > 0) { const h = hill ?? (g % 2 ? inn[(g >> 1) % inn.length] : out[(g >> 1) % out.length]); for (let i = together; i > 0 && n > 0; i--, n--) this.add(sim, kind, h, r); g++; } }
  }
  private count(kind: Kind) { return this.list.filter((b) => b.kind === kind).length; }
  /** Which hillside the elk are on: one of the two nearest to somebody, so that they are met now and then. */
  private hill(sim: Sim, r: Rng) { const ps = sim.living(), near = (h: Spot) => ps.length ? Math.min(...ps.map((p) => flat(p, h))) : 0; return r.pick(r.shuffle([...HILLS]).sort((a, b) => near(a) - near(b)).filter((h) => !ps.length || near(h) > HERDS.near).slice(0, ps.length ? 2 : 6)); }
  /** Most of them bed down somewhere at dusk, those far from everybody first. The ones near a player walk off before they go. */
  evening() { for (const kind of [0, 1, 3, 4, 5] as const) this.r.shuffle(this.list.filter((b) => b.kind === kind)).sort((a, b) => a.far - b.far).slice(BEASTS[kind].night).forEach((b) => { b.leaving = true; }); }
  /** Ground for a new animal: far enough from everybody, and out of sight. */
  private free(sim: Sim, kind: Kind, home: Spot, r: Rng): { x: number; z: number; home: Spot } | null {
    const ps = sim.living().filter((p) => !p.lvl); for (let i = 0; i < 60; i++) { const h = i < 30 ? home : r.pick(homes(kind)), a = r.range(0, 6.283), d = r.range(0, h.r * 0.85), x = h.x + Math.cos(a) * d, z = h.z + Math.sin(a) * d; if (!roams(sim.world, x, z) || this.shown(sim, ps, x, z)) continue; return { x, z, home: h }; } return null;
  }
  private shown(sim: Sim, ps: Player[], x: number, z: number) { return ps.some((p) => { const d = Math.hypot(p.x - x, p.z - z); return d < HERDS.near || (d < 135 && sim.world.sees(p.x, p.y + PLAYER.eye, p.z, x, groundY(x, z) + 1, z, 0)); }); }
  private add(sim: Sim, kind: Kind, home: Spot, r: Rng) {
    if (this.list.length >= HERDS.most) return; const f = this.free(sim, kind, home, r); if (!f) return; const yaw = r.range(-3.1, 3.1); if (kind === 3) { const lord = !this.list.some(bull); while (antlered(this.nextId) !== lord) this.nextId++; }
    this.list.push({ id: this.nextId++, kind, x: f.x, z: f.z, y: groundY(f.x, f.z), vy: 0, lvl: 0 as Level, ground: true, yaw, s: 0, t: r.range(1, 9), hp: BEASTS[kind].hp, home: f.home, tx: f.x, tz: f.z, fear: 0, head: yaw, think: r.range(0, 0.2), lag: 0, hoof: 0, leaving: false, far: 0, job: '', jt: 0, mark: -1, rest: r.range(4, 20) });
  }
  /** Coyotes come with the dusk and leave with the light, and animals nobody is anywhere near turn up closer to people. */
  private roster(sim: Sim) {
    const ps = sim.living().filter((p) => !p.lvl), t = sim.phaseT, out = sim.phase === 'night' || t > TIME.day - PACK.edge, pack = this.list.filter((b) => b.kind === 2); if (!ps.length) return; const p = this.r.pick(ps);
    const near = (kind: Kind, r = 16): Spot | null => { for (let i = 0; i < 24; i++) { const a = this.r.range(0, 6.283), d = this.r.range(HERDS.near + 6, 105), x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d; if (roams(sim.world, x, z) && !this.shown(sim, ps, x, z)) return { x, z, r }; } return null; };
    if (out && !pack.length && this.packT <= 0) { const h = near(2, 9); if (h) { const n = this.r.int(2, BEASTS[2].night); for (let i = 0; i < n; i++) this.add(sim, 2, h, this.r); this.packT = 150; } } else if (!out && t > PACK.edge) for (const b of pack) b.leaving = true;
    const lost = this.list.find((b) => b.far > 210 && !b.leaving && b.kind !== 3 && b.kind !== 5 && !b.job); if (lost && this.r.chance(0.5)) { const h = near(lost.kind); if (h) { lost.x = lost.tx = h.x; lost.z = lost.tz = h.z; lost.y = groundY(h.x, h.z); lost.vy = 0; lost.home = homes(lost.kind).reduce((a, b) => flat(a, h) < flat(b, h) ? a : b); lost.s = 0; lost.t = 3; } }
  }
  /** Elk call around dusk, coyotes in the night. Neither makes a sound while the creature is anywhere near. */
  private call(sim: Sim) {
    const dusk = sim.phase === 'day' ? sim.phaseT > TIME.day - 110 : sim.phaseT < 60, k = sim.rake, who = this.list.filter((b) => b.far < 190 && b.s < 3 && (dusk && bull(b) || sim.phase === 'night' && b.kind === 2 && b.job !== 'snap')); this.callT = this.r.range(26, 55); if (!who.length) return; const b = this.r.pick(who); if (k.active && !k.lvl && flat(k, b) < 95) return;
    sim.sound(b.kind === 3 ? 'elk_call' : 'coyote_call', b.x, b.y + 1, b.z, 1, 0); if (!b.job) { b.s = 2; b.t = 5; b.tx = b.x - Math.sin(b.yaw) * 9; b.tz = b.z - Math.cos(b.yaw) * 9; }
  }

  // ---- fright
  /** How far away this player is noticed. Standing still or creeping, not far. Running, very far. */
  private notice(sim: Sim, p: Player) { const quiet = (1 - UPGRADES.quiet.per * p.up.quiet), v = p.speed; return (p.stance ? 5 + v * 3 : 8 + v * 4 + (v > 3.5 ? 11 : 0)) * quiet * (p.boost.scent ? BOOST.scent : 1) * (1 - sim.hush(p.x, p.z) * 0.25) * (sim.phase === 'night' ? p.light ? 1.25 : 0.85 : 1) * (buildingAt(p.x, p.z) ? 0.5 : 1); }
  bolt(sim: Sim, b: Beast, x: number, z: number, t: number, lead = true) {
    const was = b.s; if (b.job) { b.job = ''; b.mark = -1; } if (dog(b.kind)) b.rest = Math.max(b.rest, this.r.range(9, 20)); b.tx = x; b.tz = z; b.t = was === 3 ? Math.max(b.t, t) : t; b.fear = 1; b.s = 3; if (was === 3) return; b.think = 0; b.hoof = 0; b.head = toward(b, x, z) + Math.PI + this.r.range(-0.4, 0.4);
    if (!lead) return; if (!b.kind || b.kind === 3) sim.sound(BEASTS[b.kind].cry, b.x, b.y + 1.1, b.z, 1, 0); for (const q of this.list) if (q !== b && q.kind === b.kind && q.s !== 3 && q.job !== 'warn' && q.job !== 'charge' && flat(q, b) < 18) this.bolt(sim, q, x, z, t * this.r.range(0.8, 1.2), false);
  }
  /** A gunshot or a falling tree empties the woods. Smaller noises make heads come up. */
  hear(sim: Sim, x: number, z: number, lvl: Level, r: number, pid: number) {
    if (lvl) return; const big = r >= 60; if (!big && pid < 0) return;
    for (const b of this.list) { const d = Math.hypot(b.x - x, b.z - z); if (big) { if (d < r * 1.2) this.bolt(sim, b, x, z, this.r.range(9, 15), d < 60); continue; } if (d > r || b.s === 3 || b.job === 'warn' || b.job === 'charge') continue; if (dog(b.kind)) { if (r >= 16) this.bolt(sim, b, x, z, this.r.range(3, 6)); continue; } b.fear += d < r * 0.5 ? 0.45 : 0.2; if (b.fear >= 1) this.bolt(sim, b, x, z, this.r.range(5, 8)); else this.look(b, x, z); }
  }
  private look(b: Beast, x: number, z: number) { b.s = 2; b.t = this.r.range(2.5, 5); b.tx = x; b.tz = z; }
  private sense(sim: Sim, b: Beast, ps: Player[], dt: number) {
    const B = BEASTS[b.kind], k = sim.rake; b.far = 1e3; for (const p of ps) b.far = Math.min(b.far, flat(b, p));
    if (k.active && !k.lvl) { const d = flat(b, k) * (k.prey >= 0 ? 7 : k.crouch ? 2.6 : 1); if (d < B.rake || (d < B.rake * 1.35 && b.job)) { this.bolt(sim, b, k.x, k.z, this.r.range(6, 10)); b.tx = k.x; b.tz = k.z; return; } if (d < B.rake * 1.35 && b.s !== 3) { this.look(b, k.x, k.z); return; } }
    // Deer and hares know who hunts them, and mind it more when it comes at them.
    if (b.kind < 2 && b.s !== 3) for (const q of this.list) if (dog(q.kind) && (b.kind === 1 || q.kind === 2)) { const d = flat(b, q), at = q.job === 'hunt' ? 5.5 : b.kind ? 9 : 15; if (d < at) { this.bolt(sim, b, q.x, q.z, this.r.range(3, 6)); return; } if (d < at * 1.5 && !b.s) this.look(b, q.x, q.z); }
    if (dog(b.kind)) { this.wary(sim, b, ps); return; } if (bull(b) && this.lord(sim, b, ps)) return;
    let calm = true; for (const p of ps) { if (p.hide >= 0 || b.far > 60) continue; const d = flat(b, p), reach = this.notice(sim, p) * B.ears; if (d > reach) continue; calm = false; if (b.s === 3) { b.tx = p.x; b.tz = p.z; b.t = Math.max(b.t, 1.5); continue; } if (d < reach * 0.45) { this.bolt(sim, b, p.x, p.z, this.r.range(5, 8)); return; } if (p.speed > 0.3) b.fear += (0.2 + 0.8 * (1 - d / reach)) * (p.stance ? 0.6 : 1.5) * dt; else b.fear = Math.max(0, b.fear - 0.05 * dt); if (b.fear >= 1) { this.bolt(sim, b, p.x, p.z, this.r.range(5, 8)); return; } this.look(b, p.x, p.z); }
    if (calm && b.s !== 3) b.fear = Math.max(0, b.fear - 0.12 * dt);
  }

  // ---- those that do not only run
  /** Somebody it could dare to bite: on the ground, or badly hurt with nobody beside them. */
  private weak(sim: Sim, p: Player) { return p.state === 'down' || (p.state === 'alive' && p.hp <= PACK.weak && ![...sim.players.values()].some((q) => q !== p && q.state === 'alive' && !q.gone && flat(p, q) < 12)); }
  private people(sim: Sim) { return [...sim.players.values()].filter((p) => (p.state === 'alive' || p.state === 'down') && !p.gone && !p.lvl && p.hide < 0); }
  private fire(sim: Sim, x: number, z: number, d: number = PACK.fire) { return sim.fires.find((f) => !f.lvl && Math.hypot(f.x - x, f.z - z) < d); }
  /** Coyotes and foxes: what scares them, and then what they want. */
  private wary(sim: Sim, b: Beast, ps: Player[]) {
    if (b.s === 3) return; const f = this.fire(sim, b.x, b.z); if (f) { this.bolt(sim, b, f.x, f.z, this.r.range(2, 4), false); return; }
    for (const p of ps) { const d = flat(b, p); if (d > 60 || p.hide >= 0) continue; const lit = p.light && p.bat > 0 && d < PACK.light && Math.abs(angDiff(p.yaw, toward(p, b.x, b.z))) < 0.28, rush = p.speed > 3.4 && d < 15, close = d < (fox(b.kind) ? this.notice(sim, p) * BEASTS[4].ears : this.weak(sim, p) ? 0 : b.job === 'eat' || b.job === 'haul' ? 10 : PACK.shy); if (lit || rush || close) { this.bolt(sim, b, p.x, p.z, this.r.range(3, 7)); return; } if (fox(b.kind) && !b.job && d < this.notice(sim, p) * 1.5) this.look(b, p.x, p.z); }
    if (b.job || b.rest > 0 || b.leaving) return; const take = (job: Job, mark: number, t: number) => { b.job = job; b.mark = mark; b.jt = t; b.s = 1; b.t = this.r.range(5, 9); b.head = b.yaw; };
    if (fox(b.kind)) { let h = -1, low = 34; for (const q of this.list) if (q.kind === 1 && flat(b, q) < low) { low = flat(b, q); h = q.id; } if (h >= 0) take('hunt', h, 24); else b.rest = this.r.range(8, 16); return; }
    const all = this.people(sim), d = this.body(sim, b, all); if (d) { take('steal', d.id, 40); return; }
    const w = all.filter((p) => flat(b, p) < 60 && this.weak(sim, p))[0]; if (w) { take('snap', w.id, 30); return; }
    const p = ps.filter((q) => q.hide < 0 && !buildingAt(q.x, q.z)).sort((q, w) => flat(b, q) - flat(b, w))[0]; if (p && flat(b, p) < 62 && this.r.chance(0.6)) { take('prowl', p.id, this.r.range(22, 42)); b.tx = this.r.chance(0.5) ? 1 : -1; } else b.rest = this.r.range(6, 14);
  }
  /** The nearest body nobody is looking after. What the creature has caught is left alone. */
  private body(sim: Sim, b: Beast, all: Player[]): Dead | null { let best: Dead | null = null, low: number = PACK.body; const k = sim.rake; for (const d of sim.dead) { const far = flat(b, d); if (!d.left || d.kind === 2 || far > low || all.some((p) => flat(p, d) < 13) || this.fire(sim, d.x, d.z) || k.body === d.id || (k.active && !k.lvl && flat(k, d) < 45)) continue; low = far; best = d; } return best; }
  /** A bull does not run from somebody close by. It turns to face them, and there is time to back away. */
  private lord(sim: Sim, b: Beast, ps: Player[]): boolean {
    if (b.s === 3 || b.job) return !!b.job; if (b.rest > 0) return false; const p = ps.filter((q) => q.hide < 0 && !buildingAt(q.x, q.z)).sort((q, w) => flat(b, q) - flat(b, w))[0]; if (!p || flat(b, p) > BULL.warn) return false;
    b.job = 'warn'; b.mark = p.id; b.jt = this.r.range(4, 6.5); b.s = 2; b.fear = 0; sim.sound('elk_alarm', b.x, b.y + 1.6, b.z, 1, 0); return true;
  }
  /** Moves toward a point at some speed, around whatever is in the way. False when there is no way on. */
  private go(sim: Sim, b: Beast, x: number, z: number, v: number, dt: number, think: boolean) { const w = sim.world; if (think) { const a = this.steer(w, b, toward(b, x, z), 2.2); if (a === null) return false; b.head = a; } this.turn(b, b.head, dt * (3 + v * 0.7)); if ((b.hoof -= dt) <= 0) { b.hoof = this.r.range(1, 1.4); if (v > 6 && b.far < 70) sim.sound(BEASTS[b.kind].feet, b.x, b.y + 0.2, b.z, 1, 0); } this.step(w, b, v * dt, dt); return true; }
  private drop(b: Beast, rest: number) { b.job = ''; b.mark = -1; b.rest = rest; b.s = 0; b.t = this.r.range(1, 4); b.home = homes(b.kind).reduce((p, q) => flat(p, b) < flat(q, b) ? p : q); }
  private work(sim: Sim, b: Beast, dt: number, think: boolean) {
    b.jt -= dt; switch (b.job) {
      case 'warn': case 'charge': this.stand(sim, b, dt); return;
      case 'prowl': {
        // Round and round just outside the light, stopping to stare.
        const p = sim.players.get(b.mark); if (!p || p.state !== 'alive' || p.lvl || b.jt <= 0 || flat(b, p) > 75) { this.drop(b, this.r.range(35, 70)); return; } if (b.s === 2) { this.turn(b, toward(b, p.x, p.z), dt * 5); if (b.t <= 0) { b.s = 1; b.t = this.r.range(5, 9); } return; }
        if (b.t <= 0 && flat(b, p) > 12) { b.s = 2; b.t = this.r.range(1.8, 4); return; } const a = Math.atan2(b.z - p.z, b.x - p.x) + b.tx * 0.4, ring = PACK.ring + b.id % 3 * 2.5; b.s = 1; if (!this.go(sim, b, p.x + Math.cos(a) * ring, p.z + Math.sin(a) * ring, flat(b, p) < 14 ? 4.2 : 2.5, dt, think)) b.tx = -b.tx; if (b.far < 30 && this.r.chance(dt * 0.12)) sim.sound('rustle', b.x, b.y + 0.3, b.z, 0.7, 0); return;
      }
      case 'steal': case 'haul': case 'eat': this.meal(sim, b, dt, think); return;
      case 'snap': {
        const p = sim.players.get(b.mark); if (!p || b.jt <= 0 || p.lvl || p.hide >= 0 || !this.weak(sim, p)) { this.drop(b, this.r.range(6, 12)); return; } const d = flat(b, p); b.s = 1; if (d > 1.15) { if (!this.go(sim, b, p.x, p.z, d > 14 ? 4.5 : 2.6, dt, think)) this.drop(b, 8); return; }
        // It bites and jumps back. It never takes the last bit of anybody.
        if (p.state === 'down') p.downT = Math.max(Math.min(p.downT, 8), p.downT - 2.5); else if (p.hp > PACK.bite + 1) sim.hurt(p, PACK.bite, false); sim.sound('bite', b.x, b.y + 0.5, b.z, 1, 0); this.bolt(sim, b, p.x, p.z, this.r.range(1.4, 2.4), false); b.rest = this.r.range(3, 6); return;
      }
      case 'hunt': {
        const h = this.list.find((q) => q.id === b.mark); if (!h || b.jt <= 0) { this.drop(b, this.r.range(70, 130)); return; } const d = flat(b, h), dash = h.s === 3 || d < 6.5; b.s = 1; if (dash && b.jt > 4) b.jt = 4; if (d > 0.9) { if (!this.go(sim, b, h.x, h.z, dash ? BEASTS[4].run : d > 16 ? 2.6 : 1.2, dt, think || dash)) this.drop(b, 20); return; }
        this.list = this.list.filter((q) => q !== h); sim.fell(h, true); b.job = 'eat'; b.jt = this.r.range(11, 17); b.t = 1;
      }
    }
  }
  /** Taking a body: off with it if anybody is about, and then the eating. */
  private meal(sim: Sim, b: Beast, dt: number, think: boolean) {
    const c = sim.dead.find((q) => q.id === b.mark); if (!c || !c.left) { this.drop(b, this.r.range(20, 40)); return; } const d = flat(b, c), busy = this.list.some((q) => q !== b && q.mark === c.id && q.job === 'haul'), all = this.people(sim), p = all.reduce<Player | null>((a, q) => !a || flat(q, b) < flat(a, b) ? q : a, null);
    if (b.job === 'eat') { if (d > 2) { b.job = 'steal'; b.jt = 20; return; } b.s = 4; this.turn(b, toward(b, c.x, c.z), dt * 5); if (b.t <= 0) { b.t = this.r.range(2.4, 4.5); sim.sound('butcher', b.x, b.y + 0.3, b.z, 0.6, 0); } if (b.jt > 0) return; c.left = 0; c.torn = 1; sim.rev++; this.drop(b, this.r.range(100, 180)); return; }
    if (b.job === 'steal') { if (b.jt <= 0) { this.drop(b, 20); return; } b.s = 1; if (d > (busy ? 2.6 : 1.1)) { if (!this.go(sim, b, c.x, c.z, d > 8 ? 3.4 : 1.6, dt, think)) this.drop(b, 25); return; } if (busy) { b.s = 2; this.turn(b, toward(b, c.x, c.z), dt * 5); return; } if (p && flat(p, c) < 45 && !this.list.some((q) => q !== b && q.mark === c.id && q.job === 'eat')) { b.job = 'haul'; b.jt = this.r.range(8, 13); } else { b.job = 'eat'; b.jt = this.r.range(12, 20); b.t = 1; } return; }
    if (b.jt <= 0 || !p || flat(p, b) > 48) { b.job = 'eat'; b.jt = this.r.range(12, 20); b.t = 1; sim.rev++; return; } b.s = 1; const v = c.kind === 1 ? 2.6 : 1.3; if (!this.go(sim, b, b.x * 2 - p.x, b.z * 2 - p.z, v, dt, think)) { b.jt = 0; return; }
    c.x = b.x + Math.sin(b.yaw) * 0.75; c.z = b.z + Math.cos(b.yaw) * 0.75; sim.bleed(c.x, c.z, 0.7, 0); if (b.t <= 0) { b.t = 0.35; sim.rev++; }
  }
  /** The bull: a stare, stamping, a lowered head, and then it comes. One knock and it is gone. */
  private stand(sim: Sim, b: Beast, dt: number) {
    const p = sim.players.get(b.mark), d = p ? flat(b, p) : 99, off = (t: number) => { b.job = ''; b.mark = -1; b.rest = this.r.range(50, 90); this.bolt(sim, b, p?.x ?? b.x, p?.z ?? b.z, t, false); }; if (!p || p.state !== 'alive' || p.lvl || p.hide >= 0 || d > BULL.warn * 1.6 || buildingAt(p.x, p.z)) { off(this.r.range(3, 6)); return; }
    if (b.job === 'warn') { b.s = 2; b.tx = p.x; b.tz = p.z; this.turn(b, toward(b, p.x, p.z), dt * 4); if (d < BULL.charge || (b.jt <= 0 && d < BULL.warn * 0.75)) { b.job = 'charge'; b.jt = BULL.windup + 2.4; b.head = b.yaw; sim.sound('elk_alarm', b.x, b.y + 1.4, b.z, 1, 0); } else if (b.jt <= 0) off(this.r.range(4, 7)); return; }
    b.s = 4; const a = toward(b, p.x, p.z); if (b.jt > 2.4) { this.turn(b, a, dt * 5); return; } if (b.jt <= 0) { off(this.r.range(8, 12)); return; }
    // It cannot turn sharply at a run, so a step to the side at the right moment is enough.
    this.turn(b, a, dt * 0.6); if ((b.hoof -= dt) <= 0) { b.hoof = 1; sim.sound('elk_run', b.x, b.y + 0.2, b.z, 1, 0); } const on = this.step(sim.world, b, BULL.run * dt, dt); if (d < 1.4 && Math.abs(p.y - b.y) < 1.6) { sim.knock(p, -Math.sin(b.yaw), -Math.cos(b.yaw)); off(this.r.range(9, 14)); } else if (!on) off(this.r.range(8, 12));
  }

  // ---- every step
  update(sim: Sim, dt: number) {
    const ps = sim.living().filter((p) => !p.lvl); let gone = false; this.packT -= dt; if ((this.rosterT -= dt) <= 0) { this.rosterT = 5; this.roster(sim); } if ((this.callT -= dt) <= 0) this.call(sim);
    for (const b of [...this.list]) { b.lag += dt; if (b.far > 140 && b.lag < 0.2) continue; const d = b.lag; b.lag = 0; this.live(sim, b, ps, d); if (b.leaving && b.far > 75) gone = true; }
    if (gone) this.list = this.list.filter((b) => !b.leaving || b.far <= 75);
  }
  private live(sim: Sim, b: Beast, ps: Player[], dt: number) {
    const w = sim.world, B = BEASTS[b.kind]; b.t -= dt; b.think -= dt; b.rest -= dt; const think = b.think <= 0; if (think) { b.think = 0.2; this.sense(sim, b, ps, 0.2); if (b.s === 3 && b.hp < B.hp) sim.bleed(b.x, b.z, 0.4, 0); }
    if (!b.ground) w.move(b, 0, 0, dt, B.size, B.tall); if (b.job) { this.work(sim, b, dt, think); return; } if (b.s === 4) b.s = 0; if (b.s === 0) { if (b.t <= 0) this.stroll(sim, b); return; }
    if (b.s === 2) { this.turn(b, toward(b, b.tx, b.tz), dt * 5); if (b.t <= 0) { b.s = 0; b.t = this.r.range(2, 6); } return; }
    if (b.s === 1) {
      if (b.t <= 0 || Math.hypot(b.tx - b.x, b.tz - b.z) < 0.7) { b.s = 0; b.t = this.r.range(4, 13); return; } if (think) { const a = this.steer(w, b, toward(b, b.tx, b.tz), 2); if (a === null) { b.s = 0; b.t = this.r.range(1, 4); return; } b.head = a; }
      this.turn(b, b.head, dt * 3); if (!this.step(w, b, B.walk * dt, dt)) b.t -= dt * 4; return;
    }
    if (b.t <= 0) { b.s = 2; b.t = this.r.range(3, 6); b.fear = 0.35; b.home = homes(b.kind).reduce((p, q) => flat(p, b) < flat(q, b) ? p : q); return; }
    if (think) { const want = toward(b, b.tx, b.tz) + Math.PI, a = this.steer(w, b, b.head + clamp(angDiff(b.head, want), -0.5, 0.5), 5) ?? this.steer(w, b, want, 1.5); b.head = a ?? this.r.range(-3.1, 3.1); }
    if ((b.hoof -= dt) <= 0) { b.hoof = b.kind === 1 ? this.r.range(0.9, 1.2) : this.r.range(1.1, 1.4); if (b.far < 90) sim.sound(B.feet, b.x, b.y + 0.2, b.z, 1, 0); }
    this.turn(b, b.head, dt * 8); if (!this.step(w, b, B.run * dt, dt)) b.think = Math.min(b.think, 0.05);
  }
  private stroll(sim: Sim, b: Beast) {
    if (b.leaving) { const p = sim.living().filter((q) => !q.lvl).sort((q, w) => flat(b, q) - flat(b, w))[0]; if (p) { const a = this.steer(sim.world, b, toward(b, p.x, p.z) + Math.PI, 6); if (a !== null) { b.s = 1; b.tx = b.x - Math.sin(a) * 6; b.tz = b.z - Math.cos(a) * 6; b.t = 8; b.head = a; return; } } }
    // Now and then one goes down to the lake and drinks.
    { const e = lakeEdge(b.x, b.z); if (e < 55 && e > 1.5 && this.r.chance(0.16)) { const [x, z] = shoreAt(b.x, b.z, this.r.range(0.3, 0.7)); if (roams(sim.world, x, z)) { b.s = 1; b.tx = x; b.tz = z; b.t = e / BEASTS[b.kind].walk * 1.5 + 4; b.head = b.yaw; return; } } }
    const B = BEASTS[b.kind], back = flat(b, b.home) > b.home.r, a = back ? Math.atan2(b.home.z - b.z, b.home.x - b.x) + this.r.range(-0.6, 0.6) : this.r.range(0, 6.283), d = this.r.range(3, back ? 16 : 9), x = b.x + Math.cos(a) * d, z = b.z + Math.sin(a) * d; if (!roams(sim.world, x, z)) { b.t = this.r.range(0.5, 2); return; }
    b.s = 1; b.tx = x; b.tz = z; b.t = d / BEASTS[b.kind].walk + 3; b.head = b.yaw; if (b.far < 35 && this.r.chance(0.3)) sim.sound('rustle', b.x, b.y + 0.3, b.z, B.size < 0.3 ? 0.6 : 0.9, 0);
  }
  private turn(b: Beast, to: number, most: number) { b.yaw = angDiff(0, b.yaw + clamp(angDiff(b.yaw, to), -most, most)); }
  /** The heading closest to the wanted one with nothing in the way for a few meters. */
  private steer(w: World, b: Beast, want: number, reach: number): number | null {
    const side = b.id % 2 ? 1 : -1; for (const t of TURNS) { const a = want + t * side, dx = -Math.sin(a), dz = -Math.cos(a); let ok = true; for (let d = 0.5; d <= reach && ok; d += 0.4) ok = roams(w, b.x + dx * d, b.z + dz * d); if (ok) return angDiff(0, a); } return null;
  }
  /** Moves ahead, sliding along whatever is there. Never ends up on ground it would not walk on. */
  private step(w: World, b: Beast, far: number, dt: number): boolean {
    const B = BEASTS[b.kind], n = Math.max(1, Math.ceil(far / 0.3)), dx = -Math.sin(b.yaw) * far / n, dz = -Math.cos(b.yaw) * far / n, stuck = !roams(w, b.x, b.z);
    for (let i = 0; i < n; i++) { const ox = b.x, oy = b.y, oz = b.z; let ok = false; for (const [mx, mz] of [[dx, dz], [dx, 0], [0, dz]]) { w.move(b, mx, mz, dt / n, B.size, B.tall); if (stuck || roams(w, b.x, b.z)) { ok = mx === dx && mz === dz; break; } b.x = ox; b.y = oy; b.z = oz; } if (!ok) return false; } return true;
  }

  // ---- hunting
  /** The nearest animal along a shot. */
  aim(sim: Sim, p: Player, yaw: number, pitch: number, g: GunId): { b: Beast; d: number } | null {
    if (p.lvl) return null; const G = GUNS[g], ey = p.y + (p.stance ? PLAYER.crouchEye : PLAYER.eye); let best: { b: Beast; d: number } | null = null;
    for (const b of this.list) { const B = BEASTS[b.kind], d = flat(b, p), m = Math.max(1, d); if (d > G.range || (best && d > best.d)) continue; if (Math.abs(angDiff(yaw, toward(p, b.x, b.z))) > G.spread + B.wide / m || Math.abs(Math.atan2(b.y + B.aim - ey, d) - pitch) > G.spread + B.high / m) continue; if (sim.world.sees(p.x, ey, p.z, b.x, b.y + B.aim, b.z, 0)) best = { b, d }; }
    return best;
  }
  /** Returns the body if that was enough to kill it. */
  hit(sim: Sim, b: Beast, n: number, p: Player): Dead | null {
    b.hp -= n; sim.emit({ e: 'beast_hit', p: p.id, x: b.x, y: b.y + BEASTS[b.kind].aim, z: b.z, l: 0, d: b.kind }); if (b.hp > 0) { this.bolt(sim, b, p.x, p.z, this.r.range(12, 18)); return null; }
    this.list = this.list.filter((q) => q !== b); return { id: b.id, kind: b.kind, x: b.x, z: b.z, yaw: b.yaw, left: 1 };
  }
}
