/** What this device knows. Predicts its own movement and smooths everyone else's. */
import { VAN_REF, vanBoxes } from '../sim/van';
import { type ClassId, type Look } from '../data/looks';
import { fullHealth, perk } from '../data/perks';
import { PROTOCOL } from '../config';
import { BOOST, SURVIVAL, breath, type Upgrades, type Gear } from '../data/balance';
import { angDiff, lerp } from '../core/rng';
import { World } from '../sim/world';
import { Build, blocksPath, pieceBoxes, type Piece } from '../sim/building';
import { JUNK_REF, junkBoxes } from '../sim/goods';
import { boulders, openings, trees, type Box } from '../sim/layout';
import { type Input, type Mover, stepMover } from '../sim/move';
import type { Cmd, SimEvent } from '../sim/run';
import { fromHost, type Bag, type Me, type BeastView, type Fast, type LobbyPlayer, type PlayerView, type RakeView, type Self, type Slow, type ToHost } from './protocol';

export interface Uplink { send(m: ToHost, fast?: boolean): void; close(): void }
interface Snap { at: number; f: Fast }
export class Client {
  /** Whether people can hurt each other in this group. */ ff = true; id = 0; seed = 0; lobbyList: LobbyPlayer[] = []; hostId = 1; started = false; refused = ''; ended: number | null = null; /** The person running the game put it away for now. */ resting = false; /** Came back into a run that was already going. */ back = false; /** New to a run that was already going. */ late = false; moved: { code: string; host: number; open: boolean } | null = null; closed = false;
  world = new World(); build = new Build(); fast: Fast | null = null; slow: Slow | null = null; private bag: Bag | null = null; me: Self | null = null; self: Mover; events: SimEvent[] = []; ping = 0; slowRev = 0; bad = 0;
  private snaps: Snap[] = []; private pending: Input[] = []; private seq = 1; private outT = 0; private out: Input[] = []; private offset: number | null = null; private pingT = 0; private solid = new Map<number, string>(); errX = 0; errY = 0; errZ = 0; private delay = 0.1; private jitter = 0.02;
  constructor(private up: Uplink, private now: () => number, staminaLevel = 0, private single = false) { this.self = { x: 0, y: 0, z: 0, vy: 0, lvl: 0, ground: true, yaw: 0, pitch: 0, stance: 0, stam: 1, food: 1, tired: false, speed: 0, staminaLevel }; }
  hello(name: string, look: Look, cls: ClassId, score: number, phone: boolean, token: string) { this.cls = cls; this.up.send({ t: 'hello', v: PROTOCOL, name, look, cls, score, phone, token }); }
  private cls: ClassId = 'caretaker';
  /** Changing clothes or jobs while waiting around the fire. */
  wear(look: Look, cls: ClassId) { this.cls = cls; this.up.send({ t: 'wear', look, cls }); }
  /** Mine, as the host has it. */
  get mods() { return perk(this.lobbyList.find((p) => p.id === this.id)?.cls ?? this.cls); }
  gear(gear: Gear, up: Upgrades) { this.up.send({ t: 'gear', gear, up }); this.self.staminaLevel = up.stamina; }
  /** Told about everything you do, so your hands can show it at once. */ onCmd: ((c: Cmd) => void) | null = null;
  cmd(c: Cmd) { this.onCmd?.(c); this.flushInputs(); this.up.send({ t: 'cmd', c }); }
  /** The run is over for everyone and the group stays together: back to an empty ranch, with the same line to the same people. */
  private vanKey = '';
  private renew(seed: number) { this.vanKey = ''; this.seed = seed; this.started = this.back = this.late = false; this.renewed = true; this.ended = null; this.world = new World(); this.build = new Build(); this.fast = null; this.slow = null; this.bag = null; this.me = null; this.events = []; this.slowRev = 0; this.snaps = []; this.pending = []; this.out = []; this.seq = 1; this.offset = null; this.solid.clear(); this.gone.clear(); this.errX = this.errY = this.errZ = 0; }
  /** Set when a new round was called. Whoever looks after this client clears it. */ renewed = false;
  /** Keeps the line open while its owner looks at another page. */
  idle(dt: number) { this.events = []; if ((this.pingT -= dt) < 0) { this.pingT = 1; this.up.send({ t: 'ping', n: this.now() }, true); } }
  bye() { this.up.send({ t: 'bye' }); this.up.close(); }
  relink(up: Uplink) { this.up = up; this.closed = false; this.seq = 1; this.pending = []; this.out = []; this.offset = null; this.snaps = []; }
  receive(raw: unknown) {
    const m = fromHost(raw); if (!m) { this.bad++; return; }
    switch (m.t) {
      case 'welcome': this.id = m.id; this.seed = m.seed; if (m.running) { this.started = true; if (!this.fast) { this.back = !m.late; this.late = m.late; } } break; case 'lobby': this.ff = m.ff; this.lobbyList = m.players; this.hostId = m.host; break; case 'start': this.seed = m.seed; this.started = true; break; case 'no': this.refused = m.why; break; case 'move': this.moved = m; break; case 'end': this.ended = m.share; break; case 'rest': this.resting = true; break; case 'again': this.renew(m.seed); break;
      case 'ev': this.events.push(...m.list); break; case 'pong': this.ping = lerp(this.ping || this.now() - m.n, this.now() - m.n, 0.3); break;
      case 'bag': this.bag = m.bag; if (this.fast) this.me = { ...this.fast.me, ...m.bag }; break;
      case 'slow': { if (m.rev < this.slowRev) break; const all = { ...this.slow, ...m } as Slow; this.slowRev = m.rev; if (all.doors && all.pieces && all.plots) this.applySlow(this.slow = all); break; }
      case 'fast': {
        if (!this.bag || (this.fast && m.n <= this.fast.n)) return; const first = !this.me; this.fast = m; this.me = { ...m.me, ...this.bag }; { const v = m.van, k = v && v[3] < 3 ? v.join() : ''; if (k !== this.vanKey) { this.vanKey = k; this.world.setSolid(VAN_REF, k ? vanBoxes(v![0], v![1], v![2]) : null, false); } } const at = m.n * (this.single ? 1 / 30 : 1 / 15), off = this.now() / 1000 - at; if (this.offset === null) this.offset = off; else { this.jitter = lerp(this.jitter, Math.abs(off - this.offset), 0.05); this.offset = off < this.offset ? lerp(this.offset, off, 0.2) : lerp(this.offset, off, 0.02); } this.delay = this.single ? 0.04 : 0.075 + Math.min(0.2, this.jitter * 2.2); this.snaps.push({ at, f: m }); if (this.snaps.length > 40) this.snaps.shift(); this.reconcile(m.me, first); break;
      }
    }
  }
  /** Start from where the host says we are, then replay the inputs it has not seen yet. */
  private reconcile(me: Me, first: boolean) {
    const p = this.self, ox = p.x, oy = p.y, oz = p.z, ol = p.lvl; this.pending = this.pending.filter((i) => i.s > me.ack); const yaw = p.yaw, pitch = p.pitch, stance = p.stance, speed = p.speed;
    p.x = me.x; p.y = me.y; p.z = me.z; p.vy = me.vy; p.lvl = me.lvl; p.ground = me.ground; p.stam = me.stam; p.tired = me.tired; p.food = me.food; p.rest = breath(me.warm, me.hot, !!me.boost.fresh) * (me.food <= 0 && me.hp < fullHealth(this.mods, {}) - 0.6 ? SURVIVAL.mendBreath : 1); p.ease = me.boost.run ? BOOST.run : 1; p.laden = !!me.carry; p.pace = this.mods.pace;
    if (me.st === 'alive' && me.hide < 0) for (const i of this.pending) stepMover(this.world, p, i);
    if (!first) { p.yaw = yaw; p.pitch = pitch; } p.stance = stance; p.speed = speed; const jump = first || ol !== p.lvl || Math.hypot(ox - p.x, oz - p.z) > 2.5; if (jump) { this.errX = this.errY = this.errZ = 0; } else { this.errX += ox - p.x; this.errY += oy - p.y; this.errZ += oz - p.z; }
  }
  /** Trees and boulders that no longer block the way. */
  private gone = new Set<number>();
  private applySlow(s: Slow) {
    const seen = new Set<number>(); const set = (ref: number, key: string, make: () => Box[] | null, path = true) => { seen.add(ref); if (this.solid.get(ref) === key) return; this.solid.set(ref, key); this.world.setSolid(ref, make(), path); };
    s.doors.forEach((d, i) => { const o = openings[i]; if (!o) return; const solid = o.kind === 'window' ? d.hp > 0 || d.barr > 0 : (!d.open && d.hp > 0) || d.barr > 0; set(1000 + i, solid ? 'y' : 'n', () => { if (!solid) return null; const t = 0.06, w = o.w / 2; return [o.axis === 'x' ? { x0: o.x - w, x1: o.x + w, z0: o.z - t, z1: o.z + t, y0: o.y, y1: o.y + o.h, lvl: 0, mat: 'door', see: o.kind === 'window' } : { x0: o.x - t, x1: o.x + t, z0: o.z - w, z1: o.z + w, y0: o.y, y1: o.y + o.h, lvl: 0, mat: 'door', see: o.kind === 'window' }]; }); });
    for (const f of s.felled) if (!this.gone.has(f.i)) { this.gone.add(f.i); const b = trees[f.i].box; if (b) this.world.clear(b); } s.rocks.forEach((q, i) => { if (q <= 0 && !this.gone.has(-1 - i)) { this.gone.add(-1 - i); this.world.clear(boulders[i].box); } });
    for (const p of s.pieces) set(10000 + p.id, p.open ? 'o' : 'c', () => { const b = pieceBoxes(p as Piece); return b.length ? b : null; }, blocksPath(p.k)); for (const j of s.junk) set(JUNK_REF + j.id, `${j.x},${j.y},${j.z},${j.r}`, () => junkBoxes(j)); for (const r of [...this.solid.keys()]) if (!seen.has(r)) { this.world.setSolid(r, null); this.solid.delete(r); } this.build.load(s.pieces as Piece[]);
  }
  /** Moves right away on this device, and tells the host. */
  move(i: Omit<Input, 's'>): boolean {
    this.pingT -= i.dt; if (this.pingT < 0) { this.pingT = 1; this.up.send({ t: 'ping', n: this.now() }, true); }
    const k = Math.exp(-i.dt * 12); this.errX *= k; this.errY *= k; this.errZ *= k; if (!this.me || !this.fast) return false; let ran = false; const q: Input = { ...i, s: this.seq++, mx: Math.round(i.mx * 100) / 100, mz: Math.round(i.mz * 100) / 100, yaw: Math.round(i.yaw * 1e4) / 1e4, pitch: Math.round(i.pitch * 1e4) / 1e4, dt: Math.min(0.1, i.dt) };
    if (this.me.st === 'alive' && this.me.hide < 0) { ran = stepMover(this.world, this.self, q); this.pending.push(q); if (this.pending.length > 200) this.pending.shift(); } else { this.self.yaw = q.yaw; this.self.pitch = q.pitch; this.self.speed = 0; }
    this.out.push(q); this.outT -= i.dt; if (this.outT <= 0 || this.out.length > 8) this.flushInputs(); return ran;
  }
  private flushInputs() { if (!this.out.length) return; this.outT = this.single ? 0 : 1 / 30; this.up.send({ t: 'in', list: this.out }); this.out = []; }
  get eyeX() { return this.self.x + this.errX; } get eyeY() { return this.self.y + this.errY; } get eyeZ() { return this.self.z + this.errZ; }
  /** Everyone else, drawn slightly in the past so movement stays smooth. */
  view(): { players: PlayerView[]; rake: RakeView; beasts: BeastView[] } | null {
    /* Right after a lost line is back there is nothing to draw yet. */ if (!this.fast || !this.snaps.length) return null; const t = this.now() / 1000 - (this.offset ?? 0) - this.delay; let a = this.snaps[0], b = this.snaps[this.snaps.length - 1]; for (let i = this.snaps.length - 1; i > 0; i--) if (this.snaps[i - 1].at <= t) { a = this.snaps[i - 1]; b = this.snaps[i]; break; }
    const k = b.at > a.at ? Math.min(1.15, Math.max(0, (t - a.at) / (b.at - a.at))) : 1, mix = <T extends { x: number; y: number; z: number; yaw: number; lvl: number }>(p: T, q: T): T => p.lvl !== q.lvl || Math.hypot(p.x - q.x, p.z - q.z) > 4 ? q : { ...q, x: lerp(p.x, q.x, k), y: lerp(p.y, q.y, k), z: lerp(p.z, q.z, k), yaw: p.yaw + angDiff(p.yaw, q.yaw) * k };
    return { players: b.f.players.map((q) => { const p = a.f.players.find((w) => w.id === q.id); return p ? mix(p, q) : q; }), rake: mix(a.f.rake, b.f.rake), beasts: b.f.beasts.map((q) => { const p = a.f.beasts.find((w) => w.id === q.id); return p && Math.hypot(p.x - q.x, p.z - q.z) < 6 ? { ...q, x: lerp(p.x, q.x, k), z: lerp(p.z, q.z, k), yaw: p.yaw + angDiff(p.yaw, q.yaw) * k } : q; }) };
  }
}
