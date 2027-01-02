/** Lowest: the shadows of buildings, of what players build and of trees, as one flat picture of the whole valley. It is painted anew every half minute as the sun moves, and the old one gives way to the new one pixel by pixel. */
import * as THREE from 'three';
import { BUILDINGS, HALF, roofPitch, treeSize, trees } from '../sim/layout';
import { type Piece, pieceBoxes } from '../sim/building';
import { U } from './kit';
const SIZE = 1024, EVERY = 30, FADE = 6, M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
/** A roof: as long as x, as deep as z, with its ridge along x. Its floor is there too, so the shadow has no holes. */
function tent() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, -0.5, 0.5, 0, -0.5, 0.5, 0, 0.5, -0.5, 0, 0.5, -0.5, 1, 0, 0.5, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3, 0, 1, 5, 0, 5, 4, 3, 2, 5, 3, 5, 4, 0, 3, 4, 1, 2, 5]); return g; }
export class Shade {
  private to = { value: new THREE.Vector2() }; private scene = new THREE.Scene(); private cam = new THREE.Camera(); private rt = new THREE.WebGLRenderTarget(SIZE * 2, SIZE, { format: THREE.RedFormat, type: THREE.UnsignedByteType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
  /** Every height is counted from the foot of the thing, so its shadow starts right there. */
  private mat = new THREE.ShaderMaterial({ side: THREE.DoubleSide, depthTest: false, depthWrite: false, uniforms: { to: this.to }, vertexShader: `uniform vec2 to; void main(){ vec4 p=instanceMatrix*vec4(position,1.); gl_Position=vec4((p.xz-to*max(0.,p.y))/${HALF.toFixed(1)},0.,1.); }`, fragmentShader: 'void main(){ gl_FragColor=vec4(1.); }' });
  private box = new THREE.BoxGeometry(1, 1, 1); private cone = new THREE.ConeGeometry(1, 1, 5, 1, true).translate(0, 0.5, 0); private built: THREE.InstancedMesh | null = null; private wood: THREE.InstancedMesh | null = null; private slot = 1; private last = -1e9; private from = -1e9; private key = '\0'; private gone: Set<number> | null = null;
  constructor() {
    U.uShade.value = this.rt.texture; this.rt.scissorTest = true; const walls = this.add(this.box, BUILDINGS.length), roofs = this.add(tent(), BUILDINGS.length);
    BUILDINGS.forEach((b, i) => { const long = b.w >= b.d, L = Math.max(b.w, b.d), D = Math.min(b.w, b.d); this.put(walls, i, b.x, b.h / 2, b.z, 0, b.w, b.h, b.d); M.compose(P.set(b.x, b.h, b.z), Q.setFromAxisAngle(UP, long ? 0 : Math.PI / 2), S.set(L + 0.6, D / 2 * roofPitch(b.style), D + 0.6)); roofs.setMatrixAt(i, M); });
  }
  private add(g: THREE.BufferGeometry, n: number) { const m = new THREE.InstancedMesh(g, this.mat, Math.max(1, n)); m.count = n; m.frustumCulled = false; this.scene.add(m); return m; }
  private put(m: THREE.InstancedMesh, i: number, x: number, y: number, z: number, turn: number, w: number, h: number, d: number) { m.setMatrixAt(i, M.compose(P.set(x, y, z), Q.setFromAxisAngle(UP, turn), S.set(w, h, d))); }
  private drop(m: THREE.InstancedMesh | null) { if (m) { this.scene.remove(m); m.dispose(); } }
  /** gone: trees that have been cut down. sun: toward the sun or moon. */
  update(r: THREE.WebGLRenderer, sun: THREE.Vector3, now: number, pieces: Piece[], gone: Set<number>) {
    const K = U.uShadeK.value; K.z = Math.min(1, Math.max(0, (now - this.from) / FADE)); if (K.z < 1) return;
    const key = pieces.map((p) => p.id + (p.open ? 'o' : '')).join(), fresh = key !== this.key || gone !== this.gone; if (!fresh && now - this.last < EVERY) return;
    if (key !== this.key) { this.key = key; this.drop(this.built); const l = pieces.flatMap((p) => pieceBoxes(p).map((b) => ({ b, y: p.y }))); this.built = this.add(this.box, l.length); l.forEach(({ b, y }, i) => this.put(this.built!, i, (b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2 - y, (b.z0 + b.z1) / 2, 0, b.x1 - b.x0, b.y1 - b.y0, b.z1 - b.z0)); }
    if (gone !== this.gone) { this.gone = gone; this.drop(this.wood); const l = trees.filter((t, i) => !gone.has(i) && Math.abs(t.x) < HALF && Math.abs(t.z) < HALF); this.wood = this.add(this.cone, l.length); l.forEach((t, i) => { const [w, h] = treeSize(t), wide = t.k === 2 ? 0.3 : 2.1 * w; this.put(this.wood!, i, t.x, 0, t.z, t.r, wide, 11 * h, wide); }); }
    // Low in the sky the shadows would reach across the whole valley, so they stop growing.
    this.to.value.set(sun.x, sun.z).divideScalar(Math.max(0.3, sun.y)); const first = this.last < 0; this.slot = 1 - this.slot; this.last = now; this.from = first ? -1e9 : now; K.x = (1 - this.slot) / 2; K.y = this.slot / 2; K.z = first ? 1 : 0;
    const was = r.getRenderTarget(), auto = r.autoClear, c = r.getClearColor(new THREE.Color()), a = r.getClearAlpha(); this.rt.viewport.set(this.slot * SIZE, 0, SIZE, SIZE); this.rt.scissor.copy(this.rt.viewport); r.autoClear = false; r.setRenderTarget(this.rt); r.setClearColor(0x000000, 1); r.clear(true, false, false); r.render(this.scene, this.cam); r.setRenderTarget(was); r.setClearColor(c, a); r.autoClear = auto;
  }
}
