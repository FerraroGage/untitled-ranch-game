/** The Rake. An animal that listens, looks and remembers. It never knows where anyone is unless it heard or saw them, and every choice it makes weighs the night against a roll of the dice.
 *  By day it keeps its distance: it shadows people from cover, copies the calls of animals, and is gone the moment it is seen. By night it hunts. */
import { BEASTS, RAKE, SCARE, TIME, boldness } from '../data/balance';
import { Rng, angDiff, clamp, smooth } from '../core/rng';
import { groundY, type Level, BUILDINGS, CLEARINGS, buildingAt, generators, hatches, hides, openings, trees, TUNNEL_Y, HALF, TUNNELS, WELL } from './layout';
import type { Body } from './world';
import type { Sim, Player } from './run';

/** The floor under a roof, not the roof. */
const footing = (sim: Sim, x: number, z: number) => sim.world.floorAt(x, z, groundY(x, z) + 1, 0);
export type RakeState = 'distant' | 'stalk' | 'watch' | 'test' | 'hunt' | 'attack' | 'retreat' | 'trapped' | 'asleep' | 'hide' | 'feed' | 'reel' | 'pounce' | 'drag' | 'rise' | 'weep' | 'climb';
export const RAKE_STATES: RakeState[] = ['distant', 'stalk', 'watch', 'test', 'hunt', 'attack', 'retreat', 'trapped', 'asleep', 'hide', 'feed', 'reel', 'pounce', 'drag', 'rise', 'weep', 'climb'];
interface Goal { x: number; z: number; lvl: Level }
const dist = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

export class Rake implements Body {
  x = 46; y = TUNNEL_Y; z = -41; vy = 0; lvl: Level = 1; ground = true; yaw = 0; speed = 0; crouch = false;
  state: RakeState = 'asleep'; t = 0; target = -1; known: Goal | null = null; knownAge = 1e9;
  /** 0 calm to 1 terrified. High tension for long enough forces a quiet stretch. */
  /** Seconds it has been staring at whoever walked in on its meal. */ caughtAt = 0; private trek = 0; private hunger = 20; /** When it may next go after an animal. */ private huntAt = 0; private grief = 45; /** Coming up behind somebody without a sound. */ private sly = false;
  tension = 0; calm = 0; driven = 0; hunts = 0; windup = 0; cooldown = 0; clawing = -1;
  /** How often each hiding place has been used where the Rake could learn of it. */
  hideMemory = new Map<number, number>(); weak = new Map<number, number>();
  private path: { x: number; z: number; ref?: number }[] | null = null; private pathT = 0; private goal: Goal | null = null; private plan: number[] = []; private next = 0; private nerve = 0; private lit = 0; private stuck = 0; private lx = 0; private lz = 0; private callT = 20; private stare = 0; private checks: number[] = []; private hitOnce = false;
  constructor(private r: Rng) {}
  get active() { return this.state !== 'asleep'; }
  /** Tonight's temper, rolled at dusk and again now and then. */
  mood = 0; private moodT = 0;
  /** Seconds since it last heard a person. This is what decides whether a door is worth breaking. */
  ear = 1e6;
  /** Seconds it stays certain that somebody is behind a wall. Seeing them go in or hearing them fills it. */
  sure = 0;
  /** The heaviest round that has hit it since it last ran. Only something heavier can add to that. */
  cal = 0;
  /** Seconds it still drags a leg after a trap. */
  limp = 0;
  /** Seconds of fight left in it after somebody started one by day. */
  anger = 0;
  /** Seconds left of a rage: somebody was seen in its home. It runs faster and strikes sooner. */
  rage = 0; /** Whether it has been found at home since it last lay down. */ private met = false; /** Seconds nobody has looked its way while it follows them. */ private unseen = 0;
  /** By day: seconds left of this outing, and seconds until the next one. */
  private out = 0; private restT = 90;
  /** How often it has been seen while shadowing somebody. */
  caught = 0;
  /** The animal it is after, and the body it is dragging. */
  prey = -1; body = -1;
  private reelT = 0; private eyed = 0; private mimicT = 0; private pounceT = 0; private look = 0; private glare = 0;
  /** How likely it is to do the worse of two things: the night, tonight's temper, how late it is, and whether it has been provoked. By day it is a shadow of itself. */
  bold(sim: Sim) { const n = clamp(boldness(sim.night) + this.mood + (sim.phase === 'night' ? sim.phaseT / TIME.night * 0.14 : 0), 0, 1); return this.anger > 0 ? Math.max(0.55, n) : sim.phase === 'day' ? n * 0.5 : n; }
  private day(sim: Sim) { return sim.phase === 'day' && this.anger <= 0 && this.lvl === 0; }
  /** Whether it has any idea where somebody is. */
  get aware() { return !!this.known && this.knownAge < 45; }
  /** What has to survive a break. A swing halfway through becomes a chase again, everything else goes on as it was. */
  keep() { const c = this.climb?.to; return { x: c?.x ?? this.x, y: this.y, z: c?.z ?? this.z, lvl: this.lvl, yaw: this.yaw, state: this.state === 'attack' ? 'hunt' as RakeState : this.state, t: this.t, target: this.target, known: this.known, knownAge: this.knownAge, tension: this.tension, calm: this.calm, driven: this.driven, hunts: this.hunts, mood: this.mood, ear: Math.min(1e6, this.ear), sure: this.sure, cal: this.cal, limp: this.limp, anger: this.anger, rage: this.rage, jaded: this.jaded, out: this.out, restT: this.restT, caught: this.caught, prey: this.prey, body: this.body, hides: [...this.hideMemory], weak: [...this.weak], r: this.r.at }; }
  wakeFrom(k: ReturnType<Rake['keep']>) { const { hides: h, weak, r, state, ...rest } = k; Object.assign(this, rest); this.hideMemory = new Map(h); this.weak = new Map(weak); this.r.at = r; this.state = RAKE_STATES.includes(state) ? state : 'distant'; this.lx = this.x; this.lz = this.z; }

  set(s: RakeState, dur = 0) { if (s === this.state) { this.t = dur; return; } this.state = s; this.t = dur; this.path = null; this.pathT = 0; this.goal = null; this.clawing = -1; this.nerve = 0; this.stare = 0; this.freeze = 0; this.eyed = 0; this.loom = null; if (s !== 'hunt') this.rush = 0; if (s !== 'pounce' && s !== 'stalk') this.prey = -1; if (s !== 'drag' && s !== 'feed') this.body = -1; this.caughtAt = 0; this.trek = 0; }

  /** Coming up out of the well or through a trapdoor: where from, where it ends up, and how far along it is. Whoever looks can watch. */
  climb: { id: number; x: number; z: number; to: Goal; t: number; time: number } | null = null;
  /** What others see it doing. */ get shown(): RakeState { return this.climb ? 'climb' : this.state; }
  /** Starts up one of the ways out. False when there is no room beside it. */
  private climbOut(sim: Sim, h: (typeof hatches)[number], time: number) {
    const well = h.id === 2, x = well ? WELL.x : h.ax, z = well ? WELL.z : h.az, f = sim.world.nearestFree(well ? x : x + 1.4, well ? z + 2.1 : z + 1.2, 0); if (!f) return false;
    this.climb = { id: h.id, x, z, to: { x: f[0], z: f[1], lvl: 0 }, t: 0, time }; this.lvl = 0; this.path = null; this.yaw = Math.atan2(-(f[0] - x), -(f[1] - z)); this.rising(sim, 0); sim.sound(well ? 'rake_scratch' : 'hatch', x, this.y + 2, z, 1, 0); return true;
  }
  /** Hands first, then the rest over the edge. */
  private rising(sim: Sim, dt: number) {
    const c = this.climb!, was = c.t / c.time; c.t += dt; const u = Math.min(1, c.t / c.time), up = smooth(0.08, 0.56, u), over = smooth(0.56, 0.96, u), well = c.id === 2, edge = well ? 0.85 : 0, y0 = footing(sim, c.x + (well ? 1.6 : 0), c.z), y1 = footing(sim, c.to.x, c.to.z), px = this.x, pz = this.z;
    this.x = c.x + (c.to.x - c.x) * over; this.z = c.z + (c.to.z - c.z) * over; this.y = y0 + (edge - 3.3 + up * 2.1) * (1 - over) + (y1 - y0) * over + Math.sin(over * Math.PI) * (well ? 0.72 : 0.35); this.speed = dt > 0 && over > 0 ? Math.hypot(this.x - px, this.z - pz) / dt : 0; this.crouch = true;
    for (const [at, k] of [[0.3, 'rake_scratch'], [0.6, 'rake_breath']] as const) if (was < at && u >= at) sim.sound(k, c.x, y0 + edge, c.z, 1, 0);
    if (u >= 1) { this.climb = null; this.y = y1; this.speed = 0; this.lx = this.x; this.lz = this.z; }
  }
  /** Dusk: it climbs out of the well or a trapdoor, not right on top of anybody. Being watched does not stop it. */
  wake(sim: Sim) {
    const ps = sim.living(); let best: Goal | null = null, score = -1;
    let way = hatches[2];
    for (const h of this.r.shuffle([...hatches])) { const s = { x: h.id === 2 ? WELL.x : h.ax + 1.4, z: h.id === 2 ? WELL.z + 2.1 : h.az + 1.2 }, f = sim.world.nearestFree(s.x, s.z, 0); if (!f || buildingAt(f[0], f[1]) && !sim.world.path(f[0], f[1], 6, 60, 0, (ref) => sim.isOpenable(ref) ? 4 : Infinity, 14000)) continue; const d = Math.min(...ps.map((p) => p.lvl === 0 ? Math.hypot(p.x - f[0], p.z - f[1]) : 90)); const v = (d >= RAKE.minClimb ? 100 : d) + this.r.next() * 20; if (v > score) { score = v; way = h; best = { x: f[0], z: f[1], lvl: 0 }; } }
    if (best) { this.x = best.x; this.z = best.z; this.lvl = 0; this.y = footing(sim, best.x, best.z); }
    this.hunts = 0; this.tension = 0; this.driven = 0; this.cal = 0; this.anger = this.rage = this.unseen = 0; this.jaded = Math.max(0, this.jaded - SCARE.forget); this.glare = 0; this.known = null; this.knownAge = this.ear = 1e6; this.sure = 0; this.mood = this.r.range(-0.12, 0.16); this.moodT = this.r.range(50, 80); this.callT = this.r.range(6, 26); this.hitOnce = false; this.set('distant', Math.max(8, this.r.range(9, 20) * (1.4 - boldness(sim.night)))); this.climb = null; this.climbOut(sim, way, 5);
  }
  sleep() { this.climb = null; this.met = false; this.rage = 0; this.x = 46; this.z = -41; this.y = TUNNEL_Y; this.lvl = 1; this.known = null; this.knownAge = this.ear = 1e6; this.sure = this.anger = this.driven = this.cal = this.limp = 0; this.restT = this.r.range(70, 150); this.caught = 0; this.set('asleep'); }
  /** By day it comes up now and then, far from everyone and out of sight, and goes looking for somebody to follow. */
  private rise(sim: Sim) {
    const ps = sim.living().filter((p) => !p.lvl); if (!ps.length || sim.phaseT > TIME.day - 40) { this.restT = 30; return; } const p = this.r.pick(ps), begin = () => { this.known = null; this.out = this.r.range(80, 150); this.mood = this.r.range(-0.12, 0.16); this.caught = 0; this.set('distant', this.r.range(4, 10)); };
    const ways = hatches.filter((h) => !buildingAt(h.ax + 1.4, h.az + 1.2) && Math.min(...ps.map((q) => Math.hypot(q.x - h.ax, q.z - h.az))) > RAKE.minClimb && Math.hypot(p.x - h.ax, p.z - h.az) < 130); if (ways.length && this.climbOut(sim, this.r.pick(ways), 5)) { begin(); return; }
    for (let i = 0; i < 24; i++) { const a = this.r.range(0, 6.283), d = this.r.range(62, 92), f = this.free(sim, p.x + Math.cos(a) * d, p.z + Math.sin(a) * d, 0); if (!f || ps.some((q) => dist(q, f) < 55 || sim.world.sees(q.x, q.y + 1.6, q.z, f.x, footing(sim, f.x, f.z) + 1.4, f.z, 0))) continue; this.x = f.x; this.z = f.z; this.lvl = 0; this.y = footing(sim, f.x, f.z); begin(); return; } this.restT = 15;
  }

  hear(sim: Sim, x: number, z: number, lvl: Level, radius: number, pid: number) {
    // Out on the ranch it knows nothing of what goes on in its home.
    if (lvl === 1 && this.lvl === 0) return; const d = Math.hypot(this.x - x, this.z - z); if (lvl !== this.lvl) radius *= 0.35;
    if (d > radius) return; if (pid >= 0) { this.ear = 0; this.sure = Math.max(this.sure, 7 + 9 * (1 - d / radius) + (radius > 25 ? 8 : 0)); }
    if (this.state === 'asleep') { if (lvl === 1 && this.lvl === 1 && d < radius * 0.8) this.stir(sim, { x, z, lvl }, pid); return; }
    const blur = (d / radius) * 5; this.known = { x: x + this.r.range(-blur, blur), z: z + this.r.range(-blur, blur), lvl }; this.knownAge = 0; if (pid >= 0 && this.state !== 'hunt') this.target = pid;
    if (this.state === 'reel' || this.state === 'pounce' || this.driven > 0) return; if (this.state === 'distant' && this.calm <= 0 && radius > 14) this.t = Math.min(this.t, this.r.range(1, radius > 22 ? 4 : 7)); if ((this.state === 'feed' || this.state === 'drag') && radius > 28) this.t = Math.min(this.t, 1);
    if (this.state === 'watch' && radius > 40) this.t = 0;
  }
  /** Somebody is in its home while it lies there. It gets up, slowly, and only then comes looking. */
  private stir(sim: Sim, at: Goal, pid: number) { this.met = true; this.set('rise', 7); this.known = at; this.knownAge = 0; if (pid >= 0) this.target = pid; sim.sound('rake_wake', this.x, this.y + 1.4, this.z, 1, 1); }
  /** Seen in its own home. Nothing makes it angrier. */
  private enrage(sim: Sim, p: Player) { const first = this.rage <= 0; this.rage = 50 + 25 * boldness(sim.night); this.calm = 0; this.target = p.id; if (first) { this.tension = Math.min(this.tension, 0.3); this.beginHunt(sim); } }
  private nerves = 0;
  /** Somebody picked this fight. By day that is the only thing that makes it stand its ground. */
  provoke(sim: Sim, p: Player) { this.anger = this.r.range(14, 26) + boldness(sim.night) * 14; this.calm = 0; this.target = p.id; this.known = { x: p.x, z: p.z, lvl: p.lvl }; this.knownAge = this.ear = 0; this.beginHunt(sim); }
  /** A shot that missed. Close by it flinches and backs off, but less each time and less as the nights go on. Far off it answers, and comes. */
  shotAt(sim: Sim, p: Player, noise: number, was: RakeState) {
    if (this.state === 'asleep' || this.state === 'trapped' || this.state === 'retreat' || this.state === 'reel') return; const d = dist(this, p), bold = this.bold(sim); if (this.day(sim)) { if (this.lvl === p.lvl && d < 45) { if (this.r.chance(0.35 + boldness(sim.night) * 0.5)) this.provoke(sim, p); else this.set('retreat', this.r.range(8, 12)); } return; } if (this.lvl === p.lvl && d < 20) { const chance = clamp(0.82 - bold * 0.45 - this.nerves * 0.22 + (noise - 130) / 400 - (was === 'attack' ? 0.25 : 0), 0.06, 0.92); this.nerves = Math.min(4, this.nerves + 1); if (this.r.chance(chance)) { this.calm = Math.max(this.calm, this.r.range(4, 9)); sim.sound('rake_breath', this.x, this.y + 1.5, this.z, 1, this.lvl); this.set('retreat', this.r.range(4, 8)); } else if (was === 'watch' || was === 'stalk' || was === 'test') { if (this.mayHunt(sim) && this.r.chance(0.3 + bold * 0.5)) this.beginHunt(sim); } return; }
    if (d < noise && this.r.chance(0.55)) this.callT = Math.min(this.callT, this.r.range(2.5, 5.5));
  }
  /** Something rattles in the dark. While it is not chasing anyone, it wants to know what that was. */
  lured(sim: Sim) { if (!this.known || this.known.lvl !== this.lvl || this.knownAge > 0.1) return; this.decoy = this.r.range(8, 13); if (this.state === 'watch' || this.state === 'test' || (this.state === 'hunt' && this.target >= 0 && !this.sightOf(sim))) this.set('stalk', this.r.range(9, 15)); else if (this.state === 'stalk') this.t = Math.max(this.t, 9); this.goal = null; }
  private decoy = 0; /** Seconds it keeps breaking its way out of wherever it is shut in. */ private shut = 0;
  private sightOf(sim: Sim) { const p = sim.players.get(this.target); return !!p && this.canSee(sim, p); }
  /** Hurt or frightened off. `cal` is how heavy the round was. While it is already running from one, only a heavier one makes it run longer: the same again changes nothing. */
  drive(sim: Sim, seconds: number, cal = 0) {
    if (this.state === 'asleep') return; const y = this.y + 1.6; if (this.driven > 0 && cal <= this.cal) { if (cal) sim.sound('rake_hurt', this.x, y, this.z, 0.7, this.lvl); return; }
    this.cal = cal; this.driven = seconds * (1.15 - boldness(sim.night) * 0.45); this.calm = Math.max(this.calm, this.driven); this.known = null; this.knownAge = 1e6; this.sure = 0; this.anger = 0; sim.sound('rake_hurt', this.x, y, this.z, 1, this.lvl); if (cal) sim.bleed(this.x, this.z, 1); this.set('reel', this.driven); this.reelT = cal ? 0.42 + cal * 0.09 : 0.25;
  }
  /** Teeth in the leg, or stakes at the bottom of a hole. It is held, and it limps for a good while after. `after`: how long it stays away once it is out. */
  trap(sim: Sim, hold: number = RAKE.trapHold, limp = 75, after = 0) { sim.sound('rake_hurt', this.x, this.y + 1.2, this.z, 1, this.lvl); sim.bleed(this.x, this.z, 1.3); this.limp = Math.max(this.limp, limp); this.set('trapped', hold); this.calm = Math.max(this.calm, hold + after); }
  /** How used it has got to being frightened. Goes up with every try, and a night takes a little of it away again. */
  jaded = 0;
  /** Noise, fire and flashes. It may run, but it learns that they do not hurt, so each try works less well than the last. */
  scare(sim: Sim, chance: number, seconds: number): boolean { if (this.state === 'asleep' || this.state === 'trapped' || this.state === 'reel' || this.driven > 0) return false; const p = chance * SCARE.learn ** this.jaded * (1.1 - this.bold(sim) * 0.45); this.jaded = Math.min(6, this.jaded + 1); if (!this.r.chance(p)) { this.freeze = Math.max(this.freeze, 0.7); return false; } this.drive(sim, seconds); return true; }
  /** Caught by the feet. It goes down, and gets up slower. */
  stumble(sim: Sim, stop: number, limp: number) { if (this.state === 'reel' || this.state === 'trapped') return; this.freeze = Math.max(this.freeze, stop); this.limp = Math.max(this.limp, limp); sim.sound('rake_breath', this.x, this.y + 0.6, this.z, 1, this.lvl); }
  /** It thinks somebody is standing there. */
  drawn(x: number, z: number) { this.known = { x, z, lvl: this.lvl }; this.knownAge = 0; this.decoy = 14; if (this.state !== 'stalk') this.set('stalk', 22); else this.t = Math.max(this.t, 22); this.goal = null; }

  /** Tins going off under its feet. It stops dead, and thinks again about being here. */
  startle(sim: Sim) { if (this.state === 'reel' || this.state === 'trapped' || this.driven > 0) return; if (this.state === 'hunt') { this.freeze = 1.1; return; } if (this.r.chance(0.6 - this.bold(sim) * 0.4)) { this.calm = Math.max(this.calm, this.r.range(10, 18)); this.set('retreat', 8); } else this.freeze = 1.6; }
  /** Pushing through sharpened stakes. After enough of it, it has had enough. */
  gored(sim: Sim, n: number) { this.cuts += n; if (this.cuts > 46) { this.cuts = 0; this.limp = Math.max(this.limp, 62); this.drive(sim, 24, 0); } }
  private cuts = 0;
  canSee(sim: Sim, p: Player): boolean {
    if (p.lvl !== this.lvl || p.state !== 'alive' || p.hide >= 0) return false;
    const d = dist(this, p); let range = RAKE.sight * (sim.phase === 'day' ? 1.9 : 1) * (p.light && p.bat > 0 ? RAKE.lightBonus : sim.phase === 'night' || p.lvl ? RAKE.dark : 1) * (p.stance === 1 ? RAKE.crouchSight : 1) * (p.speed < 0.3 ? RAKE.still : p.speed < 1.7 ? RAKE.slow : 1) * (sim.lightAt(p.x, p.z, p.lvl) > 0.4 ? 1.3 : 1) * (1 - sim.sky(p.x, p.z).fog * 0.4);
    if (this.state === 'hunt') range *= 1.35;
    if (d > range) return false;
    const a = Math.atan2(-(p.x - this.x), -(p.z - this.z)); if (Math.abs(angDiff(this.yaw, a)) > 1.25 && d > 3.5) return false;
    return sim.world.sees(this.x, this.y + 1.7, this.z, p.x, p.y + (p.stance === 1 ? 0.8 : 1.4), p.z, this.lvl);
  }
  /** True when a living player has it on screen and nothing is in the way. */
  seenBy(sim: Sim, p: Player, cone = 0.75): boolean {
    if (p.lvl !== this.lvl || p.state !== 'alive') return false; const d = dist(this, p); if (d > 45) return false;
    const a = Math.atan2(-(this.x - p.x), -(this.z - p.z)); return Math.abs(angDiff(p.yaw, a)) < cone && sim.world.sees(p.x, p.y + 1.5, p.z, this.x, this.y + 1.5, this.z, this.lvl);
  }

  update(sim: Sim, dt: number) {
    if (this.climb) { this.rising(sim, dt); return; }
    if (this.state === 'asleep') { if (!this.met && this.lvl === 1) { const q = sim.living().find((v) => v.lvl === 1); if (q) { this.stir(sim, { x: q.x, z: q.z, lvl: 1 }, q.id); return; } } if (sim.phase === 'day' && this.lvl === 1 && (this.restT -= dt) < 0) this.rise(sim); return; }
    if (this.state === 'rise') { this.speed = 0; this.crouch = this.t > 3.5; if ((this.t -= dt) <= 0) this.set('stalk', 16); return; }
    this.rage = Math.max(0, this.rage - dt); this.t -= dt; this.knownAge += dt; this.ear += dt; this.sure -= dt; this.nerves = Math.max(0, this.nerves - dt / 45); this.calm -= dt; this.cooldown -= dt; this.callT -= dt; this.mimicT -= dt; this.speed = 0; this.anger -= dt; this.glare = Math.max(0, this.glare - dt / 40);
    if (this.driven > 0 && (this.driven -= dt) <= 0) this.cal = 0; if (this.limp > 0) { this.limp -= dt; if (this.limp > 50) sim.bleed(this.x, this.z, 0.6); }
    if ((this.moodT -= dt) < 0) { this.moodT = this.r.range(45, 80); this.mood = clamp(this.mood * 0.4 + this.r.range(-0.12, 0.16), -0.15, 0.2); }
    // With nobody on their feet it still moves: away from whoever it left on the ground.
    let ps = sim.living(); const none = !ps.length; if (none) ps = [...sim.players.values()].filter((q) => q.state === 'down'); if (!ps.length) return; const bold = this.bold(sim), day = this.day(sim); if (none && this.state !== 'retreat' && this.state !== 'attack' && this.state !== 'distant' && this.state !== 'trapped') this.set('retreat', 12);
    let p = sim.players.get(this.target); if (!p || p.state !== 'alive') { p = ps.reduce((a, b) => dist(this, a) < dist(this, b) ? a : b); this.target = p.id; }
    let seen: Player | null = null; for (const q of ps) if (this.canSee(sim, q) && (!seen || dist(this, q) < dist(this, seen))) seen = q;
    if (seen) { if (this.state !== 'hunt' || dist(this, seen) < dist(this, p) - 4) { this.target = seen.id; p = seen; } this.known = { x: seen.x, z: seen.z, lvl: seen.lvl }; this.knownAge = 0; this.sure = Math.max(this.sure, 12 + 10 * bold); }
    if (seen && this.lvl === 1 && this.driven <= 0 && this.state !== 'trapped' && this.state !== 'reel' && (this.rage <= 0 || this.state === 'hunt')) { this.enrage(sim, seen); p = seen; }
    this.decoy -= dt; const near = Math.min(...ps.map((q) => q.lvl === this.lvl ? dist(this, q) : 99));
    // Tension rises with closeness and pursuit, and falls slowly. Too much for too long earns a quiet stretch.
    const heat = this.state === 'hunt' || this.state === 'attack' ? 0.024 : near < 14 ? 0.01 : near < 28 ? 0.003 : -0.012; this.tension = clamp(this.tension + heat * dt * (1.5 - bold * 0.9), 0, 1);
    if (this.tension >= 1 && this.state !== 'attack' && this.state !== 'trapped' && this.state !== 'reel') { this.tension = 0.3; this.calm = this.r.range(10, 19) * (1.35 - bold * 0.85); this.set('retreat', 9); }
    if (this.callT < 0) { this.callT = this.r.range(26, 60); if (this.state === 'distant' && !day) sim.sound('rake_far', this.x, this.y + 2, this.z, 1, this.lvl); else if (this.state === 'stalk') sim.sound(this.r.chance(0.6) ? 'twig' : 'rake_breath', this.x, this.y + 0.4, this.z, 0.9, this.lvl); }
    if (day) { this.out -= dt; if (this.shadowed(sim, ps, dt)) return this.unstick(sim, ps, dt); }

    // A body lying about in the dark does not stay whole. It comes for it, if nobody is standing there.
    if (!day && !this.lvl && !seen && this.prey < 0 && this.rage <= 0 && (this.state === 'distant' || (this.state === 'stalk' && near > 20)) && (this.hunger -= dt) < 0) { this.hunger = this.r.range(8, 16); const c = this.carrion(sim, ps, this.state === 'distant' ? 90 : 26); if (c) { this.set('feed', this.r.range(16, 30)); this.body = c.id; this.hunger = this.r.range(50, 90); } }
    // Some nights it sits down alone among the trees and cries. Nobody knows why.
    if (!day && !this.lvl && this.state === 'distant' && !this.aware && !seen && this.rage <= 0 && near > 20 && near < 62 && (this.grief -= dt) < 0) { this.grief = this.r.range(80, 150); if (!buildingAt(this.x, this.z) && !ps.some((q) => this.seenBy(sim, q, 0.6))) this.set('weep', this.r.range(26, 44)); }
    switch (this.state) {
      case 'distant': {
        // It wanders between places worth a look, stopping to listen. It has no idea where anyone is unless they give themselves away.
        if (!this.goal || dist(this, this.goal) < 3) this.goal = this.roam(sim, ps, bold);
        if (this.freeze > 0) { this.freeze -= dt; if (this.aware) this.face(this.known!, dt * 2.5); else this.yaw += Math.sin(sim.time * 0.7) * dt * 0.8; } else if (this.goal) { this.go(sim, this.goal, RAKE.walk * (near > 60 ? 1.5 : 1), dt, false); if (!this.goal || dist(this, this.goal) < 3) { this.freeze = this.r.range(2.5, 6); if (this.r.chance(0.35)) sim.sound('rake_sniff', this.x, this.y + 1, this.z, 0.8, this.lvl); if (!this.aware) this.lure(sim, ps, bold); } }
        if (this.lvl === 0 && !this.aware && this.t < 0 && this.calm < 6 && sim.time > this.huntAt && this.r.chance(dt * 0.12)) { const b = this.game(sim); if (b >= 0) { this.huntAt = sim.time + this.r.range(45, 75) * (0.5 + bold); this.set('stalk', 34); this.prey = b; break; } }
        if (this.aware && this.t <= 0 && this.calm <= 0) { /* Behind walls there is no back to creep up on: it goes to the windows, and then to the doors. */ const inside = this.sheltered(sim, p); if (this.r.chance(inside ? 0.15 : 0.65) || !this.beginLoom(sim, p, bold)) this.set('stalk', inside ? this.r.range(7, 14) : this.r.range(16, 28)); } else if (near < 16 && seen && this.driven <= 0) { if (this.mayHunt(sim) && this.r.chance(0.2 + bold * 0.6)) this.beginHunt(sim); else this.set('watch', this.r.range(3, 7)); }
        break;
      }
      case 'stalk': {
        if (this.prey >= 0) { this.stalkGame(sim, dt); break; } if (!this.aware) { this.set('distant', this.r.range(3, 9)); break; }
        // Out in the open it has your scent as well. Rain washes it away, and walls keep it in.
        if (this.knownAge > 5 && p.lvl === this.lvl && p.hide < 0 && dist(this, p) < (12 + bold * 34) * (1 - sim.sky(p.x, p.z).rain * 0.6) && !this.sheltered(sim, p)) { this.known = { x: p.x + this.r.range(-5, 5), z: p.z + this.r.range(-5, 5), lvl: p.lvl }; this.knownAge = 0; }
        const at = this.known!, want = 18 - bold * 8; this.crouch = true;
        if (at.lvl !== this.lvl) { this.go(sim, at, RAKE.walk, dt, false); }
        else {
          const d = dist(this, at), seenNow = ps.some((q) => this.seenBy(sim, q, 0.6));
          // It waits for the moment nobody is watching: a back turned, hands busy, out of breath. Then it comes without a sound.
          this.unseen = seenNow || this.knownAge > 15 ? 0 : this.unseen + dt; const busy = p.open || p.speed < 0.3 || p.stam < 0.25;
          if (/* The first night it only follows. From the second on it strikes from behind. */ sim.night > 1 && this.unseen > 4.5 - bold * 3 && d < 16 + bold * 10 && !this.sheltered(sim, p) && this.mayHunt(sim) && this.r.chance(dt * (0.06 + bold * 0.34) * (busy ? 2.2 : 1))) { this.unseen = 0; this.beginHunt(sim, true, true); break; }
          if (seenNow && d < 26) { this.stare += dt; if (this.stare > 0.35) { /* Looked at, it slips behind something. In the open it freezes, and hopes to be a stump. */ this.stare = 0; if (this.duck(sim, p, this.r.range(4, 9))) break; if (this.r.chance(0.3)) { this.set('watch', this.r.range(2, 5)); break; } this.freeze = 1.2; } }
          if (this.freeze > 0) { this.freeze -= dt; if (seenNow) break; this.freeze = 0; }
          if (d > want + 3) this.go(sim, { x: at.x, z: at.z, lvl: at.lvl }, this.ear < 12 ? RAKE.walk * 1.7 : d > 40 ? RAKE.walk * 1.5 : RAKE.stalk, dt, false, want);
          else { if (!this.goal || dist(this, this.goal) < 1.5) { /* It works its way round to where your back is. */ const back = this.ear < 8 && dist(at, p) < 6, a = back ? Math.atan2(Math.cos(p.yaw), Math.sin(p.yaw)) + this.r.range(-0.7, 0.7) : Math.atan2(this.z - at.z, this.x - at.x) + this.r.range(-1.1, 1.1); this.goal = this.free(sim, at.x + Math.cos(a) * want, at.z + Math.sin(a) * want, this.lvl); } if (this.goal) this.go(sim, this.goal, RAKE.stalk, dt, false); }
        }
        if (this.t <= 0) this.decide(sim, p, bold);
        break;
      }
      case 'watch': {
        if (this.loom) { this.looming(sim, p, bold, dt, ps); break; }
        this.crouch = false; this.face(p, dt * 3); const looked = this.seenBy(sim, p, 0.3), d = dist(this, p);
        if (looked && p.light && p.bat > 0 && d < 24) this.stare += dt;
        if (d < 6.5 || this.stare > 3.2) { if (this.r.chance(bold * 0.8) && this.mayHunt(sim)) this.beginHunt(sim); else { this.calm = this.r.range(3, 8); this.set('retreat', 6); } }
        else if (this.t <= 0) this.decide(sim, p, bold);
        break;
      }
      case 'test': this.test(sim, p, bold, dt); break;
      case 'hunt': {
        // Caught on its way in and still far off, it breaks away and is gone again, or it drops the act.
        if (this.sly && near > 11 && ps.some((q) => this.seenBy(sim, q, 0.4))) { this.sly = false; if (this.r.chance(0.6) && this.duck(sim, p, this.r.range(3, 7))) { sim.sound('rustle', this.x, this.y + 0.4, this.z, 1, this.lvl); break; } sim.sound('rake_roar', this.x, this.y + 1.5, this.z, 1, this.lvl); }
        this.hunt(sim, p, bold, dt, seen); break;
      }
      case 'attack': {
        this.face(p, dt * 5); this.windup -= dt;
        if (this.windup <= 0) {
          const hit = p.state === 'alive' && p.lvl === this.lvl && dist(this, p) < RAKE.reach + 0.35 && Math.abs(p.y - this.y) < 1.9; this.cooldown = RAKE.cooldown * (this.rage > 0 ? RAKE.rageHit : 1);
          if (hit) { if (p.hide >= 0) p.hide = -1; sim.hurt(p, RAKE.damage, true); this.tension = Math.min(1, this.tension + 0.12); }
          else sim.sound('rake_swipe', this.x, this.y + 1.4, this.z, 0.8, this.lvl);
          const down = p.state !== 'alive'; if (down || this.day(sim) || (this.rage <= 0 && hit && this.r.chance(sim.night === 1 ? 1 : 0.34 - bold * 0.3))) { /* The first night is there to learn on: one hit, and then room to get away. */ this.calm = this.r.range(7, 15) * (1.4 - bold * 0.6) * (sim.night === 1 ? 2.2 : 1); this.set('retreat', 9); } else this.set('hunt', Math.max(8, 26 * bold + 8));
        }
        break;
      }
      case 'retreat': {
        // Away, faster than it ever chases, and out of sight if there is anything to put in between.
        this.crouch = false; if (!this.goal || dist(this, this.goal) < 3) this.goal = this.lvl === 0 ? this.away(sim, ps) : { ...this.r.pick(TUNNELS), lvl: 1 };
        if (this.goal) this.go(sim, this.goal, near < 45 ? RAKE.flee : RAKE.walk * 1.6, dt, false);
        if (this.t <= 0 && near > 32) this.set('distant', Math.max(Math.min(this.calm, 24), this.r.range(6, 15) * (1.5 - bold)));
        break;
      }
      case 'reel': if ((this.reelT -= dt) <= 0) this.set('retreat', Math.max(6, Math.min(this.driven, 16))); break;
      case 'hide': {
        this.crouch = true; if (this.goal && dist(this, this.goal) > 0.8 && this.look < 6) { this.look += dt; this.go(sim, this.goal, RAKE.walk * 1.9, dt, false); break; } if (this.goal) { this.goal = null; this.look = 9; } this.face(p, dt * 3);
        if (this.spotted(sim, ps, dt) > 0.7) { if (this.mayHunt(sim) && this.r.chance(0.15 + bold * 0.55)) this.beginHunt(sim, near > 12); else if (!this.duck(sim, p, this.r.range(4, 9))) this.set('retreat', 5); break; }
        this.unseen = ps.some((q) => this.seenBy(sim, q, 0.6)) ? 0 : this.unseen + dt; if (this.unseen > 2.2 && !this.goal && this.aware && this.mayHunt(sim) && this.r.chance(dt * 0.6)) { const u = this.unseen; this.set('stalk', this.r.range(12, 22)); this.unseen = u; break; }
        if (this.mimicT < 0) this.mimic(sim, p); if (near < 7 && this.mayHunt(sim)) { this.beginHunt(sim); break; } if (this.t <= 0) this.decide(sim, p, bold);
        break;
      }
      case 'pounce': {
        const b = sim.wild.list.find((q) => q.id === this.prey); this.pounceT -= dt; if (!b || this.pounceT < 0) { this.set('distant', this.r.range(6, 14)); break; } this.crouch = false; const a = Math.atan2(b.z - this.z, b.x - this.x), d = dist(this, b), v = Math.min(RAKE.pounce, d / dt); sim.world.move(this, Math.cos(a) * v * dt, Math.sin(a) * v * dt, dt, 0.36, 1.9, 1.1); this.face(b, dt * 16); this.speed = v;
        if (dist(this, b) < 1.5) { const id = sim.slay(b); this.set('drag', this.r.range(9, 16)); this.body = id; this.goal = this.cover(sim, ps, 8, 26) ?? this.free(sim, this.x + this.r.range(-18, 18), this.z + this.r.range(-18, 18), 0); }
        break;
      }
      case 'drag': {
        const c = sim.dead.find((q) => q.id === this.body); if (!c) { this.set('distant', 6); break; } this.crouch = true; if (near < 11 && seen) { if (this.mayHunt(sim) && this.r.chance(0.3 + bold * 0.6)) this.beginHunt(sim); else this.set('retreat', 7); break; }
        if (this.goal && dist(this, this.goal) > 1.2 && this.t > 0) { this.go(sim, this.goal, 1.9, dt, false); const s = Math.sin(this.yaw), q = Math.cos(this.yaw); c.x = this.x + s * 1.1; c.z = this.z + q * 1.1; sim.bleed(c.x, c.z, 0.9); if ((this.look -= dt) < 0) { this.look = 0.35; sim.rev++; } } else { const id = this.body; sim.rev++; this.set('feed', this.r.range(16, 30)); this.body = id; this.look = 0; }
        break;
      }
      case 'weep': {
        this.crouch = true;
        // Startled, it whips round, stares, and is gone. It never comes for you from this.
        if (this.caughtAt > 0) { this.caughtAt += dt; this.face(p, dt * 9); if (this.caughtAt > 0.85) { this.calm = Math.max(this.calm, this.r.range(14, 26)); this.known = null; sim.sound('rake_hurt', this.x, this.y + 0.9, this.z, 0.8, 0); this.set('retreat', 12); } break; }
        const lit = ps.some((q) => q.light && q.bat > 0 && dist(q, this) < 24 && this.seenBy(sim, q, 0.22)); if (lit || near < 6.5 || (seen && near < 10) || (this.ear < 0.4 && this.aware)) { this.caughtAt = dt; sim.sound('rustle', this.x, this.y + 0.3, this.z, 1, 0); break; }
        if ((this.look -= dt) < 0) { this.look = this.r.range(3.4, 5.2); sim.sound('rake_cry', this.x, this.y + 0.6, this.z, 1, 0); } if (this.t <= 0) this.set('distant', this.r.range(8, 16));
        break;
      }
      case 'feed': {
        const c = sim.dead.find((q) => q.id === this.body && q.left); if (!c) { this.set('distant', 6); break; } const d = dist(this, c); this.crouch = true;
        // Walked in on: it stops, lifts its head and looks at you for a moment. Then it comes, or it goes.
        if (this.caughtAt > 0) { this.caughtAt += dt; this.face(p, dt * 3); if (this.caughtAt > 1.5) { if (this.mayHunt(sim) && this.r.chance(0.35 + bold * 0.6)) this.beginHunt(sim); else this.set('retreat', 7); } break; }
        // With its face in a body it notices little: only what is close, lit or loud.
        if ((seen && near < (seen.stance === 1 ? 5 : 9)) || (near < 26 && this.ear < 0.4 && this.aware)) { this.caughtAt = dt; sim.sound('rake_breath', this.x, this.y + 0.7, this.z, 1, 0); break; }
        if (d > 1.25) { this.t += dt; if ((this.trek += dt) > 45) { this.set('distant', 8); break; } this.go(sim, { x: c.x, z: c.z, lvl: 0 }, d > 14 ? RAKE.walk * 1.5 : 1.5, dt, false); break; }
        this.face(c, dt * 5); if ((this.look -= dt) < 0) { this.look = this.r.range(1.9, 3.4); sim.sound(this.r.chance(0.75) ? 'rake_eat' : 'rake_breath', this.x, this.y + 0.4, this.z, 1, this.lvl); sim.bleed(c.x, c.z, 0.5); }
        if (this.t <= 0) { c.left = 0; c.torn = 1; sim.rev++; this.tension = Math.max(0, this.tension - 0.2); this.set('distant', this.r.range(8, 20) * (1.3 - bold)); }
        break;
      }
      case 'trapped': if (this.t <= 0) { this.calm = Math.max(this.calm, 22 * (1.2 - bold * 0.7)); this.known = null; this.set('retreat', 12); } break;
    }
    this.unstick(sim, ps, dt);
  }
  private unstick(sim: Sim, ps: Player[], dt: number) {
    if (this.speed > 0.2) { if (Math.hypot(this.x - this.lx, this.z - this.lz) < this.speed * dt * 0.2) this.stuck += dt; else this.stuck = Math.max(0, this.stuck - dt * 2); if (this.stuck > 1.2) { this.path = null; this.goal = this.state === 'hunt' ? this.goal : null; const f = sim.world.nearestFree(this.x + this.r.range(-1, 1), this.z + this.r.range(-1, 1), this.lvl); if (f && !ps.some((q) => this.seenBy(sim, q, 1))) { this.x = f[0]; this.z = f[1]; } this.stuck = 0; } }
    this.lx = this.x; this.lz = this.z;
  }
  /** How long it has been plainly looked at. */
  private spotted(sim: Sim, ps: Player[], dt: number) { const seen = ps.some((q) => dist(this, q) < (sim.phase === 'day' ? 80 : 40) && this.seenAt(sim, q, 0.34)); return this.eyed = seen ? this.eyed + dt : Math.max(0, this.eyed - dt * 0.5); }
  private seenAt(sim: Sim, p: Player, cone: number) { if (p.lvl !== this.lvl || p.state !== 'alive') return false; const a = Math.atan2(-(this.x - p.x), -(this.z - p.z)); return Math.abs(angDiff(p.yaw, a)) < cone && !this.behind(p, this.x, this.z) && sim.world.sees(p.x, p.y + 1.5, p.z, this.x, this.y + 1.1, this.z, this.lvl); }
  /** Whether a trunk stands between a person and a spot right behind it. */
  private behind(p: { x: number; z: number }, x: number, z: number) { const c = this.trunk; return !!c && Math.hypot(c.x - x, c.z - z) < 1.8 && Math.abs(angDiff(Math.atan2(c.z - p.z, c.x - p.x), Math.atan2(z - p.z, x - p.x))) < 0.035; }
  private trunk: { x: number; z: number } | null = null;
  /** The best place nearby to not be seen from where the others stand: behind a big tree, or with a wall or a hill in between. */
  private cover(sim: Sim, ps: { x: number; y: number; z: number; lvl: Level }[], from: number, to: number, at: { x: number; z: number } = this, keep = 14): Goal | null {
    if (this.lvl) return null; const p = ps.reduce((a, b) => dist(at, a) < dist(at, b) ? a : b); let best: Goal | null = null, low = 1e9, tk: { x: number; z: number } | null = null, n = 0; const near = trees.filter((t) => t.box && t.k < 2 && t.s > 0.8 && Math.abs(t.x - at.x) < to && Math.abs(t.z - at.z) < to);
    for (const t of this.r.shuffle(near)) { const d = Math.hypot(t.x - at.x, t.z - at.z); if (d < from || d > to) continue; const a = Math.atan2(t.z - p.z, t.x - p.x), x = t.x + Math.cos(a) * 0.75, z = t.z + Math.sin(a) * 0.75, far = Math.hypot(x - p.x, z - p.z); if (far < keep) continue; if (++n > 40) break; const q = d + Math.abs(far - keep * 1.6) * 0.6; if (q < low && sim.world.nearestFree(x, z, 0, 0.6)) { low = q; best = { x, z, lvl: 0 }; tk = { x: t.x, z: t.z }; } }
    if (best) { this.trunk = tk; return best; }
    for (let i = 0; i < 12; i++) { const a = this.r.range(0, 6.283), d = this.r.range(from, to), f = this.free(sim, at.x + Math.cos(a) * d, at.z + Math.sin(a) * d, 0); if (f && dist(f, p) > keep && !sim.world.sees(p.x, p.y + 1.6, p.z, f.x, footing(sim, f.x, f.z) + 1, f.z, 0)) return f; } return null;
  }
  private duck(sim: Sim, p: Player, t: number) { const g = this.cover(sim, [p], 1.5, 16, this, 11); if (!g) return false; this.set('hide', t); this.goal = g; this.look = 0; this.mimicT = this.r.range(3, 8); return true; }
  /** Somewhere far from everybody, out of sight first. */
  private away(sim: Sim, ps: Player[]): Goal | null { let ax = 0, az = 0; for (const q of ps) { const d = Math.max(2, dist(this, q)); ax += (this.x - q.x) / d / d; az += (this.z - q.z) / d / d; } const a = Math.atan2(az, ax); let best: Goal | null = null, top = -1e9; for (let i = 0; i < 9; i++) { const b = a + this.r.range(-0.95, 0.95), d = this.r.range(26, 55), f = this.free(sim, clamp(this.x + Math.cos(b) * d, -HALF + 8, HALF - 8), clamp(this.z + Math.sin(b) * d, -HALF + 8, HALF - 8), 0); if (!f) continue; const far = Math.min(...ps.map((q) => dist(q, f))), open = ps.some((q) => sim.world.sees(q.x, q.y + 1.6, q.z, f.x, footing(sim, f.x, f.z) + 1.3, f.z, 0)), v = far - (open ? 24 : 0); if (v > top) { top = v; best = f; } } return best; }
  /** Where to wander next. A burning fire or a lit window can be seen from far off. Otherwise a place somebody might be, and now and then, by nose or by luck, closer than that. */
  private roam(sim: Sim, ps: Player[], bold: number): Goal | null {
    const p = this.r.pick(ps), w: [number, () => { x: number; z: number; d: number }][] = [[2 + bold * 4, () => ({ x: p.x, z: p.z, d: this.r.range(15, 36 - bold * 8) })], [1.5, () => ({ ...this.r.pick(BUILDINGS), d: 9 })], [0.8, () => ({ ...this.r.pick(CLEARINGS), d: 5 })]];
    for (const f of sim.fires) if (f.lvl === 0 && f.kind !== 'flare') w.push([1.6 + bold, () => ({ x: f.x, z: f.z, d: this.r.range(9, 16) })]); for (const g of generators) if (sim.genFuel[g.id] > 0) w.push([2, () => ({ x: g.x, z: g.z, d: 10 })]);
    if (this.day(sim) || this.driven > 0) return this.away(sim, ps); for (let i = 0; i < 4; i++) { const q = w[this.r.weighted(w.map((v) => v[0]))][1](), a = this.r.range(0, 6.283), f = this.free(sim, q.x + Math.cos(a) * q.d, q.z + Math.sin(a) * q.d, 0); if (f) return f; } return null;
  }
  /** A deer calling, something small in the leaves. One of them is not an animal. */
  private mimic(sim: Sim, p: { x: number; z: number }) { this.mimicT = this.r.range(9, 20); if (this.lvl || dist(this, p) > 70) return; sim.emit({ e: 'mimic', d: this.r.chance(0.6) ? 'deer_alarm' : this.r.chance(0.5) ? 'rustle' : 'deer_run', x: this.x, y: this.y + 0.9, z: this.z, v: 1, l: 0 }); }
  /** Out of ideas near a house, it settles behind a tree and calls, to see who comes out. */
  private lure(sim: Sim, ps: Player[], bold: number) { const p = ps.reduce((a, b) => dist(this, a) < dist(this, b) ? a : b); if (this.lvl || p.lvl || dist(this, p) > 48 || !this.r.chance(0.3 + bold * 0.3)) return; const g = this.cover(sim, [p], 2, 18, this, 17); if (!g) return; this.set('hide', this.r.range(18, 34)); this.goal = g; this.look = 0; this.mimicT = this.r.range(2, 5); }
  /** An animal close enough to be worth it, and far enough from people. */
  private game(sim: Sim) { let id = -1, low = 84; for (const b of sim.wild.list) { const d = dist(this, b); if (b.leaving || d > low || !BEASTS[b.kind].prey) continue; low = d; id = b.id; } return id; }
  /** The nearest dead animal it could have to itself. */
  private carrion(sim: Sim, ps: Player[], far: number) { let best: Sim['dead'][number] | null = null, low = far; for (const c of sim.dead) { const d = dist(this, c); if (!c.left || d > low || buildingAt(c.x, c.z) || ps.some((q) => !q.lvl && dist(q, c) < 14)) continue; low = d; best = c; } return best; }
  private stalkGame(sim: Sim, dt: number) { const b = sim.wild.list.find((q) => q.id === this.prey); if (!b || this.t <= 0 || this.ear < 4) { this.set(this.ear < 4 && this.aware ? 'stalk' : 'distant', this.r.range(6, 14)); return; } const d = dist(this, b); this.crouch = d < 34; if (d < 8) { this.look = 0; const id = this.prey; this.set('pounce', 5); this.prey = id; this.pounceT = 2.4; sim.sound('rustle', this.x, this.y + 0.4, this.z, 1, 0); return; } this.go(sim, { x: b.x, z: b.z, lvl: 0 }, d > 34 ? RAKE.walk * 1.8 : RAKE.walk * 1.15, dt, false); }
  /** Broad daylight. It follows somebody from tree to tree, always with something in between, calls like an animal, and runs the moment it is noticed. Returns whether it has dealt with this step. */
  private shadowed(sim: Sim, ps: Player[], dt: number): boolean {
    const up = ps.filter((q) => !q.lvl); if (this.state === 'reel' || this.state === 'trapped' || this.state === 'attack' || this.prey >= 0 || this.state === 'drag' || this.state === 'feed') return false;
    const p = up.length ? up.reduce((a, b) => dist(this, a) < dist(this, b) ? a : b) : null, d = p ? dist(this, p) : 999;
    if (this.state === 'hunt') { this.set('retreat', 9); return true; }
    if (this.state === 'retreat') { if (!this.goal || dist(this, this.goal) < 3) this.goal = this.away(sim, ps); this.crouch = false; if (this.goal) this.go(sim, this.goal, RAKE.flee, dt, false); if (d > 62 && !up.some((q) => this.seenAt(sim, q, 0.9))) { if (this.out <= 0 || this.driven > 0 || this.caught > 2) { const rest = this.driven, c = this.cal; this.sleep(); this.driven = rest; this.cal = c; this.restT = this.r.range(60, 130) * (1.25 - boldness(sim.night) * 0.6) + rest; } else this.set('distant', this.r.range(6, 14)); } return true; }
    if (!p || this.out <= 0) { this.set('retreat', 10); return true; }
    if (d < 95 && this.spotted(sim, up, dt) > 0.4) { this.caught++; sim.sound('rustle', this.x, this.y + 0.4, this.z, 1, 0); this.set('retreat', 10); return true; }
    // Walked in on. It lashes out once if there is no other way, and is gone.
    if (d < 6.5) { if (d < 3.2 && this.cooldown <= 0 && this.r.chance(0.5 + boldness(sim.night) * 0.4)) { this.target = p.id; this.set('attack'); this.windup = RAKE.windup; sim.sound('rake_attack', this.x, this.y + 1.7, this.z, 1, 0); } else this.set('retreat', 9); return true; }
    if (this.state === 'distant' && this.t > 0) { this.crouch = true; this.face(p, dt * 2); if (this.r.chance(dt * 0.04)) { const b = this.game(sim); if (b >= 0 && d > 45) { this.set('stalk', 30); this.prey = b; return false; } } return true; }
    if (this.state !== 'hide') { const want = clamp(d - this.r.range(10, 22), 24 - boldness(sim.night) * 6, 60), a = Math.atan2(this.z - p.z, this.x - p.x), g = this.cover(sim, [p], 0, 17, { x: p.x + Math.cos(a) * want, z: p.z + Math.sin(a) * want }, want * 0.8); if (!g) { this.set('distant', 4); return true; } this.set('hide', this.r.range(9, 20)); this.goal = g; this.look = 0; return true; }
    this.crouch = true; if (this.goal && dist(this, this.goal) > 0.8 && this.look < 14) { this.look += dt; this.go(sim, this.goal, RAKE.walk * 1.6, dt, false); return true; } if (this.goal) { this.goal = null; this.mimicT = Math.min(this.mimicT, this.r.range(2, 6)); }
    this.face(p, dt * 3); if (this.mimicT < 0) this.mimic(sim, p); if (this.t <= 0 || d > 85) this.set('distant', this.r.range(0.5, 3)); return true;
  }
  /** Whether it will go through a door or a wall for whoever is in there. If it saw them go in or hears them, yes. In silence it nearly always leaves it be, on any night. */
  private breaks(sim: Sim, p: Player) { return !this.sheltered(sim, p) || this.sure > 0 || this.stubborn; }
  private stubborn = false;
  /** Standing outside in the quiet. A roll on a bold night can still end badly. */
  private giveUp(sim: Sim, bold: number) { sim.sound('rake_sniff', this.x, this.y + 1, this.z, 1, this.lvl); this.clawing = -1; this.known = null; this.knownAge = 1e6; this.calm = this.r.range(5, 14) * (1.35 - bold * 0.8); this.set('distant', this.r.range(5, 14)); this.goal = null; }
  private mayHunt(sim: Sim) { return this.calm <= 0 && this.driven <= 0 && (sim.night > 1 || this.anger > 0 || (sim.phaseT > 50 && this.hunts < 2)); }
  private beginHunt(sim: Sim, rush = false, /** Without a roar. */ hush = false) { this.hunts++; this.stubborn = this.r.chance(this.bold(sim) * 0.14); const quiet = hush || rush && this.r.chance(0.45); this.sly = hush; this.known ??= { x: this.x, z: this.z, lvl: this.lvl }; if (!quiet) sim.sound('rake_roar', this.x, this.y + 1.7, this.z, 1, this.lvl); this.set('hunt', 15 + 28 * this.bold(sim)); this.checks = []; this.nerve = 0; this.freeze = rush ? 0.3 : 0.55; this.rush = rush ? 5 : 0; }
  /** Standing off and staring: out in the open far away, or right outside a window. */
  loom: { x: number; z: number; win: number; there: boolean; fuse: number; age: number; away: number } | null = null; private rush = 0; private lastWin = -1;
  /** People dread what is far off, unclear and unpredictable more than what is in front of them. So it picks a spot where it can be noticed, and waits. */
  private beginLoom(sim: Sim, p: Player, bold: number): boolean {
    if (p.lvl !== 0 || this.lvl !== 0 || !this.r.chance(0.82)) return false; const b = buildingAt(p.x, p.z), eye = p.y + 1.5; let at: { x: number; z: number; win: number } | null = null;
    const wins: { x: number; z: number; win: number }[] = b ? openings.filter((o) => o.b === b.i && !o.inner && o.kind === 'window').map((o) => ({ x: o.x + o.out[0] * 0.75, z: o.z + o.out[1] * 0.75, win: 1000 + o.id })) : [];
    if (!b) for (const q of sim.build.pieces.values()) if (q.k === 'window' && q.gy === 0) { const x = q.gx * 2 + (q.r === 0 ? 1 : 0), z = q.gz * 2 + (q.r === 0 ? 0 : 1); if (Math.hypot(x - p.x, z - p.z) < 6) wins.push({ x: x + (q.r === 3 ? Math.sign(x - p.x) * 0.8 : 0), z: z + (q.r === 0 ? Math.sign(z - p.z) * 0.8 : 0), win: 10000 + q.id }); }
    const good = wins.filter((w) => w.win !== this.lastWin && sim.world.nearestFree(w.x, w.z, 0, 0.8) && Math.hypot(w.x - p.x, w.z - p.z) < 13); if (good.length) { at = good.filter((w) => sim.world.sees(w.x, this.y + 1.9, w.z, p.x, eye, p.z, 0)).sort(() => this.r.next() - 0.5)[0] ?? this.r.pick(good); this.lastWin = at.win; }
    else if (!b) { const far = 48 * (1 - sim.sky(p.x, p.z).fog * 0.5); for (let i = 0; i < 18 && !at; i++) { const a = p.yaw + (i < 12 ? this.r.range(-0.75, 0.75) : this.r.range(-3.1, 3.1)), d = this.r.range(Math.min(24, far - 4), far), f = this.free(sim, p.x - Math.sin(a) * d, p.z - Math.cos(a) * d, 0); if (f && Math.hypot(f.x - p.x, f.z - p.z) > 20 && sim.world.sees(f.x, footing(sim, f.x, f.z) + 2, f.z, p.x, eye, p.z, 0)) at = { x: f.x, z: f.z, win: -1 }; } }
    if (!at) return false; this.set('watch', 60); this.loom = { ...at, there: false, fuse: this.r.range(1.4, 5.5) * (1.2 - bold * 0.5), age: 0, away: 0 }; return true;
  }
  /** Whether anybody could notice it standing at a spot. */
  private noticed(sim: Sim, ps: Player[], x: number, z: number, cone: number) { const y = footing(sim, x, z) + 1.7; return ps.some((q) => q.lvl === 0 && Math.hypot(x - q.x, z - q.z) < 75 && Math.abs(angDiff(q.yaw, Math.atan2(-(x - q.x), -(z - q.z)))) < cone && sim.world.sees(q.x, q.y + 1.5, q.z, x, y, z, 0)); }
  private looming(sim: Sim, p: Player, bold: number, dt: number, ps: Player[]) {
    const L = this.loom!, d = dist(this, p), inside = L.win >= 0; L.age += dt; this.crouch = false; const seen = this.noticed(sim, ps, this.x, this.z, 0.55), looked = this.noticed(sim, ps, this.x, this.z, 0.32);
    if (!L.there) {
      const left = Math.hypot(L.x - this.x, L.z - this.z); this.crouch = inside && left < 14;
      // Nobody sees it arrive: when no one is looking at either place, it is simply there.
      if (left > 9 && !seen && L.age > 1.5 && d > 16 && !this.noticed(sim, ps, L.x, L.z, 1.05) && (!inside || Math.hypot(L.x - p.x, L.z - p.z) > 2.6)) { const f = sim.world.nearestFree(L.x, L.z, 0, 1.2); if (f) { this.x = f[0]; this.z = f[1]; this.y = footing(sim, f[0], f[1]); this.path = null; } }
      if (Math.hypot(L.x - this.x, L.z - this.z) < (inside ? 0.55 : 2)) { L.there = true; L.age = 0; this.path = null; return; }
      this.go(sim, { x: L.x, z: L.z, lvl: 0 }, left > 20 ? RAKE.walk * 1.9 : inside ? RAKE.stalk * 1.3 : RAKE.walk, dt, false); if (L.age > 16) this.set('stalk', this.r.range(5, 11)); return;
    }
    this.face(p, dt * 4); if (inside) this.clawing = L.win;
    if (inside && !this.sheltered(sim, p)) { if (this.mayHunt(sim)) this.beginHunt(sim, d > 12); else this.set('retreat', 5); return; }
    if (looked) { this.stare += dt; L.away = 0; if (inside && p.light && p.bat > 0) this.sure = Math.max(this.sure, 6); } else L.away += dt;
    if (d < 7 && !inside) { if (this.mayHunt(sim)) this.beginHunt(sim); else this.set('retreat', 5); return; }
    if (this.stare > L.fuse) {
      // You have been staring back. What it does now is never the same.
      const roll = this.r.next();
      if (this.mayHunt(sim) && roll < 0.34 + bold * 0.42) { if (inside) { sim.sound('rake_knock', L.x, this.y + 1.5, L.z, 1, 0); if (this.breaks(sim, p)) { if (sim.night > 1) sim.damageRef(L.win, 16 + bold * 20, false); this.favor = L.win; this.beginHunt(sim); } else this.giveUp(sim, bold); } else this.beginHunt(sim, true); return; }
      if (roll < 0.75) { L.fuse = 1e9; } else { this.calm = this.r.range(2, 6); this.set('retreat', 4); return; }
    }
    // Looked away: it is closer, or it is gone.
    if (L.fuse > 1e8 && L.away > 0.7) { const f = this.free(sim, this.x + (this.x - p.x) * 0.7, this.z + (this.z - p.z) * 0.7, 0); if (f && !this.noticed(sim, ps, f.x, f.z, 0.9)) { this.x = f.x; this.z = f.z; this.y = footing(sim, f.x, f.z); } this.set('distant', this.r.range(4, 11)); return; }
    if (!inside && !seen && L.away > 0.9 && d > 13) { this.go(sim, { x: p.x, z: p.z, lvl: 0 }, RAKE.walk * 1.35, dt, false, 12); this.face(p, dt * 6); }
    if (this.stare < 0.2 && L.age > (inside ? 6 : 11) && L.age - dt <= (inside ? 6 : 11)) sim.sound(inside ? 'rake_scratch' : 'twig', this.x, this.y + 1.2, this.z, inside ? 0.55 : 1, 0);
    if (L.age > (inside ? 15 : 26)) { if (inside && this.r.chance(0.5)) this.beginTest(sim, p); else if (this.mayHunt(sim) && this.r.chance(0.4 + bold * 0.5)) this.beginHunt(sim, !inside); else this.set('stalk', this.r.range(6, 14)); }
  }
  /** Seconds it holds still: the moment it spots you, or while it stares from the trees. */
  private freeze = 0;
  private decide(sim: Sim, p: Player, bold: number) {
    const inside = this.sheltered(sim, p), roll = this.r.next();
    if (!this.aware) { this.set('distant', this.r.range(4, 10)); return; }
    if (this.mayHunt(sim) && roll < 0.2 + bold * 0.66) { if (inside && (this.sure <= 0 || this.r.chance(0.6 - bold * 0.35))) this.beginTest(sim, p); else this.beginHunt(sim); }
    else if (roll < 0.5 && !inside && this.duck(sim, p, this.r.range(8, 16))) return;
    else if (roll < 0.62 && this.beginLoom(sim, p, bold)) return; else if (inside && roll < 0.85) this.beginTest(sim, p);
    else if (this.state === 'watch') { if (this.r.chance(0.5)) { this.calm = this.r.range(4, 11) * (1.4 - bold); this.set('retreat', 5); } else this.set('stalk', this.r.range(10, 22)); }
    else this.set('watch', this.r.range(6, 15));
  }
  /** Walls around the target that would have to be opened. */
  private sheltered(sim: Sim, p: Player) { if (p.lvl !== this.lvl) return false; const b = buildingAt(p.x, p.z); return !!b && !b.airy || sim.build.at('roof', Math.floor(p.x / 2), Math.floor(p.z / 2), 0) !== undefined; }
  private beginTest(sim: Sim, p: Player) {
    const b = buildingAt(p.x, p.z), refs: { ref: number; x: number; z: number }[] = [];
    if (b) for (const o of openings) { if (o.b === b.i && !o.inner) refs.push({ ref: 1000 + o.id, x: o.x + o.out[0] * 0.9, z: o.z + o.out[1] * 0.9 }); }
    else for (const q of sim.build.pieces.values()) if (q.k === 'door' || q.k === 'window' || q.k === 'wall' || q.k === 'barricade') { const x = q.gx * 2 + (q.r === 0 ? 1 : 0), z = q.gz * 2 + (q.r === 0 ? 0 : 1); if (Math.hypot(x - p.x, z - p.z) < 9) refs.push({ ref: 10000 + q.id, x: x + Math.sign(x - p.x) * (q.r === 3 ? 0.9 : 0), z: z + Math.sign(z - p.z) * (q.r === 0 ? 0.9 : 0) }); }
    if (!refs.length) { this.beginHunt(sim); return; }
    refs.sort((m, n) => Math.atan2(m.z - p.z, m.x - p.x) - Math.atan2(n.z - p.z, n.x - p.x)); let first = 0; refs.forEach((q, i) => { if (dist(this, q) < dist(this, refs[first])) first = i; });
    const count = Math.min(refs.length, 2 + Math.floor(this.r.next() * 3)); this.set('test', 60); this.plan = []; this.spots.clear(); for (let i = 0; i < count; i++) { const q = refs[(first + i) % refs.length]; this.plan.push(q.ref); this.spots.set(q.ref, q); } this.next = 0; this.nerve = 0; this.weak.clear();
  }
  private spots = new Map<number, { x: number; z: number }>();
  private test(sim: Sim, p: Player, bold: number, dt: number) {
    const ref = this.plan[this.next], s = this.spots.get(ref); this.crouch = true;
    if (!s || this.t <= 0) {
      let pick = -1, low = 1e9; for (const [q, hp] of this.weak) if (hp < low) { low = hp; pick = q; }
      if (pick >= 0 && this.mayHunt(sim) && (this.sure > 0 ? this.r.chance(0.4 + bold * 0.6) : this.r.chance(bold * 0.12))) { this.sure = Math.max(this.sure, 9); const w = this.spots.get(pick)!; sim.sound('rake_knock', w.x, this.y + 1.4, w.z, 1, this.lvl); this.beginHunt(sim); this.favor = pick; } else this.giveUp(sim, bold);
      return;
    }
    if (dist(this, s) > 1.1) { this.go(sim, { ...s, lvl: this.lvl }, RAKE.stalk * 1.25, dt, false); return; }
    this.nerve += dt; this.face(p, dt * 4); this.clawing = ref;
    if (this.nerve > 0.6 && !this.weak.has(ref)) { this.weak.set(ref, sim.strength(ref)); sim.sound(this.r.chance(0.5) ? 'rake_scratch' : 'rake_knock', s.x, this.y + 1.3, s.z, 1, this.lvl); }
    if (this.nerve > 2.6) { if (sim.night > 1 && this.sure > 0) sim.damageRef(ref, 6 + bold * 14, true); this.next++; this.nerve = 0; this.clawing = -1; }
  }
  /** The weak point found while testing. Paths treat it as cheap. */
  favor = -1;
  private hunt(sim: Sim, p: Player, bold: number, dt: number, seen: Player | null) {
    this.crouch = false; this.clawing = -1; this.rush -= dt; if (this.freeze > 0) { this.freeze -= dt; this.face(p, dt * 9); return; } const base = Math.min(RAKE.huntMax, RAKE.hunt + sim.night * RAKE.huntPerNight) * (this.rage > 0 ? RAKE.rageRun : 1), speed = (this.rush > 0 && dist(this, p) > 9 ? Math.max(base, RAKE.rush) : base) * (this.limp > 0 ? 0.72 : 1), k = this.known; if (!k) { this.set('distant', 5); return; }
    // Whoever it followed to a door is only worth the door while it can hear or see them.
    if (!seen && dist(this, k) < 16 && !this.breaks(sim, p)) { if (this.r.chance(0.3 + bold * 0.35)) this.beginTest(sim, p); else this.giveUp(sim, bold); return; }
    // Out of reach on top of something: it goes for whatever is holding them up.
    if (seen === p && p.y - this.y > 1.6 && dist(this, p) < 3.6) { let hit = null as null | { id: number }, low = 3.4; for (const q of sim.build.pieces.values()) { const e = Math.hypot(q.gx * 2 + 1 - this.x, q.gz * 2 + 1 - this.z); if (q.gy === 0 && e < low && (q.k === 'wall' || q.k === 'stairs' || q.k === 'doorway' || q.k === 'window' || q.k === 'door' || q.k === 'foundation')) { low = e + (q.k === 'foundation' ? 1 : 0); hit = q; } } if (hit) { this.clawing = 10000 + hit.id; this.face(p, dt * 6); sim.damageRef(10000 + hit.id, (RAKE.breakDps + sim.night * RAKE.breakPerNight) * dt, false); return; } }
    if (p.state === 'alive' && p.lvl === this.lvl && this.cooldown <= 0 && dist(this, p) < RAKE.reach && Math.abs(p.y - this.y) < 1.7 && (seen === p || dist(this, p) < 1.2) && sim.world.sees(this.x, this.y + 1.2, this.z, p.x, p.y + 1, p.z, this.lvl)) { this.set('attack', 0); this.windup = RAKE.windup * (this.rage > 0 ? RAKE.rageHit : 1); sim.sound('rake_attack', this.x, this.y + 1.7, this.z, 1, this.lvl); return; }
    // Bright light makes it hold at the edge for a while. Bolder nights, shorter while.
    const light = p.lvl === this.lvl ? sim.lightAt(p.x, p.z, p.lvl) : 0, beam = this.seenBy(sim, p, 0.28) && p.light && p.bat > 0 && dist(this, p) < (p.gear.flashlight ? 15 : 9);
    if ((light > 0.45 || beam) && dist(this, p) < 9 && seen) { this.lit += dt; if (this.lit < (beam && light < 0.45 ? 1 : 3.2) * (1.2 - bold * 0.9) * (1 - this.glare)) { this.glare = Math.min(0.95, this.glare + dt * 0.16); this.face(p, dt * 5); if (dist(this, p) < 5) { const a = Math.atan2(this.z - p.z, this.x - p.x); sim.world.move(this, Math.cos(a) * 1.4 * dt, Math.sin(a) * 1.4 * dt, dt, 0.36, 1.9, 1.1); this.speed = 1.4; } return; } } else this.lit = Math.max(0, this.lit - dt * 0.05);
    if (seen || (this.lvl !== k.lvl) || dist(this, k) > 1.6) { this.go(sim, seen ? { x: p.x, z: p.z, lvl: p.lvl } : k, speed * (this.cooldown > 0 ? 0.45 : 1), dt, true); if (this.t <= 0 && !seen) { this.calm = this.r.range(5, 13) * (1.4 - bold); this.set('retreat', 6); } return; }
    // Lost them. Check the hiding places it remembers first, then the ones nearby.
    if (!this.checks.length && this.nerve === 0) { this.checks = hides.filter((h) => h.lvl === this.lvl && dist(this, h) < 13).sort((a, b) => (this.hideMemory.get(b.id) ?? 0) * 100 - dist(this, b) - (this.hideMemory.get(a.id) ?? 0) * 100 + dist(this, a)).filter((h) => (this.hideMemory.get(h.id) ?? 0) >= 1 || this.r.chance(0.18 + bold * 0.3)).slice(0, 3).map((h) => h.id); this.nerve = 0.01; sim.sound('rake_sniff', this.x, this.y + 1, this.z, 1, this.lvl); }
    if (this.checks.length) {
      const h = hides[this.checks[0]]; if (Math.hypot(this.x - h.ex, this.z - h.ez) > 0.9) { this.go(sim, { x: h.ex, z: h.ez, lvl: h.lvl }, RAKE.walk * 1.1, dt, true); return; }
      this.nerve += dt; this.face(h, dt * 6); if (this.nerve > 1.5) { this.nerve = 0.01; this.checks.shift(); const q = [...sim.players.values()].find((w) => w.hide === h.id && w.state === 'alive'); if (q) { this.target = q.id; sim.pullOut(q); this.known = { x: q.x, z: q.z, lvl: q.lvl }; this.knownAge = 0; this.set('attack'); this.windup = RAKE.windup + 0.35; sim.sound('rake_attack', this.x, this.y + 1.7, this.z, 1, this.lvl); } }
      return;
    }
    this.nerve += dt; this.yaw += Math.sin(this.nerve * 1.7) * dt * 1.4; if (this.nerve > 4) { this.calm = this.r.range(4, 10) * (1.4 - bold); this.set('retreat', 5); }
  }
  /** Behind this door nobody has made a sound. */
  private quietDoor(sim: Sim) { const p = sim.players.get(this.target); return !!p && !this.breaks(sim, p); }
  private free(sim: Sim, x: number, z: number, lvl: Level): Goal | null { const f = sim.world.nearestFree(clamp(x, -HALF + 10, HALF - 10), clamp(z, -HALF + 10, HALF - 10), lvl, 9); return f && !(lvl === 0 && buildingAt(f[0], f[1])) ? { x: f[0], z: f[1], lvl } : null; }
  private face(p: { x: number; z: number }, k: number) { this.yaw += clamp(angDiff(this.yaw, Math.atan2(-(p.x - this.x), -(p.z - this.z))), -k, k); }
  /** Walks toward a goal, taking hatches between levels and breaking through what is in the way when allowed. */
  private go(sim: Sim, g: Goal, speed: number, dt: number, force: boolean, stop = 0) {
    if (g.lvl !== this.lvl) {
      const h = hatches.reduce((a, b) => { const c = (q: typeof a) => (this.lvl ? Math.hypot(this.x - q.bx, this.z - q.bz) + Math.hypot(g.x - q.ax, g.z - q.az) : Math.hypot(this.x - q.ax, this.z - q.az) + Math.hypot(g.x - q.bx, g.z - q.bz)); return c(b) < c(a) ? b : a; });
      const hx = this.lvl ? h.bx : h.ax, hz = this.lvl ? h.bz : h.az; if (Math.hypot(this.x - hx, this.z - hz) > 2.4) { this.go(sim, { x: hx, z: hz, lvl: this.lvl }, speed, dt, force); return; }
      sim.sound('hatch', hx, this.y + 0.5, hz, 1, this.lvl); this.lvl = g.lvl; this.x = this.lvl ? h.bx : h.ax; this.z = this.lvl ? h.bz : h.az; const f = sim.world.nearestFree(this.x, this.z, this.lvl); if (f) [this.x, this.z] = f; this.y = sim.world.floorAt(this.x, this.z, this.lvl ? TUNNEL_Y : groundY(this.x, this.z) + 1, this.lvl); this.path = null; if (this.lvl || !this.climbOut(sim, h, this.state === 'hunt' ? 1.8 : 3.4)) sim.sound('hatch', this.x, this.y + 0.5, this.z, 1, this.lvl); return;
    }
    if (stop && dist(this, g) < stop) return;
    if (this.shut > 0) { this.shut -= dt; force = true; } this.pathT -= dt; const direct = sim.world.clearLine(this.x, this.z, g.x, g.z, this.lvl); let tx = g.x, tz = g.z;
    if (!direct) {
      if (this.pathT <= 0) { this.pathT = 0.9 + this.r.next() * 0.4; this.path = sim.world.path(this.x, this.z, g.x, g.z, this.lvl, (ref) => force && !this.quietDoor(sim) ? (ref === this.favor ? 2 : 6 + sim.strength(ref) / 14) : sim.isOpenable(ref) && !force ? 40 : Infinity, force ? 24000 : 9000, true); const e = this.path?.at(-1); /* Locked in somewhere: it comes out through the door. */ if (!force && !this.lvl && (!e || Math.hypot(e.x - g.x, e.z - g.z) > 4) && buildingAt(this.x, this.z) && (!e || buildingAt(e.x, e.z))) { this.shut = 12; this.pathT = 0; } }
      const path = this.path; if (!path || !path.length) { this.path = null; if (this.state !== 'hunt') this.goal = null; else if (this.pathT > 0.3) this.pathT = 0.3; return; }
      while (path.length > 1 && (Math.hypot(path[0].x - this.x, path[0].z - this.z) < 0.55)) path.shift();
      const n = path[0]; const refN = path.find((q, i) => i < 3 && q.ref !== undefined && Math.hypot(q.x - this.x, q.z - this.z) < 1.5)?.ref;
      if (refN !== undefined && sim.strength(refN) > 0) { this.face(n, dt * 6); if (!force || this.quietDoor(sim)) { sim.nudgeOpen(refN); return; } this.clawing = refN; this.nerve += 0; sim.damageRef(refN, (RAKE.breakDps + sim.night * RAKE.breakPerNight) * dt, false); return; }
      tx = n.x; tz = n.z; if (Math.hypot(tx - this.x, tz - this.z) < 0.5 && path.length === 1) path.shift();
    }
    if (this.limp > 0 && this.state !== 'hunt') speed *= 0.72; const a = Math.atan2(tz - this.z, tx - this.x), left = Math.hypot(tx - this.x, tz - this.z), v = Math.min(speed, left / dt); sim.world.move(this, Math.cos(a) * v * dt, Math.sin(a) * v * dt, dt, 0.36, 1.9, 1.1); this.face({ x: tx, z: tz }, dt * (3 + speed * 1.4)); this.speed = v;
  }
}
