/** Snap-together building on a 2 m grid, with real support: take away what holds a piece up and it falls. */
import { GRID, PIECES, TIERS, WALL_H, type Mats, type PieceKind, type Tier } from '../data/balance';
import { type Box, buildingAt, groundY, HALF, pondEdge } from './layout';

/** r: 0 = the cell's north edge, 3 = its west edge, and the facing of stairs (0-3). gy: storey. */
export interface Piece { id: number; k: PieceKind; t: Tier; gx: number; gz: number; gy: number; r: number; y: number; hp: number; open?: boolean; on?: number; /** What it cost whoever built it. */ paid?: Partial<Mats> }
/** Pieces you can turn before they go down. */
export const TURNS: readonly PieceKind[] = ['stairs', 'cans', 'spikes', 'workbench', 'chest', 'palisade', 'log', 'tripline', 'bell', 'flash', 'snare', 'scarecrow', 'rack', 'cot', 'gate', 'wire', 'planter', 'bed', 'bigbed', 'rug', 'chair', 'table', 'shelf', 'plant', 'lamp', 'chimney', 'vane'];
/** Hung on the face of a wall. */
export const HUNG: readonly PieceKind[] = ['curtains', 'picture', 'antlers'];
/** Sit on the middle of a roof, or run along one of its edges. */
export const ON_ROOF: readonly PieceKind[] = ['chimney', 'vane'], ROOF_EDGE: readonly PieceKind[] = ['eaves', 'lights'];
export const EDGE: readonly PieceKind[] = ['wall', 'half', 'doorway', 'window', 'frame', 'rail', 'door', 'barricade', ...HUNG, ...ROOF_EDGE];
export const isEdge = (k: PieceKind) => EDGE.includes(k);
export const wallLike = (k: PieceKind) => k === 'wall' || k === 'half' || k === 'doorway' || k === 'window' || k === 'frame' || k === 'rail';
/** Whether two pieces share a place, so one can take over from the other. */
export const swaps = (a: PieceKind, b: PieceKind) => a === b || (wallLike(a) && wallLike(b));
export const isTrap = (k: PieceKind) => !!PIECES[k].trap;
export const maxHp = (k: PieceKind, t: Tier) => (PIECES[k].trap ? 100 : TIERS[t].hp) * PIECES[k].hp;
/** Things that stand on the ground or a floor and need nothing else. */
export const onGround = (k: PieceKind) => isTrap(k) && !HUNG.includes(k) && !ON_ROOF.includes(k) && !ROOF_EDGE.includes(k);
/** South and east edges are the same as the next cell's north and west edges. */
export function canon(gx: number, gz: number, r: number): [number, number, number] { r = ((r % 4) + 4) % 4; return r === 2 ? [gx, gz + 1, 0] : r === 1 ? [gx + 1, gz, 3] : [gx, gz, r]; }
export const edgeCells = (p: { gx: number; gz: number; r: number }): [[number, number], [number, number]] => p.r === 0 ? [[p.gx, p.gz], [p.gx, p.gz - 1]] : [[p.gx, p.gz], [p.gx - 1, p.gz]];
export const cellCenter = (gx: number, gz: number): [number, number] => [(gx + 0.5) * GRID, (gz + 0.5) * GRID];
/** A rug has a place of its own, so furniture can stand on it. */
const slot = (k: PieceKind) => wallLike(k) ? 'wall' : HUNG.includes(k) ? 'hang' : onGround(k) && k !== 'rug' ? 'trap' : k;
const keyOf = (p: Pick<Piece, 'k' | 'gx' | 'gz' | 'gy' | 'r'>) => `${slot(p.k)}:${p.gx},${p.gz},${p.gy}${isEdge(p.k) ? ',' + p.r : ''}`;
const cornersY = (gx: number, gz: number) => { let hi = -1e9, lo = 1e9; for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const y = groundY((gx + a) * GRID, (gz + b) * GRID); hi = Math.max(hi, y); lo = Math.min(lo, y); } return [lo, hi]; };

export class Build {
  pieces = new Map<number, Piece>(); private index = new Map<string, Piece>(); private next = 1;
  at(k: PieceKind, gx: number, gz: number, gy: number, r = 0) { return this.index.get(keyOf({ k, gx, gz, gy, r })); }
  load(list: Piece[]) { this.pieces.clear(); this.index.clear(); for (const p of list) { this.pieces.set(p.id, p); this.index.set(keyOf(p), p); this.next = Math.max(this.next, p.id + 1); } }
  /** Where a new piece would sit, or the reason it cannot go there. */
  check(k: PieceKind, gx: number, gz: number, gy: number, r: number, /** Where the builder stands: what hangs on a wall goes on that side. */ from?: readonly [number, number]): { ok: true; piece: Omit<Piece, 'id' | 't' | 'hp'> } | { ok: false; why: string } {
    const back = ((r % 4) + 4) % 4 === 1 || ((r % 4) + 4) % 4 === 2;
    if (isEdge(k)) [gx, gz, r] = canon(gx, gz, r); else if (!TURNS.includes(k)) r = 0;
    const no = (why: string) => ({ ok: false as const, why });
    const [cx, cz] = cellCenter(gx, gz);
    if (Math.abs(cx) > HALF - 5 || Math.abs(cz) > HALF - 5 || gy < 0 || gy > 3) return no('Out of bounds');
    if (this.at(k, gx, gz, gy, r)) return no('Something is there already');
    const near = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]].map(([a, b]) => this.at('foundation', gx + a, gz + b, 0)).find(Boolean);
    const [lo, hi] = cornersY(gx, gz); let y = near ? near.y : hi + 0.12;
    if (!isTrap(k) && buildingAt(cx, cz, 0.6)) return no('Too close to a building');
    if (k === 'fishtrap') { const e = pondEdge(cx, cz); if (e > -0.6) return no('This goes in the water'); if (e < -5.5) return no('Too deep here'); } else if (gy === 0 && pondEdge(cx, cz) < 1.6) return no('Too wet here');
    if (k === 'foundation') { if (gy) return no('Floors go on the ground'); if (y - lo > 1.6 || y < hi) { if (near && y < hi) return no('Ground is too high here'); return no('Ground is too steep'); } }
    if (k === 'pit' && (this.at('foundation', gx, gz, 0) || buildingAt(cx, cz))) return no('Needs bare ground to dig');
    if (isTrap(k)) { if (gy) return no('That goes on the ground'); y = this.at('foundation', gx, gz, 0)?.y ?? (buildingAt(cx, cz)?.y ?? groundY(cx, cz)); }
    const piece: Omit<Piece, 'id' | 't' | 'hp'> = { k, gx, gz, gy, r, y };
    // Which face of the wall, or which way a roof edge looks: 0 is this cell's side of the line, 1 the other.
    if (HUNG.includes(k)) { piece.on = (from ? (r === 0 ? from[1] < gz * GRID : from[0] < gx * GRID) : back) ? 1 : 0; const w = this.index.get(`wall:${gx},${gz},${gy},${r}`); if (w) piece.y = w.y; }
    if (ROOF_EDGE.includes(k)) { const [a, b] = edgeCells(piece).map(([x, z]) => this.at('roof', x, z, gy)); if (a && b) return no('Goes on the outer edge of a roof'); const q = a ?? b; if (!q) return no('Put a roof up first'); piece.on = a ? 1 : 0; piece.y = q.y; }
    if (ON_ROOF.includes(k)) { const q = this.at('roof', gx, gz, gy); if (!q) return no('Put a roof up first'); piece.y = q.y; }
    if (!onGround(k) && this.reach({ ...piece, id: -1, t: 0, hp: 1 }) < 0) return no(HUNG.includes(k) ? (k === 'curtains' ? 'Needs a wall or a window' : 'Needs a wall') : k === 'door' ? 'Put a doorway here first' : k === 'barricade' ? 'Needs a doorway or window' : k === 'roof' ? 'Put a wall under it first' : 'Put a floor here first');
    return { ok: true, piece };
  }
  add(piece: Omit<Piece, 'id' | 't' | 'hp'>, t: Tier): Piece { const p: Piece = { ...piece, id: this.next++, t, hp: maxHp(piece.k, t) }; this.pieces.set(p.id, p); this.index.set(keyOf(p), p); return p; }
  /** Whether a piece can become another kind or a better material where it stands, or why not. */
  swap(id: number, k: PieceKind, t: Tier): string {
    const p = this.pieces.get(id); if (!p || !swaps(p.k, k) || isTrap(p.k)) return 'That cannot change'; if (p.k === k && t <= p.t) return p.t === t ? 'It is already that' : 'It is already stronger';
    if (p.k !== k) { const old = p.k, before = this.supported().size; p.k = k; const after = this.supported().size; p.k = old; if (after < before) return 'Something still rests on this'; } return '';
  }
  /** How far a piece is from solid support (0 = resting on it), or -1 if nothing holds it. */
  private reach(p: Piece, held?: Map<number, number>): number {
    const ok = (q?: Piece) => !!q && (!held || held.has(q.id));
    if (p.k === 'foundation' || onGround(p.k)) return 0;
    if (HUNG.includes(p.k)) { const f = this.index.get(`wall:${p.gx},${p.gz},${p.gy},${p.r}`); return f && ok(f) && (f.k === 'wall' || (p.k === 'curtains' && f.k === 'window')) ? 0 : -1; }
    if (ON_ROOF.includes(p.k)) return ok(this.at('roof', p.gx, p.gz, p.gy)) ? 0 : -1;
    if (ROOF_EDGE.includes(p.k)) { const [x, z] = edgeCells(p)[p.on ? 0 : 1]; return ok(this.at('roof', x, z, p.gy)) ? 0 : -1; }
    if (p.k === 'door' || p.k === 'barricade') { const f = this.index.get(`wall:${p.gx},${p.gz},${p.gy},${p.r}`); return f && ok(f) && (f.k === 'doorway' || (p.k === 'barricade' && f.k === 'window')) ? 0 : -1; }
    if (p.k === 'stairs') return ok(p.gy ? this.at('roof', p.gx, p.gz, p.gy - 1) : this.at('foundation', p.gx, p.gz, 0)) ? 0 : -1;
    if (wallLike(p.k)) { for (const [x, z] of edgeCells(p)) if (ok(p.gy ? this.at('roof', x, z, p.gy - 1) : this.at('foundation', x, z, 0))) return 0; return p.gy && ok(this.bears(p.gx, p.gz, p.gy - 1, p.r)) ? 0 : -1; }
    // Roofs rest on a wall below, or reach out up to two pieces from one that does.
    for (const r of [0, 1, 2, 3]) if (ok(this.bears(...edgeArgs(p, r)))) return 0;
    let best = 9; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const q = this.at('roof', p.gx + a, p.gz + b, p.gy); if (!q) continue; const d = held ? held.get(q.id) : this.roofDistance(q); if (d !== undefined) best = Math.min(best, d + 1); }
    return best <= 2 ? best : -1;
  }
  /** A wall tall enough to hold something up. */
  private bears(gx: number, gz: number, gy: number, r: number) { const q = this.at('wall', gx, gz, gy, r); return q && q.k !== 'half' && q.k !== 'rail' ? q : undefined; }
  private roofDistance(q: Piece): number | undefined { return this.supported().get(q.id); }
  supported(): Map<number, number> {
    const held = new Map<number, number>(); let changed = true;
    while (changed) { changed = false; for (const p of this.pieces.values()) { const d = this.reach(p, held), old = held.get(p.id); if (d >= 0 && (old === undefined || d < old)) { held.set(p.id, d); changed = true; } } }
    return held;
  }
  /** Removes a piece and everything it was holding up. Returns all that came down, the first one first. */
  remove(id: number): Piece[] {
    const p = this.pieces.get(id); if (!p) return [];
    const gone = [p]; this.pieces.delete(id); this.index.delete(keyOf(p));
    const held = this.supported(); for (const q of [...this.pieces.values()]) if (!held.has(q.id)) { gone.push(q); this.pieces.delete(q.id); this.index.delete(keyOf(q)); }
    return gone;
  }
}
const edgeArgs = (p: Piece, r: number): [number, number, number, number] => { const [x, z, q] = canon(p.gx, p.gz, r); return [x, z, p.gy, q]; };

/** Where something hung on a wall or a roof edge is drawn: the middle of the line, turned so that its front is its own +z. */
export function edgePose(p: Pick<Piece, 'gx' | 'gz' | 'r' | 'on'>): { x: number; z: number; ry: number } { const n = p.r === 0; return { x: (p.gx + (n ? 0.5 : 0)) * GRID, z: (p.gz + (n ? 0 : 0.5)) * GRID, ry: (n ? 0 : Math.PI / 2) + (p.on ? Math.PI : 0) }; }
/** A box given around the middle of a piece, turned with it. */
function turnedBox(cx: number, cz: number, ry: number, x0: number, z0: number, x1: number, z1: number) { const c = Math.round(Math.cos(ry)), s = Math.round(Math.sin(ry)), ax = x0 * c + z0 * s, az = z0 * c - x0 * s, bx = x1 * c + z1 * s, bz = z1 * c - x1 * s; return { x0: cx + Math.min(ax, bx), x1: cx + Math.max(ax, bx), z0: cz + Math.min(az, bz), z1: cz + Math.max(az, bz) }; }
/** The room each piece of furniture takes, facing north: half its width, how tall, and from where to where front to back. */
const FURNITURE: Partial<Record<PieceKind, [number, number, number, number]>> = { bed: [0.98, 0.5, -0.5, 0.5], bigbed: [0.98, 0.5, -0.75, 0.75], chair: [0.24, 0.92, -0.25, 0.24], table: [0.65, 0.78, -0.42, 0.42], shelf: [0.55, 1.55, -0.94, -0.6], plant: [0.22, 0.8, -0.22, 0.22], lamp: [0.22, 0.86, -0.22, 0.22] };
/** Things with nothing solid about them still need room to be pointed at. [half width, bottom, top, back, front] */
const THIN: Partial<Record<PieceKind, [number, number, number, number, number]>> = { rug: [0.8, 0, 0.05, -0.6, 0.6], curtains: [0.72, 0.75, 2.16, 0.04, 0.16], picture: [0.42, 1.2, 1.86, 0.04, 0.13], antlers: [0.46, 1.34, 2.08, 0.04, 0.3], vane: [0.3, 2.5, 3.4, -0.3, 0.3], eaves: [1, 2.3, 2.56, 0, 0.34], lights: [1, 2.06, 2.38, 0.04, 0.16] };
/** What can be looked at: the solid boxes, or for thin things a box that stops nobody. */
export function aimBoxes(p: Piece): Box[] {
  const s = THIN[p.k]; if (!s) return pieceBoxes(p); const y = p.y + p.gy * WALL_H, [w, lo, hi, a, b] = s, e = isEdge(p.k) ? edgePose(p) : { x: (p.gx + 0.5) * GRID, z: (p.gz + 0.5) * GRID, ry: -(p.r % 4) * Math.PI / 2 };
  return [{ ...turnedBox(e.x, e.z, e.ry, -w, a, w, b), y0: y + lo, y1: y + hi, lvl: 0, mat: 'piece', see: true }];
}

/** Solid boxes for a piece. */
export function pieceBoxes(p: Piece): Box[] {
  const x = p.gx * GRID, z = p.gz * GRID, y = p.y + p.gy * WALL_H, T = 0.08, out: Box[] = [];
  const box = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, see = false) => out.push({ x0, y0, z0, x1, y1, z1, lvl: 0, mat: 'piece', see });
  const edge = (a: number, b: number, lo: number, hi: number, see = false, t = T) => p.r === 0 ? box(x + a, y + lo, z - t, x + b, y + hi, z + t, see) : box(x - t, y + lo, z + a, x + t, y + hi, z + b, see);
  switch (p.k) {
    case 'foundation': box(x, y - 1.8, z, x + GRID, y, z + GRID); break;
    case 'wall': edge(0, GRID, 0, WALL_H); break;
    case 'half': edge(0, GRID, 0, 1.15); break;
    case 'rail': edge(0, GRID, 0, 0.95, true, 0.05); break;
    case 'frame': edge(0, 0.14, 0, WALL_H); edge(GRID - 0.14, GRID, 0, WALL_H); edge(0.14, GRID - 0.14, WALL_H - 0.16, WALL_H); break;
    case 'doorway': edge(0, 0.42, 0, WALL_H); edge(1.58, GRID, 0, WALL_H); edge(0.42, 1.58, 2.08, WALL_H); break;
    case 'window': edge(0, 0.45, 0, WALL_H); edge(1.55, GRID, 0, WALL_H); edge(0.45, 1.55, 0, 1.0); edge(0.45, 1.55, 1.95, WALL_H); edge(0.45, 1.55, 1.0, 1.95, true, 0.04); break;
    case 'door': if (!p.open) edge(0.42, 1.58, 0, 2.08, false, 0.05); break;
    case 'barricade': edge(0.3, 1.7, 0.3, 2.0, true, 0.13); break;
    case 'roof': box(x, y + WALL_H - 0.14, z, x + GRID, y + WALL_H, z + GRID); break;
    case 'stairs': for (let i = 0; i < 7; i++) { const a = i / 7 * GRID, b = (i + 1) / 7 * GRID, h = (i + 1) / 7 * WALL_H; if (p.r === 0) box(x + 0.2, y, z + GRID - b, x + 1.8, y + h, z + GRID - a); else if (p.r === 2) box(x + 0.2, y, z + a, x + 1.8, y + h, z + b); else if (p.r === 1) box(x + a, y, z + 0.2, x + b, y + h, z + 1.8); else box(x + GRID - b, y, z + 0.2, x + GRID - a, y + h, z + 1.8); } break;
    case 'floodlight': box(x + 0.75, y, z + 0.75, x + 1.25, y + 1.8, z + 1.25, true); break;
    case 'spikes': if (p.r % 2 === 0) box(x + 0.1, y, z + 0.55, x + 1.9, y + 1.05, z + 1.45, true); else box(x + 0.55, y, z + 0.1, x + 1.45, y + 1.05, z + 1.9, true); break;
    case 'workbench': if (p.r % 2 === 0) box(x + 0.15, y, z + 0.6, x + 1.85, y + 0.92, z + 1.4, true); else box(x + 0.6, y, z + 0.15, x + 1.4, y + 0.92, z + 1.85, true); break;
    case 'palisade': if (p.r % 2 === 0) box(x, y - 0.3, z + 0.84, x + GRID, y + 2.15, z + 1.16); else box(x + 0.84, y - 0.3, z, x + 1.16, y + 2.15, z + GRID); break;
    // Open, only the posts stand in the way.
    case 'gate': { const a: [number, number][] = p.open ? [[0, 0.2], [1.8, 2]] : [[0, 2]]; for (const [s, e] of a) if (p.r % 2 === 0) box(x + s, y - 0.3, z + 0.84, x + e, y + 2.15, z + 1.16); else box(x + 0.84, y - 0.3, z + s, x + 1.16, y + 2.15, z + e); break; }
    case 'stove': box(x + 0.68, y, z + 0.7, x + 1.32, y + 0.92, z + 1.3, true); break;
    case 'fishtrap': box(x + 0.45, y, z + 0.6, x + 1.55, y + 0.5, z + 1.4, true); break;
    case 'rainbarrel': box(x + 0.64, y, z + 0.64, x + 1.36, y + 1.02, z + 1.36, true); break;
    case 'planter': if (p.r % 2 === 0) box(x + 0.15, y, z + 0.5, x + 1.85, y + 0.44, z + 1.5, true); else box(x + 0.5, y, z + 0.15, x + 1.5, y + 0.44, z + 1.85, true); break;
    case 'chest': if (p.r % 2 === 0) box(x + 0.45, y, z + 0.65, x + 1.55, y + 0.66, z + 1.35, true); else box(x + 0.65, y, z + 0.45, x + 1.35, y + 0.66, z + 1.55, true); break;
    case 'barrel': box(x + 0.7, y, z + 0.7, x + 1.3, y + 0.9, z + 1.3, true); break;
    case 'scarecrow': box(x + 0.86, y, z + 0.86, x + 1.14, y + 1.8, z + 1.14, true); break;
    case 'rack': if (p.r % 2 === 0) box(x + 0.2, y, z + 0.8, x + 1.8, y + 1.5, z + 1.2, true); else box(x + 0.8, y, z + 0.2, x + 1.2, y + 1.5, z + 1.8, true); break;
    case 'cot': if (p.r % 2 === 0) box(x + 0.05, y, z + 0.6, x + 1.95, y + 0.4, z + 1.4, true); else box(x + 0.6, y, z + 0.05, x + 1.4, y + 0.4, z + 1.95, true); break;
    // Two posts. What hangs between them swings free.
    case 'log': for (const s of [0.12, 1.88]) if (p.r % 2 === 0) box(x + s - 0.09, y, z + 0.9, x + s + 0.09, y + 2.6, z + 1.1, true); else box(x + 0.9, y, z + s - 0.09, x + 1.1, y + 2.6, z + s + 0.09, true); break;
    case 'campfire': box(x + 0.7, y, z + 0.7, x + 1.3, y + 0.3, z + 1.3, true); break;
    case 'chimney': { const b = turnedBox(x + 1, z + 1, -(p.r % 4) * Math.PI / 2, 0.24, -0.76, 0.76, -0.24); box(b.x0, y + WALL_H, b.z0, b.x1, y + WALL_H + 0.95, b.z1); break; }
  }
  const f = FURNITURE[p.k]; if (f) { const b = turnedBox(x + 1, z + 1, -(p.r % 4) * Math.PI / 2, -f[0], f[2], f[0], f[3]); box(b.x0, y, b.z0, b.x1, y + f[1], b.z1, true); }
  return out;
}
export const blocksPath = (k: PieceKind) => k === 'wall' || k === 'half' || k === 'spikes' || k === 'doorway' || k === 'window' || k === 'door' || k === 'barricade' || k === 'floodlight' || k === 'workbench' || k === 'chest' || k === 'palisade' || k === 'barrel' || k === 'scarecrow' || k === 'rack' || k === 'cot' || k === 'frame' || k === 'rail' || k === 'gate' || k === 'stove' || k === 'rainbarrel' || k === 'planter'
  || k === 'bed' || k === 'bigbed' || k === 'chair' || k === 'table' || k === 'shelf' || k === 'plant' || k === 'lamp';
