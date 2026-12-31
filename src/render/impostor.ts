/** Far things are drawn as flat pictures. Each one is photographed from all around when the game starts, with its color and the way its surface faces, so a picture always shows the side you are looking at and is lit like the real thing. */
import * as THREE from 'three';
import { type Kit, patch } from './kit';
import { ASH } from './grass';
export interface Shape { /** Width and height the picture covers, and how far it starts below the ground. */ w: number; h: number; low: number; parts: { geo: THREE.BufferGeometry; map: THREE.Texture | null; color: THREE.Color; tint?: boolean; desat?: number; /** How much the surface is lit as if it faced up. */ up?: number; m?: THREE.Matrix4 }[]; /** Bends in the wind. */ sway?: boolean; /** Height of the picture as a share of its width. */ tall?: number }
/** Screen-door fading: neighboring pixels switch at different times, so two versions of a thing can trade places without a jump. */
export const DITHER = 'float dith_(vec2 p){ return fract(52.9829189*fract(dot(floor(p),vec2(.06711056,.00583715)))); }';
export class Impostors {
  mesh!: THREE.Mesh; n = 0; readonly max: number; private at!: THREE.InstancedBufferAttribute; private info!: THREE.InstancedBufferAttribute; private rects: THREE.Vector4[] = []; private boxes: THREE.Vector4[] = []; readonly views: number;
  constructor(private kit: Kit, max = 3000) { this.max = max; this.views = kit.q.level === 'low' ? 8 : 12; }
  build(r: THREE.WebGLRenderer, shapes: Shape[]) {
    const N = this.views, W = this.kit.q.min ? 768 : this.kit.q.level === 'low' ? 1024 : 2048, tw = Math.floor(W / N), rows = shapes.map((s) => Math.ceil(tw * (s.tall ?? Math.min(2, s.h / s.w)))), H = Math.min(4096, Math.ceil(rows.reduce((a, b) => a + b, 0) / 64) * 64), full = !this.kit.q.min;
    const shot = () => new THREE.WebGLRenderTarget(W, H, { type: THREE.UnsignedByteType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, samples: 4 }), col = shot(), nor = full ? shot() : null, sc = new THREE.Scene(), turn = new THREE.Group(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 200); cam.position.z = 100; sc.add(turn);
    const film = (p: Shape['parts'][0], kind: number) => new THREE.ShaderMaterial({ side: THREE.DoubleSide, vertexColors: !!p.tint, defines: { KIND: kind }, uniforms: { map: { value: p.map }, has: { value: p.map ? 1 : 0 }, tint: { value: p.color }, gray: { value: p.desat ?? 0 }, up: { value: p.up ?? 0 }, cut: { value: p.up ? 0.3 : 0 } }, vertexShader: `varying vec2 u; varying vec3 n; varying vec3 c; void main(){ u=uv; n=normalMatrix*normal; c=vec3(1.);
      #ifdef USE_COLOR
      c=color;
      #endif
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`, fragmentShader: `uniform sampler2D map; uniform float has,gray,up,cut; uniform vec3 tint; varying vec2 u; varying vec3 n; varying vec3 c; void main(){ vec4 t=has>.5?texture2D(map,u):vec4(1.); if(t.a<cut) discard; vec3 q=t.rgb*tint*c; q=mix(q,vec3(dot(q,vec3(.3,.59,.11))),gray); vec3 m=normalize(n)*(gl_FrontFacing?1.:-1.); m=normalize(mix(m,vec3(0.,1.,0.),up));
      #if KIND==0
      gl_FragColor=vec4(sqrt(clamp(q,0.,1.)),1.);
      #else
      gl_FragColor=vec4(m*.5+.5,1.);
      #endif
      }` });
    const oc = r.getClearColor(new THREE.Color()), oa = r.getClearAlpha(), auto = r.autoClear, shadows = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false; r.autoClear = false; r.setClearColor(0, 0);
    for (const [target, kind] of [[col, 0], [nor, 1]] as const) { if (!target) continue; r.setRenderTarget(target); r.clear(); let y = 0; shapes.forEach((s, k) => { turn.clear(); const mats = s.parts.map((p) => { const m = new THREE.Mesh(p.geo, film(p, kind)); if (p.m) m.applyMatrix4(p.m); m.frustumCulled = false; turn.add(m); return m.material as THREE.Material; }); const pad = 1 - 4 / tw; cam.left = -s.w / 2 / pad; cam.right = s.w / 2 / pad; cam.bottom = -s.low; cam.top = -s.low + s.h; cam.updateProjectionMatrix(); for (let v = 0; v < N; v++) { turn.rotation.y = -v / N * Math.PI * 2; target.viewport.set(v * tw, y, tw, rows[k]); target.scissor.set(v * tw, y, tw, rows[k]); target.scissorTest = true; r.setRenderTarget(target); r.render(sc, cam); } for (const m of mats) m.dispose(); this.rects[k] = new THREE.Vector4(tw / W, y / H, rows[k] / H, pad); this.boxes[k] = new THREE.Vector4(s.w, s.h, -s.low, s.sway ? 1 : 0); y += rows[k]; }); target.viewport.set(0, 0, W, H); target.scissorTest = false; r.setRenderTarget(null); target.texture.anisotropy = this.kit.q.aniso; }
    r.autoClear = auto; r.shadowMap.autoUpdate = shadows; r.setClearColor(oc, oa);
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, -0.5, 0.5, 0, 0.5, 0.5, 0, -0.5, 1, 0, 0.5, 1, 0], 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(Array.from({ length: 18 }, (_, i) => i % 3 === 1 ? 1 : 0), 3)); g.setIndex([0, 1, 2, 1, 3, 2, 2, 3, 4, 3, 5, 4]); this.at = new THREE.InstancedBufferAttribute(new Float32Array(this.max * 4), 4); this.info = new THREE.InstancedBufferAttribute(new Float32Array(this.max * 4), 4); this.at.setUsage(THREE.DynamicDrawUsage); this.info.setUsage(THREE.DynamicDrawUsage); g.setAttribute('spot', this.at); g.setAttribute('info', this.info); g.instanceCount = 0;
    const K = shapes.length, sample = (t: string) => `mix(texture2D(${t},vA_),texture2D(${t},vB_),vMix)`;
    const m = patch(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.92, alphaTest: 0.42 }), { key: `pic${K}${N}${full}`, leaf: 0.8, wet: false, snow: { up: [0.45, 0.85], rough: 0.8, most: 0.88, soft: true }, uniforms: { picC: { value: col.texture }, picN: { value: nor?.texture ?? null }, uRect: { value: this.rects }, uBox: { value: this.boxes } },
      // spot: where it stands and its turn. info: kind, width, height, and the distance where it takes over.
      vertPars: `attribute vec4 spot; attribute vec4 info; uniform vec4 uRect[${K}]; uniform vec4 uBox[${K}]; varying vec2 vA_; varying vec2 vB_; varying float vMix; varying float vIn; varying vec3 vRt; varying vec3 vTo;`,
      vert: `int k_=int(info.x+.5); vec4 bx_=uBox[k_], rc_=uRect[k_]; vec2 to_=uCam.xz-spot.xz; float d_=length(to_); to_/=max(d_,.001); vec2 rt_=vec2(to_.y,-to_.x); float an_=mod((atan(to_.x,to_.y)-spot.w)/6.2831853*${N}.+${N * 4}.,${N}.), i0_=floor(an_); vMix=smoothstep(.3,.7,an_-i0_); vec2 q_=vec2(position.x+.5,position.y); vec2 cell_=vec2((.5+(q_.x-.5)*rc_.w)*rc_.x,rc_.y+(.004+q_.y*.992)*rc_.z); vA_=cell_+vec2(i0_*rc_.x,0.); vB_=cell_+vec2(mod(i0_+1.,${N}.)*rc_.x,0.);
        float up_=bx_.z+position.y*bx_.y; transformed=vec3(spot.x+rt_.x*position.x*bx_.x*info.y,spot.y+up_*info.z,spot.z+rt_.y*position.x*bx_.x*info.y); if(bx_.w>.5){ float g_w=gust_(spot.xz), ph_w=h1_(spot.xz*3.1)*6.283, y_=max(0.,up_*info.z), b_=.0021*y_*y_/(1.+y_*.03); transformed.xz+=WD*b_*(g_w*.95+(sin(uTime*1.25+ph_w)*.42+sin(uTime*2.07+ph_w*1.7)*.2)*(.12+g_w*.8))+vec2(-WD.y,WD.x)*b_*sin(uTime*1.02+ph_w*2.3)*(.08+g_w*.34); }
        vIn=info.w<=0.?1.:clamp((d_-info.w)/(info.w*.12)+.5,0.,1.); vRt=vec3(rt_.x,0.,rt_.y); vTo=vec3(to_.x,0.,to_.y);`,
      fragPars: `uniform sampler2D picC; uniform sampler2D picN; varying vec2 vA_; varying vec2 vB_; varying float vMix; varying float vIn; varying vec3 vRt; varying vec3 vTo; ${DITHER} ${ASH}`,
      frag: `if(1.-dith_(gl_FragCoord.xy)>vIn) discard; vec4 pc_=${sample('picC')}; vec2 px_=fwidth(vA_)*vec2(${W}.,${H}.); pc_.rgb/=max(pc_.a,.05); diffuseColor.rgb=pc_.rgb*pc_.rgb*(1.-.7*ash_(vWP.xz)); diffuseColor.a=pc_.a*(1.+.28*clamp(log2(max(px_.x,px_.y)),0.,4.));`,
      normalFrag: full ? `{ vec4 pn_=${sample('picN')}; vec3 v_=pn_.rgb/max(pn_.a,.05)*2.-1.; normal=normalize((viewMatrix*vec4(vRt*v_.x+vec3(0.,v_.y,0.)+vTo*v_.z,0.)).xyz); }` : 'normal=normalize((viewMatrix*vec4(vTo*.45+vec3(0.,.9,0.),0.)).xyz);' });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.receiveShadow = false; return this.mesh;
  }
  clear() { this.n = 0; }
  put(kind: number, x: number, y: number, z: number, turn: number, wide: number, tall: number, from: number) { if (this.n >= this.max) return; this.at.setXYZW(this.n, x, y, z, turn); this.info.setXYZW(this.n++, kind, wide, tall, from); }
  done() { (this.mesh.geometry as THREE.InstancedBufferGeometry).instanceCount = this.n; this.mesh.visible = this.n > 0; if (!this.n) return; for (const a of [this.at, this.info]) { a.clearUpdateRanges(); a.addUpdateRange(0, this.n * 4); a.needsUpdate = true; } }
}
