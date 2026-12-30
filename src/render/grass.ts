/** Grass made of single blades. The ground is split into tiles; only tiles you can see are drawn, with fewer and wider blades the further away they are. Everything about a blade (kind, height, lean, color, wind) is worked out on the graphics card from where it stands. */
import * as THREE from 'three';
import { groundY } from '../sim/layout';
import { Rng } from '../core/rng';
import { type Kit, mergeGeos, patch } from './kit';
import type { Culler } from './cull';
const TILE = 2;
/** Blades per square meter near, middle and far; how far each reaches; and textured weeds per tile. */
const PLAN = { low: { n: [60, 26, 10], r: [5, 12, 26], seg: [2, 1, 1], tufts: 9, tr: 24, wide: 2.5 }, medium: { n: [170, 60, 15], r: [7, 16, 38], seg: [3, 2, 1], tufts: 3, tr: 30, wide: 1.25 }, high: { n: [330, 120, 30], r: [9, 23, 58], seg: [4, 2, 1], tufts: 3, tr: 42, wide: 1 } };
const WORLD = `
float h1_(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec2 h2_(vec2 p){ return vec2(h1_(p),h1_(p+37.7)); }
float vn_(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h1_(i),h1_(i+vec2(1,0)),f.x),mix(h1_(i+vec2(0,1)),h1_(i+vec2(1,1)),f.x),f.y); }`;
/** One tile of blades. Blades are in random order, so a far tile is simply the first few blades of a near one and nothing jumps when they swap. */
function tileGeo(count: number, seg: number, seed: number) {
  const r = new Rng(seed), pos: number[] = [], b: number[] = [], idx: number[] = []; for (let i = 0; i < count; i++) { const x = r.next() * TILE, z = r.next() * TILE, rank = (i + 0.5) / count, q = r.next(), s = pos.length / 3; for (let k = 0; k <= seg; k++) { const t = k / seg; if (k < seg) { pos.push(-1, t, 0, 1, t, 0); b.push(x, z, rank, q, x, z, rank, q); } else { pos.push(0, 1, 0); b.push(x, z, rank, q); } } for (let k = 0; k < seg; k++) { const a = s + k * 2; if (k < seg - 1) idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); else idx.push(a, a + 1, a + 2); } }
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.setAttribute('b', new THREE.Float32BufferAttribute(b, 4)); g.setIndex(idx); return g;
}
export class Grass {
  group = new THREE.Group(); private sets: { mesh: THREE.Mesh; at: THREE.InstancedBufferAttribute; n: number; max: number; tris: number }[] = []; private plan; private push = { value: [new THREE.Vector4(0, -99, 0, 0), new THREE.Vector4(0, -99, 0, 0)] }; private ys = new Map<number, number>(); tiles = 0; private seen = '';
  constructor(private kit: Kit) { this.plan = PLAN[kit.q.level]; }
  async build() {
    const p = this.plan, [r0, r1, r2] = p.r, A = TILE * TILE, uni = { uPush: this.push };
    const blade = (lod: number) => `
      vec2 lp=b.xy-${(TILE / 2).toFixed(1)}; lp=tile.z<1.?lp:tile.z<2.?vec2(-lp.y,lp.x):tile.z<3.?-lp:vec2(lp.y,-lp.x); vec2 bp=tile.xy+lp; vec2 mu=(bp+150.)/300.; vec4 mp=texture2D(uMap,mu); float gh=texture2D(uHeight,mu).r; float d=distance(vec3(bp.x,gh,bp.y),uCam);
      // Clumps: every blade belongs to the nearest of a scatter of centres and takes its kind, height and lean from it.
      vec2 cl=floor(bp/.62); float best=9.; vec2 cc=vec2(0.); vec2 ci=vec2(0.); for(int i=0;i<4;i++){ vec2 o=vec2(float(i&1),float(i>>1))-step(fract(bp/.62),vec2(.5)); vec2 c=(cl+o+.15+.7*h2_(cl+o))*.62; float q=distance(c,bp); if(q<best){best=q;cc=c;ci=cl+o;} }
      float ch=h1_(ci+3.1),field=vn_(bp*.085),patchy=vn_(bp*.31+9.),shade=1.-mp.r; float rnd=b.w,rn2=fract(rnd*17.31+b.z*7.7),rn3=fract(rnd*53.7+b.x*3.1);
      float tall=smoothstep(.52,.72,field+ch*.22-shade*.3), dead=smoothstep(.5,.75,patchy*.7+ch*.45), kind=rnd<.13+tall*.34?1.:rnd>.8-dead*.3?2.:rnd<.3&&shade>.25?3.:0.;
      float keep=mix(1.,.3,smoothstep(.1,.42,shade))*mix(.2,1.,smoothstep(.24,.46,patchy+ch*.2)); float dens;
      float full=${(p.n[0] * A).toFixed(1)}, have=${(p.n[lod] * A).toFixed(1)}; float n1=${(p.n[1] / p.n[0]).toFixed(4)},n2=${(p.n[2] / p.n[0]).toFixed(4)}; dens=mix(1.,n1,smoothstep(${(r0 * 0.35).toFixed(1)},${(r0 - TILE * 0.8).toFixed(1)},d)); dens=mix(dens,n2,smoothstep(${r0.toFixed(1)},${(r1 - TILE * 0.8).toFixed(1)},d)); dens*=1.-smoothstep(${(r2 * 0.55).toFixed(1)},${r2.toFixed(1)},d); float rank=b.z*have/full; float grow=1.-smoothstep(dens*.72*keep,dens*keep,rank);
      float ok=step(mp.g,.02)*(1.-smoothstep(.12,.5,mp.b+(rn2-.5)*.3))*step(abs(bp.x),147.)*step(abs(bp.y),160.);
      float H=(kind==1.?mix(.36,.8,rn2):kind==2.?mix(.1,.3,rn2):kind==3.?mix(.16,.34,rn2):mix(.13,.36,rn2))*mix(.55,1.25,ch)*mix(.8,1.35,field)*mix(1.,.7,shade); H*=grow*ok*mix(1.,.55,smoothstep(.0,.3,mp.b));
      float wide=(kind==1.?.0021:kind==2.?.0036:kind==3.?.0062:.0034)*mix(.8,1.3,rn3)*${p.wide.toFixed(2)}; wide=max(wide,d*${((lod === 0 ? 0.00055 : lod === 1 ? 0.0009 : 0.0016) * (p.wide > 2 ? 2.6 : p.wide)).toFixed(5)}); wide*=smoothstep(0.,.05,H);
      float t=position.y; float turn=rnd*6.2832+ch*2.; vec2 away=normalize(bp-cc+vec2(.001)); vec2 face=normalize(vec2(cos(turn),sin(turn))+away*(.6+ch*.9)); vec2 side=vec2(-face.y,face.x);
      float bend=(kind==2.?mix(.7,1.25,rn3):kind==1.?mix(.12,.4,rn3):mix(.22,.8,rn3));
      // Wind rolls across the field in waves, with a small quick shiver on top.
      float wave=vn_(bp*.12-vec2(uTime*.55,uTime*.28)*(.6+uWind))*1.5-.35; float shiver=sin(uTime*(4.+rn2*3.)+rnd*40.)*.05; vec2 wd=vec2(.88,.47); vec2 lean=face*bend+wd*(wave*uWind*.75+shiver*uWind)*(kind==2.?.35:1.);
      // Feet and claws press it down.
      for(int i=0;i<2;i++){ vec4 pu=uPush[i]; vec2 q=bp-pu.xz; float s=(1.-smoothstep(.15,.75,length(q)))*pu.w*step(abs(gh-pu.y),1.2); lean+=normalize(q+vec2(.001))*s*1.7; H*=1.-s*.45; }
      float ll=length(lean); lean*=min(1.,1.25/max(ll,.001)); ll=min(ll,1.25); vec3 q=vec3(lean.x*t*t*.82,t*(1.-.34*ll*ll*t),lean.y*t*t*.82)*H;
      float prof=kind==1.?(t<.7?.8-.5*t:mix(2.1,.3,abs(t-.82)/.18*.6)):kind==3.?sin(min(1.,t*.9+.22)*3.1416)*1.1:1.-t*t*.85; if(position.x==0.) prof=0.;
      // Blades seen edge-on turn a little toward you, so grass never thins out to nothing.
      vec2 vd=normalize(uCam.xz-bp); float edge=abs(dot(side,vd)); side=normalize(mix(side,vec2(-vd.y,vd.x)*sign(dot(side,vec2(-vd.y,vd.x))+.001),smoothstep(.55,1.,edge)*.6)); q.xz+=side*position.x*wide*prof;
      transformed=H<.02?vec3(bp.x,-60.,bp.y):vec3(bp.x,gh-.015,bp.y)+q; vGN=normalize(vec3(face.x,.55+t*.5,face.y)+vec3(side.x,0.,side.y)*position.x*.55);
      vec3 green=mix(vec3(.085,.098,.036),vec3(.15,.15,.058),rn3), straw=mix(vec3(.33,.255,.13),vec3(.44,.36,.2),rn3), brown=mix(vec3(.13,.085,.045),vec3(.23,.15,.08),rn2), leafc=mix(vec3(.06,.082,.032),vec3(.12,.12,.045),rn2); float dry=clamp(field*1.25-.2+(ch-.5)*.6+(rn3-.5)*.35-shade*.35,0.,1.);
      vec3 c=kind==1.?mix(straw,brown,rn2*.5*step(.7,t)):kind==2.?mix(brown,straw,rn3*.45):kind==3.?mix(leafc,brown,dry*.6):mix(green,straw*.8,dry*.85); c=mix(c,straw*.72,smoothstep(.55,1.,t)*.4*step(kind,.5)); vGC=c*mix(.2,1.12,smoothstep(0.,.62,t*(.45+H*1.5)))*mix(.84,1.12,ch); vGT=t;`;
    const mat = (lod: number) => patch(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.78 }), { key: 'blade' + lod + this.kit.q.level, wet: false, uniforms: uni, vertPars: `attribute vec4 b; attribute vec3 tile; uniform sampler2D uMap; uniform vec4 uPush[2]; varying vec3 vGN; varying vec3 vGC; varying float vGT; ${WORLD}`, vert: blade(lod), fragPars: 'varying vec3 vGN; varying vec3 vGC; varying float vGT;', frag: 'diffuseColor.rgb=vGC*(1.-.3*uWet);', normalFrag: '{ vec3 gn_=normalize(vGN),tv_=normalize(cameraPosition-vWP); if(dot(gn_.xz,tv_.xz)<0.) gn_.xz=-gn_.xz; normal=normalize((viewMatrix*vec4(gn_,0.)).xyz); } roughnessFactor=mix(.86,.5,vGT*(.35+uWet*.65));' });
    [0, 1, 2].forEach((k) => { const g = tileGeo(Math.round(p.n[k] * A), p.seg[k], 77), R = p.r[k] + TILE, max = Math.ceil(Math.PI * R * R / A) + 40; this.add(g, mat(k), max); });
    // Textured weeds and seed heads stand among the blades.
    const tex = await this.kit.tex('grass', true); tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping; const quads: THREE.BufferGeometry[] = [], r = new Rng(9); for (let i = 0; i < p.tufts; i++) { const x = r.range(0.2, TILE - 0.2), z = r.range(0.2, TILE - 0.2), c = r.int(0, 3), w = r.next(), cards = this.kit.q.level === 'low' ? 2 : 3; for (let k = 0; k < cards; k++) { const q = new THREE.PlaneGeometry(1, 1, 1, 2).translate(0, 0.5, 0), a = k * Math.PI / cards + w * 3, n = q.attributes.position.count, bb = new Float32Array(n * 4), uv = q.attributes.uv as THREE.BufferAttribute; q.rotateY(a); for (let j = 0; j < n; j++) { bb.set([x, z, w, 0], j * 4); uv.setXY(j, (uv.getX(j) * 0.96 + 0.02 + c % 2) * 0.5, ((1 - uv.getY(j)) * 0.97 + 0.015 + Math.floor(c / 2)) * 0.5); } q.setAttribute('b', new THREE.BufferAttribute(bb, 4)); quads.push(q); } }
    const m = mergeGeos(quads), tg = new THREE.InstancedBufferGeometry(); tg.index = m.index; for (const k of ['position', 'uv', 'normal', 'b']) tg.setAttribute(k, m.attributes[k]);
    this.add(tg, patch(new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.92, color: new THREE.Color(1.15, 1.02, 0.8) }), { key: 'weeds' + this.kit.q.level, desat: 0.5, wet: false, vertPars: `attribute vec4 b; attribute vec3 tile; uniform sampler2D uMap; varying float vShade; varying float vTone; ${WORLD}`, vert: `vec2 lp=b.xy-1.; lp=tile.z<1.?lp:tile.z<2.?vec2(-lp.y,lp.x):tile.z<3.?-lp:vec2(lp.y,-lp.x); vec2 bp=tile.xy+lp+(h2_(tile.xy+b.z)-.5)*1.3; vec2 mu=(bp+150.)/300.; vec4 mp=texture2D(uMap,mu); float gh=texture2D(uHeight,mu).r,d=distance(vec3(bp.x,gh,bp.y),uCam),h=h1_(bp*3.7),h_2=h1_(bp*5.1+4.); float sz=step(mp.g,.02)*(1.-smoothstep(.08,.35,mp.b))*step(abs(bp.x),147.)*step(abs(bp.y),160.)*step(${this.kit.q.level === 'low' ? '.22' : '.38'},vn_(bp*.2)+h*.35-(1.-mp.r)*.2)*mix(.28,.92,h*h)*(1.-smoothstep(${(p.tr * 0.7).toFixed(1)},${p.tr.toFixed(1)},d)); float t=position.y; vec3 q=transformed*vec3(mix(.75,1.35,h_2),mix(.7,1.15,h),mix(.75,1.35,h_2))*sz; float w_=(vn_(bp*.12-vec2(uTime*.55,uTime*.28)*(.6+uWind))*1.5-.35+sin(uTime*3.9+h*30.)*.08)*uWind; q.xz+=vec2(.88,.47)*w_*.42*t*t*sz; float a_=h*6.28,cs=cos(a_),sn=sin(a_); q.xz=mat2(cs,sn,-sn,cs)*q.xz; transformed=sz<.05?vec3(bp.x,-60.,bp.y):vec3(bp.x,gh-.03,bp.y)+q; vShade=t*sz; vTone=h;`, fragPars: 'varying float vShade; varying float vTone;', frag: 'diffuseColor.rgb*=mix(.5,1.15,smoothstep(0.,.35,vShade))*mix(vec3(.72,.74,.66),vec3(1.12,1.,.82),vTone); diffuseColor.a*=1.25;', normalFrag: 'normal=normalize(mix(normal,(viewMatrix*vec4(0.,1.,0.,0.)).xyz,.7));' }), Math.ceil(Math.PI * (p.tr + 2) ** 2 / A) + 40);
  }
  private add(g: THREE.InstancedBufferGeometry, m: THREE.Material, max: number) { const at = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3); at.setUsage(THREE.DynamicDrawUsage); g.setAttribute('tile', at); g.instanceCount = 0; const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.receiveShadow = true; this.group.add(mesh); this.sets.push({ mesh, at, n: 0, max, tris: g.index!.count / 3 }); }
  /** Picks the tiles that can be seen this frame, nearest first so near blades hide far ones cheaply. */
  update(c: Culler, feet: THREE.Vector3 | null, rake: THREE.Vector3 | null) {
    // Nothing moved: the same tiles are still right.
    const P = this.push.value, key = `${c.x.toFixed(2)},${c.y.toFixed(1)},${c.z.toFixed(2)},${c.turn}`; if (feet) P[0].set(feet.x, feet.y, feet.z, 1); else P[0].w = 0; if (rake) P[1].set(rake.x, rake.y, rake.z, 1); else P[1].w = 0;
    if (key === this.seen) return; this.seen = key; for (const s of this.sets) s.n = 0; const { r, tr } = this.plan, R = r[2], cx = Math.floor(c.x / TILE), cz = Math.floor(c.z / TILE), N = Math.ceil(R / TILE), [L0, L1, L2, W] = this.sets; this.tiles = 0;
    for (let ring = 0; ring <= N; ring++) for (let i = -ring; i <= ring; i++) for (let j = -ring; j <= ring; j += Math.abs(i) === ring ? 1 : Math.max(1, ring * 2)) {
      const ix = cx + i, iz = cz + j, x = (ix + 0.5) * TILE, z = (iz + 0.5) * TILE, d = Math.hypot(x - c.x, z - c.z); if (d > R + 1 || Math.abs(x) > 148 || Math.abs(z) > 161) continue; const key = (ix + 200) * 1000 + iz + 200; let y = this.ys.get(key); if (y === undefined) { y = groundY(x, z); this.ys.set(key, y); } if (!c.sees(x, y + 0.3, z, 1.75)) continue; const near = Math.max(0, d - 1.42), h = Math.hypot(d, c.y - y), s = near < r[0] && h < r[0] + 3 ? L0 : near < r[1] ? L1 : L2, rot = ((ix * 7 + iz * 13) % 4 + 4) % 4; this.tiles++; if (s.n < s.max) s.at.setXYZ(s.n++, x, z, rot + 0.5); if (d < tr + 1 && W.n < W.max) W.at.setXYZ(W.n++, x, z, rot + 0.5); }
    for (const s of this.sets) { (s.mesh.geometry as THREE.InstancedBufferGeometry).instanceCount = s.n; s.mesh.visible = s.n > 0; if (s.n) { s.at.clearUpdateRanges(); s.at.addUpdateRange(0, s.n * 3); s.at.needsUpdate = true; } }
  }
}
