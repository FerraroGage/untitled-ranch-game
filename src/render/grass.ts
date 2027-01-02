/** Grass that grows in tufts. Close to you every blade is real: it curves, keeps its length when it bends, and springs in the wind. Further out each tuft swaps, one at a time, to pictures taken of those same blades when the game starts, so the change does not show and a whole field costs very little. */
import * as THREE from 'three';
import { POND, groundY } from '../sim/layout';
import { Rng } from '../core/rng';
import { type Kit, SNOW, U, patch } from './kit';
import type { Culler } from './cull';
import { DITHER } from './impostor';
const TILE = 2;
/** Grass is never cut closer than this, so a field does not go bare. */
export const MOST = 2.2;
/** Real blades are never cut closer than this, so nothing changes shape at your feet. */
const NEAR = 1.4;
/** Blades give way to pictures over this many meters, one blade at a time, while the picture fills in behind them pixel by pixel. */
const MELT = 4;
/** Tufts along one side of a tile; blades in a tuft near and middle, and bends in each; reach of near blades, all blades, full cards and thinned cards; least width of a blade on screen. */
const PLAN = {
  lowest: { k: 8, b: [16, 7], seg: [3, 2], r: [3.2, 8, 15, 32], thick: 2.1, px: 0.0018, atlas: 384 },
  low: { k: 8, b: [16, 7], seg: [3, 2], r: [3.2, 8, 20, 42], thick: 2.1, px: 0.0014, atlas: 512 },
  medium: { k: 8, b: [18, 8], seg: [4, 2], r: [5, 13.5, 25, 52], thick: 1.12, px: 0.0009, atlas: 384 },
  high: { k: 8, b: [28, 13], seg: [4, 2], r: [6, 16, 30, 66], thick: 1, px: 0.0007, atlas: 512 },
  ultra: { k: 8, b: [32, 15], seg: [5, 2], r: [8, 20, 42, 96], thick: 0.96, px: 0.0006, atlas: 768 },
};
/** From here on, in meters, a blade is a single triangle. */ const LONE = 9;
const FAR = 3; // one tuft in this many is left in the furthest ring
/** Width and height each kind of tuft may fill, for its picture: meadow grass, bunchgrass with seed heads, short turf, reeds. */
const BOX = [[0.95, 0.5], [1.05, 0.98], [0.64, 0.26], [0.8, 1.3]];
/** One blade. Takes the kind K, four random numbers r_, the tuft size sz, how far along t and which edge ex. */
const SHAPE = `
  float a1=r_.x*6.2832, rr=sqrt(r_.y), r5=fract(r_.z*7.31+r_.w*3.17), r6=fract(r_.x*11.7+r_.w*5.3); vec2 rad=vec2(cos(a1),sin(a1)); float stem=K==1.&&r_.w<.34?1.:0.;
  vec2 root=rad*rr*(K==0.?.15:K==1.?.075:K==2.?.17:.15)*(.6+.4*sz); float a2=a1+(r_.z-.5)*2.4; vec2 dir=vec2(cos(a2),sin(a2));
  float L=(K==0.?mix(.21,.43,r_.w)*(1.-rr*.22):K==1.?(stem>0.?mix(.56,.86,r5):mix(.24,.5,r_.w)):K==2.?mix(.09,.21,r_.w):mix(.6,1.12,r_.w))*sz;
  float th=K==0.?.25+1.25*r5*(.45+rr*.55):K==1.?(stem>0.?.1+.32*r6:.55+1.35*r5):K==2.?.3+.9*r5:.08+.5*r5*r5;
  float hw=(K==0.?.0047:K==1.?(stem>0.?.0017:.0036):K==2.?.0036:.0072)*mix(.75,1.25,r6);
  float prof=stem>0.?(t>.7?1.+3.*(1.-abs(t-.84)/.16):1.-.3*t):mix(.7,1.,smoothstep(0.,.25,t))*(1.-t*t*t); if(ex==0.) prof=0.;`;
/** Blade tone, from green to straw. */
export const COLOR = `vec3 gcol_(float K,float v,float dry){ vec3 g=mix(vec3(.062,.082,.024),vec3(.15,.17,.058),v), s=mix(vec3(.2,.158,.088),vec3(.4,.33,.205),v); if(K==3.) g*=vec3(.8,.92,.8); return mix(g,s,dry); }`;
/** Where the hill burned: 1 in the middle of it, 0 where the fire never came. */
export const ASH = `float ash_(vec2 p){ return 1.-smoothstep(38.,64.,distance(p,vec2(-182.,166.))+(sin(p.x*.13+sin(p.y*.09)*2.)+sin(p.y*.11+p.x*.04))*5.); }`;
export const MIXH = `${ASH} float grassField_(vec2 p){ return vn_(p*.075); } float grassDry_(vec2 p){ return vn_(p*.047+20.)+.34*(1.-smoothstep(34.,86.,distance(p,vec2(180.,12.))))-.12*(1.-smoothstep(40.,90.,distance(p,vec2(-104.,-172.)))); }`;
/** Decides what grows at one spot: kind, size, dryness. Needs tp (where the tuft stands), and gives K, sz, dry, ch, gh, d. */
const TUFT = `
  vec2 mu=(tp+240.)/480.; vec4 mp=texture2D(uMap,mu); float th_=texture2D(uHeight,mu).r; float d0=distance(vec3(tp.x,th_,tp.y),uCam), d=d0*min(uCut,${NEAR.toFixed(1)}), dc=d0*min(uCut,${MOST.toFixed(1)});
  float ch=h1_(tp*7.3+3.1), k1=h1_(tp*5.7+11.), field=grassField_(tp), shade=1.-mp.r, bare=vn_(tp*.27+9.); vec2 pq=tp-uPond.xy; float wetL=dot(pq,pq)<uPond.z?th_-uPond.w:9.;
  float K=k1<.07+.6*smoothstep(.5,.74,field)*(1.-shade)?1.:k1>.66-.2*smoothstep(.5,.3,field)?2.:0.;
  float dry=clamp(grassDry_(tp)*1.7-.28+(ch-.5)*.45-shade*.35+(K==1.?.3:K==2.?-.12:0.),0.,1.);
  float have=step(ch,mix(.97,.42,smoothstep(.08,.45,shade))*mix(.45,1.,smoothstep(.2,.4,bare)));
  float sz=mix(.72,1.22,h1_(tp*3.9))*mix(.82,1.28,field)*mix(1.,.72,shade);
  if(wetL<.26){ K=3.; have=step(ch,.75*smoothstep(-.5,-.32,wetL)*smoothstep(.26,.12,wetL)*smoothstep(.3,.5,vn_(tp*.21+3.))); dry=.3+.5*ch; sz=mix(.7,1.12,k1); if(have<.5&&wetL>.05){ K=2.; have=step(k1,.7); dry=.15; } }
  float dirt=smoothstep(.1,.5,mp.b+(k1-.5)*.26); have*=step(ash_(tp)*.86,ch); have*=step(mp.g,.02)*(1.-step(.92,dirt))*step(abs(tp.x),238.)*step(abs(tp.y),238.); sz*=mix(1.,.55,dirt); /* Snow buries the foot of it. */ sz*=1.-.5*lie_(tp).x;`;
const DECL = `uniform sampler2D uMap; uniform vec4 uPond; ${MIXH}`;
/** Blades of every tuft in a tile, in an order where the first few of each stand in for all of them. */
function tufts(k: number) { const r = new Rng(4177), out: { x: number; z: number }[] = [], c = TILE / k; for (let i = 0; i < k * k; i++) out.push({ x: (i % k + 0.5 + r.range(-0.46, 0.46)) * c, z: (Math.floor(i / k) + 0.5 + r.range(-0.46, 0.46)) * c }); return r.shuffle(out); }
const rnds = (tuft: number, n: number) => { const r = new Rng(900 + tuft * 131); return Array.from({ length: n }, () => [r.next(), r.next(), r.next(), r.next()]); };
function bladeGeo(list: { x: number; z: number; w?: number }[], all: number, n: number, seg: number) {
  const pos: number[] = [], tu: number[] = [], b: number[] = [], idx: number[] = []; list.forEach((u, ti) => { rnds(ti, all).slice(0, n).forEach((q, j) => { const s = pos.length / 3; for (let i = 0; i <= seg; i++) for (const e of i < seg ? [-1, 1] : [0]) { pos.push(e, i / seg, 0); tu.push(u.x, u.z, (ti + 0.5) / list.length, (j + 0.5) / all); b.push(...q); } for (let i = 0; i < seg; i++) { const a = s + i * 2; if (i < seg - 1) idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); else idx.push(a, a + 1, a + 2); } }); });
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.setAttribute('tu', new THREE.Float32BufferAttribute(tu, 4)); g.setAttribute('rn', new THREE.Float32BufferAttribute(b, 4)); g.setIndex(idx); return g;
}
/** The first `pairs` tufts bring a second picture, which grows in beside them where the tufts between them are left out. */
function cardGeo(list: { x: number; z: number }[], n: number, pairs: number, bend: boolean) {
  const pos: number[] = [], tu: number[] = [], idx: number[] = []; list.slice(0, n).forEach((u, ti) => { for (let k = 0; k < (ti < pairs ? 2 : 1); k++) { const s = pos.length / 3; for (const [x, y] of bend ? [[-0.5, 0], [0.5, 0], [-0.5, 0.5], [0.5, 0.5], [-0.5, 1], [0.5, 1]] : [[-0.5, 0], [0.5, 0], [-0.5, 1], [0.5, 1]]) { pos.push(x, y, k); tu.push(u.x, u.z, (ti + 0.5) / list.length, 0); } idx.push(s, s + 1, s + 2, s + 1, s + 3, s + 2); if (bend) idx.push(s + 2, s + 3, s + 4, s + 3, s + 5, s + 4); } });
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.setAttribute('tu', new THREE.Float32BufferAttribute(tu, 4)); g.setIndex(idx); return g;
}
const SPOT = `vec2 lp=tu.xy-${(TILE / 2).toFixed(1)}; lp=tile.z<1.?lp:tile.z<2.?vec2(-lp.y,lp.x):tile.z<3.?-lp:vec2(lp.y,-lp.x); vec2 tp=tile.xy+lp;`;
export class Grass {
  group = new THREE.Group(); private sets: { mesh: THREE.Mesh; at: THREE.InstancedBufferAttribute; n: number; max: number }[] = []; private plan; private push = { value: [new THREE.Vector4(0, -99, 0, 0), new THREE.Vector4(0, -99, 0, 0)] }; private ys = new Map<number, number>(); tiles = 0; private seen = ''; atlas!: THREE.Texture;
  /** Low and lowest: every tuft is a picture of a whole tuft, also right at your feet. Single blades cost far more. */ private clumps: boolean;
  constructor(private kit: Kit) { this.clumps = kit.q.level === 'low'; const p = PLAN[kit.q.min ? 'lowest' : kit.q.max ? 'ultra' : kit.q.level], n = Math.sqrt(kit.q.plants ?? 1); this.plan = n === 1 ? p : { ...p, r: p.r.map((v) => v * n) as typeof p.r }; }
  /** Photographs two tufts of each kind from the side. Stores tone, shading and dryness instead of color, so a card is colored exactly like the blades it replaces. */
  private shoot(r: THREE.WebGLRenderer) {
    const p = this.plan, S = p.atlas, t = new THREE.WebGLRenderTarget(S * 4, S * 2, { type: THREE.UnsignedByteType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, samples: 4 }), sc = new THREE.Scene(); t.texture.anisotropy = this.kit.q.aniso;
    for (let k = 0; k < 4; k++) for (let v = 0; v < 2; v++) { const n = p.b[1] + 1, g = bladeGeo([{ x: 0, z: 0 }], n, n, 9), rn = g.attributes.rn as THREE.BufferAttribute; for (let i = 0; i < rn.count; i++) rn.setX(i, (rn.getX(i) + v * 0.41) % 1); g.instanceCount = 1; const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { cell: { value: new THREE.Vector4(k, v, BOX[k][0], BOX[k][1]) } }, vertexShader: `attribute vec4 rn; uniform vec4 cell; varying vec3 c; void main(){ vec4 r_=rn; float K=cell.x,sz=1.,t=position.y,ex=position.x; ${SHAPE} float a0=.3*th,k_=max(.7*th,.02),an=a0+k_*t; vec3 q=vec3(dir*(cos(a0)-cos(an))/k_,(sin(an)-sin(a0))/k_)*L; vec3 p=vec3(root.x+q.x,q.z,root.y+q.y); vec2 side=normalize(mix(vec2(-dir.y,dir.x),vec2(sign(-dir.y+.001),0.),.55)); p.xz+=side*ex*max(hw*${(p.thick * 1.3).toFixed(3)},max(${((p.r[1] - MELT) * p.px).toFixed(5)},cell.w*.0026)*(stem>0.?.62:1.))*prof; c=vec3(r5*.7+.15,mix(.2,1.,smoothstep(0.,.75,t)),stem>0.?1.:.35+.3*(r6-.5)+t*.15); gl_Position=vec4(((p.x/cell.z+.5)*.96+.02+cell.x)/2.-1.,(p.y/cell.w*.97+.005+cell.y)-1.,-p.z*.5,1.); }`, fragmentShader: 'varying vec3 c; void main(){ gl_FragColor=vec4(c,1.); }' })); m.frustumCulled = false; sc.add(m); }
    const oc = r.getClearColor(new THREE.Color()), oa = r.getClearAlpha(); r.setClearColor(0, 0); r.setRenderTarget(t); r.clear(); r.render(sc, new THREE.Camera()); r.setRenderTarget(null); r.setClearColor(oc, oa); return t.texture;
  }
  build(r: THREE.WebGLRenderer) {
    const p = this.plan, [r0, r1, r2, r3] = p.r, list = tufts(p.k), T = p.k * p.k, F = (n: number) => n.toFixed(3); this.atlas = this.shoot(r);
    const uni = { uPush: this.push, uPond: { value: new THREE.Vector4(POND.x, POND.z, (POND.r * 1.7) ** 2, POND.y) } };
    // Where a tuft stops being blades and becomes a card. Every tuft has its own distance, so no line ever crosses the field.
    const swap = this.clumps ? 'float at_=-99.;' : `float at_=${F(r1 - MELT - 1)}+ch;`;
    const blade = (lod: number) => `${SPOT} ${TUFT} ${swap} vec4 r_=rn; r_.x=fract(r_.x+ch*3.7); r_.zw=fract(r_.zw+vec2(k1*5.3,ch*2.9)); float t=position.y,ex=position.x; ${SHAPE}
      float thin=smoothstep(${F(Math.min(r0 * 0.45, r0 - 2.4))},${F(r0 - 1.4)},d), part=mix(1.,${F(p.b[1] / p.b[0])},thin); L*=have*(1.-smoothstep(part*.8,part*1.001,tu.w)); { float go_=at_+fract(tu.w*7.3+k1*3.1)*${F(MELT - 0.8)}; L*=1.-smoothstep(go_,go_+.8,d); } hw=${lod === 2 ? '1.45*' : ''}max(hw*${F(p.thick)}*mix(1.,1.3,thin),d*${p.px.toFixed(5)}*(stem>0.?.7:1.));
      vec2 bp=tp+root; float gh=texture2D(uHeight,(bp+240.)/480.).r;
      // Wind: a gust leans the blade over, then it swings about that lean at its own speed. Long blades give more and swing slower.
      float g=gust_(bp), flex=(K==0.?1.:K==1.?1.15:K==2.?.4:.62)*(.55+L*1.3), om=mix(4.5,8.,r5)/sqrt(max(L*3.,.3)); vec2 lean=dir*th*.8+(WD*(g*.6+sin(uTime*om+r_.x*6.283-dot(bp,W0)*1.3)*(.04+.17*g))+vec2(-WD.y,WD.x)*sin(uTime*om*.73+r_.z*19.)*(.03+.1*g))*flex;
      // Feet and claws press it down, away from them.
      for(int i=0;i<2;i++){ vec4 pu=uPush[i]; vec2 q=bp-pu.xz; float s=(1.-smoothstep(.12,.7,length(q)))*pu.w*step(abs(gh-pu.y),1.2); lean+=normalize(q+vec2(.001))*s*1.9; }
      // The blade is an arc of fixed length: bending moves the tip, it never stretches.
      float ll=max(length(lean),.03); vec2 ld=lean/ll; ll=min(ll,2.); float a0=.3*ll,k_=.7*ll,an=a0+k_*t; vec3 q=vec3(ld*(cos(a0)-cos(an))/k_,(sin(an)-sin(a0))/k_).xzy*L;
      vec2 vd=normalize(uCam.xz-bp+.0001), side=vec2(-dir.y,dir.x), fv=vec2(-vd.y,vd.x); side=normalize(mix(side,fv*(dot(side,fv)<0.?-1.:1.),.5*smoothstep(.5,1.,abs(dot(side,vd))))); q.xz+=side*ex*hw*prof;
      transformed=L<.015?vec3(bp.x,-60.,bp.y):vec3(bp.x,gh-.012,bp.y)+q; vec3 tn=vec3(ld*sin(an),cos(an)).xzy, s3=vec3(side.x,0.,side.y); vGN=normalize(cross(s3,tn)); vSide=s3*ex*.62;
      float tip=smoothstep(0.,.75,t); vGC=gcol_(K,clamp(r5*.7+.15+(ch-.5)*.3,0.,1.),clamp(dry+(stem>0.?.65:(r6-.5)*.3+t*.15),0.,1.))*mix(.2,1.,tip)*(1.+.3*(g-.4)*t); vGT=t;`;
    const mb = (lod: number) => patch(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.75 }), { key: 'blade' + lod + this.kit.q.level, leaf: 0.8, corner: 'n_=normalize(vGN); if(dot(n_,e3_)<0.) n_=-n_; n_=normalize(normalize(n_+vSide)*.5+normalize(vec3(e3_.x,0.,e3_.z))*.3+vec3(0.,.8,0.));', wet: false, snow: 'own', uniforms: uni, vertPars: `attribute vec4 tu; attribute vec4 rn; attribute vec3 tile; uniform vec4 uPush[2]; varying vec3 vGN; varying vec3 vSide; varying vec3 vGC; varying float vGT; ${DECL} ${COLOR}`, vert: blade(lod), fragPars: 'varying vec3 vGN; varying vec3 vSide; varying vec3 vGC; varying float vGT;', frag: `diffuseColor.rgb=mix(vGC*(1.-.28*uWet),${SNOW}*.8,.85*min(1.,vLie.x*4.)*smoothstep(1.1,.75,vGT+1.-vLie.x*.8));`, normalFrag: '{ vec3 n_=normalize(vGN),e_=normalize(cameraPosition-vWP); if(dot(n_,e_)<0.) n_=-n_; n_=normalize(normalize(n_+vSide)*.5+normalize(vec3(e_.x,0.,e_.z))*.3+vec3(0.,.8,0.)); normal=normalize((viewMatrix*vec4(n_,0.)).xyz); } roughnessFactor=mix(.88,mix(.62,.4,uWet),vGT);' });
    const lean = 'float g=gust_(tp); float flex=(K==0.?1.:K==1.?1.15:K==2.?.4:.62)*(.55+Hh*.8);', card = (lod: number) => `${SPOT} ${TUFT} ${swap} int ki=int(K); vec2 bx=ki==0?vec2(${BOX[0]}):ki==1?vec2(${BOX[1]}):ki==2?vec2(${BOX[2]}):vec2(${BOX[3]}); float Hh=bx.y*sz,t=position.y; ${lean}
      float few=smoothstep(${F(r2 * 0.6)},${F(r2 - 1.6)},dc), show=have*smoothstep(at_-.6,at_+${F(MELT * 0.7)},d)*(1.-few*step(${F(1 / FAR)},tu.z)*smoothstep(0.,.35,few-(tu.z-${F(1 / FAR)})*.6)); float gone=smoothstep(${F(r3 * 0.66)},${F(r3)},max(dc,d0/uFar.x*${F(r3)})+ch*2.); show*=1.-gone;
      float yaw=k1*3.1416+ch*3., two=position.z; vec2 ax=vec2(cos(yaw),sin(yaw)); vec2 vd=normalize(uCam.xz-tp+.0001); ax=normalize(mix(ax,vec2(-vd.y,vd.x)*sign(dot(ax,vec2(-vd.y,vd.x))+.001),.72));
      vec2 w=WD*(g*.56+sin(uTime*(4.+ch*2.)+k1*6.283-dot(tp,W0)*1.3)*(.03+.13*g))*flex; float wl=length(w);
      if(two>.5) Hh*=.8+.45*k1; vec3 q=vec3(ax*(position.x*(two>.5?few:1.)+(two-.5)*.94*few)*bx.x*sz,t*Hh*(1.-gone*.35)).xzy; q.xz+=w*t*t*Hh*.62; q.y*=1.-min(.4,wl*wl*.22)*t;
      transformed=show<.02?vec3(tp.x,-60.,tp.y):vec3(tp.x,th_-.015,tp.y)+q; vU=vec2(((position.x+.5)*.96+.02+K)/4.,(t*.97+.005+floor(mod(k1*7.77+two,2.)))/2.); vK=vec4(K,dry,(ch-.5)*.3,1.+.3*(g-.4)*t); vS=show; vVd=vec3(vd.x,0.,vd.y);`;
    const mc = (lod: number) => patch(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.82, alphaTest: 0.36 }), { key: 'tuft' + lod + this.kit.q.level, leaf: 0.8, corner: 'n_=normalize(vVd*.55+vec3(0.,.75,0.));', wet: false, snow: 'own', uniforms: { ...uni, atlas: { value: this.atlas } }, vertPars: `attribute vec4 tu; attribute vec3 tile; varying vec2 vU; varying vec4 vK; varying float vS; varying vec3 vVd; ${DECL}`, vert: card(lod), fragPars: `uniform sampler2D atlas; varying vec2 vU; varying vec4 vK; varying float vS; varying vec3 vVd; ${COLOR} ${DITHER}`, frag: `if(dith_(gl_FragCoord.xy)>=vS) discard; vec4 a_=texture2D(atlas,vU); vec3 c_=a_.rgb/max(a_.a,.05); vec2 tx_=fwidth(vU)*vec2(textureSize(atlas,0)); float mip_=max(0.,log2(max(tx_.x,tx_.y))); /* Small on screen, a tuft covers as much as its blades really would: not solid, and not gone. */ { float cu_=mix(.4,.2+.5*fract(52.9829*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584)))),smoothstep(.3,1.5,mip_)); diffuseColor.a=step(cu_,a_.a*1.12); } diffuseColor.rgb=gcol_(floor(vK.x+.5),clamp(c_.r+vK.z,0.,1.),clamp(vK.y+(c_.b-.35),0.,1.))*c_.g*.9*vK.w*(1.-.28*uWet); diffuseColor.rgb=mix(diffuseColor.rgb,${SNOW}*.8,.85*min(1.,vLie.x*4.)*smoothstep(1.1,.75,fract(vU.y*2.)+1.-vLie.x*.8));`, normalFrag: 'normal=normalize((viewMatrix*vec4(normalize(vVd*.55+vec3(0.,.75,0.)),0.)).xyz);' });
    const area = (R: number, n: number) => Math.ceil(Math.PI * (R + n) ** 2 / (TILE * TILE) * 2.3) + 40, few = Math.ceil(T / FAR);
    if (!this.clumps) { this.add(bladeGeo(list, p.b[0], p.b[0], p.seg[0]), mb(0), area(r0, 2)); this.add(bladeGeo(list, p.b[0], p.b[1], p.seg[1]), mb(1), area(Math.min(r1, LONE), 2)); this.add(bladeGeo(list, p.b[0], p.b[1], 1), mb(2), area(r1, 2)); } this.add(cardGeo(list, T, few, this.kit.q.level !== 'low'), mc(0), area(r2, 2)); this.add(cardGeo(list, few, few, false), mc(1), area(r3, 2));
  }
  private add(g: THREE.InstancedBufferGeometry, m: THREE.Material, max: number) { const at = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3); at.setUsage(THREE.DynamicDrawUsage); g.setAttribute('tile', at); g.instanceCount = 0; const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.receiveShadow = true; this.group.add(mesh); this.sets.push({ mesh, at, n: 0, max }); }
  /** Whether nothing at all grows on a tile, because a floor or a road covers it. */
  private bare(x: number, z: number) { const d = this.kit.map.data, S = this.kit.map.map.image.width, k = S / 480, r = Math.ceil(1.1 * k), a = Math.floor((x + 240) * k), b = Math.floor((z + 240) * k); for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const X = a + i, Z = b + j; if (X < 0 || Z < 0 || X >= S || Z >= S) return false; const o = (Z * S + X) * 4; if (d[o + 1] < 6 && d[o + 2] < 205) return false; } return true; }
  /** Picks the tiles that can be seen this frame, nearest first so near blades hide far ones cheaply. */
  update(c: Culler, feet: THREE.Vector3 | null, rake: THREE.Vector3 | null) {
    // Nothing moved: the same tiles are still right.
    const P = this.push.value, key = `${c.x.toFixed(2)},${c.y.toFixed(1)},${c.z.toFixed(2)},${c.turn},${U.uCut.value.toFixed(2)},${Math.round(c.far)}`; if (feet) P[0].set(feet.x, feet.y, feet.z, 1); else P[0].w = 0; if (rake) P[1].set(rake.x, rake.y, rake.z, 1); else P[1].w = 0;
    if (key === this.seen) return; this.seen = key; for (const s of this.sets) s.n = 0; const cut = Math.min(MOST, U.uCut.value), cutN = Math.min(NEAR, U.uCut.value), r0 = this.plan.r[0] / cutN, r1 = this.plan.r[1] / cutN, r2 = Math.max(r1, this.plan.r[2] / cut), R = Math.min(c.far, Math.max(r2, this.plan.r[3] / cut)), cx = Math.floor(c.x / TILE), cz = Math.floor(c.z / TILE), N = Math.ceil(R / TILE), [L0, L1, L2, C0, C1] = this.clumps ? [null, null, null, ...this.sets] as unknown as Grass['sets'] : this.sets, /* Where the extra blades of a near tuft have all shrunk away. */ thinned = r0 - 1.4 / cutN, lone = LONE / cutN; this.tiles = 0;
    for (let ring = 0; ring <= N; ring++) for (let i = -ring; i <= ring; i++) for (let j = -ring; j <= ring; j += Math.abs(i) === ring ? 1 : Math.max(1, ring * 2)) {
      const ix = cx + i, iz = cz + j, x = (ix + 0.5) * TILE, z = (iz + 0.5) * TILE, d = Math.hypot(x - c.x, z - c.z); if (d > R + 1 || Math.abs(x) > 238 || Math.abs(z) > 238) continue; const key = (ix + 200) * 1000 + iz + 200; let y = this.ys.get(key); if (y === undefined) { y = this.bare(x, z) ? -999 : groundY(x, z); this.ys.set(key, y); } if (y < -900 || y < POND.y - 0.7 || !c.sees(x, y + 0.35, z, 2.1)) continue;
      const h = Math.hypot(d, c.y - y), near = Math.max(0, h - 1.7), rot = ((ix * 7 + iz * 13) % 4 + 4) % 4, put = (s: typeof L0) => { if (s.n < s.max) s.at.setXYZ(s.n++, x, z, rot + 0.5); }; this.tiles++; if (!this.clumps && near < r1) put(near < thinned ? L0 : near < lone ? L1 : L2); if (this.clumps || h + 1.7 > r1 - (MELT + 1.8) / cutN) put(h - 1.7 < r2 ? C0 : C1);
    }
    for (const s of this.sets) { (s.mesh.geometry as THREE.InstancedBufferGeometry).instanceCount = s.n; s.mesh.visible = s.n > 0; if (s.n) { s.at.clearUpdateRanges(); s.at.addUpdateRange(0, s.n * 3); s.at.needsUpdate = true; } }
  }
}
