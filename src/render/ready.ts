/** Nothing new may freeze the game. A surface seen for the first time needs its shader built, which can take a second. So it is built in the background, and what wears it shows up once it is done. */
import * as THREE from 'three';
interface Props { currentProgram?: { isReady(): boolean } }
type Draw = (cam: THREE.Camera, scene: THREE.Scene | null, geo: THREE.BufferGeometry, mat: THREE.Material, obj: THREE.Object3D, group: unknown) => void;
export class Ready {
  private ok = new WeakSet<THREE.Material>(); private late = new Map<THREE.Material, THREE.Object3D>(); private busy = new Set<THREE.Material>(); /** How many had to be built during play. */ count = 0;
  constructor(private r: THREE.WebGLRenderer, private scene: THREE.Scene) {
    const R = r as unknown as { renderBufferDirect: Draw }, real = R.renderBufferDirect, props = r.properties as unknown as { get(m: THREE.Material): Props };
    R.renderBufferDirect = (cam, sc, geo, mat, obj, group) => {
      if (sc === this.scene && !this.ok.has(mat)) { if (this.busy.has(mat)) return; if (!props.get(mat).currentProgram) { this.late.set(mat, obj); return; } this.ok.add(mat); }
      real.call(R, cam, sc, geo, mat, obj, group);
    };
  }
  /** After each picture. target: what the scene is drawn into, since shaders differ by it. */
  work(cam: THREE.Camera, target: THREE.WebGLRenderTarget) {
    const props = this.r.properties as unknown as { get(m: THREE.Material): Props }; for (const m of this.busy) if (props.get(m).currentProgram?.isReady()) { this.busy.delete(m); this.ok.add(m); }
    if (!this.late.size) return; const was = this.r.getRenderTarget(); this.r.setRenderTarget(target); for (const [m, o] of this.late) { /* Only this one, without what hangs on it. */ const q = o.children; o.children = []; try { this.r.compile(o, cam, this.scene); } finally { o.children = q; } this.busy.add(m); this.count++; } this.late.clear(); this.r.setRenderTarget(was);
  }
}
