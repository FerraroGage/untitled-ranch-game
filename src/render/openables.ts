/** Containers that open. Each model is cut into what stays and what moves, and every copy in one place shares a mesh, so moving only shifts its corners and costs no extra draws. */
import * as THREE from 'three';
import { boxes, containers, type Prop } from '../sim/layout';
import { type Kit, patch } from './kit';

type V = [number, number, number];
type Part = ReturnType<Kit['parts']>[number];
/** A moving piece of model number `i`. `pose` gives where it is when `t` of the way open; `bend` pushes single corners instead. */
interface Piece { i: number; geo: THREE.BufferGeometry; pose?: (m: THREE.Matrix4, t: number) => void; bend?: (v: THREE.Vector3, t: number) => void; /** Belongs to one end of a car. */ end?: 1 | -1 }
interface Cut { rest: THREE.BufferGeometry[]; pieces: Piece[]; hole?: THREE.BufferGeometry }
/** Loose lump of triangles: nothing in it touches anything outside it. */
interface Lump { tris: number[]; lo: THREE.Vector3; hi: THREE.Vector3; mid: THREE.Vector3 }

export const containerAt = (x: number, z: number, lvl: number) => containers.find((c) => c.lvl === lvl && Math.abs(c.x - x) < 0.05 && Math.abs(c.z - z) < 0.05);
/** What it sounds like to open: recording, speed, loudness, delay. */
export function openSounds(kind: string): [string, number, number, number][] {
  switch (kind) {
    case 'drawer_cabinet': return [['creak', 1.8, 0.45, 0], ['gather_wood', 1.45, 0.3, 0.36]];
    case 'vintage_cabinet_01': return [['door_open', 1.22, 0.55, 0]];
    case 'wooden_crate_01': case 'wooden_crate_02': return [['creak', 1.3, 0.55, 0], ['gather_wood', 1.15, 0.3, 0.4]];
    case 'Shelf_01': return [['creak', 2, 0.3, 0], ['gather_wood', 1.7, 0.25, 0.3]];
    case 'metal_tool_chest': return [['tin', 1.15, 0.5, 0], ['gather_metal', 1.5, 0.2, 0.3]];
    case 'steel_frame_shelves_01': return [['tin', 1.3, 0.35, 0], ['tin', 0.95, 0.3, 0.32]];
    case 'electric_stove': return [['creak', 1.7, 0.3, 0], ['tin', 0.75, 0.5, 0.34]];
    case 'covered_car': return [['cloth', 0.65, 0.8, 0], ['cloth', 0.85, 0.5, 0.22]];
    case 'cardboard_box_01': return [['rustle', 1.35, 0.3, 0], ['cloth', 1.3, 0.4, 0.15]];
    default: return [['gather_metal', 0.85, 0.45, 0], ['tin', 0.7, 0.3, 0.25]];
  }
}

const lumpsOf = new WeakMap<THREE.BufferGeometry, Lump[]>();
function lumps(g: THREE.BufferGeometry) {
  let out = lumpsOf.get(g); if (out) return out; const a = g.attributes.position, ix = g.index!.array, par = new Int32Array(a.count), seen = new Map<string, number>(), v = new THREE.Vector3();
  for (let i = 0; i < a.count; i++) { const k = v.fromBufferAttribute(a, i).toArray().map((n) => Math.round(n * 1500)).join(); par[i] = seen.get(k) ?? i; if (!seen.has(k)) seen.set(k, i); }
  const root = (i: number) => { while (par[i] !== i) i = par[i] = par[par[i]]; return i; };
  for (let t = 0; t < ix.length; t += 3) { const r = root(ix[t]); par[root(ix[t + 1])] = r; par[root(ix[t + 2])] = r; }
  const by = new Map<number, Lump>(); for (let t = 0; t < ix.length; t += 3) { const r = root(ix[t]); let l = by.get(r); if (!l) by.set(r, l = { tris: [], lo: new THREE.Vector3(1e9, 1e9, 1e9), hi: new THREE.Vector3(-1e9, -1e9, -1e9), mid: new THREE.Vector3() }); l.tris.push(t / 3); for (let j = 0; j < 3; j++) { v.fromBufferAttribute(a, ix[t + j]); l.lo.min(v); l.hi.max(v); } }
  out = [...by.values()]; for (const l of out) l.mid.addVectors(l.lo, l.hi).multiplyScalar(0.5); lumpsOf.set(g, out); return out;
}
/** The listed triangles as their own shape, with only what the pictures need. */
function take(g: THREE.BufferGeometry, tris: number[]) {
  const ix = g.index!.array, map = new Map<number, number>(), order: number[] = [], out: number[] = [];
  for (const t of tris) for (let j = 0; j < 3; j++) { const i = ix[t * 3 + j]; let k = map.get(i); if (k === undefined) { map.set(i, k = order.length); order.push(i); } out.push(k); }
  const o = new THREE.BufferGeometry(); for (const name of ['position', 'normal', 'uv']) { const a = g.attributes[name], n = a.itemSize, f = new Float32Array(order.length * n); order.forEach((i, k) => { for (let j = 0; j < n; j++) f[k * n + j] = a.getComponent(i, j); }); o.setAttribute(name, new THREE.BufferAttribute(f, n)); }
  o.setIndex(out); return o;
}
const all = (g: THREE.BufferGeometry) => Array.from({ length: g.index!.count / 3 }, (_, i) => i);
/** The part of a shape on one side of the line z = `at`, cut cleanly through the triangles that cross it. */
function half(g: THREE.BufferGeometry, at: number, side: number) {
  const names = ['position', 'normal', 'uv'], ix = g.index!.array, data: number[][] = names.map(() => []), out: number[] = []; let n = 0;
  const corner = (i: number) => names.map((k) => { const a = g.attributes[k]; return Array.from({ length: a.itemSize }, (_, j) => a.getComponent(i, j)); });
  for (let t = 0; t < ix.length; t += 3) {
    const tri = [corner(ix[t]), corner(ix[t + 1]), corner(ix[t + 2])], keep: number[][][] = [];
    tri.forEach((p, i) => { const q = tri[(i + 1) % 3], dp = (p[0][2] - at) * side, dq = (q[0][2] - at) * side; if (dp >= 0) keep.push(p); if ((dp >= 0) !== (dq >= 0)) { const k = dp / (dp - dq); keep.push(p.map((a, j) => a.map((v, c) => v + (q[j][c] - v) * k))); } });
    if (keep.length < 3) continue; for (const c of keep) c.forEach((a, j) => data[j].push(...a)); for (let i = 1; i < keep.length - 1; i++) out.push(n, n + i, n + i + 1); n += keep.length;
  }
  const o = new THREE.BufferGeometry(); names.forEach((k, j) => o.setAttribute(k, new THREE.BufferAttribute(new Float32Array(data[j]), g.attributes[k].itemSize))); o.setIndex(out); return o;
}
/** Triangles that face up near the top, inside `r` of the middle if given. */
function topTris(g: THREE.BufferGeometry, under: number, r = 1e9) {
  const a = g.attributes.position as THREE.BufferAttribute, ix = g.index!.array, p = new THREE.Triangle(), n = new THREE.Vector3(), m = new THREE.Vector3(); g.computeBoundingBox(); const top = g.boundingBox!.max.y;
  return all(g).filter((t) => { p.setFromAttributeAndIndices(a, ix[t * 3], ix[t * 3 + 1], ix[t * 3 + 2]); p.getMidpoint(m); return m.y > top - under && p.getNormal(n).y > 0.55 && Math.hypot(m.x, m.z) < r; });
}
/** A bit of the model's own picture, taken from its biggest triangle, to cover a piece made here. */
function skin(g: THREE.BufferGeometry, made: THREE.BufferGeometry) {
  const a = g.attributes.position as THREE.BufferAttribute, ix = g.index!.array, uv = g.attributes.uv as THREE.BufferAttribute, p = new THREE.Triangle(); let best = 0, at = 0;
  for (let t = 0; t < ix.length; t += 3) { p.setFromAttributeAndIndices(a, ix[t], ix[t + 1], ix[t + 2]); const s = p.getArea(); if (s > best) { best = s; at = t; } }
  const A = new THREE.Vector2().fromBufferAttribute(uv, ix[at]), B = new THREE.Vector2().fromBufferAttribute(uv, ix[at + 1]).sub(A), C = new THREE.Vector2().fromBufferAttribute(uv, ix[at + 2]).sub(A), m = made.attributes.uv;
  for (let i = 0; i < m.count; i++) { const u = m.getX(i) * 0.48, v = m.getY(i) * 0.48; m.setXY(i, A.x + B.x * u + C.x * v, A.y + B.y * u + C.y * v); }
  return made;
}
/** Boards of a made piece: size then middle, each. */
const boards = (g: THREE.BufferGeometry, l: [...V, ...V][]) => { const made = l.map(([w, h, d, x, y, z]) => skin(g, new THREE.BoxGeometry(w, h, d).translate(x, y, z))), o = join(made); made.forEach((q) => q.dispose()); return o; };
function join(l: THREE.BufferGeometry[]) {
  const o = new THREE.BufferGeometry(), ix: number[] = []; let base = 0;
  for (const name of ['position', 'normal', 'uv']) { if (!l[0].attributes[name]) continue; const n = l[0].attributes[name].itemSize, f = new Float32Array(l.reduce((s, g) => s + g.attributes[name].count, 0) * n); let k = 0; for (const g of l) { f.set(g.attributes[name].array as Float32Array, k); k += g.attributes[name].count * n; } o.setAttribute(name, new THREE.BufferAttribute(f, n)); }
  for (const g of l) { for (const i of g.index!.array) ix.push(i + base); base += g.attributes.position.count; }
  o.setIndex(ix); return o;
}
const swing = (axis: 'x' | 'y' | 'z', at: V, full: number) => (m: THREE.Matrix4, t: number) => { const r = new THREE.Matrix4()[axis === 'x' ? 'makeRotationX' : axis === 'y' ? 'makeRotationY' : 'makeRotationZ'](full * t); m.makeTranslation(...at).multiply(r).multiply(new THREE.Matrix4().makeTranslation(-at[0], -at[1], -at[2])); };
const pull = (by: V) => (m: THREE.Matrix4, t: number) => { m.makeTranslation(by[0] * t, by[1] * t, by[2] * t); };

/** Cuts a model apart. `front` is which way along its depth is out into the room. */
function cut(kind: string, parts: Part[], front: number): Cut {
  const rest = parts.map((p) => take(p.geo, all(p.geo))), pieces: Piece[] = []; let hole: THREE.BufferGeometry | undefined;
  /** Takes the lumps that pass out of the still shape and moves them as one. */
  const split = (test: (l: Lump, p: Part) => boolean, pose: Piece['pose']) => { parts.forEach((p, i) => { const mine = lumps(p.geo).filter((l) => test(l, p)); if (!mine.length) return; const gone = new Set(mine.flatMap((l) => l.tris)); pieces.push({ i, geo: take(p.geo, [...gone]), pose }); rest[i] = take(p.geo, all(p.geo).filter((t) => !gone.has(t))); }); };
  const main = parts.reduce((a, b, i) => b.geo.index!.count > parts[a].geo.index!.count ? i : a, 0), g = parts[main].geo; g.computeBoundingBox(); const top = g.boundingBox!.max.y, wide = g.boundingBox!.max.x;
  const made = (l: [...V, ...V][], pose: Piece['pose']) => pieces.push({ i: main, geo: boards(g, l), pose });
  switch (kind) {
    case 'drawer_cabinet': for (const [y, far] of [[1.02, 0.3], [0.68, 0.18]]) split((l) => l.tris.length > 200 && l.hi.x - l.lo.x > 0.9 && Math.abs(l.mid.y - y) < 0.07, pull([0, 0, far])); break;
    case 'vintage_cabinet_01': for (const s of [-1, 1]) split((l) => l.lo.z > 0.32 && l.hi.y < 0.86 && l.lo.y > 0.12 && l.mid.x * s > 0 && Math.abs(l.mid.x) < 0.47 && l.hi.x - l.lo.x < 0.5, swing('y', [0.45 * s, 0, 0.335], 1.35 * s)); break;
    case 'electric_stove': split((l) => l.lo.z > 0.25 && l.mid.y > 0.36 && l.mid.y < 0.73 && l.hi.y < 0.74, swing('x', [0, 0.355, 0.285], 1.45)); break;
    case 'metal_tool_chest': for (const [x, y, w, h, far] of [[-0.025, 0.185, 0.61, 0.05, 0.17], [-0.23, 0.235, 0.2, 0.05, 0.11], [-0.025, 0.07, 0.61, 0.08, 0.08]]) {
      split((l) => l.lo.z > 0.11 && Math.abs(l.mid.x - x) < 0.05 && Math.abs(l.mid.y - y) < 0.02, pull([0, 0, far]));
      // A tray behind the front, so that there is a drawer and not only its face.
      made([[w - 0.03, 0.005, 0.19, x, y - h / 2 + 0.008, 0.03], [0.006, h * 0.7, 0.19, x - w / 2 + 0.018, y - 0.006, 0.03], [0.006, h * 0.7, 0.19, x + w / 2 - 0.018, y - 0.006, 0.03]], pull([0, 0, far]));
    } break;
    case 'wooden_crate_01': split((l) => l.lo.y > 0.29 && l.hi.x - l.lo.x > 0.5, swing('x', [0, 0.305, -0.2 * front], -1.15 * front)); break;
    // This one is turned in its file, so its long side runs along x.
    case 'wooden_crate_02': split((l) => l.lo.y > 0.37 && l.hi.x - l.lo.x > 0.9, swing('x', [0, 0.4, -0.235 * front], -1.1 * front)); break;
    case 'cardboard_box_01': {
      const b = g.boundingBox!, mz = (b.min.z + b.max.z) / 2, up = new Set(topTris(g, 0.045)), lid = take(g, [...up]); rest[main] = take(g, all(g).filter((t) => !up.has(t)));
      // The top parts down the middle into two flaps.
      for (const s of [-1, 1]) pieces.push({ i: main, geo: half(lid, mz, s), pose: swing('x', [0, top - 0.012, s < 0 ? b.min.z : b.max.z], 1.9 * s) });
      hole = new THREE.PlaneGeometry((b.max.x - b.min.x) * 0.92, (b.max.z - b.min.z) * 0.92).rotateX(-Math.PI / 2).translate(0, top - 0.06, mz); lid.dispose(); break;
    }
    case 'Barrel_01': case 'Barrel_02': case 'barrel_03': {
      const r = wide * 0.8, up = topTris(g, 0.07, r), lid = take(g, up).translate(0, 0.012, 0); lid.computeBoundingBox(); const y = lid.boundingBox!.max.y, rim = skin(g, new THREE.CylinderGeometry(r, r, 0.022, 24, 1, true).translate(0, y - 0.01, 0)), disc = skin(g, new THREE.CircleGeometry(r, 24).rotateX(-Math.PI / 2).translate(0, y - 0.002, 0));
      // Lifted off and set back crooked: it slides across, and one edge catches on the rim.
      pieces.push({ i: main, geo: join([disc, rim]), pose: (m, t) => { swing('z', [r, y, 0], -0.16 * t)(m, 1); m.premultiply(new THREE.Matrix4().makeTranslation(-r * 0.85 * t, 0.05 * t, r * 0.2 * t)); } });
      hole = new THREE.CircleGeometry(r * 0.94, 24).rotateX(-Math.PI / 2).translate(0, y - 0.008, 0); lid.dispose(); break;
    }
    // Open shelves have nothing to open, so a lidded bin stands on one and is dragged out.
    case 'Shelf_01': case 'steel_frame_shelves_01': {
      const wood = kind === 'Shelf_01', w = wood ? 0.34 : 0.44, h = wood ? 0.13 : 0.19, d = wood ? 0.17 : 0.3, y = wood ? 0.94 : 1.146, z = wood ? 0.135 : 0.06 * front, far = front * (wood ? 0.09 : 0.14), back = z - front * d / 2;
      made([[w, 0.012, d, 0, y + 0.006, z], [w, h, 0.012, 0, y + h / 2, z - d / 2], [w, h, 0.012, 0, y + h / 2, z + d / 2], [0.012, h, d, -w / 2, y + h / 2, z], [0.012, h, d, w / 2, y + h / 2, z]], pull([0, 0, far]));
      made([[w + 0.03, 0.016, d + 0.024, 0, y + h + 0.008, z], [w * 0.3, 0.014, 0.02, 0, y + h + 0.022, z]], (m, t) => { swing('x', [0, y + h, back], -0.85 * front * t)(m, 1); m.premultiply(new THREE.Matrix4().makeTranslation(0, 0, far * t)); });
      break;
    }
    // The cover is thrown back over the hood, or over the trunk lid, whichever end is searched.
    case 'covered_car': parts.forEach((p, i) => {
      const gone = new Set(lumps(p.geo).filter((l) => l.hi.z - l.lo.z > 2.5).flatMap((l) => l.tris)); if (!gone.size) return; const s = (x: number) => { const k = Math.min(1, Math.max(0, x)); return k * k * (3 - 2 * k); };
      const cloth = take(p.geo, [...gone]); for (const end of [1, -1] as const) pieces.push({ i, end, geo: half(cloth, 0, end), bend: (v, t) => {
        // The lid under it swings up at the front edge. What hung down the sides goes with it and hangs from there.
        const z = v.z * end, from = 0.85, w = s((z - from + 0.1) / 0.3); if (w <= 0) return; const top = 0.97 - Math.max(0, z - 1) * 0.1, hang = Math.max(0, top - v.y), a = 1.02 * t * w, r = Math.max(0, z - from), q = v.y + hang - top; v.y = top + r * Math.sin(a) + q - hang * (1 - 0.72 * t * w); v.z = end * (Math.min(z, from) + r * Math.cos(a)); } });
      // What the lid was hiding: a dark bay, and an engine at the one end.
      const tub = (z0: number, z1: number): [...V, ...V][] => [[1.36, 0.06, z1 - z0, 0, 0.3, (z0 + z1) / 2], [0.05, 0.42, z1 - z0, -0.66, 0.5, (z0 + z1) / 2], [0.05, 0.42, z1 - z0, 0.66, 0.5, (z0 + z1) / 2], [1.36, 0.42, 0.05, 0, 0.5, z0], [1.36, 0.42, 0.05, 0, 0.5, z1]];
      rest[i] = join([take(p.geo, all(p.geo).filter((q) => !gone.has(q))), boards(p.geo, [...tub(0.9, 1.95), ...tub(-1.85, -0.95), [0.44, 0.3, 0.62, 0, 0.5, 1.4], [0.5, 0.07, 0.5, 0, 0.68, 1.4], [0.2, 0.12, 0.2, 0.05, 0.72, 1.32], [0.24, 0.2, 0.17, -0.46, 0.5, 1.72], [0.9, 0.36, 0.05, 0, 0.5, 1.86], [0.42, 0.12, 0.3, 0.3, 0.4, -1.4]])]);
    }); break;
  }
  return { rest, pieces, hole };
}

/** Which way along the depth of a thing has more room: its back is to the wall. */
function facing(p: Prop) {
  const room = (s: number) => { const dx = Math.sin(p.ry) * s, dz = Math.cos(p.ry) * s; for (let d = 0.2; d < 3; d += 0.1) { const x = p.x + dx * d, z = p.z + dz * d; if (boxes.some((b) => b.lvl === p.lvl && b.mat !== 'prop' && b.mat !== 'floor' && x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1 && p.y + 0.5 > b.y0 && p.y + 0.5 < b.y1)) return d; } return 3; };
  return room(-1) > room(1) + 0.15 ? -1 : 1;
}

/** One moving piece of one container, and where its corners live in the shared mesh. */
interface Placed { piece: Piece; geo: THREE.BufferGeometry; from: number; at: THREE.Matrix4 }
interface State { from: number; to: number; k: number; now: number; until: number; parts: Placed[] }
/** How far a searched container is left open. */
const AJAR = 0.42, SECONDS = 0.5;

export class Openables {
  private list = new Map<number, State>(); private searched = new Set<number>(); private run = ''; private dark: THREE.Material | null = null;
  /** The one being searched by whoever holds this screen, or -1. */
  hand = -1;
  constructor(private kit: Kit) {}
  /** Meshes for all copies of one model in one place, or null when nothing there can be searched. */
  build(kind: string, l: Prop[]): THREE.InstancedMesh[] | null {
    const own = l.map((p) => containers.filter((c) => c.of === p)), ids = own.map((q) => q[0]?.id); if (ids.every((i) => i === undefined)) return null;
    const parts = this.kit.parts(kind), cuts = new Map<number, Cut>(), o = new THREE.Object3D(), stay: THREE.BufferGeometry[][] = parts.map(() => []), holes: THREE.BufferGeometry[] = [], count = parts.map(() => 0), moving: { id: number; i: number; q: Placed }[] = [];
    const put = (i: number, g: THREE.BufferGeometry) => { stay[i].push(g); const from = count[i]; count[i] += g.attributes.position.count; return from; };
    l.forEach((p, n) => {
      o.position.set(p.x, p.y, p.z); o.rotation.y = p.ry; o.scale.setScalar(p.s); o.updateMatrix(); const id = ids[n];
      if (id === undefined) { parts.forEach((q, i) => put(i, take(q.geo, all(q.geo)).applyMatrix4(o.matrix))); return; }
      let front = facing(p);
      // A tool chest set with its drawers to the wall is turned round, or nothing would be seen to open. It is near enough square that what it blocks stays the same.
      if (kind === 'metal_tool_chest' && front < 0) { o.rotation.y += Math.PI; o.updateMatrix(); front = 1; }
      let c = cuts.get(front); if (!c) cuts.set(front, c = cut(kind, parts, front));
      c.rest.forEach((g, i) => { if (g.index!.count) put(i, g.clone().applyMatrix4(o.matrix)); });
      if (c.hole) holes.push(c.hole.clone().applyMatrix4(o.matrix));
      const s: State = { from: 0, to: 0, k: 1, now: 0, until: 0, parts: [] }; for (const k of own[n]) this.list.set(k.id, { ...s, parts: [] });
      for (const piece of c.pieces) moving.push({ id: own[n].find((k) => !piece.end || k.end === piece.end)!.id, i: piece.i, q: { piece, geo: null!, from: put(piece.i, piece.geo.clone().applyMatrix4(o.matrix)), at: o.matrix.clone() } });
    });
    const out: THREE.InstancedMesh[] = [], made = parts.map(() => null as THREE.BufferGeometry | null);
    const mesh = (g: THREE.BufferGeometry, m: THREE.Material) => { const im = new THREE.InstancedMesh(g, m, 1); im.setMatrixAt(0, new THREE.Matrix4()); out.push(im); };
    parts.forEach((q, i) => { if (!stay[i].length) return; const g = made[i] = join(stay[i]); mesh(g, q.mat); });
    for (const m of moving) { m.q.geo = made[m.i]!; this.list.get(m.id)!.parts.push(m.q); }
    if (holes.length) mesh(join(holes), this.dark ??= patch(new THREE.MeshStandardMaterial({ color: 0x0a0806, roughness: 1 }), { key: 'hole' }));
    return out;
  }
  /** Someone has searched it: it swings right open, then settles ajar. */
  found(id: number, time: number) { const s = this.list.get(id); if (!s) return; this.searched.add(id); s.until = time + 0.9; }
  /** `run` names the night: a new one refills everything, so it all shuts. */
  update(dt: number, time: number, run: string, emptied: number[]) {
    if (run !== this.run) { this.run = run; this.searched.clear(); for (const s of this.list.values()) s.until = 0; }
    for (const i of emptied) this.searched.add(i);
    for (const [id, s] of this.list) {
      const to = id === this.hand || time < s.until ? 1 : this.searched.has(id) ? AJAR : 0;
      if (to !== s.to) { s.from = s.now; s.to = to; s.k = 0; }
      if (s.k >= 1) continue; s.k = Math.min(1, s.k + dt / SECONDS); const k = s.k, e = k * k * (3 - 2 * k); s.now = s.from + (s.to - s.from) * e; this.pose(s);
    }
  }
  private pose(s: State) {
    const m = new THREE.Matrix4(), v = new THREE.Vector3(), n = new THREE.Matrix3();
    for (const q of s.parts) {
      const at = q.geo.attributes.position as THREE.BufferAttribute, nor = q.geo.attributes.normal as THREE.BufferAttribute, base = q.piece.geo.attributes.position, bn = q.piece.geo.attributes.normal;
      m.identity(); q.piece.pose?.(m, s.now); m.premultiply(q.at); n.getNormalMatrix(m);
      for (let i = 0; i < base.count; i++) {
        v.fromBufferAttribute(base, i); q.piece.bend?.(v, s.now); v.applyMatrix4(m); at.setXYZ(q.from + i, v.x, v.y, v.z);
        v.fromBufferAttribute(bn, i).applyMatrix3(n).normalize(); nor.setXYZ(q.from + i, v.x, v.y, v.z);
      }
      at.needsUpdate = nor.needsUpdate = true;
    }
  }
}
