/** Deer and hares. They feed, listen and run, and they know about the Rake long before anyone else does. */
import { BEASTS, BOOST, type GunId, GUNS, PLAYER, UPGRADES } from '../data/balance';
import { Rng, angDiff, clamp, hash } from '../core/rng';
import { CLEARINGS, EDGE, FENCE, PEAKS, type Level, STEEP, buildingAt, groundY, reach, slope, waterDepth } from './layout';
import { type Body, type World, cellOf } from './world';
import type { Player, Sim } from './run';

/** A dead animal on the ground. `left` is 1 until someone has taken the meat. */
export interface Dead { id: number; kind: 0 | 1; x: number; z: number; yaw: number; left: 0 | 1; /** Killed by something with claws. */ torn?: 1 }
interface Spot { x: number; z: number; r: number }
/** s: 0 grazing, 1 walking, 2 head up and frozen, 3 running away. */
export interface Beast extends Body { id: number; kind: 0 | 1; yaw: number; s: 0 | 1 | 2 | 3; t: number; hp: number; home: Spot; /** Where it is going, or what it runs from or stares at. */ tx: number; tz: number; fear: number; head: number; think: number; lag: number; hoof: number; leaving: boolean; far: number }
const OUT: Spot[] = CLEARINGS.filter((c) => reach(c.x, c.z) > FENCE), IN: Spot[] = [...CLEARINGS.filter((c) => reach(c.x, c.z) < FENCE), { x: 64, z: 104, r: 16 }, { x: -62, z: 100, r: 16 }, { x: 100, z: 26, r: 14 }], HOMES = [...OUT, ...IN];
/** Ways to turn when something is in front, the smallest first. */
const TURNS = [0, 0.35, -0.35, 0.75, -0.75, 1.15, -1.15, 1.6, -1.6, 2.2, -2.2, 3.1];
const flat = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z), toward = (b: { x: number; z: number }, x: number, z: number) => Math.atan2(-(x - b.x), -(z - b.z));
/** Ground an animal will set foot on: no walls, trees, steep slopes, deep water or rooms. The grid does not know the banks right at the fence, so those are measured. */
export const roams = (w: World, x: number, z: number) => { const c = cellOf(x, z); if (!w.walkable(c, 0) || w.portals[0].has(c) || buildingAt(x, z, 0.8) || waterDepth(x, z) >= 0.25) return false; const far = reach(x, z), edge = Math.abs(far - FENCE); if (far > EDGE - 3) return false; if (edge > 6 && !PEAKS.some((p) => Math.abs(p.x - x) < 70 && Math.abs(p.z - z) < 70)) return true; const g = slope(x, z); return Math.hypot(g[0], g[1]) < (edge > 6 ? 1.2 : STEEP); };

export class Wild {
  list: Beast[] = []; private r: Rng; private nextId = 1;
  constructor(private seed: number) { this.r = new Rng(hash('wild', seed)); }

  keep() { return { list: this.list, next: this.nextId, r: this.r.at }; }
  wakeFrom(k: ReturnType<Wild['keep']>) { this.list = k.list; this.nextId = k.next; this.r.at = k.r; }

  // ---- coming and going
  /** Brings the numbers up to a full day's worth. Nothing appears close to a player. */
  morning(sim: Sim) {
    const r = new Rng(hash('beasts', this.seed, sim.night)), out = r.shuffle([...OUT]), inn = r.shuffle([...IN]); for (const b of this.list) b.leaving = false;
    for (const kind of [0, 1] as const) { let n = BEASTS[kind].day - this.list.filter((b) => b.kind === kind).length, g = kind; while (n > 0) { const h = g % 2 ? inn[(g >> 1) % inn.length] : out[(g >> 1) % out.length]; for (let i = kind ? 1 : 2; i > 0 && n > 0; i--, n--) this.add(sim, kind, h, r); g++; } }
  }
  /** Most of them bed down somewhere at dusk. The ones near a player walk off first. */
  evening() { for (const kind of [0, 1] as const) this.r.shuffle(this.list.filter((b) => b.kind === kind)).slice(BEASTS[kind].night).forEach((b) => { b.leaving = true; }); }
  private add(sim: Sim, kind: 0 | 1, home: Spot, r: Rng) {
    const ps = sim.living(); for (let i = 0; i < 60; i++) { const h = i < 30 ? home : r.pick(HOMES), a = r.range(0, 6.283), d = r.range(0, h.r * 0.85), x = h.x + Math.cos(a) * d, z = h.z + Math.sin(a) * d; if (!roams(sim.world, x, z) || ps.some((p) => Math.hypot(p.x - x, p.z - z) < 55)) continue;
      const yaw = r.range(-3.1, 3.1); this.list.push({ id: this.nextId++, kind, x, z, y: groundY(x, z), vy: 0, lvl: 0 as Level, ground: true, yaw, s: 0, t: r.range(1, 9), hp: BEASTS[kind].hp, home: h, tx: x, tz: z, fear: 0, head: yaw, think: r.range(0, 0.2), lag: 0, hoof: 0, leaving: false, far: 0 }); return; }
  }

  // ---- fright
  /** How far away this player is noticed. Standing still or creeping, not far. Running, very far. */
  private notice(sim: Sim, p: Player) { const quiet = (1 - UPGRADES.quiet.per * p.up.quiet) * p.mods.noise, v = p.speed; return (p.stance ? 5 + v * 3 : 8 + v * 4 + (v > 3.5 ? 11 : 0)) * quiet * (p.boost.scent ? BOOST.scent : 1) * (1 - sim.rain * 0.25) * (sim.phase === 'night' ? p.light ? 1.25 : 0.85 : 1) * (buildingAt(p.x, p.z) ? 0.5 : 1); }
  bolt(sim: Sim, b: Beast, x: number, z: number, t: number, lead = true) {
    const was = b.s; b.tx = x; b.tz = z; b.t = was === 3 ? Math.max(b.t, t) : t; b.fear = 1; b.s = 3; if (was === 3) return; b.think = 0; b.hoof = 0; b.head = toward(b, x, z) + Math.PI + this.r.range(-0.4, 0.4);
    if (!lead) return; if (!b.kind) sim.sound('deer_alarm', b.x, b.y + 1.1, b.z, 1, 0); for (const q of this.list) if (q !== b && q.kind === b.kind && q.s !== 3 && flat(q, b) < 18) this.bolt(sim, q, x, z, t * this.r.range(0.8, 1.2), false);
  }
  /** A gunshot or a falling tree empties the woods. Smaller noises make heads come up. */
  hear(sim: Sim, x: number, z: number, lvl: Level, r: number, pid: number) {
    if (lvl) return; const big = r >= 60; if (!big && pid < 0) return;
    for (const b of this.list) { const d = Math.hypot(b.x - x, b.z - z); if (big) { if (d < r * 1.2) this.bolt(sim, b, x, z, this.r.range(9, 15), d < 60); continue; } if (d > r || b.s === 3) continue; b.fear += d < r * 0.5 ? 0.45 : 0.2; if (b.fear >= 1) this.bolt(sim, b, x, z, this.r.range(5, 8)); else this.look(b, x, z); }
  }
  private look(b: Beast, x: number, z: number) { b.s = 2; b.t = this.r.range(2.5, 5); b.tx = x; b.tz = z; }
  private sense(sim: Sim, b: Beast, ps: Player[], dt: number) {
    const B = BEASTS[b.kind], k = sim.rake; b.far = 1e3; for (const p of ps) b.far = Math.min(b.far, flat(b, p));
    if (k.active && !k.lvl) { const d = flat(b, k) * (k.prey >= 0 ? 7 : k.crouch ? 2.6 : 1); if (d < B.rake) { this.bolt(sim, b, k.x, k.z, this.r.range(6, 10)); b.tx = k.x; b.tz = k.z; return; } if (d < B.rake * 1.35 && b.s !== 3) { this.look(b, k.x, k.z); return; } }
    let calm = true; for (const p of ps) { if (p.hide >= 0 || b.far > 60) continue; const d = flat(b, p), reach = this.notice(sim, p) * B.ears; if (d > reach) continue; calm = false; if (b.s === 3) { b.tx = p.x; b.tz = p.z; b.t = Math.max(b.t, 1.5); continue; } if (d < reach * 0.45) { this.bolt(sim, b, p.x, p.z, this.r.range(5, 8)); return; } if (p.speed > 0.3) b.fear += (0.2 + 0.8 * (1 - d / reach)) * (p.stance ? 0.6 : 1.5) * dt; else b.fear = Math.max(0, b.fear - 0.05 * dt); if (b.fear >= 1) { this.bolt(sim, b, p.x, p.z, this.r.range(5, 8)); return; } this.look(b, p.x, p.z); }
    if (calm && b.s !== 3) b.fear = Math.max(0, b.fear - 0.12 * dt);
  }

  // ---- every step
  update(sim: Sim, dt: number) {
    const ps = sim.living().filter((p) => !p.lvl); let gone = false;
    for (const b of this.list) { b.lag += dt; if (b.far > 140 && b.lag < 0.2) continue; const d = b.lag; b.lag = 0; this.live(sim, b, ps, d); if (b.leaving && b.far > 75) gone = true; }
    if (gone) this.list = this.list.filter((b) => !b.leaving || b.far <= 75);
  }
  private live(sim: Sim, b: Beast, ps: Player[], dt: number) {
    const w = sim.world, B = BEASTS[b.kind]; b.t -= dt; b.think -= dt; const think = b.think <= 0; if (think) { b.think = 0.2; this.sense(sim, b, ps, 0.2); }
    if (!b.ground) w.move(b, 0, 0, dt, B.size, B.tall); if (b.s === 0) { if (b.t <= 0) this.stroll(sim, b); return; }
    if (b.s === 2) { this.turn(b, toward(b, b.tx, b.tz), dt * 5); if (b.t <= 0) { b.s = 0; b.t = this.r.range(2, 6); } return; }
    if (b.s === 1) {
      if (b.t <= 0 || Math.hypot(b.tx - b.x, b.tz - b.z) < 0.7) { b.s = 0; b.t = this.r.range(4, 13); return; } if (think) { const a = this.steer(w, b, toward(b, b.tx, b.tz), 2); if (a === null) { b.s = 0; b.t = this.r.range(1, 4); return; } b.head = a; }
      this.turn(b, b.head, dt * 3); if (!this.step(w, b, B.walk * dt, dt)) b.t -= dt * 4; return;
    }
    if (b.t <= 0) { b.s = 2; b.t = this.r.range(3, 6); b.fear = 0.35; b.home = HOMES.reduce((p, q) => flat(p, b) < flat(q, b) ? p : q); return; }
    if (think) { const want = toward(b, b.tx, b.tz) + Math.PI, a = this.steer(w, b, b.head + clamp(angDiff(b.head, want), -0.5, 0.5), 5) ?? this.steer(w, b, want, 1.5); b.head = a ?? this.r.range(-3.1, 3.1); }
    if ((b.hoof -= dt) <= 0) { b.hoof = b.kind ? this.r.range(0.9, 1.2) : this.r.range(1.1, 1.4); if (b.far < 90) sim.sound(b.kind ? 'hare_run' : 'deer_run', b.x, b.y + 0.2, b.z, 1, 0); }
    this.turn(b, b.head, dt * 8); if (!this.step(w, b, B.run * dt, dt)) b.think = Math.min(b.think, 0.05);
  }
  private stroll(sim: Sim, b: Beast) {
    const back = flat(b, b.home) > b.home.r, a = back ? Math.atan2(b.home.z - b.z, b.home.x - b.x) + this.r.range(-0.6, 0.6) : this.r.range(0, 6.283), d = this.r.range(3, back ? 16 : 9), x = b.x + Math.cos(a) * d, z = b.z + Math.sin(a) * d; if (!roams(sim.world, x, z)) { b.t = this.r.range(0.5, 2); return; }
    b.s = 1; b.tx = x; b.tz = z; b.t = d / BEASTS[b.kind].walk + 3; b.head = b.yaw; if (b.far < 35 && this.r.chance(0.3)) sim.sound('rustle', b.x, b.y + 0.3, b.z, b.kind ? 0.6 : 0.9, 0);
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
