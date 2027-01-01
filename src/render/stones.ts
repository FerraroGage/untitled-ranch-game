/** The big rocks: groups of standing stones and the caves between them. Every stone is one scanned boulder, turned and stretched, with the grain of the mountain over it so it stays sharp up close. */
import * as THREE from 'three';
import { CREEKS, ROCKS, lakeEdge, pondEdge, roadDist, groundY } from '../sim/layout';
import { Rng } from '../core/rng';
import { type Kit, U, less, mergeGeos, patch, unquant } from './kit';
import type { Culler } from './cull';
export class Stones {
  group = new THREE.Group(); private list: { m: THREE.Mesh; g: THREE.BufferGeometry[]; x: number; y: number; z: number; r: number; at: number; /** Stones in a creek are too small to see from far away. */ far?: number }[] = [];
  constructor(private kit: Kit) { this.group.name = 'stones'; }
  async build() {
    const kit = this.kit, low = kit.q.level === 'low', [face] = await Promise.all([kit.tex('rock_face_03_color', true), kit.model('namaqualand_boulder_05')]), src = kit.parts('namaqualand_boulder_05')[0], g = unquant(src.geo); g.computeBoundingBox(); const b = g.boundingBox!, size = b.getSize(new THREE.Vector3()), mid = b.getCenter(new THREE.Vector3());
    g.applyMatrix4(new THREE.Matrix4().makeScale(1 / size.x, 1 / size.y, 1 / size.z).multiply(new THREE.Matrix4().makeTranslation(-mid.x, -b.min.y, -mid.z))); for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    const parts = low ? [0.3, 0.1, 0.04] : [0.8, 0.28, 0.07], lods = parts.map((p) => less(g, p)), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0);
    const mat = patch((src.mat as THREE.MeshStandardMaterial).clone(), { key: 'tor', desat: 0.35, uniforms: { fc: { value: face } }, fragPars: 'uniform sampler2D fc;', frag: `vec3 gn_=normalize(cross(dFdx(vWP),dFdy(vWP))),aw_=pow(abs(gn_),vec3(4.)); aw_/=aw_.x+aw_.y+aw_.z; vec3 rk_=texture2D(fc,vWP.zy/3.1).rgb*aw_.x+texture2D(fc,vWP.xz/3.1).rgb*aw_.y+texture2D(fc,vWP.xy/3.1).rgb*aw_.z; float big_=texture2D(fc,(vWP.xz+vWP.y)/13.).g; rk_=mix(rk_,vec3(dot(rk_,vec3(.33))),.6);
      diffuseColor.rgb=mix(diffuseColor.rgb*.8,rk_*(.45+1.2*big_)*vec3(.66,.64,.6),.68); float mo_=smoothstep(.35,.8,gn_.y)*smoothstep(.34,.6,big_+.18*sin(vWP.x*1.3+vWP.z*.9)); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.075,.085,.035)*(.5+1.6*rk_.g),mo_*.6);` });
    for (const s of ROCKS) {
      const all = lods.map((l, k) => mergeGeos(s.stones.filter((q) => !q.small || k < 2).map((q) => l.clone().applyMatrix4(M.compose(new THREE.Vector3(q.x, q.y, q.z), Q.setFromAxisAngle(UP, q.r), new THREE.Vector3(q.w, q.h, q.d)))))), m = new THREE.Mesh(all[2], mat); for (const a of all) a.computeBoundingSphere(); const c = all[0].boundingSphere!;
      m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.visible = false; m.matrixAutoUpdate = false; this.group.add(m); this.list.push({ m, g: all, x: c.center.x, y: c.center.y, z: c.center.z, r: c.radius, at: 2 });
    }
    // Stones the water left along the creeks, thicker where it runs fast.
    const bits = [less(g, low ? 0.05 : 0.1), less(g, 0.035)], r = new Rng(7331), E = new THREE.Euler();
    for (const c of CREEKS) for (let from = 0; from + 3 < c.p.length && lakeEdge(...c.p[from]) > 0; from += 14) {
      const to = Math.min(c.p.length - 2, from + 14), fall = (c.y[from] - c.y[to]) / (to - from), set: THREE.Matrix4[] = []; for (let n = 0, many = (low ? 16 : 30) * (1 + Math.min(1.2, fall * 8)); n < many; n++) { const i = from + Math.floor(r.next() * (to - from)), [x0, z0] = c.p[i], [x1, z1] = c.p[i + 1], l = Math.hypot(x1 - x0, z1 - z0) || 1, u = (r.chance(0.72) ? r.range(0.72, 1.35) * (r.chance(0.5) ? 1 : -1) : r.range(-0.7, 0.7)) * c.w[i], t = r.next(), x = x0 + (x1 - x0) * t - (z1 - z0) / l * u, z = z0 + (z1 - z0) * t + (x1 - x0) / l * u, s = 0.14 + 0.62 * r.next() ** 2.2, h = s * r.range(0.5, 0.85); E.set(r.range(-0.25, 0.25), r.range(0, 6.283), r.range(-0.25, 0.25)); if (roadDist(x, z) < 2.6 || pondEdge(x, z) > 0.9) continue; set.push(new THREE.Matrix4().compose(new THREE.Vector3(x, groundY(x, z) - h * 0.22, z), new THREE.Quaternion().setFromEuler(E), new THREE.Vector3(s * r.range(0.8, 1.3), h, s))); }
      if (!set.length) continue; const all = bits.map((b) => mergeGeos(set.map((q) => b.clone().applyMatrix4(q)))); all.unshift(all[0]); const m = new THREE.Mesh(all[2], mat); for (const a of all) a.computeBoundingSphere(); const q = all[0].boundingSphere!; m.receiveShadow = true; m.frustumCulled = false; m.visible = false; m.matrixAutoUpdate = false; this.group.add(m); this.list.push({ m, g: all, x: q.center.x, y: q.center.y, z: q.center.z, r: q.radius, at: 2, far: low ? 30 : 62 });
    }
  }
  update(cam: THREE.Vector3, c: Culler, under: boolean) {
    this.group.visible = !under; if (under) return; const far = U.uTree.value.y, near = (this.kit.q.level === 'low' ? 10 : 20) / U.uCut.value;
    for (const s of this.list) { const d = Math.hypot(s.x - cam.x, s.z - cam.z) - s.r; s.m.visible = d < (s.far ? s.far / U.uCut.value : far) && c.sees(s.x, s.y, s.z, s.r); if (!s.m.visible) continue; /* A little slack, so it does not change back and forth. */ const k = s.at, lo = near * (k > 0 ? 1 : 1.15), hi = near * 2.6 * (k > 1 ? 1 : 1.12); s.at = d < lo ? 0 : d < hi ? 1 : 2; s.m.geometry = s.g[s.at]; s.m.castShadow = !s.far && d < 34; }
  }
}
