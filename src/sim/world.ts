/** Collision, sight lines and pathfinding. Runs the same on host and client, with or without a browser. */
import { Box3, BufferAttribute, BufferGeometry, DoubleSide, Ray, Vector3 } from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { boxes, type Box, type Level, groundY, EDGE, FENCE, GATE, HALF, STEEP, edgeR, reach, slope, TUNNEL_Y, TUNNEL_H, dug, BUILDINGS } from './layout';

const CELL = 4;
const key = (cx: number, cz: number, lvl: number) => (cx + 200) * 1000 + (cz + 200) + lvl * 1e6;

/** Boxes in a grid, so nearby ones are found quickly. Holds walls, doors and player-built pieces alike. */
class Hash {
  map = new Map<number, Box[]>();
  private each(b: Box, fn: (k: number) => void) { for (let x = Math.floor(b.x0 / CELL); x <= Math.floor(b.x1 / CELL); x++) for (let z = Math.floor(b.z0 / CELL); z <= Math.floor(b.z1 / CELL); z++) fn(key(x, z, b.lvl)); }
  add(b: Box) { this.each(b, (k) => { let l = this.map.get(k); if (!l) this.map.set(k, l = []); l.push(b); }); }
  remove(b: Box) { this.each(b, (k) => { const l = this.map.get(k), i = l ? l.indexOf(b) : -1; if (i >= 0) l!.splice(i, 1); }); }
  near(x: number, z: number, r: number, lvl: number, out: Box[]) {
    out.length = 0;
    for (let cx = Math.floor((x - r) / CELL); cx <= Math.floor((x + r) / CELL); cx++) for (let cz = Math.floor((z - r) / CELL); cz <= Math.floor((z + r) / CELL); cz++) for (const b of this.map.get(key(cx, cz, lvl)) ?? []) if (!out.includes(b)) out.push(b);
    return out;
  }
}
/** One ray-castable mesh built from boxes: walls and anything else that blocks sight. */
function sightMesh(list: Box[]) {
  const pos = new Float32Array(list.length * 24), idx = new Uint32Array(list.length * 36);
  const F = [0, 1, 2, 2, 1, 3, 4, 6, 5, 5, 6, 7, 0, 2, 4, 4, 2, 6, 1, 5, 3, 3, 5, 7, 0, 4, 1, 1, 4, 5, 2, 3, 6, 6, 3, 7];
  list.forEach((b, i) => { for (let c = 0; c < 8; c++) { const o = i * 24 + c * 3; pos[o] = c & 1 ? b.x1 : b.x0; pos[o + 1] = c & 2 ? b.y1 : b.y0; pos[o + 2] = c & 4 ? b.z1 : b.z0; } for (let j = 0; j < 36; j++) idx[i * 36 + j] = F[j] + i * 8; });
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(pos, 3)); g.setIndex(new BufferAttribute(idx, 1));
  return new MeshBVH(g);
}
/** What a hand cannot get through. Furniture, trunks and fences can be reached past. */
const SOFT = new Set(['prop', 'metal', 'floor', 'boulder', 'bank', 'concrete', 'tower']);
let shared: { bvh: MeshBVH; walls: MeshBVH; nav: [Uint8Array, Uint8Array] } | null = null;
export const NAV = 0.5, NW = (HALF * 2) / NAV;
export const cellOf = (x: number, z: number) => { const cx = Math.floor((x + HALF) / NAV), cz = Math.floor((z + HALF) / NAV); return cx < 0 || cz < 0 || cx >= NW || cz >= NW ? -1 : cz * NW + cx; };
export const cellX = (c: number) => ((c % NW) + 0.5) * NAV - HALF, cellZ = (c: number) => (Math.floor(c / NW) + 0.5) * NAV - HALF;
function stamp(nav: Uint8Array, b: Box, v: number, grow = 0.24) {
  if (b.seg) { const [x0, z0, x1, z1] = b.seg, n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 0.25); for (let i = 0; i <= n; i++) { const x = x0 + (x1 - x0) * i / n, z = z0 + (z1 - z0) * i / n; stamp(nav, { x0: x - 0.1, x1: x + 0.1, z0: z - 0.1, z1: z + 0.1 } as Box, v, grow); } return; }
  const ax = Math.max(0, Math.ceil((b.x0 - grow + HALF) / NAV - 0.5)), bx = Math.min(NW - 1, Math.floor((b.x1 + grow + HALF) / NAV - 0.5)), az = Math.max(0, Math.ceil((b.z0 - grow + HALF) / NAV - 0.5)), bz = Math.min(NW - 1, Math.floor((b.z1 + grow + HALF) / NAV - 0.5));
  for (let z = az; z <= bz; z++) for (let x = ax; x <= bx; x++) nav[z * NW + x] = v;
}
const GATE_REF = -77, GATE_BOX: Box = { x0: GATE.x - GATE.w / 2 - 0.4, x1: GATE.x + GATE.w / 2 + 0.4, z0: GATE.z - 0.12, z1: GATE.z + 0.12, y0: -30, y1: 40, lvl: 0, mat: 'fence', see: true };
function build() {
  const nav: [Uint8Array, Uint8Array] = [new Uint8Array(NW * NW), new Uint8Array(NW * NW)];
  for (let z = 0; z < NW; z++) for (let x = 0; x < NW; x++) { const wx = (x + 0.5) * NAV - HALF, wz = (z + 0.5) * NAV - HALF; if (![[0.26, 0.26], [-0.26, 0.26], [0.26, -0.26], [-0.26, -0.26]].every(([a, c]) => dug(wx + a, wz + c))) nav[1][z * NW + x] = 1; }
  for (const b of boxes) if (b.mat !== 'floor' && b.mat !== 'ceiling' && b.mat !== 'rock') { if (b.b !== undefined && b.b >= 0 && b.y1 <= BUILDINGS[b.b].y + 0.1) continue; if (b.lvl === 0 && b.y0 > groundY((b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2) + 1.5) continue; stamp(nav[b.lvl], b, 1); }
  stamp(nav[0], GATE_BOX, 1);
  // Too steep to climb. Worked out on a coarse grid, since hills are smooth.
  { const S = 2, n = HALF * 2 / S, h = new Float32Array((n + 1) ** 2); for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const x = i * S - HALF, z = j * S - HALF; h[j * (n + 1) + i] = reach(x, z) > FENCE - 6 ? groundY(x, z) : 0; }
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = j * (n + 1) + i, x = i * S - HALF, z = j * S - HALF; const far = reach(x + 1, z + 1); if (far < FENCE) continue; if (far > EDGE) { stamp(nav[0], { x0: x, x1: x + S, z0: z, z1: z + S } as Box, 1, 0); continue; } const a = h[k], b = h[k + 1], c = h[k + n + 1], d = h[k + n + 2]; if (Math.hypot(b + d - a - c, c + d - a - b) / (2 * S) > STEEP * 0.94) stamp(nav[0], { x0: x, x1: x + S, z0: z, z1: z + S } as Box, 1, 0); } }
  return { bvh: sightMesh(boxes.filter((b) => !b.see && b.mat !== 'floor')), walls: sightMesh(boxes.filter((b) => !b.see && !SOFT.has(b.mat))), nav };
}

export interface Body { x: number; y: number; z: number; vy: number; lvl: Level; ground: boolean }
const tmp: Box[] = [];
export class World {
  private hash = new Hash();
  private bvh: MeshBVH; private walls: MeshBVH; baseNav: [Uint8Array, Uint8Array];
  /** Doors and player-built pieces, by reference number. */
  solids = new Map<number, Box[]>();
  /** Cells that can be entered only by opening or breaking something: cell -> reference number. */
  portals = [new Map<number, number>(), new Map<number, number>()];
  constructor() { shared ??= build(); this.bvh = shared.bvh; this.walls = shared.walls; this.baseNav = shared.nav; for (const b of boxes) this.hash.add(b); this.gate(true); }
  setSolid(ref: number, list: Box[] | null, blocksPath = true) {
    for (const b of this.solids.get(ref) ?? []) { this.hash.remove(b); for (const [c, r] of this.portals[b.lvl]) if (r === ref) this.portals[b.lvl].delete(c); }
    this.solids.delete(ref);
    if (!list) return;
    this.solids.set(ref, list);
    for (const b of list) { b.ref = ref; this.hash.add(b); if (blocksPath) this.markPortal(ref, b); }
  }
  /** The gate is never locked. It can still be shut for a check. Walkers it chases go around by the gaps in the fence, open or not. */
  gate(open: boolean) { if (open !== !this.solids.has(GATE_REF)) this.setSolid(GATE_REF, open ? null : [{ ...GATE_BOX }], false); }
  /** Takes away something that was always there, like a tree. Paths still go around the spot. */
  clear(b: Box) { this.hash.remove(b); }
  markPortal(ref: number, b: Box) {
    const g = 0.24, m = this.portals[b.lvl];
    for (let z = Math.ceil((b.z0 - g + HALF) / NAV - 0.5); z <= Math.floor((b.z1 + g + HALF) / NAV - 0.5); z++) for (let x = Math.ceil((b.x0 - g + HALF) / NAV - 0.5); x <= Math.floor((b.x1 + g + HALF) / NAV - 0.5); x++) m.set(z * NW + x, ref);
  }
  floorAt(x: number, z: number, y: number, lvl: Level, r = 0.18): number {
    let best = lvl === 1 ? TUNNEL_Y : groundY(x, z);
    for (const b of this.hash.near(x, z, r, lvl, tmp)) if (x + r > b.x0 && x - r < b.x1 && z + r > b.z0 && z - r < b.z1 && b.y1 <= y + 0.45 && b.y1 > best) best = b.y1;
    return best;
  }
  /** Whether anything solid is in a space. */
  blocked(x0: number, x1: number, z0: number, z1: number, y0: number, y1: number, lvl: Level): boolean { for (const b of this.hash.near((x0 + x1) / 2, (z0 + z1) / 2, Math.max(x1 - x0, z1 - z0) / 2 + 0.1, lvl, tmp)) if (b.x0 < x1 && b.x1 > x0 && b.z0 < z1 && b.z1 > z0 && b.y0 < y1 && b.y1 > y0) return true; return false; }
  /** Moves a standing body, sliding along walls and stepping up small ledges. */
  move(p: Body, dx: number, dz: number, dt: number, radius: number, height: number, step = 0.42) {
    const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / (radius * 0.6)));
    for (let i = 0; i < n; i++) { let mx = dx / n, mz = dz / n;
      // Steep ground: you can go along it or down, not up.
      const far = p.lvl === 0 ? reach(p.x, p.z) : 0; if (far > FENCE) { const [gx, gz] = slope(p.x + mx * 2, p.z + mz * 2), g = Math.hypot(gx, gz), up = (mx * gx + mz * gz) / (g || 1); if (g > STEEP && up > 0) { mx -= gx / g * up; mz -= gz / g * up; } }
      p.x += mx; p.z += mz; this.push(p, radius, height, step);
      // The end of the valley: you slide along it.
      if (far > EDGE - 2) { const r = Math.hypot(p.x, p.z), e = edgeR(p.x, p.z); if (r > e) { p.x *= e / r; p.z *= e / r; } } }
    const floor = this.floorAt(p.x, p.z, p.y, p.lvl);
    if (p.y > floor + 0.02 && !(p.ground && p.y - floor < 0.5)) { p.vy -= 18 * dt; p.y += p.vy * dt; p.ground = false; if (p.y <= floor) { p.y = floor; p.vy = 0; p.ground = true; } }
    else { p.y = floor; p.vy = 0; p.ground = true; }
  }
  private push(p: Body, r: number, h: number, step: number) {
    for (let pass = 0; pass < 2; pass++) for (const b of this.hash.near(p.x, p.z, r, p.lvl, tmp)) {
      if (b.y1 <= p.y + step || b.y0 >= p.y + h) continue;
      let nx = Math.max(b.x0, Math.min(p.x, b.x1)), nz = Math.max(b.z0, Math.min(p.z, b.z1));
      if (b.seg) { const [ax, az, cx, cz] = b.seg, ux = cx - ax, uz = cz - az, t = Math.max(0, Math.min(1, ((p.x - ax) * ux + (p.z - az) * uz) / (ux * ux + uz * uz))); nx = ax + ux * t; nz = az + uz * t; }
      let ex = p.x - nx, ez = p.z - nz; const d = ex * ex + ez * ez;
      if (d >= r * r) continue;
      if (d > 1e-9) { const l = Math.sqrt(d); ex /= l; ez /= l; p.x = nx + ex * r; p.z = nz + ez * r; }
      else { const l = p.x - b.x0, q = b.x1 - p.x, t = p.z - b.z0, u = b.z1 - p.z, m = Math.min(l, q, t, u); if (m === l) p.x = b.x0 - r; else if (m === q) p.x = b.x1 + r; else if (m === t) p.z = b.z0 - r; else p.z = b.z1 + r; }
    }
  }
  /** Distance to the first thing that blocks sight, or Infinity. */
  ray(o: Vector3, dir: Vector3, max: number, lvl: Level): number {
    const hit = this.bvh.raycastFirst(new Ray(o, dir), DoubleSide); let best = hit && hit.distance < max ? hit.distance : Infinity;
    const b3 = new Box3(), at = new Vector3(), ray = new Ray(o, dir);
    for (const list of this.solids.values()) for (const b of list) { if (b.lvl !== lvl || b.see) continue; b3.min.set(b.x0, b.y0, b.z0); b3.max.set(b.x1, b.y1, b.z1); if (ray.intersectBox(b3, at)) { const d = at.distanceTo(o); if (d < max && d < best) best = d; } }
    if (lvl === 0) for (let d = 3; d < Math.min(max, best); d += 3) if (o.y + dir.y * d < groundY(o.x + dir.x * d, o.z + dir.z * d)) return d;
    return best;
  }
  sees(ax: number, ay: number, az: number, bx: number, by: number, bz: number, lvl: Level) {
    const o = new Vector3(ax, ay, az), d = new Vector3(bx - ax, by - ay, bz - az), l = d.length(); if (l < 0.01) return true;
    return this.ray(o, d.multiplyScalar(1 / l), l - 0.05, lvl) === Infinity;
  }
  /** Whether a wall, a shut door or a built piece stands between an eye and a thing. The last bit of the way, as deep as the thing is, does not count. */
  walled(ax: number, ay: number, az: number, bx: number, by: number, bz: number, lvl: Level, deep = 0.12) {
    const o = new Vector3(ax, ay, az), d = new Vector3(bx - ax, by - ay, bz - az), l = d.length(), max = l - deep; if (max <= 0) return false; const ray = new Ray(o, d.multiplyScalar(1 / l)), hit = this.walls.raycastFirst(ray, DoubleSide); if (hit && hit.distance < max) return true;
    const b3 = new Box3(), at = new Vector3(); for (const list of this.solids.values()) for (const b of list) { if (b.lvl !== lvl || (b.mat !== 'door' && (b.mat !== 'piece' || b.see))) continue; b3.min.set(b.x0, b.y0, b.z0); b3.max.set(b.x1, b.y1, b.z1); if (ray.intersectBox(b3, at) && at.distanceTo(o) < max) return true; }
    return false;
  }
  walkable(c: number, lvl: Level) { return c >= 0 && !this.baseNav[lvl][c]; }
  clearLine(ax: number, az: number, bx: number, bz: number, lvl: Level) {
    const l = Math.hypot(bx - ax, bz - az), n = Math.ceil(l / 0.25);
    for (let i = 0; i <= n; i++) { const c = cellOf(ax + (bx - ax) * i / n, az + (bz - az) * i / n); if (!this.walkable(c, lvl) || this.portals[lvl].has(c)) return false; }
    return true;
  }
  nearestFree(x: number, z: number, lvl: Level, max = 6): [number, number] | null {
    const c = cellOf(x, z); if (this.walkable(c, lvl) && !this.portals[lvl].has(c)) return [x, z];
    for (let r = NAV; r <= max; r += NAV) for (let a = 0; a < 16; a++) { const px = x + Math.cos(a * Math.PI / 8) * r, pz = z + Math.sin(a * Math.PI / 8) * r, q = cellOf(px, pz); if (this.walkable(q, lvl) && !this.portals[lvl].has(q)) return [px, pz]; }
    return null;
  }
  /** A* on the grid. `cost(ref)` prices a door or wall that would have to be opened or broken; Infinity means never. */
  path(ax: number, az: number, bx: number, bz: number, lvl: Level, cost: (ref: number) => number, limit = 14000, partial = false): { x: number; z: number; ref?: number }[] | null {
    const s = this.nearestFree(ax, az, lvl), e = this.nearestFree(bx, bz, lvl); if (!s || !e) return null;
    const start = cellOf(...s), goal = cellOf(...e); if (start === goal) return [{ x: e[0], z: e[1] }];
    const g = scratchG, from = scratchFrom, run = ++stampId, seen = scratchSeen, nav = this.baseNav[lvl], por = this.portals[lvl];
    const gx = goal % NW, gz = Math.floor(goal / NW), H = (c: number) => { const dx = Math.abs((c % NW) - gx), dz = Math.abs(Math.floor(c / NW) - gz); return (dx + dz - 0.586 * Math.min(dx, dz)) * 1.5; };
    heapN = 0; g[start] = 0; seen[start] = run; from[start] = -1; push(start, H(start)); let steps = 0, bestC = start, bestH = H(start);
    const trace = (c: number) => {
      const cells: number[] = []; for (let q = c; q !== -1; q = from[q]) cells.push(q); cells.reverse();
      const out: { x: number; z: number; ref?: number }[] = []; let last = 0;
      for (let i = 1; i < cells.length; i++) { const ref = por.get(cells[i]), prev = por.get(cells[i - 1]); if (ref !== undefined && ref !== prev) { out.push({ x: cellX(cells[i - 1]), z: cellZ(cells[i - 1]) }, { x: cellX(cells[i]), z: cellZ(cells[i]), ref }); last = i; } else if (i - last >= 3 || i === cells.length - 1) { out.push({ x: cellX(cells[i]), z: cellZ(cells[i]), ref }); last = i; } }
      return out;
    };
    while (heapN && steps++ < limit) {
      const c = pop(); if (closed[c] === run) continue; closed[c] = run;
      if (c === goal) return trace(c);
      if (partial) { const h = H(c); if (h < bestH) { bestH = h; bestC = c; } }
      const cx = c % NW, cz = Math.floor(c / NW);
      for (let k = 0; k < 8; k++) {
        const nx = cx + DX[k], nz = cz + DZ[k]; if (nx < 0 || nz < 0 || nx >= NW || nz >= NW) continue; const q = nz * NW + nx; if (nav[q] || closed[q] === run) continue;
        if (k >= 4 && (nav[cz * NW + nx] || nav[nz * NW + cx])) continue;
        let w = k < 4 ? 1 : 1.414; const ref = por.get(q); if (ref !== undefined) { const p = cost(ref); if (p === Infinity) continue; w += p; }
        const ng = g[c] + w; if (seen[q] !== run || ng < g[q]) { seen[q] = run; g[q] = ng; from[q] = c; push(q, ng + H(q)); }
      }
    }
    return partial && bestC !== start ? trace(bestC) : null;
  }
}
const DX = [1, -1, 0, 0, 1, 1, -1, -1], DZ = [0, 0, 1, -1, 1, -1, 1, -1];
const scratchG = new Float32Array(NW * NW), scratchFrom = new Int32Array(NW * NW), scratchSeen = new Uint32Array(NW * NW), closed = new Uint32Array(NW * NW); let stampId = 0;
let heapC = new Int32Array(1 << 17), heapF = new Float32Array(1 << 17), heapN = 0;
function push(c: number, f: number) { if (heapN >= heapC.length) return; let i = heapN++; while (i) { const p = (i - 1) >> 1; if (heapF[p] <= f) break; heapF[i] = heapF[p]; heapC[i] = heapC[p]; i = p; } heapF[i] = f; heapC[i] = c; }
function pop() { const top = heapC[0], f = heapF[--heapN], c = heapC[heapN]; let i = 0; for (;;) { let k = i * 2 + 1; if (k >= heapN) break; if (k + 1 < heapN && heapF[k + 1] < heapF[k]) k++; if (heapF[k] >= f) break; heapF[i] = heapF[k]; heapC[i] = heapC[k]; i = k; } heapF[i] = f; heapC[i] = c; return top; }
export { TUNNEL_H };
