/** Runs the world for everyone. In single player it has exactly one guest: the same device. */
import { WEAR } from '../data/looks';
import { MOST_PLAYERS, MOST_RELAYED, OLDEST_RUN, PROTOCOL } from '../config';
import { JUNK_IDS, NO_GEAR, NO_UPGRADES, RECIPES } from '../data/balance';
import { GONE, MAP_KEY, Sim, type KeptSim, type Player } from '../sim/run';
import { RAKE_STATES } from '../sim/rake';
import { fromClient, type Bag, type LobbyPlayer, type Me, type Slow, type ToClient } from './protocol';
import { vanAt, vanStock } from '../sim/van';
import { shopOpen } from '../sim/bunker';

import { nearby } from '../sim/goods';

/** One connected device. `fast` messages may be lost; everything else must arrive in order. */
export interface Link { send(m: ToClient, fast?: boolean): void; close(): void; /** Called once it is known that this device is reached through a relay. */ onRelay?: () => void }
interface Guest { /** What this device was last told, part by part, so only what changed goes out again. */ told: Map<string, string>; id: number; link: Link | null; token: string; lobby: LobbyPlayer; rev: number; gear: typeof NO_GEAR; up: typeof NO_UPGRADES; strikes: number; /** Came while the run was going and is not in it yet: seconds to wait, so there is time to see whether they need the relay. */ late?: number; packed?: boolean }
const r2 = (v: number) => Math.round(v * 100) / 100, r3 = (v: number) => Math.round(v * 1000) / 1000;
export const SNAP = 1 / 15;
/** A whole run, written down. */
export interface Kept { v: number; map: string; at: number; code: string; single: boolean; host: number; ff?: boolean; next: number; guests: { id: number; token: string; lobby: LobbyPlayer; gear: typeof NO_GEAR; up: typeof NO_UPGRADES }[]; sim: KeptSim }
/** Whether something read back from storage is a run that this version can go on with. */
export function goodRun(k: unknown): k is Kept { const q = k as Kept; return !!q && typeof q === 'object' && q.v >= OLDEST_RUN && q.v <= PROTOCOL && q.map === MAP_KEY && Array.isArray(q.guests) && q.guests.length > 0 && !!q.sim && Array.isArray(q.sim.players) && q.sim.players.length > 0; }

const RELAY_FULL = 'More than four people can only play when everyone connects directly, as on the same Wi-Fi.';
export class Host {
  sim: Sim | null = null; guests: Guest[] = []; private nextId = 1; private acc = 0; private n = 0; private snapT = 0; private revT = 0; hostId = 1;
  constructor(public seed: number, private single = false) {}
  get running() { return !!this.sim; }
  /** Who still takes up a place: anyone with a line open, and anyone still on the ranch. */
  private there(g: Guest) { const p = this.sim?.players.get(g.id); return !!g.link || p?.state === 'alive' || p?.state === 'down'; }
  get taken() { return this.guests.filter((g) => this.there(g)).length; }
  /** Whether somebody new could come in right now. */
  get room() { return !this.single && !this.sim?.over && this.taken < (this.guests.some((g) => g.link && g.lobby.relay) ? MOST_RELAYED : MOST_PLAYERS); }
  keep(code = ''): Kept | null { const s = this.sim; if (!s || s.over) return null; return { v: PROTOCOL, map: MAP_KEY, at: Date.now(), code, single: this.single, host: this.hostId, ff: this.ff, next: this.nextId, guests: this.guests.filter((g) => s.players.has(g.id)).map(({ id, token, lobby, gear, up }) => ({ id, token, lobby, gear, up })), sim: s.keep() }; }
  /** Opens a kept run again. Everyone is away until their device says hello, and they get longer than usual to do it. */
  static from(k: Kept): Host { const h = new Host(k.sim.seed, k.single); h.nextId = k.next; h.hostId = k.host; h.guests = k.guests.map((g) => ({ ...g, gear: { ...NO_GEAR, ...g.gear }, up: { ...NO_UPGRADES, ...g.up }, link: null, rev: -1, strikes: 0, told: new Map() })); h.sim = Sim.from(k.sim); h.ff = k.ff ?? true; for (const p of h.sim.players.values()) { p.gone = true; p.goneT = GONE - 900; } return h; }
  /** The group stops here for now. Nobody is paid, because everyone can come back to it. */
  rest() { for (const g of this.guests) if (g.id !== this.hostId) { g.link?.send({ t: 'rest' }); g.link?.close(); } }
  /** Returns the handler for messages coming from this device. */
  connect(link: Link): { receive(raw: unknown): void; dropped(): void } {
    let g: Guest | null = null;
    return {
      receive: (raw) => {
        const m = fromClient(raw); if (!m) { if (g) g.strikes++; return; }
        if (m.t === 'hello') {
          if (g) return; if (m.v !== PROTOCOL) { link.send({ t: 'no', why: m.v < PROTOCOL ? 'Your game is older than theirs. Update it from the front page, or get the newest app from the website.' : 'Their game is older than yours. Ask them to update, or to reload the website.' }); return; }
          /* A device can be back before its old line is seen to be gone. During a run it is still the same person, so the new line takes over. */ const back = this.guests.find((q) => q.token === m.token && (!q.link || this.running) && m.token.length > 8);
          if (back) { const old = back.link; g = back; g.link = link; old?.close(); g.rev = -1; g.told.clear(); const p = this.sim?.players.get(g.id); if (p) { p.gone = false; p.goneT = 0; p.ack = 0; } }
          else { if (this.sim?.over) { link.send({ t: 'no', why: 'Their run is just ending. Try again in a moment.' }); return; } if (this.taken >= MOST_PLAYERS) { link.send({ t: 'no', why: 'That game is full (8 players).' }); return; } if (this.taken >= MOST_RELAYED && this.guests.some((q) => q.link && q.lobby.relay)) { link.send({ t: 'no', why: RELAY_FULL }); return; }
            if (this.running) { this.guests = this.guests.filter((q) => { if (this.there(q)) return true; this.sim!.forget(q.id); return false; }); }
            const color = this.freeCoat(m.look.coat); const id = this.nextId++; g = { told: new Map(), id, link, token: m.token, rev: -1, gear: { ...NO_GEAR }, up: { ...NO_UPGRADES }, strikes: 0, lobby: { id, name: m.name, color, look: { ...m.look, coat: color }, cls: m.cls, score: m.score, phone: m.phone, ready: false, relay: false }, ...(this.running ? { late: this.taken >= MOST_RELAYED ? 3 : 0 } : {}) }; this.guests.push(g); }
          g.lobby = { ...g.lobby, relay: false }; link.onRelay = () => { if (g && g.link === link && !g.lobby.relay) { if ((!this.running || g.late !== undefined) && this.taken > MOST_RELAYED && g.id !== this.hostId) { const out = g; g = null; link.send({ t: 'no', why: RELAY_FULL }); this.leave(out, true); return; } g.lobby = { ...g.lobby, relay: true }; this.lobby(); } }; link.send({ t: 'welcome', id: g.id, seed: this.seed, running: this.running, late: g.late !== undefined }); this.lobby(); return;
        }
        if (!g || g.link !== link) return; const p = this.sim?.players.get(g.id); if (m.t === 'gear' && g.late !== undefined) { g.gear = m.gear; g.up = m.up; g.packed = true; return; }
        if (m.t === 'wear' && !this.running) { const color = this.freeCoat(m.look.coat, g); g.lobby = { ...g.lobby, color, look: { ...m.look, coat: color }, cls: m.cls }; this.lobby(); } else if (m.t === 'gear' && !this.running) { g.gear = m.gear; g.up = m.up; g.lobby.ready = true; this.lobby(); } else if (m.t === 'in' && p) for (const i of m.list) this.sim!.input(g.id, i); else if (m.t === 'cmd' && p) this.sim!.command(g.id, m.c); else if (m.t === 'ping') link.send({ t: 'pong', n: m.n }, true); else if (m.t === 'bye') this.leave(g, true);
      },
      dropped: () => { if (g && g.link === link) this.leave(g, false); },
    };
  }
  /** Everyone gets a coat of their own color, so nobody is mixed up in the dark. */
  private freeCoat(want: number, me?: Guest) { const n = WEAR.coat.list.length; while (this.guests.some((q) => q !== me && q.lobby.color === want)) want = (want + 1) % n; return want; }
  private leave(g: Guest, forGood: boolean) { g.link = null; const p = this.sim?.players.get(g.id); if (!this.running || !p) { this.guests = this.guests.filter((q) => q !== g); this.lobby(); } else if (p) { p.gone = true; p.goneT = forGood ? GONE - 10 : Math.min(0, p.goneT); } }
  lobby() { this.all({ t: 'lobby', players: this.guests.map((g) => g.lobby), host: this.hostId, ff: this.ff }); }
  private _ff = true; /** Whether people can hurt each other. */ get ff() { return this._ff; } set ff(v: boolean) { this._ff = v; if (this.sim) this.sim.ff = v; }
  private all(m: ToClient, fast = false) { for (const g of this.guests) g.link?.send(m, fast); }
  start() { if (this.running) return; this.sim = new Sim(this.seed); this.sim.ff = this.ff; for (const g of this.guests) this.sim.addPlayer(g.id, { name: g.lobby.name, color: g.lobby.color, gear: g.gear, up: g.up, cls: g.lobby.cls }); this.all({ t: 'start', seed: this.seed }); this.flush(true); }
  /** Everyone is out, one way or another. Those still connected are the group for the next run. Nobody is ready until their device has sent what it packed. */
  again(seed: number) { this.sim = null; this.seed = seed; this.acc = 0; this.guests = this.guests.filter((g) => g.link); for (const g of this.guests) { g.rev = -1; g.told.clear(); g.gear = { ...NO_GEAR }; delete g.late; g.lobby = { ...g.lobby, ready: false }; } this.all({ t: 'again', seed }); this.lobby(); }
  handOver(code: string, host: number, open = false) { this.all({ t: 'move', code, host, open }); }
  /** Called when the host quits on purpose: everyone still in gets their share as of the last sunrise. */
  end() { const s = this.sim; if (s) { const all = s.inRun().map((p) => p.id); for (const g of this.guests) if (g.id !== this.hostId) g.link?.send({ t: 'end', share: s.pot.safe(g.id, all) }); } for (const g of this.guests) if (g.id !== this.hostId) g.link?.close(); }
  update(dt: number) {
    const s = this.sim; if (!s) return; for (const g of this.guests) if (g.late !== undefined && g.link && g.packed && !s.over && (g.late -= dt) <= 0) { delete g.late; s.joinLate(g.id, { name: g.lobby.name, color: g.lobby.color, gear: g.gear, up: g.up, cls: g.lobby.cls }); g.rev = -1; g.told.clear(); this.revT = 0; } this.acc = Math.min(0.5, this.acc + dt); while (this.acc >= 1 / 30) { s.update(1 / 30); this.acc -= 1 / 30; }
    if (s.events.length) { for (const g of this.guests) { const list = s.events.filter((e) => e.to === undefined || e.to === g.id); if (list.length) g.link?.send({ t: 'ev', list }); } s.events = []; }
    this.snapT -= dt; if (this.snapT <= 0) { this.snapT = Math.max(this.snapT + (this.single ? 1 / 30 : SNAP), 0); this.flush(false); }
  }
  private flush(force: boolean) {
    const s = this.sim!; this.n++; this.revT -= SNAP;
    const players = [...s.players.values()].map((p) => ({ id: p.id, name: p.name, color: p.color, x: r3(p.x), y: r3(p.y), z: r3(p.z), lvl: p.lvl, yaw: r3(p.yaw), pitch: r3(p.pitch), speed: r2(Math.min(9, p.speed)), st: p.state, crouch: p.stance === 1, light: p.light, good: p.gear.flashlight > 0, held: p.carry ? 12 + JUNK_IDS.indexOf(p.carry) : p.tool ? 3 + p.tool : p.held > 3 ? p.held + 3 : p.held, hide: p.hide >= 0, downT: r2(p.downT), gone: p.gone, bat: r2(p.bat) }));
    const k = s.rake, rake = { x: r3(k.x), y: r3(k.y), z: r3(k.z), yaw: r3(k.yaw), lvl: k.lvl, s: RAKE_STATES.indexOf(k.shown), speed: r2(k.speed), crouch: k.crouch, claw: k.climb ? k.climb.t / k.climb.time < 0.5 : k.clawing >= 0 || k.caughtAt > 0 };
    const herd = s.wild.list.map((b) => ({ id: b.id, kind: b.kind, x: r2(b.x), z: r2(b.z), yaw: r2(b.yaw), s: b.s })), alive = s.living(), near = (p: Player) => { const eyes = p.state === 'alive' ? [p] : alive; return herd.filter((b) => eyes.some((q) => !q.lvl && Math.hypot(q.x - b.x, q.z - b.z) < 130)); };
    const all = s.inRun().map((p) => p.id); let slow: [string, unknown, string][] | null = null;
    const V = s.van && s.van.s ? vanAt(s.van) : null, van: [number, number, number, number] | null = V ? [r2(V.x), r2(V.z), r3(V.yaw), s.van!.s] : null;
    for (const g of this.guests) { if (!g.link) continue; const p = s.players.get(g.id); if (!p) continue; const bag = bagOf(p, s), was = JSON.stringify(bag); if (g.told.get('bag') !== was) { g.told.set('bag', was); g.link.send({ t: 'bag', bag }); } g.link.send({ t: 'fast', n: this.n, seed: this.seed, night: s.night, phase: s.phase, pt: r2(s.phaseT), pot: s.pot.total, sun: s.pot.safe(p.id, all), quiet: r2(s.quiet), rev: s.rev, players, rake, beasts: near(p), van, me: view(p, s), over: s.over }, true); if ((g.rev !== s.rev && this.revT <= 0) || force) { slow ??= Object.entries(this.slow()).map(([k, v]) => [k, v, JSON.stringify(v)]); const part: Record<string, unknown> = { t: 'slow', rev: s.rev }; for (const [k, v, j] of slow) if (k !== 't' && k !== 'rev' && g.told.get(k) !== j) { g.told.set(k, j); part[k] = v; } g.link.send(part as unknown as ToClient); g.rev = s.rev; } }
    if (slow) this.revT = 0.12;
  }
  private slow(): Slow { const s = this.sim!; return { t: 'slow', rev: s.rev, doors: s.doors.map((d) => ({ open: d.open, locked: d.locked, hp: Math.round(d.hp), barr: Math.round(d.barr), barrT: d.barrT })), pieces: [...s.build.pieces.values()].map(({ paid: _paid, ...p }) => ({ ...p, hp: Math.round(p.hp), y: r3(p.y) })), piles: s.pilesLeft, gens: s.genFuel.map(Math.round), fires: s.fires.map((f) => ({ ...f, t: Math.round(f.t) })), drops: s.drops.map(({ bait: _bait, w: _w, ...d }) => ({ ...d, x: r2(d.x), y: r2(d.y), z: r2(d.z) })), junk: s.junk.map((j) => ({ ...j, hp: Math.round(j.hp) })), blood: s.blood, notes: s.notes, carcass: s.carcass, searched: [...s.filled.entries()].map(([i, f]): [number, number] => [i, f.length]), felled: s.felled, rocks: s.rocks, soil: s.soil, dead: s.dead.slice(-60).map((d) => ({ id: d.id, kind: d.kind, x: r2(d.x), z: r2(d.z), yaw: r2(d.yaw), left: d.left, ...(d.torn ? { torn: 1 as const } : {}) })), plots: s.plots.map((v) => v >= 3 ? 3 : Math.floor(v * 10 + 1e-6) / 10), bushes: s.bushes, seized: [...s.tried].filter((i) => !s.genOk[i]), shop: { open: shopOpen(s), list: s.shelf().map((w) => [w.k, w.left, w.price]) }, goods: s.van?.s === 1 ? vanStock(s.seed, s.night, s.van.sold).map((w) => [w.k, w.left, w.price]) : [], seen: s.board.seen, fog: s.board.fog, on: [...s.on], lines: s.fishing.lines.map((l) => ({ id: l.id, x: r2(l.x), z: r2(l.z), b: l.b })), marks: s.board.marks.map(({ until: _, ...m }) => m) }; }
}
/** What somebody carries. It changes far less often than where they are, so it goes out by itself, and only when it changes. */
export function bagOf(p: Player, s: Sim): Bag {
  const near = nearby(s, p), box = p.open?.k === 'box' ? s.filled.get(p.open.id) : undefined, chest = p.open?.k === 'chest' ? s.stores.get(p.open.id) : undefined;
  return { items: p.items, pouch: { ...p.pouch }, gear: { ...p.gear }, fuel: p.fuel, life: p.life, near: near.items.length || Object.values(near.mats).some((n) => n) ? near : null, open: !p.open ? null : box ? { k: 'box', id: p.open.id, items: box } : chest ? { k: 'chest', id: p.open.id, items: chest.items, mats: chest.mats, gear: chest.gear } : null };
}
export function view(p: Player, s: Sim): Me { const [share, take] = s.share(p); return { share, take, loud: s.time < p.loudT ? Math.round(p.loud) : 0, rise: r2(p.rise), sense: s.sense(p), hp: r2(p.hp), warm: r3(p.warm), hot: r3(p.hot), food: r3(p.food), stam: p.stam, tired: p.tired, bat: r3(p.bat), light: p.light, held: p.held, mag: p.held ? p.mags[p.held] : 0, boost: Object.fromEntries(Object.entries(p.boost).map(([k, t]) => [k, Math.ceil(t!)])), carry: p.carry, make: p.make && { k: p.make.k, t: r3(Math.min(1, p.make.t / RECIPES[p.make.k].time)) }, hide: p.hide, payout: p.payout, ack: p.ack, x: p.x, y: p.y, z: p.z, vy: p.vy, lvl: p.lvl, st: p.state, downT: p.downT, sheltered: p.sheltered, ground: p.ground, reload: p.reloadT }; }
