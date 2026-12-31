/** Works out what cannot be seen: things outside the view, and everything outdoors that no door or window looks onto. */
import * as THREE from 'three';
import { buildingAt, openings } from '../sim/layout';
import type { Horizon } from './horizon';
export class Culler {
  private f = new THREE.Frustum(); private m = new THREE.Matrix4(); private sp = new THREE.Sphere(); /** Nothing past this can be seen, because of fog. */ far = 1e5; /** What hills and buildings hide. */ hills: Horizon | null = null; hidden = 0; x = 0; y = 0; z = 0; private b: ReturnType<typeof buildingAt> = undefined; private open: { x: number; z: number; r: number }[] = []; private free = true; turn = ''; indoors = false; at = -1;
  set(cam: THREE.PerspectiveCamera) {
    cam.updateMatrixWorld(); this.m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); this.f.setFromProjectionMatrix(this.m); this.x = cam.position.x; this.y = cam.position.y; this.z = cam.position.z; const e = cam.matrixWorld.elements; this.turn = `${e[8].toFixed(2)},${e[9].toFixed(2)},${e[10].toFixed(2)}`; const b = this.y < -4 ? undefined : buildingAt(this.x, this.z);
    if (b !== this.b) { this.b = b; this.open = b ? openings.filter((o) => o.b === b.i && !o.inner).map((o) => ({ x: o.x, z: o.z, r: o.w / 2 + 0.45 })) : []; } this.indoors = !!b; this.at = b?.i ?? -1; this.free = !b || this.open.some((o) => Math.hypot(o.x - this.x, o.z - this.z) < 2.2);
  }
  sees(x: number, y: number, z: number, r: number) { if (this.far < 9e4 && Math.hypot(x - this.x, y - this.y, z - this.z) - r > this.far) return false; this.sp.center.set(x, y, z); this.sp.radius = r; if (!this.f.intersectsSphere(this.sp) || !this.through(x, z, r)) return false; if (this.y > -4 && this.hills?.hides(x, y, z, r)) { this.hidden++; return false; } return true; }
  /** From inside a building, only what lines up with an opening can be seen. */
  through(x: number, z: number, r: number) {
    if (this.free) return true; const dx = x - this.x, dz = z - this.z, d = Math.hypot(dx, dz); for (const o of this.open) { const ox = o.x - this.x, oz = o.z - this.z, od = Math.hypot(ox, oz), dot = (ox * dx + oz * dz) / (od * d); if (dot <= 0) continue; const off = Math.abs(ox * dz - oz * dx) / (od * d); if (off < o.r / od + r / d) return true; } return false;
  }
}
