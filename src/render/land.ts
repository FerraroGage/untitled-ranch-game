/** The ground as drawn: square pieces that get simpler with distance, one coarse sheet for everything far off, and mountains nobody can reach. */
import * as THREE from 'three';
import { FENCE, LAND, groundY, woods } from '../sim/layout';
import { fbm, noise2, smooth } from '../core/rng';
import type { Culler } from './cull';
export const PIECE = 50; const N = LAND * 2 / PIECE;
/** Heights of every piece, a little smoother than the real ground on phones. Grass stands on these, or short blades would sink out of sight. */
export class Land {
  private h = new Map<number, Float32Array>();
  /** cells: squares along one piece, inside the ranch and outside it. Both can be halved twice. */
  constructor(public cells: [number, number]) { for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const n = this.at(i, j), m = n + 3, h = new Float32Array(m * m), s = PIECE / n, x = i * PIECE - LAND, z = j * PIECE - LAND; for (let b = 0; b < m; b++) for (let a = 0; a < m; a++) h[b * m + a] = groundY(x + (a - 1) * s, z + (b - 1) * s); this.h.set(j * N + i, h); } }
  at(i: number, j: number) { return this.cells[i > 2 && i < 9 && j > 2 && j < 9 ? 0 : 1]; }
  piece(i: number, j: number) { return this.h.get(j * N + i)!; }
  y(x: number, z: number) { const i = Math.min(N - 1, Math.max(0, Math.floor((x + LAND) / PIECE))), j = Math.min(N - 1, Math.max(0, Math.floor((z + LAND) / PIECE))), n = this.at(i, j), m = n + 3, h = this.piece(i, j), s = PIECE / n, fx = (x + LAND - i * PIECE) / s, fz = (z + LAND - j * PIECE) / s, a = Math.min(n - 1, Math.floor(fx)), b = Math.min(n - 1, Math.floor(fz)), u = fx - a, v = fz - b, k = (b + 1) * m + a + 1, p = h[k], q = h[k + 1], r = h[k + m], t = h[k + m + 1]; return u + v < 1 ? p + (q - p) * u + (r - p) * v : t + (r - t) * (1 - u) + (q - t) * (1 - v); }
}
const b3 = (x: number, z: number, o: Uint8Array, k: number) => { o[k] = fbm(x / 13, z / 13, 21, 3) * 255; o[k + 1] = fbm(x / 34, z / 34, 61, 3) * 255; o[k + 2] = noise2(x / 5, z / 5, 9) * 255; o[k + 3] = Math.max(Math.abs(x), Math.abs(z)) > FENCE + 6 ? woods(x, z) * 255 : 0; };
/** Triangles for a piece at full, half and quarter detail, each with a skirt that hides the gaps between neighbors. */
function pattern(n: number) {
  const idx: number[] = [], parts: [number, number][] = [], row = n + 1, base = row * row, skirt = (side: number, i: number) => base + side * row + i, edge = (side: number, i: number) => side === 0 ? i : side === 1 ? n * row + i : side === 2 ? i * row : i * row + n;
  for (const s of [1, 2, 4]) { const from = idx.length; for (let j = 0; j < n; j += s) for (let i = 0; i < n; i += s) { const k = j * row + i, d = s * row; idx.push(k, k + d, k + s, k + s, k + d, k + d + s); } for (let e = 0; e < 4; e++) for (let i = 0; i < n; i += s) { const a = edge(e, i), b = edge(e, i + s), c = skirt(e, i), d = skirt(e, i + s); if (e === 1 || e === 2) idx.push(a, c, b, b, c, d); else idx.push(a, b, c, b, d, c); } parts.push([from, idx.length - from]); }
  return { index: new THREE.BufferAttribute(new Uint16Array(idx), 1), parts };
}
export class Terrain {
  group = new THREE.Group(); private list: { m: THREE.Mesh; x: number; z: number; y: number; r: number; parts: [number, number][]; l: number }[] = []; private sheet: THREE.Mesh; tris = 0;
  constructor(land: Land, mat: THREE.Material, far: THREE.Material, private near: number, coarse: number) {
    this.group.name = 'ground'; const pat = new Map([...new Set(land.cells)].map((n) => [n, pattern(n)]));
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const n = land.at(i, j), m = n + 3, h = land.piece(i, j), s = PIECE / n, X = i * PIECE - LAND, Z = j * PIECE - LAND, row = n + 1, count = row * row + row * 4, pos = new Float32Array(count * 3), nor = new Int8Array(count * 4), col = new Uint8Array(count * 4); let lo = 1e9, hi = -1e9;
      for (let b = 0, v = 0; b <= n; b++) for (let a = 0; a <= n; a++, v++) { const k = (b + 1) * m + a + 1, y = h[k], nx = h[k - 1] - h[k + 1], nz = h[k - m] - h[k + m], l = Math.hypot(nx, 2 * s, nz); pos[v * 3] = X + a * s; pos[v * 3 + 1] = y; pos[v * 3 + 2] = Z + b * s; nor[v * 4] = nx / l * 127; nor[v * 4 + 1] = 2 * s / l * 127; nor[v * 4 + 2] = nz / l * 127; b3(X + a * s, Z + b * s, col, v * 4); lo = Math.min(lo, y); hi = Math.max(hi, y); }
      for (let e = 0; e < 4; e++) for (let q = 0; q <= n; q++) { const v = e === 0 ? q : e === 1 ? n * row + q : e === 2 ? q * row : q * row + n, w = row * row + e * row + q; pos.copyWithin(w * 3, v * 3, v * 3 + 3); pos[w * 3 + 1] -= 1.6; nor.copyWithin(w * 4, v * 4, v * 4 + 4); col.copyWithin(w * 4, v * 4, v * 4 + 4); }
      const g = new THREE.BufferGeometry(), p = pat.get(n)!; g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true)); g.setAttribute('blend', new THREE.BufferAttribute(col, 4, true)); g.setIndex(p.index); const mesh = new THREE.Mesh(g, mat); mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.visible = false; mesh.renderOrder = 2; this.group.add(mesh); this.list.push({ m: mesh, x: X + PIECE / 2, z: Z + PIECE / 2, y: (lo + hi) / 2, r: Math.hypot(PIECE * 0.71, (hi - lo) / 2 + 1), parts: p.parts, l: -1 });
    }
    const n = coarse, row = n + 1, s = LAND * 2 / n, pos = new Float32Array(row * row * 3), nor = new Int8Array(row * row * 4), col = new Uint8Array(row * row * 4), idx: number[] = [], H = (a: number, b: number) => groundY(a * s - LAND, b * s - LAND), hs = new Float32Array((n + 3) ** 2); for (let b = -1; b <= n + 1; b++) for (let a = -1; a <= n + 1; a++) hs[(b + 1) * (n + 3) + a + 1] = H(a, b);
    for (let b = 0, v = 0; b <= n; b++) for (let a = 0; a <= n; a++, v++) { const k = (b + 1) * (n + 3) + a + 1, nx = hs[k - 1] - hs[k + 1], nz = hs[k - n - 3] - hs[k + n + 3], l = Math.hypot(nx, 2 * s, nz); pos.set([a * s - LAND, hs[k] - 0.35, b * s - LAND], v * 3); nor.set([nx / l * 127, 2 * s / l * 127, nz / l * 127, 0], v * 4); b3(a * s - LAND, b * s - LAND, col, v * 4); if (a < n && b < n) idx.push(v, v + row, v + 1, v + 1, v + row, v + row + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true)); g.setAttribute('blend', new THREE.BufferAttribute(col, 4, true)); g.setIndex(idx); this.sheet = new THREE.Mesh(g, far); this.sheet.frustumCulled = false; this.sheet.renderOrder = 3; this.group.add(this.sheet);
  }
  /** cut: how much sooner detail should go. */
  update(c: Culler, cut: number) {
    const R = this.near / Math.min(1.5, cut); this.tris = 0; for (const p of this.list) { const d = Math.hypot(Math.max(0, Math.abs(p.x - c.x) - PIECE / 2), Math.max(0, Math.abs(p.z - c.z) - PIECE / 2)), on = d < R + 14 && c.sees(p.x, p.y, p.z, p.r); p.m.visible = on; if (!on) continue; const l = d < R * 0.3 ? 0 : d < R * 0.62 ? 1 : 2; this.tris += p.parts[l][1] / 3; if (l !== p.l) { p.l = l; p.m.geometry.setDrawRange(p.parts[l][0], p.parts[l][1]); } }
  }
}
/** How high the far mountains stand. */
function far(x: number, z: number) { const d = Math.hypot(x, z), rise = smooth(330, 980, d); let r = 0, a = 0.55, f = 1 / 430; for (let i = 0; i < 7; i++) { const q = 1 - Math.abs(noise2(x * f + 40, z * f + 17, 300 + i) * 2 - 1); r += q * q * a; a *= 0.47; f *= 2.07; } return 18 + rise * (60 + 430 * Math.pow(r, 1.7)) * (0.72 + 0.5 * noise2(x / 700 + 9, z / 700, 77)); }
/** A ring of real mountains around the valley, drawn right behind the sky, farthest first. */
export class Mountains {
  mesh: THREE.Mesh; private u = { light: { value: new THREE.Color() }, air: { value: new THREE.Color() }, haze: { value: 0.001 }, to: { value: new THREE.Vector3(0, 1, 0) }, low: { value: 0 } };
  constructor(turns: number, rows: number, rock: THREE.Texture) {
    const pos: number[] = [], nor: number[] = [], idx: number[] = []; for (let j = 0; j <= rows; j++) { const r = 1500 - (1500 - 300) * Math.pow(j / rows, 0.85); for (let i = 0; i <= turns; i++) { const a = i / turns * Math.PI * 2, x = Math.cos(a) * r, z = Math.sin(a) * r, e = 5; pos.push(x, far(x, z), z); const n = new THREE.Vector3(far(x - e, z) - far(x + e, z), 2 * e, far(x, z - e) - far(x, z + e)).normalize(); nor.push(n.x, n.y, n.z); if (i < turns && j < rows) { const k = j * (turns + 1) + i, d = k + turns + 1; idx.push(k, k + 1, d, k + 1, d + 1, d); } } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { ...this.u, rock: { value: rock } }, vertexShader: 'varying vec3 w; varying vec3 n; void main(){ w=position; n=normal; vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position-cameraPosition,1.); gl_Position=p.xyww; }',
      fragmentShader: `varying vec3 w; varying vec3 n; uniform sampler2D rock; uniform vec3 light,air,to; uniform float haze;
      float hg(vec2 p){ return texture2D(rock,p/260.).g+texture2D(rock,p.yx/83.+.3).g*.5+texture2D(rock,p/31.+.7).g*.22; }
      void main(){ float d=distance(w,cameraPosition), e=2.2+d*.0022; vec2 p=w.xz+vec2(w.y*.55,-w.y*.4); float a=hg(p), ax=hg(p+vec2(e,0.)), az=hg(p+vec2(0.,e));
        vec3 N=normalize(n), M=normalize(N+vec3(a-ax,0.,a-az)*(3.4/e)*vec3(2.6,0.,2.6)); float t=a/1.72, h=w.y+(t-.35)*150.;
        vec3 wood=vec3(.019,.026,.017)*(.4+1.6*t), stone=vec3(.1,.098,.096)*(.3+2.*t), snow=vec3(.5,.53,.58);
        vec3 k=mix(wood,stone,smoothstep(105.,190.,h+(1.-M.y)*120.)); k=mix(k,snow,smoothstep(215.,330.,h)*smoothstep(.5,.72,M.y+(t-.35)*.35));
        vec3 q=k*(light*max(0.,dot(M,to))*1.25+air*(.55+.6*M.y)); float f=exp(-d*haze)*mix(.6,1.,smoothstep(20.,200.,w.y)); gl_FragColor=vec4(mix(air,q,f),1.); }` })); this.mesh.frustumCulled = false; this.mesh.renderOrder = -9; this.mesh.updateMatrixWorld(true); this.mesh.matrixAutoUpdate = false;
  }
  update(sun: THREE.DirectionalLight, to: THREE.Vector3, air: THREE.Color, fog: number, rain: number) { this.u.light.value.copy(sun.color).multiplyScalar(sun.intensity * 0.9); this.u.air.value.copy(air); this.u.to.value.copy(to); this.u.haze.value = 0.00035 + fog * fog * 0.0062 + rain * 0.0035; this.mesh.visible = fog + rain < 1.3; }
}
