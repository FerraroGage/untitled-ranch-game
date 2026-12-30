/** The potato beds and the berry bushes. Beds are strips of real soil that lie on the ground: matted and weedy until someone digs them, then dark and drawn up in ridges. The plants are the same kind of thing as the ones in the meadows, and are drawn the same way. */
import * as THREE from 'three';
import { bushes as SPOTS, plots as BEDS } from '../sim/layout';
import { Rng, clamp, lerp } from '../core/rng';
import { U, type Kit, patch } from './kit';
import { DITHER } from './impostor';
import { Flora, Plants, type Sort } from './scatter';
/** One plant of a bed or bush: sort, place, turn, size, how far it shows, and another picture for far away. */
interface Sprig { s: Sort; x: number; y: number; z: number; yaw: number; w: number; h: number; far: number; pic?: number }
interface Patch { x: number; y: number; z: number; r: number; far: number; l: Sprig[] }
/** Size of the soil of one bed. A little larger than the bed, so neighbors run into each other. */
const WX = 1.95, WZ = 2.05;
export class Crops {
  group = new THREE.Group(); private plants: Plants; private soil: THREE.Mesh; private at: THREE.InstancedBufferAttribute; private beds: Patch[] = []; private shrubs: Patch[] = []; private state: number[] = []; private ripe: number[] = []; private last = new THREE.Vector4(NaN); private look = ''; private reach: number;
  static async load(kit: Kit) { const [f, c, n, l] = await Promise.all([Flora.get(kit), kit.tex('brown_mud_03_color', true), kit.tex('brown_mud_03_normal'), kit.tex('forrest_ground_01_color', true)]); return new Crops(kit, f, c, n, l); }
  private constructor(private kit: Kit, private flora: Flora, mud: THREE.Texture, bump: THREE.Texture, litter: THREE.Texture) {
    const low = kit.q.level === 'low'; this.reach = kit.q.min ? 0.55 : low ? 0.7 : 1; this.plants = new Plants(flora, kit, low ? 1100 : 3600, 160); this.soil = this.ground(mud, bump, litter, low ? [16, 5] : [36, 14]); this.at = (this.soil.geometry as THREE.InstancedBufferGeometry).getAttribute('bed') as THREE.InstancedBufferAttribute; this.group.add(this.soil, this.plants.group);
    this.set(BEDS.map(() => 0), SPOTS.map(() => 1));
  }
  /** Two ridges to a bed, with furrows between, crumbled and uneven. */
  private ground(mud: THREE.Texture, bump: THREE.Texture, litter: THREE.Texture, [nx, nz]: number[]) {
    const pos: number[] = [], ix: number[] = []; for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { pos.push(i / nx - 0.5, 0, j / nz - 0.5); if (i < nx && j < nz) { const k = j * (nx + 1) + i; ix.push(k, k + nx + 1, k + 1, k + 1, k + nx + 1, k + nx + 2); } }
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => i % 3 === 1 ? 1 : 0), 3)); g.setIndex(ix); const at = new THREE.InstancedBufferAttribute(new Float32Array(BEDS.length * 3), 3); g.setAttribute('bed', at); BEDS.forEach((b, i) => at.setXYZ(i, b.x, b.z, 0)); g.instanceCount = BEDS.length;
    // Clods, big and small, on ridges that wander a little. The rim is ragged, so no bed ever shows a straight edge.
    const H = `float lump_(vec2 p){ float a=vn_(p*6.),b=vn_(p*15.+3.),c=vn_(p*34.+9.); return (a-.5)*.5+(b*b-.3)*.55+(c-.5)*.25; } float rim_(vec2 p,vec2 q){ vec2 e=(.5-abs(q))*vec2(${WX.toFixed(2)},${WZ.toFixed(2)}); return min(e.x,e.y)-.24*vn_(p*3.4)-.05*vn_(p*13.); }
      float bed_(vec2 p,vec2 q,float dug){ float x=(q.x*${(WX / 1.5).toFixed(4)}+.5)*2.+(vn_(vec2(p.x*.7,p.y*1.6))-.5)*.22, r=1.-abs(fract(x)*2.-1.), w=.75+.5*vn_(p*1.7), ez=(.5-abs(q.y))*${WZ.toFixed(2)}; r=smoothstep(0.,1.,r); return dug>.5?mix(-.05,mix(.02,.012+.115*r*w,smoothstep(.1,.36,ez))+.075*lump_(p)*(.5+.5*w)+.01,smoothstep(-.03,.12,min(ez,(.5-abs(q.x))*${WX.toFixed(2)})-.13*vn_(p*3.7)-.05*vn_(p*11.))):mix(-.05,.012+.03*lump_(p),smoothstep(-.03,.06,rim_(p,q))); }`;
    const mat = patch(new THREE.MeshStandardMaterial({ roughness: 0.96 }), { key: 'bed', wind: true, uniforms: { mud: { value: mud }, bump: { value: bump }, lit: { value: litter } }, vertPars: `attribute vec3 bed; varying vec3 vBed; varying vec2 vQ; varying float vEnd; ${H}`, vert: `vec2 wp_=bed.xy+position.xz*vec2(${WX.toFixed(2)},${WZ.toFixed(2)}); vQ=position.xz; vBed=bed; transformed=vec3(wp_.x,texture2D(uHeight,(wp_+240.)/480.).r+bed_(wp_,vQ,bed.z),wp_.y); vEnd=smoothstep(${(58 * this.reach).toFixed(1)},${(70 * this.reach).toFixed(1)},distance(bed.xy,uCam.xz));`,
      fragPars: `uniform sampler2D mud,bump,lit; varying vec3 vBed; varying vec2 vQ; varying float vEnd; ${DITHER} ${H}`, frag: `if(dith_(gl_FragCoord.xy)<vEnd) discard; float dug=vBed.z, hb_=bed_(vWP.xz,vQ,dug); if(hb_<-.03) discard; vec3 a_=texture2D(mud,vWP.xz/1.15).rgb, b_=texture2D(lit,vWP.xz/1.4).rgb; float g_=vn_(vWP.xz*3.1); vec3 raw=mix(a_*vec3(.5,.45,.4),b_*vec3(.3,.29,.2),smoothstep(.35,.7,g_))*(.7+.5*smoothstep(-.01,.05,hb_)); diffuseColor.rgb=mix(raw,a_*vec3(.44,.37,.32)*(.45+.65*smoothstep(-.01,.14,hb_)),dug);`,
      normalFrag: `{ vec2 p_=vWP.xz,e_=vec2(.012,0.); float h0=bed_(p_,vQ,vBed.z), hx=bed_(p_+e_.xy,vQ+e_.xy/${WX.toFixed(2)},vBed.z), hz=bed_(p_+e_.yx,vQ+e_.yx/${WZ.toFixed(2)},vBed.z); vec3 t_=texture2D(bump,p_/1.15).xyz*2.-1.; normal=normalize((viewMatrix*vec4(normalize(vec3((h0-hx)/.012+t_.x*.9,1.,(h0-hz)/.012-t_.y*.9)),0.)).xyz); }` });
    const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.receiveShadow = true; m.renderOrder = 1; return m;
  }
  /** plots: 0 untouched, 1 tilled, 2 to 3 growing, 3 ripe. bushes: 1 has berries, 0 picked. Cheap to call when nothing has changed. */
  set(plots: number[], bushes: number[]) {
    BEDS.forEach((b, i) => { const v = plots[i] ?? 0; if (this.state[i] === v) return; this.state[i] = v; this.beds[i] = this.bed(b, i, v); this.at.setZ(i, v >= 1 ? 1 : 0); this.at.needsUpdate = true; this.look = ''; });
    SPOTS.forEach((b, i) => { const v = bushes[i] ?? 1; if (this.ripe[i] === v) return; this.ripe[i] = v; this.look = ''; const F = this.flora.sorts, K = F.get('bush_0')!, size = b.s * 1.4, w = size * (0.92 + (i * 0.37 % 1) * 0.2), at = { x: b.x, y: b.y, z: b.z, yaw: b.r }, l: Sprig[] = [{ s: K, ...at, w, h: size, far: 72 * this.reach, pic: v ? F.get('ripe_0')!.pic : K.pic }]; if (v) l.push({ s: F.get('berry_0')!, ...at, w, h: size, far: 30 * this.reach }); this.shrubs[i] = { ...at, r: size * 1.1, far: 72 * this.reach, l }; });
  }
  private bed(b: { x: number; z: number; y: number }, i: number, v: number): Patch {
    const r = new Rng(5100 + i * 77), l: Sprig[] = [], F = this.flora.sorts, put = (n: string, x: number, z: number, w: number, h: number, far: number) => l.push({ s: F.get(n)!, x: b.x + x, y: b.y, z: b.z + z, yaw: r.range(0, 6.283), w, h, far: far * this.reach });
    if (v < 1) { for (let k = 0; k < 15; k++) { const s = r.range(0.7, 1.45); put(`tuft_${k % 2}`, r.range(-0.62, 0.62), r.range(-0.68, 0.68), s, s * r.range(0.8, 1.1), 26); } for (let k = 0; k < 4; k++) { const n = r.pick(['dock', 'dock', 'dandelion', 'sorrel', 'nettle']), s = n === 'nettle' ? r.range(0.4, 0.75) : r.range(0.8, 1.35); put(`${n}_${r.int(0, 1)}`, r.range(-0.58, 0.58), r.range(-0.62, 0.62), s, s, n === 'nettle' ? 36 : 24); } }
    else if (v >= 2) { const t = clamp(v - 2, 0, 1), done = v >= 3, k = done ? 3 : t < 0.28 ? 0 : t < 0.62 ? 1 : 2, own = [0.4, 0.72, 1, 1][k]; for (let a = 0; a < 4; a++) { const x = (a % 2 ? 0.375 : -0.375) + r.range(-0.05, 0.05), z = (a < 2 ? -0.4 : 0.4) + r.range(-0.09, 0.09), s = lerp(0.32, 1.22, t) / own * r.range(0.88, 1.12); put(`potato_${k}`, x, z, s, s * r.range(0.92, 1.08), 58); if (done) { put(`tuber_${a % 2}`, x, z, 1, 1, 15); l[l.length - 1].yaw = a > 1 ? 0.01 : 3.14; } } }
    return { x: b.x, y: b.y + 0.3, z: b.z, r: 1.25, far: 70 * this.reach, l };
  }
  /** Chooses what to draw. sees(x, y, z, r) tells whether a ball can be in view. */
  update(cam: THREE.Vector3, sees: (x: number, y: number, z: number, r: number) => boolean) {
    // What is in view, as a short string: nothing is sent to the graphics card again while it and the distances stay the same.
    const cut = U.uCut.value, all = [...this.beds, ...this.shrubs], near = all.map((q) => { const d = Math.hypot(q.x - cam.x, q.z - cam.z); return d < q.far * 1.07 / cut + q.r && sees(q.x, q.y + 0.35, q.z, q.r) ? d : -1; }), key = near.map((d) => d < 0 ? '0' : '1').join('') + cut; if (key === this.look && Math.hypot(cam.x - this.last.x, cam.y - this.last.y, cam.z - this.last.z) < 0.02) return; this.look = key; this.last.set(cam.x, cam.y, cam.z, 0);
    const B = this.plants, order = near.map((d, i) => [d, i]).filter((q) => q[0] >= 0).sort((a, b) => a[0] - b[0]); let soil = false; B.begin(); for (const [, i] of order) { if (i < BEDS.length) soil = true; for (const p of all[i].l) { const d = Math.hypot(p.x - cam.x, p.z - cam.z), far = p.far / cut; if (d < far * 1.07) B.put(p.s, p.x, p.z, p.yaw, p.w, p.h, d, far, 1 / cut, p.pic, this.lift(p)); } } B.end(); this.soil.visible = soil;
  }
  /** Crops stand on top of their ridge, not on the ground below it. */
  private lift(p: Sprig) { return p.s.name.startsWith('potato') || p.s.name.startsWith('tuber') ? 0.13 : 0; }
}
