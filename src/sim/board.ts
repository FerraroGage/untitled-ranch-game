/** What the group shares on the map: the places somebody has been to, and the marks people put down for each other. The host keeps it. */
import { Vector3 } from 'three';
import { BEASTS, GEAR, LOOT, PIECES, PLAYER, type GearId, type LootId } from '../data/balance';
import { cellCenter } from './building';
import { DROPBOX, EDGE, EXITS, type Level, boulders, buildingAt, bushes, containers, digs, generators, groundY, hatches, hides, openings, piles, POND, reach, TRACKS } from './layout';
import { SPOTS, spotsAt } from './spots';
import type { Player, Sim, SimEvent } from './run';
/** look: put down by looking at a place. flag: put on the map by hand. caught: a trap went off. */
export interface Mark { id: number; /** Who, or 0 for nobody. */ p: number; k: 'look' | 'flag' | 'caught' | PingKind; /** What it is, in a word or two. */ w: string; x: number; y: number; z: number; lvl: Level; until: number }
/** What a ping can say. */
export type PingKind = 'go' | 'danger' | 'loot' | 'help';
export const PINGS: Record<PingKind, string> = { go: 'Go here', danger: 'Danger', loot: 'Loot here', help: 'Need help' }, isPing = (k: unknown): k is PingKind => typeof k === 'string' && Object.hasOwn(PINGS, k);
/** The map is covered until somebody has been there: squares of this many meters, one bit each, a number for every row. */
export const MIST = { cell: 16, n: 30, near: 34, known: 24 };
export const MARK = { stays: 40, most: 3, gap: 0.4, far: 160, /** A flag is taken down when its owner gets there. */ there: 5 };
export class Board {
  seen: number[] = SPOTS.filter((s) => s.known).map((s) => s.id); marks: Mark[] = []; /** Uncovered squares of the map, a bit for each, row by row. */ fog: number[] = new Array(MIST.n).fill(0); private next = 1; private wait = 0; private last = new Map<number, number>();
  constructor() { for (const i of this.seen) if (SPOTS[i].k !== 'region') this.clear(SPOTS[i].x, SPOTS[i].z, MIST.known); }
  /** Uncovers the map around a place. True if anything there was still covered. */
  clear(x: number, z: number, r: number) { const { cell, n } = MIST, half = n / 2; let any = false; for (let j = Math.max(0, Math.floor((z - r) / cell + half)); j < n && (j - half) * cell < z + r; j++) for (let i = Math.max(0, Math.floor((x - r) / cell + half)); i < n && (i - half) * cell < x + r; i++) if (Math.hypot((i + 0.5 - half) * cell - x, (j + 0.5 - half) * cell - z) < r && !(this.fog[j] >> i & 1)) { this.fog[j] |= 1 << i; any = true; } return any; }
  /** Somebody described the trails. */
  trails(s: Sim) { for (const t of TRACKS) for (const [x, z] of t) this.clear(x, z, 15); s.rev++; }
  /** Somebody said where the creature was seen. */
  heard(s: Sim, x: number, z: number, lvl: Level) { this.marks = this.marks.filter((m) => m.w !== 'Seen here'); this.put(s, { p: 0, k: 'danger', w: 'Seen here', x, y: lvl ? 0 : groundY(x, z), z, lvl, until: s.time + MARK.stays * 1.5 }); }
  keep() { return { fog: this.fog, seen: this.seen, marks: this.marks, next: this.next }; }
  /** Runs from before the map kept any of this start with an empty sheet. */
  wake(k?: ReturnType<Board['keep']>) { if (!k) return; if (Array.isArray(k.fog)) this.fog = this.fog.map((v, i) => v | (k.fog[i] | 0)); this.seen = [...new Set([...this.seen, ...k.seen])].filter((i) => SPOTS[i]); this.marks = k.marks; this.next = k.next; }
  update(s: Sim, dt: number) {
    if ((this.wait -= dt) > 0) return; this.wait = 0.4; const n = this.marks.length;
    for (const p of s.players.values()) { if (p.state !== 'alive' || p.gone || p.lvl) continue; /* From high up you see further. */ if (this.clear(p.x, p.z, MIST.near + Math.min(70, Math.max(0, p.y - POND.y - 9) * 2.4))) s.rev++; for (const i of spotsAt(p.x, p.z)) if (!this.seen.includes(i)) { this.seen.push(i); s.rev++; s.emit({ e: 'mapped', v: i, p: p.id, d: p.name }); } }
    this.marks = this.marks.filter((m) => { if (m.until < s.time) return false; const p = m.p ? s.players.get(m.p) : null; return !m.p || !!p && (p.state === 'alive' || p.state === 'down') && !(m.k === 'flag' && !p.lvl && Math.hypot(p.x - m.x, p.z - m.z) < MARK.there); }); if (this.marks.length !== n) s.rev++;
  }
  private put(s: Sim, m: Omit<Mark, 'id'>) { this.marks.push({ ...m, id: this.next++, x: Math.round(m.x * 100) / 100, y: Math.round(m.y * 100) / 100, z: Math.round(m.z * 100) / 100 }); s.rev++; }
  /** Nobody may fill the screen of the others: a short wait between marks, and only so many at once. */
  private early(s: Sim, id: number) { if (s.time - (this.last.get(id) ?? -9) < MARK.gap) return true; this.last.set(id, s.time); return false; }
  /** Marks what somebody is looking at. Pressing again on the same thing takes the mark away. */
  look(s: Sim, p: Player, yaw: number, pitch: number, k?: PingKind) {
    if (this.early(s, p.id)) return; const t = k === 'help' ? { w: PINGS.help, x: p.x, y: p.y + 1, z: p.z, lvl: p.lvl } : aimed(s, p, yaw, pitch), mine = this.marks.filter((m) => m.p === p.id && m.k !== 'flag'), near = 1.5 + Math.hypot(t.x - p.x, t.z - p.z) * 0.05, same = mine.find((m) => m.lvl === t.lvl && m.w === t.w && Math.hypot(m.x - t.x, m.z - t.z) < near);
    if (same) { this.marks = this.marks.filter((m) => m !== same); s.rev++; return; } while (mine.length >= MARK.most) { const old = mine.shift()!; this.marks = this.marks.filter((m) => m !== old); }
    if (!k && t.w === 'The creature') k = 'danger'; else if (k && k !== 'help') t.w = t.w && k === 'loot' ? t.w : PINGS[k];
    this.put(s, { p: p.id, k: k ?? 'look', ...t, until: s.time + MARK.stays }); s.emit({ e: 'marked', p: p.id, d: t.w, x: t.x, y: t.y, z: t.z, l: t.lvl });
  }
  /** Takes away one of your own marks, or all of them with 0. Flags are taken down on the map. */
  unmark(s: Sim, p: Player, id: number) { const n = this.marks.length; this.marks = this.marks.filter((m) => m.p !== p.id || (id ? m.id !== id : m.k === 'flag')); if (n !== this.marks.length) s.rev++; }
  /** Answers somebody else's mark. */
  coming(s: Sim, p: Player, id: number) { const m = this.marks.find((q) => q.id === id && q.p && q.p !== p.id); if (!m || this.early(s, p.id)) return; m.until = Math.max(m.until, s.time + MARK.stays); s.emit({ e: 'coming', p: p.id, d: p.name, to: m.p }); }
  /** One flag each, on the map itself. It stays until it is moved, taken away or reached. */
  flag(s: Sim, p: Player, x: number, z: number) { if (this.early(s, p.id) || reach(x, z) > EDGE + 2) return; this.unflag(s, p); this.put(s, { p: p.id, k: 'flag', w: '', x, y: groundY(x, z), z, lvl: 0, until: 1e9 }); s.emit({ e: 'marked', p: p.id, d: '', x, y: groundY(x, z), z, l: 0 }); }
  unflag(s: Sim, p: Player) { const n = this.marks.length; this.marks = this.marks.filter((m) => m.p !== p.id || m.k !== 'flag'); if (n !== this.marks.length) s.rev++; }
  /** A bear trap closed on something big. Everyone sees where. */
  caught(s: Sim, e: SimEvent) { if (e.x === undefined || e.z === undefined) return; this.marks = this.marks.filter((m) => m.k !== 'caught' || Math.hypot(m.x - e.x!, m.z - e.z!) > 2); this.put(s, { p: 0, k: 'caught', w: 'Trap went off', x: e.x, y: e.y ?? groundY(e.x, e.z), z: e.z, lvl: 0, until: s.time + MARK.stays }); }
}
type Aim = Pick<Mark, 'w' | 'x' | 'y' | 'z' | 'lvl'>;
/** What somebody is looking at: a thing with a name if there is one near the middle of their view, or else the ground there. */
export function aimed(s: Sim, p: Player, yaw: number, pitch: number): Aim {
  const ex = p.x, ey = p.y + (p.stance ? PLAYER.crouchEye : PLAYER.eye), ez = p.z, cp = Math.cos(pitch), d = new Vector3(-Math.sin(yaw) * cp, Math.sin(pitch), -Math.cos(yaw) * cp), lvl = p.lvl, wall = s.world.ray(new Vector3(ex, ey, ez), d, MARK.far, lvl);
  // The ray counts the ground in long steps, so the last one is walked again in short ones.
  let far = Math.min(wall, MARK.far); for (let q = 0.4; q < far; q += q < 12 ? 0.25 : 0.75) if (ey + d.y * q < s.world.floorAt(ex + d.x * q, ez + d.z * q, Math.max(ey + d.y * q, p.y) + 0.6, lvl)) { far = q; break; }
  let best: Aim | null = null, score = 1; const add = (x: number, y: number, z: number, size: number, reach: number, w: string, seen = false) => { const ax = x - ex, ay = y - ey, az = z - ez, al = ax * d.x + ay * d.y + az * d.z; if (al < 0.3 || al > reach || al > far + 1 + size) return; const q = Math.hypot(ax - d.x * al, ay - d.y * al, az - d.z * al) / (size + al * 0.018) + al * 0.002; if (q < score && (!seen || s.world.sees(ex, ey, ez, x, y, z, lvl))) { score = q; best = { w, x, y, z, lvl }; } };
  const k = s.rake; if (k.active && k.lvl === lvl) add(k.x, k.y + 1.1, k.z, 1.3, 70, 'The creature', true); for (const q of s.players.values()) if (q !== p && q.lvl === lvl && (q.state === 'alive' || q.state === 'down')) add(q.x, q.y + 1, q.z, 0.7, 90, q.name);
  for (const q of s.drops) if (q.lvl === lvl) add(q.x, q.y + 0.1, q.z, 0.35, 14, LOOT[q.item as LootId]?.name ?? GEAR[q.item as unknown as GearId]?.name ?? cap(q.item)); for (const c of containers) if (c.lvl === lvl) add(c.x, c.y, c.z, 0.6, 26, c.name); piles.forEach((q, i) => { if (q.lvl === lvl && s.pilesLeft[i] > 0) add(q.x, q.y + 0.4, q.z, 0.9, 40, q.mat === 'fuel' ? 'Fuel' : cap(q.mat)); }); for (const h of hides) if (h.lvl === lvl) add(h.x, h.y + 0.5, h.z, 0.55, 14, 'Hiding place'); for (const f of s.fires) if (f.lvl === lvl) add(f.x, f.y + 0.4, f.z, 0.7, 110, 'Fire');
  for (const h of hatches) add(lvl ? h.bx : h.ax, (lvl ? p.y : groundY(h.ax, h.az)) + 0.3, lvl ? h.bz : h.az, 0.9, 30, h.name);
  if (!lvl) {
    for (const b of s.wild.list) add(b.x, groundY(b.x, b.z) + (b.kind === 1 ? 0.2 : 0.8), b.z, b.kind === 1 ? 0.4 : 1, 120, (BEASTS[b.kind] as { name?: string })?.name ?? ['Deer', 'Hare'][b.kind] ?? 'Animal', true); for (const b of s.dead) if (b.left) add(b.x, groundY(b.x, b.z) + 0.25, b.z, 0.8, 60, 'Dead animal');
    for (const o of openings) add(o.x, o.y + o.h / 2, o.z, o.kind === 'barn' ? 1.5 : 0.7, 45, s.doors[o.id].barr > 0 ? 'Boarded up' : o.kind === 'window' ? 'Window' : 'Door'); for (const q of s.build.pieces.values()) { const [x, z] = cellCenter(q.gx, q.gz); add(x, q.y + q.gy * 2.5 + (PIECES[q.k].trap ? 0.2 : 1.2), z, PIECES[q.k].trap ? 0.7 : 1.1, 45, PIECES[q.k].name); }
    for (const g of generators) add(g.x, g.y + 0.35, g.z, 0.6, 40, 'Generator'); bushes.forEach((b, i) => { if (s.bushes[i]) add(b.x, b.y + 0.5, b.z, 0.7, 30, 'Berries'); }); digs.forEach((g, i) => { if (s.soil[i] > 0) add(g.x, g.y + 0.1, g.z, 0.7, 30, 'Loose soil'); }); boulders.forEach((b, i) => { if (s.rocks[i] > 0) add(b.x, b.y + 0.4, b.z, 0.7, 40, 'Ore'); });
    add(DROPBOX.x, groundY(DROPBOX.x, DROPBOX.z) + 0.7, DROPBOX.z, 0.8, 90, 'Drop box'); for (const g of EXITS) add(g.x, groundY(g.x, g.z) + 1.2, g.z, 2.6, 120, 'Way out');
  }
  if (best) return best; const x = ex + d.x * far, z = ez + d.z * far, y = lvl ? ey + d.y * far : Math.max(groundY(x, z), far >= MARK.far ? -99 : ey + d.y * far), b = lvl ? undefined : buildingAt(x, z, 1.2), near = lvl ? undefined : b ? SPOTS.find((q) => q.i === b.i && q.k !== 'region') : SPOTS.find((q) => q.r && q.i === undefined && q.k !== 'camp' && Math.hypot(q.x - x, q.z - z) < q.r * 0.6);
  return { w: near && (near.known || s.board.seen.includes(near.id)) ? near.name : '', x, y, z, lvl };
}
const cap = (w: string) => w[0].toUpperCase() + w.slice(1);
