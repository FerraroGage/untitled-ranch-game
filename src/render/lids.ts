/** The lids of the trapdoors. They swing up when something climbs out. */
import * as THREE from 'three';
import { Builder, type Kit } from './kit';
import { BUILDINGS, hatches } from '../sim/layout';
/** Height of the floor a trapdoor lies in. */
export const lidY = (id: number) => BUILDINGS[id === 0 ? 1 : 3].y;
export class Lids {
  group = new THREE.Group(); private list: { x: number; z: number; g: THREE.Group; a: number }[] = [];
  constructor(kit: Kit) {
    for (const h of hatches) { if (h.id === 2) continue; const B = new Builder(); for (let i = 0; i < 5; i++) B.box('floor', 0.01 + i * 0.22, 0, -0.55, 0.22 + i * 0.22, 0.035, 0.55, { along: 'z', grain: true }); for (const q of [-0.35, 0.35]) { B.box('rust', 0, 0.035, q - 0.035, 1.12, 0.05, q + 0.035); B.box('wood', 0.03, -0.03, q - 0.05, 1.08, 0, q + 0.05, { along: 'x', tint: 0.6 }); }
      const g = B.group(kit, false); g.position.set(h.ax - 0.56, lidY(h.id) + 0.05, h.az); this.group.add(g); this.list.push({ x: h.ax, z: h.az, g, a: 0 }); }
  }
  /** at: where something is climbing right now, if anything is. */
  update(at: { x: number; z: number } | null, P: THREE.Vector3, dt: number) {
    for (const l of this.list) { l.g.visible = Math.hypot(P.x - l.x, P.z - l.z) < 45; const want = at && Math.hypot(at.x - l.x, at.z - l.z) < 2.6 ? 1 : 0; l.a += Math.max(-dt * 1.7, Math.min(dt * 2.6, want - l.a)); /* Thrown open, and it drops shut. */ const k = want ? 1 - (1 - l.a) ** 3 : l.a ** 0.5; l.g.rotation.z = k * 1.85; }
  }
}
