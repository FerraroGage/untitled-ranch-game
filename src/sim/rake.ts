/** The Rake. An animal that listens, watches, tests and remembers, wrapped in a pacing system that lets quiet happen. */
import { RAKE, boldness } from '../data/balance';
import { Rng, angDiff, clamp } from '../core/rng';
import { type Level, buildingAt, hatches, hides, openings, TUNNEL_Y, HALF, TUNNELS } from './layout';
import type { Body } from './world';
import type { Sim, Player } from './run';

export type RakeState = 'distant' | 'stalk' | 'watch' | 'test' | 'hunt' | 'attack' | 'retreat' | 'trapped' | 'asleep';
export const RAKE_STATES: RakeState[] = ['distant', 'stalk', 'watch', 'test', 'hunt', 'attack', 'retreat', 'trapped', 'asleep'];
interface Goal { x: number; z: number; lvl: Level }
const dist = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

export class Rake implements Body {
  x = 46; y = TUNNEL_Y; z = -41; vy = 0; lvl: Level = 1; ground = true; yaw = 0; speed = 0; crouch = false;
  state: RakeState = 'asleep'; t = 0; target = -1; known: Goal | null = null; knownAge = 1e9;
  /** 0 calm to 1 terrified. High tension for long enough forces a quiet stretch. */
  tension = 0; calm = 0; driven = 0; hunts = 0; windup = 0; cooldown = 0; clawing = -1;
  /** How often each hiding place has been used where the Rake could learn of it. */
  hideMemory = new Map<number, number>(); weak = new Map<number, number>();
  private path: { x: number; z: number; ref?: number }[] | null = null; private pathT = 0; private goal: Goal | null = null; private plan: number[] = []; private next = 0; private nerve = 0; private lit = 0; private stuck = 0; private lx = 0; private lz = 0; private callT = 20; private stare = 0; private checks: number[] = []; private hitOnce = false;
  constructor(private r: Rng) {}
  get active() { return this.state !== 'asleep'; }
  /** What has to survive a break. A swing halfway through becomes a chase again, everything else goes on as it was. */
  keep() { return { x: this.x, y: this.y, z: this.z, lvl: this.lvl, yaw: this.yaw, state: this.state === 'attack' ? 'hunt' as RakeState : this.state, t: this.t, target: this.target, known: this.known, knownAge: this.knownAge, tension: this.tension, calm: this.calm, driven: this.driven, hunts: this.hunts, hides: [...this.hideMemory], weak: [...this.weak], r: this.r.at }; }
  wakeFrom(k: ReturnType<Rake['keep']>) { const { hides: h, weak, r, state, ...rest } = k; Object.assign(this, rest); this.hideMemory = new Map(h); this.weak = new Map(weak); this.r.at = r; this.state = RAKE_STATES.includes(state) ? state : 'distant'; this.lx = this.x; this.lz = this.z; }

  set(s: RakeState, dur = 0) { if (s === this.state) { this.t = dur; return; } this.state = s; this.t = dur; this.path = null; this.pathT = 0; this.goal = null; this.clawing = -1; this.nerve = 0; this.stare = 0; this.freeze = 0; this.loom = null; if (s !== 'hunt') this.rush = 0; }

  /** Dusk: it leaves the tunnels by whichever way out is far from everyone and out of sight. */
  wake(sim: Sim) {
    const ps = sim.living(); let best: Goal | null = null, score = -1;
    const spots: Goal[] = [...hatches.map((h) => ({ x: h.ax + 1.4, z: h.az + 1.2, lvl: 0 as Level })), { x: -92, z: -94, lvl: 0 }, { x: 96, z: -84, lvl: 0 }, { x: -118, z: 30, lvl: 0 }, { x: 104, z: 92, lvl: 0 }];
    for (const s of this.r.shuffle(spots)) { const f = sim.world.nearestFree(s.x, s.z, 0); if (!f) continue; const d = Math.min(...ps.map((p) => p.lvl === 0 ? Math.hypot(p.x - f[0], p.z - f[1]) : 90)); const seen = ps.some((p) => p.lvl === 0 && sim.world.sees(p.x, p.y + 1.6, p.z, f[0], sim.world.floorAt(f[0], f[1], 50, 0) + 1.5, f[1], 0)); const v = (d >= RAKE.minSpawn ? 100 : d) - (seen ? 60 : 0) + this.r.next() * 20; if (v > score) { score = v; best = { x: f[0], z: f[1], lvl: 0 }; } }
    if (best) { this.x = best.x; this.z = best.z; this.lvl = 0; this.y = sim.world.floorAt(best.x, best.z, 50, 0); }
    this.hunts = 0; this.tension = 0; this.driven = 0; this.callT = this.r.range(6, 26); this.hitOnce = false; this.set('distant', this.r.range(12, 24) * (1.5 - boldness(sim.night)));
  }
  sleep() { this.x = 46; this.z = -41; this.y = TUNNEL_Y; this.lvl = 1; this.known = null; this.knownAge = 1e9; this.set('asleep'); }

  hear(sim: Sim, x: number, z: number, lvl: Level, radius: number, pid: number) {
    const d = Math.hypot(this.x - x, this.z - z); if (lvl !== this.lvl) radius *= 0.35;
    if (d > radius) return;
    if (this.state === 'asleep') { if (lvl === 1 && this.lvl === 1 && d < radius * 0.8) { this.known = { x, z, lvl }; this.knownAge = 0; this.target = pid; this.set('stalk', 14); sim.sound('rake_wake', this.x, this.y + 1.4, this.z, 1, 1); } return; }
    const blur = (d / radius) * 5; this.known = { x: x + this.r.range(-blur, blur), z: z + this.r.range(-blur, blur), lvl }; this.knownAge = 0; if (pid >= 0 && this.state !== 'hunt') this.target = pid;
    if (this.state === 'distant' && this.calm <= 0 && radius > 22) this.t = Math.min(this.t, this.r.range(1, 5));
    if (this.state === 'watch' && radius > 40) this.t = 0;
  }
  private nerves = 0;
  /** A shot that missed. Close by it flinches and backs off, but less each time and less as the nights go on. Far off it answers, and comes. */
  shotAt(sim: Sim, p: Player, noise: number, was: RakeState) {
    if (this.state === 'asleep' || this.state === 'trapped' || this.state === 'retreat') return; const d = dist(this, p), bold = boldness(sim.night); if (this.lvl === p.lvl && d < 20) { const chance = clamp(0.82 - bold * 0.45 - this.nerves * 0.22 + (noise - 130) / 400 - (was === 'attack' ? 0.25 : 0), 0.06, 0.92); this.nerves = Math.min(4, this.nerves + 1); if (this.r.chance(chance)) { this.calm = Math.max(this.calm, this.r.range(4, 9)); sim.sound('rake_breath', this.x, this.y + 1.5, this.z, 1, this.lvl); this.set('retreat', this.r.range(4, 8)); } else if (was === 'watch' || was === 'stalk' || was === 'test') { if (this.mayHunt(sim) && this.r.chance(0.3 + bold * 0.5)) this.beginHunt(sim); } return; }
    if (d < noise && this.r.chance(0.55)) this.callT = Math.min(this.callT, this.r.range(2.5, 5.5));
  }
  /** Something rattles in the dark. While it is not chasing anyone, it wants to know what that was. */
  lured(sim: Sim) { if (!this.known || this.known.lvl !== this.lvl || this.knownAge > 0.1) return; this.decoy = this.r.range(8, 13); if (this.state === 'watch' || this.state === 'test' || (this.state === 'hunt' && this.target >= 0 && !this.sightOf(sim))) this.set('stalk', this.r.range(9, 15)); else if (this.state === 'stalk') this.t = Math.max(this.t, 9); this.goal = null; }
  private decoy = 0;
  private sightOf(sim: Sim) { const p = sim.players.get(this.target); return !!p && this.canSee(sim, p); }
  drive(sim: Sim, seconds: number) { if (this.state === 'asleep') return; this.driven = seconds * (1.15 - boldness(sim.night) * 0.55); this.calm = Math.max(this.calm, 12); sim.sound('rake_hurt', this.x, this.y + 1.6, this.z, 1, 1); this.set('retreat', this.driven); }
  trap(sim: Sim) { sim.sound('rake_hurt', this.x, this.y + 1.2, this.z, 1, 1); this.set('trapped', RAKE.trapHold); }

  canSee(sim: Sim, p: Player): boolean {
    if (p.lvl !== this.lvl || p.state !== 'alive' || p.hide >= 0) return false;
    const d = dist(this, p); let range = RAKE.sight * (p.light && p.bat > 0 ? RAKE.lightBonus : 1) * (p.stance === 1 ? RAKE.crouchSight : 1) * (p.speed < 0.3 ? RAKE.darkStill : 1) * (sim.lightAt(p.x, p.z, p.lvl) > 0.4 ? 1.3 : 1) * (1 - sim.fog * 0.4);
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
    if (this.state === 'asleep') return;
    this.t -= dt; this.knownAge += dt; this.nerves = Math.max(0, this.nerves - dt / 45); this.calm -= dt; this.cooldown -= dt; this.callT -= dt; this.speed = 0;
    const bold = boldness(sim.night), ps = sim.living(); if (!ps.length) return;
    let p = sim.players.get(this.target); if (!p || p.state !== 'alive') { p = ps.reduce((a, b) => dist(this, a) < dist(this, b) ? a : b); this.target = p.id; }
    let seen: Player | null = null; for (const q of ps) if (this.canSee(sim, q) && (!seen || dist(this, q) < dist(this, seen))) seen = q;
    if (seen) { if (this.state !== 'hunt' || dist(this, seen) < dist(this, p) - 4) { this.target = seen.id; p = seen; } this.known = { x: seen.x, z: seen.z, lvl: seen.lvl }; this.knownAge = 0; }
    // It always knows where you are. Only something rattling elsewhere, or a hiding place, gets in the way for a while.
    this.decoy -= dt; if (!seen && this.decoy <= 0) { this.known = { x: p.x, z: p.z, lvl: p.lvl }; if (p.hide < 0) this.knownAge = 0; }
    const near = Math.min(...ps.map((q) => q.lvl === this.lvl ? dist(this, q) : 99));
    // Tension rises with closeness and pursuit, and falls slowly. Too much for too long earns a quiet stretch.
    const heat = this.state === 'hunt' || this.state === 'attack' ? 0.03 : near < 14 ? 0.012 : near < 28 ? 0.004 : -0.012; this.tension = clamp(this.tension + heat * dt * (1.5 - bold * 0.7), 0, 1);
    if (this.tension >= 1 && this.state !== 'attack' && this.state !== 'trapped') { this.tension = 0.35; this.calm = this.r.range(10, 19) * (1.4 - bold * 0.75); this.set('retreat', 9); }
    if (this.callT < 0) { this.callT = this.r.range(26, 60); if (this.state === 'distant') sim.sound('rake_far', this.x, this.y + 2, this.z, 1, this.lvl); else if (this.state === 'stalk') sim.sound(this.r.chance(0.6) ? 'twig' : 'rake_breath', this.x, this.y + 0.4, this.z, 0.9, this.lvl); }

    switch (this.state) {
      case 'distant': {
        if (!this.goal || dist(this, this.goal) < 3) { const a = this.r.range(0, 6.28), d = this.r.range(48, 78); this.goal = this.free(sim, p.x + Math.cos(a) * d, p.z + Math.sin(a) * d, 0); }
        if (this.freeze > 0) { this.freeze -= dt; this.face(p, dt * 2.5); } else if (this.goal) { this.go(sim, this.goal, RAKE.walk, dt, false); if (!this.goal || dist(this, this.goal) < 3) this.freeze = this.r.range(3, 7); }
        if (this.t <= 0 && this.calm <= 0) { if (!this.beginLoom(sim, p, bold)) this.set('stalk', this.r.range(10, 20)); } else if (near < 16 && seen) this.set('watch', this.r.range(3, 7));
        break;
      }
      case 'stalk': {
        const at = this.known && this.knownAge < 30 ? this.known : { x: p.x, z: p.z, lvl: p.lvl }, want = 20 - bold * 7; this.crouch = true;
        if (at.lvl !== this.lvl) { this.go(sim, at, RAKE.walk, dt, false); }
        else {
          const d = dist(this, at), seenNow = ps.some((q) => this.seenBy(sim, q, 0.6));
          if (seenNow && d < 26) { this.stare += dt; if (this.stare > 0.8) { this.set('watch', this.r.range(4, 9)); break; } }
          if (d > want + 3) this.go(sim, { x: at.x, z: at.z, lvl: at.lvl }, d > 40 ? RAKE.walk * 1.5 : RAKE.stalk, dt, false, want);
          else { if (!this.goal || dist(this, this.goal) < 1.5) { const a = Math.atan2(this.z - at.z, this.x - at.x) + this.r.range(-1.1, 1.1); this.goal = this.free(sim, at.x + Math.cos(a) * want, at.z + Math.sin(a) * want, this.lvl); } if (this.goal) this.go(sim, this.goal, RAKE.stalk, dt, false); }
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
      case 'hunt': this.hunt(sim, p, bold, dt, seen); break;
      case 'attack': {
        this.face(p, dt * 5); this.windup -= dt;
        if (this.windup <= 0) {
          const hit = p.state === 'alive' && p.lvl === this.lvl && dist(this, p) < RAKE.reach + 0.35 && Math.abs(p.y - this.y) < 1.9; this.cooldown = RAKE.cooldown;
          if (hit) { if (p.hide >= 0) p.hide = -1; sim.hurt(p, RAKE.damage, true); this.tension = Math.min(1, this.tension + 0.12); }
          else sim.sound('rake_swipe', this.x, this.y + 1.4, this.z, 0.8, this.lvl);
          const down = p.state !== 'alive'; if (down || (hit && this.r.chance(sim.night === 1 ? 1 : 0.34 - bold * 0.28))) { this.calm = this.r.range(7, 15) * (1.4 - bold * 0.6); this.set('retreat', 9); } else this.set('hunt', Math.max(8, 26 * bold + 8));
        }
        break;
      }
      case 'retreat': {
        this.crouch = false;
        if (!this.goal || dist(this, this.goal) < 3) { let ax = 0, az = 0; for (const q of ps) { const d = Math.max(2, dist(this, q)); ax += (this.x - q.x) / d / d; az += (this.z - q.z) / d / d; } const a = Math.atan2(az, ax) + this.r.range(-0.5, 0.5); this.goal = this.lvl === 0 ? this.free(sim, clamp(this.x + Math.cos(a) * 45, -HALF + 8, HALF - 8), clamp(this.z + Math.sin(a) * 45, -HALF + 8, HALF - 8), 0) : { ...this.r.pick(TUNNELS), lvl: 1 }; }
        if (this.goal) this.go(sim, this.goal, near < 34 ? RAKE.flee : RAKE.walk, dt, true);
        if (this.t <= 0 && near > 32) this.set('distant', Math.max(this.calm, this.r.range(7, 18) * (1.5 - bold)));
        break;
      }
      case 'trapped': if (this.t <= 0) { this.calm = 10; this.set('retreat', 12); } break;
    }
    if (this.speed > 0.2) { if (Math.hypot(this.x - this.lx, this.z - this.lz) < this.speed * dt * 0.2) this.stuck += dt; else this.stuck = Math.max(0, this.stuck - dt * 2); if (this.stuck > 1.2) { this.path = null; this.goal = this.state === 'hunt' ? this.goal : null; const f = sim.world.nearestFree(this.x + this.r.range(-1, 1), this.z + this.r.range(-1, 1), this.lvl); if (f && !ps.some((q) => this.seenBy(sim, q, 1))) { this.x = f[0]; this.z = f[1]; } this.stuck = 0; } }
    this.lx = this.x; this.lz = this.z;
  }
  /** The first night, walls are worth a lot: it looks in more than it comes in. */
  private indoors(sim: Sim) { const p = sim.players.get(this.target); return !!p && this.sheltered(sim, p); }
  private mayHunt(sim: Sim) { return this.calm <= 0 && (sim.night > 1 || (sim.phaseT > 55 && this.hunts < (this.indoors(sim) ? 1 : 2))); }
  private beginHunt(sim: Sim, rush = false) { this.hunts++; const quiet = rush && this.r.chance(0.45); this.known ??= { x: this.x, z: this.z, lvl: this.lvl }; if (!quiet) sim.sound('rake_roar', this.x, this.y + 1.7, this.z, 1, this.lvl); this.set('hunt', 14 + 26 * boldness(sim.night)); this.checks = []; this.nerve = 0; this.freeze = rush ? 0.3 : 0.55; this.rush = rush ? 5 : 0; }
  /** Standing off and staring: out in the open far away, or right outside a window. */
  loom: { x: number; z: number; win: number; there: boolean; fuse: number; age: number; away: number } | null = null; private rush = 0; private lastWin = -1;
  /** People dread what is far off, unclear and unpredictable more than what is in front of them. So it picks a spot where it can be noticed, and waits. */
  private beginLoom(sim: Sim, p: Player, bold: number): boolean {
    if (p.lvl !== 0 || this.lvl !== 0 || !this.r.chance(0.82)) return false; const b = buildingAt(p.x, p.z), eye = p.y + 1.5; let at: { x: number; z: number; win: number } | null = null;
    const wins: { x: number; z: number; win: number }[] = b ? openings.filter((o) => o.b === b.i && !o.inner && o.kind === 'window').map((o) => ({ x: o.x + o.out[0] * 0.75, z: o.z + o.out[1] * 0.75, win: 1000 + o.id })) : [];
    if (!b) for (const q of sim.build.pieces.values()) if (q.k === 'window' && q.gy === 0) { const x = q.gx * 2 + (q.r === 0 ? 1 : 0), z = q.gz * 2 + (q.r === 0 ? 0 : 1); if (Math.hypot(x - p.x, z - p.z) < 6) wins.push({ x: x + (q.r === 3 ? Math.sign(x - p.x) * 0.8 : 0), z: z + (q.r === 0 ? Math.sign(z - p.z) * 0.8 : 0), win: 10000 + q.id }); }
    const good = wins.filter((w) => w.win !== this.lastWin && sim.world.nearestFree(w.x, w.z, 0, 0.8) && Math.hypot(w.x - p.x, w.z - p.z) < 13); if (good.length) { at = good.filter((w) => sim.world.sees(w.x, this.y + 1.9, w.z, p.x, eye, p.z, 0)).sort(() => this.r.next() - 0.5)[0] ?? this.r.pick(good); this.lastWin = at.win; }
    else if (!b) { const far = 48 * (1 - sim.fog * 0.5); for (let i = 0; i < 18 && !at; i++) { const a = p.yaw + (i < 12 ? this.r.range(-0.75, 0.75) : this.r.range(-3.1, 3.1)), d = this.r.range(Math.min(24, far - 4), far), f = this.free(sim, p.x - Math.sin(a) * d, p.z - Math.cos(a) * d, 0); if (f && Math.hypot(f.x - p.x, f.z - p.z) > 20 && sim.world.sees(f.x, sim.world.floorAt(f.x, f.z, 50, 0) + 2, f.z, p.x, eye, p.z, 0)) at = { x: f.x, z: f.z, win: -1 }; } }
    if (!at) return false; this.set('watch', 60); this.loom = { ...at, there: false, fuse: this.r.range(1.4, 5.5) * (1.2 - bold * 0.5), age: 0, away: 0 }; return true;
  }
  /** Whether anybody could notice it standing at a spot. */
  private noticed(sim: Sim, ps: Player[], x: number, z: number, cone: number) { const y = sim.world.floorAt(x, z, 50, 0) + 1.7; return ps.some((q) => q.lvl === 0 && Math.hypot(x - q.x, z - q.z) < 75 && Math.abs(angDiff(q.yaw, Math.atan2(-(x - q.x), -(z - q.z)))) < cone && sim.world.sees(q.x, q.y + 1.5, q.z, x, y, z, 0)); }
  private looming(sim: Sim, p: Player, bold: number, dt: number, ps: Player[]) {
    const L = this.loom!, d = dist(this, p), inside = L.win >= 0; L.age += dt; this.crouch = false; const seen = this.noticed(sim, ps, this.x, this.z, 0.55), looked = this.noticed(sim, ps, this.x, this.z, 0.32);
    if (!L.there) {
      const left = Math.hypot(L.x - this.x, L.z - this.z); this.crouch = inside && left < 14;
      // Nobody sees it arrive: when no one is looking at either place, it is simply there.
      if (left > 9 && !seen && L.age > 1.5 && d > 16 && !this.noticed(sim, ps, L.x, L.z, 1.05) && (!inside || Math.hypot(L.x - p.x, L.z - p.z) > 2.6)) { const f = sim.world.nearestFree(L.x, L.z, 0, 1.2); if (f) { this.x = f[0]; this.z = f[1]; this.y = sim.world.floorAt(f[0], f[1], 50, 0); this.path = null; } }
      if (Math.hypot(L.x - this.x, L.z - this.z) < (inside ? 0.55 : 2)) { L.there = true; L.age = 0; this.path = null; return; }
      this.go(sim, { x: L.x, z: L.z, lvl: 0 }, left > 20 ? RAKE.walk * 1.9 : inside ? RAKE.stalk * 1.3 : RAKE.walk, dt, false); if (L.age > 16) this.set('stalk', this.r.range(5, 11)); return;
    }
    this.face(p, dt * 4); if (inside) this.clawing = L.win;
    if (inside && !this.sheltered(sim, p)) { if (this.mayHunt(sim)) this.beginHunt(sim, d > 12); else this.set('retreat', 5); return; }
    if (looked) { this.stare += dt; L.away = 0; } else L.away += dt;
    if (d < 7 && !inside) { if (this.mayHunt(sim)) this.beginHunt(sim); else this.set('retreat', 5); return; }
    if (this.stare > L.fuse) {
      // You have been staring back. What it does now is never the same.
      const roll = this.r.next();
      if (this.mayHunt(sim) && roll < 0.34 + bold * 0.42) { if (inside) { sim.sound('rake_knock', L.x, this.y + 1.5, L.z, 1, 0); if (sim.night > 1) sim.damageRef(L.win, 16 + bold * 20, false); this.favor = L.win; this.beginHunt(sim); } else this.beginHunt(sim, true); return; }
      if (roll < 0.75) { L.fuse = 1e9; } else { this.calm = this.r.range(2, 6); this.set('retreat', 4); return; }
    }
    // Looked away: it is closer, or it is gone.
    if (L.fuse > 1e8 && L.away > 0.7) { const f = this.free(sim, this.x + (this.x - p.x) * 0.7, this.z + (this.z - p.z) * 0.7, 0); if (f && !this.noticed(sim, ps, f.x, f.z, 0.9)) { this.x = f.x; this.z = f.z; this.y = sim.world.floorAt(f.x, f.z, 50, 0); } this.set('distant', this.r.range(4, 11)); return; }
    if (!inside && !seen && L.away > 0.9 && d > 13) { this.go(sim, { x: p.x, z: p.z, lvl: 0 }, RAKE.walk * 1.35, dt, false, 12); this.face(p, dt * 6); }
    if (this.stare < 0.2 && L.age > (inside ? 6 : 11) && L.age - dt <= (inside ? 6 : 11)) sim.sound(inside ? 'rake_scratch' : 'twig', this.x, this.y + 1.2, this.z, inside ? 0.55 : 1, 0);
    if (L.age > (inside ? 15 : 26)) { if (inside && this.r.chance(0.5)) this.beginTest(sim, p); else if (this.mayHunt(sim) && this.r.chance(0.4 + bold * 0.5)) this.beginHunt(sim, !inside); else this.set('stalk', this.r.range(6, 14)); }
  }
  /** Seconds it holds still: the moment it spots you, or while it stares from the trees. */
  private freeze = 0;
  private decide(sim: Sim, p: Player, bold: number) {
    const inside = this.sheltered(sim, p), roll = this.r.next();
    if (this.mayHunt(sim) && roll < 0.15 + bold * 0.62) { if (inside && this.r.chance(0.75)) this.beginTest(sim, p); else this.beginHunt(sim); }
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
      if (pick >= 0 && this.mayHunt(sim) && this.r.chance(0.25 + bold * 0.75)) { const w = this.spots.get(pick)!; sim.sound('rake_knock', w.x, this.y + 1.4, w.z, 1, this.lvl); this.beginHunt(sim); this.favor = pick; } else { this.calm = this.r.range(4, 12) * (1.4 - bold); this.set('retreat', 6); }
      return;
    }
    if (dist(this, s) > 1.1) { this.go(sim, { ...s, lvl: this.lvl }, RAKE.stalk * 1.25, dt, false); return; }
    this.nerve += dt; this.face(p, dt * 4); this.clawing = ref;
    if (this.nerve > 0.6 && !this.weak.has(ref)) { this.weak.set(ref, sim.strength(ref)); sim.sound(this.r.chance(0.5) ? 'rake_scratch' : 'rake_knock', s.x, this.y + 1.3, s.z, 1, this.lvl); }
    if (this.nerve > 2.6) { if (sim.night > 1) sim.damageRef(ref, 6 + bold * 14, true); this.next++; this.nerve = 0; this.clawing = -1; }
  }
  /** The weak point found while testing. Paths treat it as cheap. */
  favor = -1;
  private hunt(sim: Sim, p: Player, bold: number, dt: number, seen: Player | null) {
    this.crouch = false; this.clawing = -1; this.rush -= dt; if (this.freeze > 0) { this.freeze -= dt; this.face(p, dt * 9); return; } const base = Math.min(RAKE.huntMax, RAKE.hunt + sim.night * RAKE.huntPerNight), speed = this.rush > 0 && dist(this, p) > 9 ? RAKE.rush : base, k = this.known; if (!k) { this.set('stalk', 12); return; }
    if (p.state === 'alive' && p.lvl === this.lvl && this.cooldown <= 0 && dist(this, p) < RAKE.reach && Math.abs(p.y - this.y) < 1.7 && (seen === p || dist(this, p) < 1.2) && sim.world.sees(this.x, this.y + 1.2, this.z, p.x, p.y + 1, p.z, this.lvl)) { this.set('attack', 0); this.windup = RAKE.windup; sim.sound('rake_attack', this.x, this.y + 1.7, this.z, 1, this.lvl); return; }
    // Bright light makes it hold at the edge for a while. Bolder nights, shorter while.
    const light = p.lvl === this.lvl ? sim.lightAt(p.x, p.z, p.lvl) : 0, beam = this.seenBy(sim, p, 0.28) && p.light && p.bat > 0 && dist(this, p) < (p.gear.flashlight ? 15 : 9);
    if ((light > 0.45 || beam) && dist(this, p) < 9 && seen) { this.lit += dt; if (this.lit < (beam && light < 0.45 ? 1.1 : 4) * (1.25 - bold * 0.85)) { this.face(p, dt * 5); if (dist(this, p) < 5) { const a = Math.atan2(this.z - p.z, this.x - p.x); sim.world.move(this, Math.cos(a) * 1.4 * dt, Math.sin(a) * 1.4 * dt, dt, 0.36, 1.9, 1.1); this.speed = 1.4; } return; } } else this.lit = Math.max(0, this.lit - dt * 0.12);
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
  private free(sim: Sim, x: number, z: number, lvl: Level): Goal | null { const f = sim.world.nearestFree(clamp(x, -HALF + 10, HALF - 10), clamp(z, -HALF + 10, HALF - 10), lvl, 9); return f && !(lvl === 0 && buildingAt(f[0], f[1])) ? { x: f[0], z: f[1], lvl } : null; }
  private face(p: { x: number; z: number }, k: number) { this.yaw += clamp(angDiff(this.yaw, Math.atan2(-(p.x - this.x), -(p.z - this.z))), -k, k); }
  /** Walks toward a goal, taking hatches between levels and breaking through what is in the way when allowed. */
  private go(sim: Sim, g: Goal, speed: number, dt: number, force: boolean, stop = 0) {
    if (g.lvl !== this.lvl) {
      const h = hatches.reduce((a, b) => { const c = (q: typeof a) => (this.lvl ? Math.hypot(this.x - q.bx, this.z - q.bz) + Math.hypot(g.x - q.ax, g.z - q.az) : Math.hypot(this.x - q.ax, this.z - q.az) + Math.hypot(g.x - q.bx, g.z - q.bz)); return c(b) < c(a) ? b : a; });
      const hx = this.lvl ? h.bx : h.ax, hz = this.lvl ? h.bz : h.az; if (Math.hypot(this.x - hx, this.z - hz) > 2.4) { this.go(sim, { x: hx, z: hz, lvl: this.lvl }, speed, dt, force); return; }
      sim.sound('hatch', hx, this.y + 0.5, hz, 1, this.lvl); this.lvl = g.lvl; this.x = this.lvl ? h.bx : h.ax; this.z = this.lvl ? h.bz : h.az; const f = sim.world.nearestFree(this.x, this.z, this.lvl); if (f) [this.x, this.z] = f; this.y = sim.world.floorAt(this.x, this.z, this.lvl ? TUNNEL_Y : 50, this.lvl); sim.sound('hatch', this.x, this.y + 0.5, this.z, 1, this.lvl); this.path = null; return;
    }
    if (stop && dist(this, g) < stop) return;
    this.pathT -= dt; const direct = sim.world.clearLine(this.x, this.z, g.x, g.z, this.lvl); let tx = g.x, tz = g.z;
    if (!direct) {
      if (this.pathT <= 0) { this.pathT = 0.9 + this.r.next() * 0.4; this.path = sim.world.path(this.x, this.z, g.x, g.z, this.lvl, (ref) => force ? (ref === this.favor ? 2 : 6 + sim.strength(ref) / 14) : sim.isOpenable(ref) && !force ? 40 : Infinity, force ? 24000 : 9000, true); }
      const path = this.path; if (!path || !path.length) { this.path = null; if (this.state !== 'hunt') this.goal = null; else if (this.pathT > 0.3) this.pathT = 0.3; return; }
      while (path.length > 1 && (Math.hypot(path[0].x - this.x, path[0].z - this.z) < 0.55)) path.shift();
      const n = path[0]; const refN = path.find((q, i) => i < 3 && q.ref !== undefined && Math.hypot(q.x - this.x, q.z - this.z) < 1.5)?.ref;
      if (refN !== undefined && sim.strength(refN) > 0) { this.face(n, dt * 6); if (!force) { sim.nudgeOpen(refN); return; } this.clawing = refN; this.nerve += 0; sim.damageRef(refN, (RAKE.breakDps + sim.night * RAKE.breakPerNight) * dt, false); return; }
      tx = n.x; tz = n.z; if (Math.hypot(tx - this.x, tz - this.z) < 0.5 && path.length === 1) path.shift();
    }
    const a = Math.atan2(tz - this.z, tx - this.x), left = Math.hypot(tx - this.x, tz - this.z), v = Math.min(speed, left / dt); sim.world.move(this, Math.cos(a) * v * dt, Math.sin(a) * v * dt, dt, 0.36, 1.9, 1.1); this.face({ x: tx, z: tz }, dt * (3 + speed * 1.4)); this.speed = v;
  }
}
