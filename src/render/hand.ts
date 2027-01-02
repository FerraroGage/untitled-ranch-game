import { picture } from './picture';
/** One gloved hand with real finger joints, and the coat sleeve it comes out of. */
import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { MeshoptSimplifier } from 'meshoptimizer/simplifier';
import { type Kit, less, patch, unquant } from './kit';
type Curl = [number, number, number];
/** Bend of each finger joint in radians, sideways spread, and the thumb: swing across the palm, out from it, twist, then its two joints. */
export interface Pose { index: Curl; middle: Curl; ring: Curl; pinky: Curl; spread?: number; thumb: [number, number, number, number, number]; wrist?: [number, number] }
const FINGERS = ['index', 'middle', 'ring', 'pinky'] as const;
export class Hand {
  group = new THREE.Group(); private bones: Record<string, THREE.Bone> = {}; private axis: Record<string, THREE.Vector3> = {}; sleeve: THREE.Group = new THREE.Group(); private q = new THREE.Quaternion(); private e = new THREE.Euler(0, 0, 0, 'YXZ');
  static glove: THREE.Material; static cloth: THREE.Material; private static cuff: THREE.BufferGeometry;
  static async load(kit: Kit, coat: { value: THREE.Color }) {
    const [src, gc, gn, sl, leather, denim] = await Promise.all([kit.model('hand'), picture('tex/glove_color.webp'), picture('tex/glove_normal.webp'), picture('tex/sleeve.webp'), kit.tex('brown_leather_normal'), kit.tex('denmin_fabric_02_normal')]);
    for (const t of [gc, gn, sl]) { t.flipY = false; t.anisotropy = kit.q.aniso; t.wrapS = THREE.RepeatWrapping; } gc.colorSpace = THREE.SRGBColorSpace;
    // Fine leather grain on top of the baked creases and seams. It is projected from the resting hand so it moves with the skin.
    const TRI = 'varying vec3 vBP; varying vec3 vBN; uniform sampler2D dN; vec3 triN(float s,float k){ vec3 w=pow(abs(vBN),vec3(4.)); w/=dot(w,vec3(1.)); vec2 a=texture2D(dN,vBP.zy*s).xy-.5,b=texture2D(dN,vBP.xz*s).xy-.5,c=texture2D(dN,vBP.xy*s).xy-.5; return (vec3(0.,a.y,a.x)*w.x+vec3(b.x,0.,b.y)*w.y+vec3(c.x,c.y,0.)*w.z)*k; }';
    Hand.glove = patch(new THREE.MeshStandardMaterial({ map: gc, normalMap: gn, normalScale: new THREE.Vector2(1.15, -1.15), roughness: 0.82 }), { key: 'glove' + !!kit.q.min, wet: false, uniforms: { dN: { value: leather } }, vertPars: 'varying vec3 vBP; varying vec3 vBN;', vert: 'vBP=position; vBN=normal;', fragPars: TRI, normalFrag: (kit.q.min ? '' : 'normal=normalize(normal+(viewMatrix*vec4(triN(9.,.75)+triN(21.,.35),0.)).xyz); ') + 'float lum_=dot(diffuseColor.rgb,vec3(.333)); roughnessFactor=mix(.6,.93,smoothstep(.05,.3,lum_)); diffuseColor.rgb*=.82+.36*texture2D(dN,vBP.xz*13.).x; diffuseColor.rgb*=1.-.35*uWet; roughnessFactor*=1.-.3*uWet;' });
    Hand.cloth = patch(new THREE.MeshStandardMaterial({ roughness: 0.94, side: THREE.DoubleSide }), { key: 'sleeve', wet: false, uniforms: { sl: { value: sl }, dN: { value: denim }, coat }, vertPars: 'varying vec2 vS;', vert: 'vS=uv;', fragPars: 'varying vec2 vS; uniform sampler2D sl,dN; uniform vec3 coat; float gK;', frag: 'gK=step(1.5,vS.y); vec4 s_=texture2D(sl,vec2(vS.x,clamp(vS.y,.004,.996))); vec3 wv=texture2D(dN,vS*vec2(9.,11.)).xyz; vec3 cc=mix(vec3(dot(coat,vec3(.33))),coat,.72)*.62; vec3 cloth=cc*(s_.b/.62)*(.62+.72*wv.x); float rib=sin(vS.x*6.2832*46.)*.5+.5; vec3 knit=vec3(.045,.042,.04)*(.35+.9*rib)*(.8+.5*wv.y); diffuseColor.rgb=mix(cloth,knit,gK)*(gl_FrontFacing?1.:.12);',
      normalFrag: '{ vec3 dpx=dFdx(-vViewPosition),dpy=dFdy(-vViewPosition); vec2 dx=dFdx(vS),dy=dFdy(vS); /* Seen edge on, or where the cloth has one plain shade, these can be nothing at all. Dividing by that made white sparks. */ vec3 T=dpx*dy.y-dpy*dx.y,B=dpy*dx.x-dpx*dy.x; T/=max(length(T),1e-12); B/=max(length(B),1e-12); float sg=dx.x*dy.y-dx.y*dy.x<0.?-1.:1.; T*=sg; B*=sg; vec2 nn=(s_.xy-.5)*2.; nn.y=-nn.y; nn+= (wv.xy-.5)*.5; nn=mix(nn,vec2(-cos(vS.x*6.2832*46.)*.75,(wv.y-.5)*.6),gK); normal=normalize(normal+(T*nn.x+B*nn.y)*1.1); diffuseColor.rgb*=1.-.35*uWet; }' });
    src.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && !(m as THREE.SkinnedMesh).isSkinnedMesh) Hand.cuff = unquant(m.geometry).applyMatrix4(m.matrixWorld); });
    /* The leather and the weave are in the surface, so the shape needs far less. */ const part = kit.q.min ? 0.055 : kit.q.max ? 0.45 : { low: 0.09, medium: 0.24, high: 0.32 }[kit.q.level]; { await MeshoptSimplifier.ready; Hand.cuff = less(Hand.cuff, part); src.traverse((o) => { const m = o as THREE.SkinnedMesh; if (m.isSkinnedMesh) m.geometry = less(m.geometry, part); }); }
  }
  constructor(kit: Kit, left: boolean) {
    const g = cloneSkinned(kit.models.get('hand')!) as THREE.Group, drop: THREE.Object3D[] = []; g.traverse((o) => { if ((o as THREE.Bone).isBone) this.bones[o.name] = o as THREE.Bone; const m = o as THREE.SkinnedMesh; if (m.isSkinnedMesh) m.material = Hand.glove; else if (m.isMesh) drop.push(m); }); for (const o of drop) o.removeFromParent(); g.updateMatrixWorld(true);
    const at = (n: string) => this.bones[n].getWorldPosition(new THREE.Vector3()), up = new THREE.Vector3(0, 1, 0); for (const f of FINGERS) this.axis[f] = at(f + '-distal').sub(at(f + '-proximal')).setY(0).normalize().cross(up).normalize(); this.axis.thumb = at('thumb-distal').sub(at('thumb-metacarpal')).normalize().cross(up).normalize();
    const c = new THREE.Mesh(Hand.cuff, Hand.cloth); this.sleeve.add(c); this.group.add(g, this.sleeve); if (left) this.group.scale.x = -1;
  }
  /** Where the thumb and first finger meet in a pose, for putting them exactly on something small. */
  pinch(p: Pose) { this.pose(p); this.group.updateMatrixWorld(true); const a = this.bones['index-distal'], b = this.bones['thumb-distal'], c = this.bones['index-intermediate'], v = (o: THREE.Object3D) => this.group.worldToLocal(o.getWorldPosition(new THREE.Vector3())), i = v(a), k = v(c); return i.clone().add(i.clone().sub(k).multiplyScalar(0.55)).lerp(v(b), 0.45).multiply(this.group.scale); }
  pose(p: Pose) {
    const w = p.wrist ?? [0, 0]; this.sleeve.rotation.set(w[0], w[1], 0, 'YXZ');
    FINGERS.forEach((f, i) => { const c = p[f], s = (p.spread ?? 0) * (1.2 - i) * 0.5; (['-proximal', '-intermediate', '-distal'] as const).forEach((k, j) => { const b = this.bones[f + k]; b.quaternion.setFromAxisAngle(this.axis[f], -c[j]); if (!j) { this.e.set(0, s, 0); b.quaternion.premultiply(this.q.setFromEuler(this.e)); } }); });
    const t = p.thumb; this.e.set(t[1], t[0], t[2]); this.bones['thumb-metacarpal'].quaternion.setFromEuler(this.e); this.bones['thumb-proximal'].quaternion.setFromAxisAngle(this.axis.thumb, 0).multiply(this.q.setFromEuler(this.e.set(0, -t[3], 0))); this.bones['thumb-distal'].quaternion.setFromEuler(this.e.set(0, -t[4], 0));
  }
}
export const mixPose = (a: Pose, b: Pose, k: number): Pose => { const m = <T extends number[]>(x: T, y: T) => x.map((v, i) => v + (y[i] - v) * k) as T; return { index: m(a.index, b.index), middle: m(a.middle, b.middle), ring: m(a.ring, b.ring), pinky: m(a.pinky, b.pinky), spread: (a.spread ?? 0) + ((b.spread ?? 0) - (a.spread ?? 0)) * k, thumb: m(a.thumb, b.thumb), wrist: m(a.wrist ?? [0, 0], b.wrist ?? [0, 0]) }; };
