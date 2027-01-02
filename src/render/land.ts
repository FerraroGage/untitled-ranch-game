/** The ground as drawn: square pieces that get simpler with distance, one coarse sheet for everything far off, and mountains nobody can reach. */
import { AIR, FOG, U } from './kit';
import * as THREE from 'three';
import { MeshoptSimplifier } from 'meshoptimizer/simplifier';
import { FENCE, LAND, buildingAt, groundY, reach, woods } from '../sim/layout';
import { clamp, fbm, noise2, smooth } from '../core/rng';
import type { Culler } from './cull';
export const PIECE = 50; /** Which square of ground a point is on. */ export const standing = (x: number, z: number) => Math.floor((x + LAND) / PIECE) * 1000 + Math.floor((z + LAND) / PIECE); const N = LAND * 2 / PIECE;
/** Heights of every piece, a little smoother than the real ground on phones. Grass stands on these, or short blades would sink out of sight. */
export class Land {
  private h = new Map<number, Float32Array>();
  /** cells: squares along one piece, inside the ranch and outside it. Both can be halved twice. */
  constructor(public cells: [number, number]) { for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const n = this.at(i, j), m = n + 3, h = new Float32Array(m * m), s = PIECE / n, x = i * PIECE - LAND, z = j * PIECE - LAND; for (let b = 0; b < m; b++) for (let a = 0; a < m; a++) { const X = x + (a - 1) * s, Z = z + (b - 1) * s; h[b * m + a] = groundY(X, Z) - (buildingAt(X, Z) ? 0.35 : 0); /* Kept below the floors. */ } this.h.set(j * N + i, h); } }
  at(i: number, j: number) { return this.cells[i > 2 && i < 9 && j > 2 && j < 9 ? 0 : 1]; }
  piece(i: number, j: number) { return this.h.get(j * N + i)!; }
  y(x: number, z: number) { const i = Math.min(N - 1, Math.max(0, Math.floor((x + LAND) / PIECE))), j = Math.min(N - 1, Math.max(0, Math.floor((z + LAND) / PIECE))), n = this.at(i, j), m = n + 3, h = this.piece(i, j), s = PIECE / n, fx = (x + LAND - i * PIECE) / s, fz = (z + LAND - j * PIECE) / s, a = Math.min(n - 1, Math.floor(fx)), b = Math.min(n - 1, Math.floor(fz)), u = fx - a, v = fz - b, k = (b + 1) * m + a + 1, p = h[k], q = h[k + 1], r = h[k + m], t = h[k + m + 1]; return u + v < 1 ? p + (q - p) * u + (r - p) * v : t + (r - t) * (1 - u) + (q - t) * (1 - v); }
}
const b3 = (x: number, z: number, o: Uint8Array, k: number) => { o[k] = fbm(x / 13, z / 13, 21, 3) * 255; o[k + 1] = fbm(x / 34, z / 34, 61, 3) * 255; o[k + 2] = noise2(x / 5, z / 5, 9) * 255; o[k + 3] = reach(x, z) > FENCE + 6 ? woods(x, z) * 255 : 0; };
/** Triangles for a piece at full, half and quarter detail, each with a skirt that hides the gaps between neighbors. */
function pattern(n: number) {
  const idx: number[] = [], parts: [number, number][] = [], /** How much of each part is ground, before its skirt. */ tops: number[] = [], row = n + 1, base = row * row, skirt = (side: number, i: number) => base + side * row + i, edge = (side: number, i: number) => side === 0 ? i : side === 1 ? n * row + i : side === 2 ? i * row : i * row + n;
  for (const s of [1, 2, 4]) { const from = idx.length; let top = 0; for (let j = 0; j < n; j += s) for (let i = 0; i < n; i += s) { const k = j * row + i, d = s * row; idx.push(k, k + d, k + s, k + s, k + d, k + d + s); } top = idx.length - from; for (let e = 0; e < 4; e++) for (let i = 0; i < n; i += s) { const a = edge(e, i), b = edge(e, i + s), c = skirt(e, i), d = skirt(e, i + s); if (e === 1 || e === 2) idx.push(a, c, b, b, c, d); else idx.push(a, b, c, b, d, c); } parts.push([from, idx.length - from]); tops.push(top); }
  return { index: new Uint16Array(idx), parts, tops };
}
/** How far, in meters, the drawn ground may lie off the finest shape, for each amount of detail. */ const OFF = [0.018, 0.045, 0.12];
/** Keeps triangles only where the ground bends or changes its look. The edge of a piece stays as it is, so neighbors still meet. */
function flatter(from: Uint16Array, pos: Float32Array, nor: Int8Array, col: Uint8Array, n: number, X: number, Z: number, off: number) {
  const p = new Float32Array(n * 3), a = new Float32Array(n * 5); for (let v = 0; v < n; v++) { p[v * 3] = pos[v * 3] - X; p[v * 3 + 1] = pos[v * 3 + 1]; p[v * 3 + 2] = pos[v * 3 + 2] - Z; a[v * 5] = nor[v * 4] / 127; a[v * 5 + 1] = nor[v * 4 + 2] / 127; for (let k = 0; k < 3; k++) a[v * 5 + 2 + k] = col[v * 4 + k] / 255; }
  return MeshoptSimplifier.simplifyWithAttributes(new Uint32Array(from), p, 3, a, 5, [0.3, 0.3, 0.07, 0.07, 0.07], null, 0, off, ['LockBorder', 'ErrorAbsolute'])[0];
}
/** From where to where each amount of detail is drawn, and over how many meters it trades places with the next. */
export const RINGS = [0, 1, 2].map(() => ({ value: new THREE.Vector2(-99, 1e5) })), FADE = 9;
export class Terrain {
  group = new THREE.Group(); private list: { m: THREE.Mesh[]; x: number; z: number; y: number; r: number; parts: [number, number][] }[] = []; sheet: THREE.Mesh; /** The far ground in squares. Only those in view are put in the list of triangles to draw. */ private far: { x: number; z: number; lo: number; hi: number; i: number[] }[] = []; private had = ''; private wide = 0; tris = 0;
  constructor(land: Land, mats: THREE.Material[], far: THREE.Material, private near: number, coarse: number, /** Where full and half detail end, in meters. */ private ends: [number, number], /** Leave out triangles where the ground is flat. Takes a moment while loading, and the coarse ground of phones gains next to nothing. */ trim = true, /** Low and lowest: a piece shows one amount of detail as a whole, so no pixel is worked out twice or thrown away. */ private whole = false) {
    this.group.name = 'ground'; const pat = new Map([...new Set(land.cells)].map((n) => [n, pattern(n)]));
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const n = land.at(i, j), m = n + 3, h = land.piece(i, j), s = PIECE / n, X = i * PIECE - LAND, Z = j * PIECE - LAND, row = n + 1, count = row * row + row * 4, pos = new Float32Array(count * 3), nor = new Int8Array(count * 4), col = new Uint8Array(count * 4); let lo = 1e9, hi = -1e9;
      for (let b = 0, v = 0; b <= n; b++) for (let a = 0; a <= n; a++, v++) { const k = (b + 1) * m + a + 1, y = h[k], nx = h[k - 1] - h[k + 1], nz = h[k - m] - h[k + m], l = Math.hypot(nx, 2 * s, nz); pos[v * 3] = X + a * s; pos[v * 3 + 1] = y; pos[v * 3 + 2] = Z + b * s; nor[v * 4] = nx / l * 127; nor[v * 4 + 1] = 2 * s / l * 127; nor[v * 4 + 2] = nz / l * 127; b3(X + a * s, Z + b * s, col, v * 4); lo = Math.min(lo, y); hi = Math.max(hi, y); }
      for (let e = 0; e < 4; e++) for (let q = 0; q <= n; q++) { const v = e === 0 ? q : e === 1 ? n * row + q : e === 2 ? q * row : q * row + n, w = row * row + e * row + q; pos.copyWithin(w * 3, v * 3, v * 3 + 3); pos[w * 3 + 1] -= 1.6; nor.copyWithin(w * 4, v * 4, v * 4 + 4); col.copyWithin(w * 4, v * 4, v * 4 + 4); }
      const g = new THREE.BufferGeometry(), p = pat.get(n)!, ixs: Uint16Array[] = []; g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true)); g.setAttribute('blend', new THREE.BufferAttribute(col, 4, true)); const own: [number, number][] = p.parts.map(([at, len], l) => { const t = !trim ? p.index.subarray(at, at + p.tops[l]) : flatter(p.index.subarray(at, at + p.tops[l]), pos, nor, col, row * row, X, Z, OFF[l]), skirt = p.index.subarray(at + p.tops[l], at + len), all = new Uint16Array(t.length + skirt.length); all.set(t); all.set(skirt, t.length); ixs.push(all); return [0, all.length]; }); const m3 = mats.map((mat, l) => { const q = new THREE.BufferGeometry(); for (const [k, a] of Object.entries(g.attributes)) q.setAttribute(k, a); q.setIndex(new THREE.BufferAttribute(ixs[l], 1)); const mesh = new THREE.Mesh(q, mat); mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.visible = false; mesh.renderOrder = 2; this.group.add(mesh); return mesh; }); this.list.push({ m: m3, x: X + PIECE / 2, z: Z + PIECE / 2, y: (lo + hi) / 2, r: Math.hypot(PIECE * 0.71, (hi - lo) / 2 + 1), parts: own });
    }
    const n = coarse, row = n + 1, s = LAND * 2 / n, pos = new Float32Array(row * row * 3), nor = new Int8Array(row * row * 4), col = new Uint8Array(row * row * 4), idx: number[] = [], H = (a: number, b: number) => groundY(a * s - LAND, b * s - LAND), hs = new Float32Array((n + 3) ** 2); for (let b = -1; b <= n + 1; b++) for (let a = -1; a <= n + 1; a++) hs[(b + 1) * (n + 3) + a + 1] = H(a, b);
    for (let b = 0, v = 0; b <= n; b++) for (let a = 0; a <= n; a++, v++) { const k = (b + 1) * (n + 3) + a + 1, nx = hs[k - 1] - hs[k + 1], nz = hs[k - n - 3] - hs[k + n + 3], l = Math.hypot(nx, 2 * s, nz); pos.set([a * s - LAND, hs[k] - 0.35, b * s - LAND], v * 3); nor.set([nx / l * 127, 2 * s / l * 127, nz / l * 127, 0], v * 4); b3(a * s - LAND, b * s - LAND, col, v * 4); }
    const Q = 6; this.wide = Q * s * 0.71 + 1; for (let b = 0; b < n; b += Q) for (let a = 0; a < n; a += Q) { const f = { x: (a + Q / 2) * s - LAND, z: (b + Q / 2) * s - LAND, lo: 1e9, hi: -1e9, i: [] as number[] }; for (let q = b; q <= Math.min(n, b + Q); q++) for (let p = a; p <= Math.min(n, a + Q); p++) { const v = q * row + p, y = pos[v * 3 + 1]; f.lo = Math.min(f.lo, y); f.hi = Math.max(f.hi, y); if (p < Math.min(n, a + Q) && q < Math.min(n, b + Q)) f.i.push(v, v + row, v + 1, v + 1, v + row, v + row + 1); } this.far.push(f); idx.push(...f.i); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true)); g.setAttribute('blend', new THREE.BufferAttribute(col, 4, true)); g.setIndex(idx); this.sheet = new THREE.Mesh(g, far); this.sheet.frustumCulled = false; this.sheet.renderOrder = 3; this.group.add(this.sheet);
  }
  /** Paints the soil picture, once what it is made of has loaded. */ paint?: () => void;
  /** Every piece at its finest. */ get shapes() { return this.list.map((p) => p.m[0].geometry); }
  /** cut: how much sooner detail should go. */
  update(c: Culler, cut: number, stood?: Set<number>) {
    { let key = ''; const on = this.far.filter((f, k) => { const s = c.post(f.x, f.lo, f.z, f.hi - f.lo, this.wide + 4 + Math.hypot(f.x - c.x, f.z - c.z) * 0.07); /* As wide as the forest looks, or trees at the edge would stand on nothing. */ if (s) key += k + ','; return s; }); if (key !== this.had) { this.had = key; const ix = this.sheet.geometry.index!, a = ix.array; let n = 0; for (const f of on) { a.set(f.i, n); n += f.i.length; } ix.clearUpdateRanges(); ix.addUpdateRange(0, n); ix.needsUpdate = true; this.sheet.geometry.setDrawRange(0, n); this.sheet.visible = n > 0; } }
const k = Math.max(1, Math.min(1.5, cut)), R = this.near / k, a = this.ends[0] / k, b = this.ends[1] / k; RINGS[0].value.set(-99, a); RINGS[1].value.set(a, b); RINGS[2].value.set(b, 1e5); this.tris = 0;
    // A piece is drawn once for every ring it reaches into. Where two rings meet, each pixel picks one of them.
    for (const p of this.list) { const ex = Math.abs(p.x - c.x), ez = Math.abs(p.z - c.z), d = Math.hypot(Math.max(0, ex - PIECE / 2), Math.max(0, ez - PIECE / 2)), most = Math.hypot(ex + PIECE / 2, ez + PIECE / 2), on = d < R + 14 && (c.sees(p.x, p.y, p.z, p.r) || !!stood?.has(standing(p.x, p.z))); if (this.whole) { const l = d < a ? 0 : d < b ? 1 : 2; p.m.forEach((m, i) => { m.visible = on && i === l; if (m.visible) this.tris += p.parts[i][1] / 3; }); continue; } p.m.forEach((m, l) => { m.visible = on && d < RINGS[l].value.y + FADE && most > RINGS[l].value.x; if (m.visible) this.tris += p.parts[l][1] / 3; }); }
  }
}
const hash = (x: number, y: number) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
/** How high the far mountains stand. Steep places take on less of the finer shapes, the way water and ice wear real ones: sharp ribs above, smooth slopes and valleys below. */
function far(x: number, z: number, n = 9) {
  const d = Math.hypot(x, z), rise = smooth(330, 1050, d); let px = x / 560 + 11.3, pz = z / 560 + 4.7, a = 0.5, s = 0, dx = 0, dz = 0;
  for (let o = 0; o < n; o++) { const i = Math.floor(px), j = Math.floor(pz), u = px - i, v = pz - j, U = u * u * u * (u * (u * 6 - 15) + 10), V = v * v * v * (v * (v * 6 - 15) + 10), A = hash(i, j), B = hash(i + 1, j), C = hash(i, j + 1), D = hash(i + 1, j + 1), k = A - B - C + D; dx += 30 * u * u * (u * (u - 2) + 1) * (B - A + k * V); dz += 30 * v * v * (v * (v - 2) + 1) * (C - A + k * U); s += a * (A + (B - A) * U + (C - A) * V + k * U * V) / (1 + dx * dx + dz * dz); a *= 0.5; const q = (px * 0.8 - pz * 0.6) * 2; pz = (px * 0.6 + pz * 0.8) * 2; px = q; }
  return 14 + rise * (50 + 640 * Math.pow(Math.max(0, s), 1.15) * (0.7 + 0.6 * noise2(x / 700 + 9, z / 700, 77)));
}
/** How many rows and columns of the ring go into one chunk. */ const DEEP = 5, WIDE = 14;
interface Chunk { b: number; a: number; x: number; z: number; lo: number; hi: number; w: number; on: boolean }
/** A ring of real mountains around the valley, drawn right behind the sky, farthest first. Only the chunks that can be seen are drawn. */
export class Mountains {
  mesh: THREE.Mesh; private chunks: Chunk[] = []; private turns = 0; private rows = 0; private had = ''; /** Chunks drawn, and all of them. */ get held() { return [this.mesh.visible ? this.chunks.filter((c) => c.on).length : 0, this.chunks.length]; }
  /** Finds the chunks in view. Rows stay in order, far to near, because they are painted over each other. */
  cull(c: Culler) {
    if (!this.mesh.visible) return; let key = ''; this.chunks.forEach((q, i) => { q.on = c.post(q.x, q.lo, q.z, q.hi - q.lo, q.w, true) && !c.hills?.covers(q.x, q.hi, q.z, q.w); if (q.on) key += i + ','; }); if (key === this.had) return; this.had = key;
    const ix = this.mesh.geometry.index!, o = ix.array, T = this.turns, per = Math.ceil(T / WIDE); let n = 0; for (let j = 0; j < this.rows; j++) for (let s = 0; s < per; s++) { const q = this.chunks[Math.floor(j / DEEP) * per + s]; if (!q.on) continue; for (let i = q.a, e = Math.min(T, q.a + WIDE); i < e; i++) { const k = j * (T + 1) + i, d = k + T + 1; o[n++] = k; o[n++] = d; o[n++] = k + 1; o[n++] = k + 1; o[n++] = d; o[n++] = d + 1; } }
    ix.clearUpdateRanges(); ix.addUpdateRange(0, n); ix.needsUpdate = true; this.mesh.geometry.setDrawRange(0, n);
  } private u = { light: { value: new THREE.Color() }, air: { value: new THREE.Color() }, uFogC: U.uFogC, uFogD: U.uFogD, uFar: U.uFar, uTime: U.uTime, to: { value: new THREE.Vector3(0, 1, 0) }, low: { value: 0 } };
  constructor(turns: number, rows: number, rock: THREE.Texture, fine = false, /** Lowest: one look at the rock instead of three. */ plain = false) {
    // The way every spot faces, worked out far finer than the shape itself: gullies and ribs cost nothing to draw this way.
    const FW = 1536, FH = 256, face = new Uint8Array(fine ? FW * FH * 4 : 4); if (fine) { const hs = new Float32Array(FW * (FH + 1)), rad = (j: number) => 1500 - 1200 * Math.pow(j / FH, 0.85);
      for (let j = 0; j <= FH; j++) for (let i = 0; i < FW; i++) { const a = i / FW * Math.PI * 2, r = rad(j), x = Math.cos(a) * r, z = Math.sin(a) * r, h = far(x, z); hs[j * FW + i] = h; }
      for (let j = 0; j < FH; j++) for (let i = 0; i < FW; i++) { const a = i / FW * Math.PI * 2, r = rad(j), dr = rad(j + 1) - r, da = r * Math.PI * 2 / FW, h = hs[j * FW + i], gr = (hs[(j + 1) * FW + i] - h) / dr, ga = (hs[j * FW + (i + 1) % FW] - hs[j * FW + (i + FW - 1) % FW]) / (2 * da), nx = -(gr * Math.cos(a) - ga * Math.sin(a)), nz = -(gr * Math.sin(a) + ga * Math.cos(a)), l = Math.hypot(nx, 1, nz), k = (j * FW + i) * 4, hol = (hs[Math.min(FH, j + 2) * FW + i] + hs[Math.max(0, j - 2) * FW + i] + hs[j * FW + (i + 3) % FW] + hs[j * FW + (i + FW - 3) % FW]) / 4 - h; face[k] = (nx / l * 0.5 + 0.5) * 255; face[k + 1] = 255 / l; face[k + 2] = (nz / l * 0.5 + 0.5) * 255; face[k + 3] = clamp(128 + hol * 9, 0, 255); } }
    const ft = new THREE.DataTexture(face, fine ? FW : 1, fine ? FH : 1); ft.wrapS = THREE.RepeatWrapping; ft.magFilter = THREE.LinearFilter; ft.minFilter = THREE.LinearMipmapLinearFilter; ft.generateMipmaps = true; ft.anisotropy = 8; ft.needsUpdate = true;
    const pos: number[] = [], nor: number[] = []; this.turns = turns; this.rows = rows + 1; for (let j = 0; j <= rows + 1; j++) { const foot = j > rows, r = 1500 - (1500 - 300) * Math.pow(Math.min(1, j / rows), 0.85); /* The last row goes straight down, so nobody can look in under the mountains. */ for (let i = 0; i <= turns; i++) { const a = i / turns * Math.PI * 2, x = Math.cos(a) * r, z = Math.sin(a) * r, e = 5; pos.push(x, foot ? -90 : far(x, z, 7), z); const n = new THREE.Vector3(far(x - e, z) - far(x + e, z), 2 * e, far(x, z - e) - far(x, z + e)).normalize(); nor.push(n.x, n.y, n.z); } }
    // Chunks: a stretch of the ring, a few rows deep.
    for (let b = 0; b < this.rows; b += DEEP) for (let a = 0; a < turns; a += WIDE) { const c: Chunk = { b, a, x: 0, z: 0, lo: 1e9, hi: -1e9, w: 0, on: false }, to = Math.min(this.rows, b + DEEP), end = Math.min(turns, a + WIDE), P: number[][] = []; for (let j = b; j <= to; j++) for (let i = a; i <= end; i++) { const k = (j * (turns + 1) + i) * 3; P.push([pos[k], pos[k + 2]]); c.lo = Math.min(c.lo, pos[k + 1]); c.hi = Math.max(c.hi, pos[k + 1]); } c.x = P.reduce((q, v) => q + v[0], 0) / P.length; c.z = P.reduce((q, v) => q + v[1], 0) / P.length; c.w = Math.max(...P.map((v) => Math.hypot(v[0] - c.x, v[1] - c.z))) + 1; this.chunks.push(c); }
    const idx = new Uint32Array(turns * this.rows * 6);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(new THREE.BufferAttribute(idx, 1).setUsage(THREE.DynamicDrawUsage));
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ depthWrite: false, uniforms: { ...this.u, uSunD: U.uSunD, uSunC: U.uSunC, rock: { value: rock }, face: { value: ft } }, defines: fine ? { FINE: 1 } : plain ? { PLAIN: 1 } : {}, vertexShader: 'varying vec3 w; varying vec3 n; void main(){ w=position; n=normal; vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position-cameraPosition,1.); gl_Position=p.xyww; }',
      fragmentShader: `varying vec3 w; varying vec3 n; ${AIR} uniform sampler2D rock,face; uniform vec3 light,air,to; uniform float low,uFogD,uTime; uniform vec2 uFar; uniform vec3 uFogC; ${FOG}
      float hg(vec2 p){ return texture2D(rock,p/260.).g+texture2D(rock,p.yx/83.+.3).g*.5+texture2D(rock,p/31.+.7).g*.22; }
      void main(){ float d=distance(w,cameraPosition), e=2.2+d*.0022; vec2 p=w.xz+vec2(w.y*.55,-w.y*.4); float a=hg(p);
        #ifdef PLAIN
        float ax=a, az=a;
        #else
        float ax=hg(p+vec2(e,0.)), az=hg(p+vec2(0.,e));
        #endif
       
        vec3 N=normalize(n), M=normalize(N+vec3(a-ax,0.,a-az)*(3.4/e)*vec3(2.6,0.,2.6)); float hol=.5;
        #ifdef FINE
        { float an=atan(w.z,w.x)/6.2831853; vec2 fu=vec2(an,pow(clamp((1500.-length(w.xz))/1200.,0.,1.),1.17647)); vec2 fx=vec2(fract(an),fu.y); vec4 fc=textureGrad(face,fx,vec2(length(vec2(dFdx(w.x),dFdx(w.z)))/(6.28*length(w.xz)),0.),vec2(0.,length(vec2(dFdy(w.x),dFdy(w.z)))/1200.)); N=normalize(vec3(fc.r*2.-1.,fc.g,fc.b*2.-1.)); hol=fc.a; M=normalize(N+vec3(a-ax,0.,a-az)*(4.2/e)*vec3(2.6,0.,2.6)); }
        #endif
        float t=a/1.72, h=w.y+(t-.35)*150.;
        vec3 wood=vec3(.019,.026,.017)*(.4+1.6*t), stone=vec3(.1,.098,.096)*(.3+2.*t), snow=vec3(.5,.53,.58);
        vec3 k=mix(wood,stone,smoothstep(105.,190.,h+(1.-M.y)*120.)); { float s_=smoothstep(120.,300.,h+(hol-.5)*120.+low*170.*smoothstep(250.,-500.,w.z)); k=mix(k,snow*.8,s_*smoothstep(1.-.52*s_,1.-.3*s_,M.y+(hol-.5)*.35+(t-.35)*.25)); }
        vec3 q=k*(light*max(0.,dot(M,to))*smoothstep(-.12,.22,dot(normalize(n),to))*.62+air*vec3(.8,.93,1.2)*(.5+.6*M.y))*mix(1.25,.7,hol); /* The same fog as on everything in front of them, and past the end of the view in thick fog nothing of them is left. Right next to the sun they stay a little darker than the sky. */ float f=max(fog_(cameraPosition,w),smoothstep(uFar.x*.62,uFar.x*.96,d)), up=smoothstep(10.,190.,w.y); gl_FragColor=vec4(mix(q,air_(uFogC,normalize(w-cameraPosition))*mix(mix(.72,1.,up),1.,smoothstep(.004,.012,uFogD)),f),1.); }` })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 51; this.mesh.updateMatrixWorld(true); this.mesh.matrixAutoUpdate = false;
  }
  update(sun: THREE.DirectionalLight, to: THREE.Vector3, air: THREE.Color, rain: number, north: number) { this.u.low.value = north; this.u.light.value.copy(sun.color).multiplyScalar(sun.intensity * 0.9); this.u.air.value.copy(air).multiplyScalar(1 - 0.3 * Math.min(1, rain)); this.u.to.value.copy(to); this.mesh.visible = U.uFar.value.x > 400; }
}
