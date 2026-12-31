/** Loading, quality levels, shared materials and the geometry builder used by everything that is drawn. */
import { WIND, uBlow, uWind } from './wind';
import { Land } from './land';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { MeshoptSimplifier } from 'meshoptimizer/simplifier';
import * as BGU from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { BUILDINGS, CAMPS, HALF, buildingAt, dug, groundY, openings, roadDist, trees } from '../sim/layout';
import { clamp, smooth } from '../core/rng';
import { RISE, SIZE, SPOTS, STEP } from '../data/bake';

export type Level = 'low' | 'medium' | 'high';
/** What a player can pick. Lowest is low with everything costly taken out. */
export type Choice = Level | 'lowest';
export interface Quality { level: Level; scale: number; msaa: number; spotShadow: number; sunShadow: number; pointShadow: number; points: number; grass: number; grassR: number; lod0: number; lod1: number; far: number; /** Squares along 50 m of ground, on the ranch and outside. */ ground: [number, number]; ao: boolean; aniso: number; rain: number; fps: number; lod: number; /** Amount of grass the player asked for. */ plants?: number; /** How much sooner things turn into simpler versions. */ cut: number; min?: boolean; /** Most pixels ever drawn, before automatic scaling. */ pixels: number }
export const QUALITY: Record<Choice, Quality> = {
  lowest: { level: 'low', min: true, scale: 1, msaa: 0, spotShadow: 256, sunShadow: 0, pointShadow: 0, points: 2, grass: 1200, grassR: 12, lod0: 8, lod1: 20, far: 95, ground: [24, 16], ao: false, aniso: 1, rain: 260, fps: 30, lod: 1, cut: 1.55, pixels: 4.6e5 },
  low: { level: 'low', scale: 1, msaa: 0, spotShadow: 512, sunShadow: 0, pointShadow: 0, points: 2, grass: 2050, grassR: 15, lod0: 9, lod1: 19, far: 130, ground: [32, 24], ao: false, aniso: 2, rain: 500, fps: 30, lod: 1, cut: 1, pixels: 1.0e6 },
  medium: { level: 'medium', scale: 1, msaa: 2, spotShadow: 1024, sunShadow: 1024, pointShadow: 0, points: 3, grass: 7000, grassR: 24, lod0: 15, lod1: 28, far: 190, ground: [44, 32], ao: true, aniso: 4, rain: 1200, fps: 60, lod: 0, cut: 1, pixels: 2.3e6 },
  high: { level: 'high', scale: 1, msaa: 4, spotShadow: 2048, sunShadow: 2048, pointShadow: 512, points: 4, grass: 16000, grassR: 34, lod0: 21, lod1: 40, far: 260, ground: [64, 40], ao: true, aniso: 8, rain: 2400, fps: 60, lod: 0, cut: 1, pixels: 5e6 },
};
const MAP = 1536;
/** Which room of the shading a building is. 6 is the tunnels and 7 is under a player's roof. A place with hardly any walls is lit like the open air. */
export const roomId = (i: number) => BUILDINGS[i].airy ? 0 : i < 5 ? i + 1 : i + 3;
const mapId = (i: number) => (roomId(i) || 15) * 16;
/** One picture of the whole ranch from above: open sky, which building, dirt, and ceiling height. */
export function makeMap(land: Land) {
  const d = new Uint8Array(MAP * MAP * 4), M = (HALF * 2) / MAP;
  const cover = new Float32Array(MAP * MAP); for (const t of trees) { if (Math.abs(t.x) > HALF + 3 || Math.abs(t.z) > HALF + 3 || t.k === 2) continue; const R = 3 * t.s, cx = (t.x + HALF) / M, cz = (t.z + HALF) / M, r = R / M; for (let j = Math.max(0, Math.floor(cz - r)); j < Math.min(MAP, cz + r); j++) for (let i = Math.max(0, Math.floor(cx - r)); i < Math.min(MAP, cx + r); i++) { const q = Math.hypot(i - cx, j - cz) / r; if (q < 1) cover[j * MAP + i] = Math.min(0.8, cover[j * MAP + i] + (1 - q) * 0.62); } }
  const WQ = MAP >> 3, ways = new Uint8Array(WQ * WQ); for (let j = 0; j < WQ; j++) for (let i = 0; i < WQ; i++) ways[j * WQ + i] = roadDist((i + 0.5) * 8 * M - HALF, (j + 0.5) * 8 * M - HALF) < 5.5 ? 1 : 0;
  for (let j = 0; j < MAP; j++) for (let i = 0; i < MAP; i++) {
    const x = (i + 0.5) * M - HALF, z = (j + 0.5) * M - HALF, k = (j * MAP + i) * 4; let sky = 1 - cover[j * MAP + i], id = 0, ceil = 255; const b = buildingAt(x, z, 0);
    if (b) { id = mapId(b.i); ceil = Math.ceil((b.y + b.h + 6) * 8); sky = 0.13; for (const o of openings) if (o.b === b.i && !o.inner) { const dx = x - o.x, dz = z - o.z, q = Math.hypot(dx, dz) + 0.35, face = Math.abs(dx * o.out[0] + dz * o.out[1]) / q; sky += (o.kind === 'barn' ? 1.9 : o.kind === 'door' ? 0.3 : 1.15) * o.w * face / (q * q + 1.2); } sky = Math.min(0.75, sky); if (b.airy) sky = 0.3 + 0.45 * smooth(-b.d / 2, b.d / 2, z - b.z); }
    else { const n = buildingAt(x, z, 1.4); if (n) sky *= 0.62; }
    d[k] = sky * 255; d[k + 1] = id; d[k + 2] = ways[(j >> 3) * WQ + (i >> 3)] ? (1 - smooth(0.9, 2.9, roadDist(x, z) + (Math.sin(x * 1.7) + Math.sin(z * 1.3 + x)) * 0.22)) * 255 : 0; d[k + 3] = ceil;
  }
  for (const c of CAMPS) for (let j = -5; j <= 5; j++) for (let i = -5; i <= 5; i++) { const q = Math.hypot(i, j) / 5, k = ((Math.floor((c.z + 1.6 + HALF) / M) + j) * MAP + Math.floor((c.x + 0.2 + HALF) / M) + i) * 4; d[k + 2] = Math.max(d[k + 2], (1 - smooth(0.55, 1, q)) * 235); }
  const t = new THREE.DataTexture(d, MAP, MAP, THREE.RGBAFormat); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
  const H = 768, h = new Uint16Array(H * H), top = (x: number, z: number) => land.y(x, z); for (let j = 0; j < H; j++) for (let i = 0; i < H; i++) h[j * H + i] = THREE.DataUtils.toHalfFloat(top((i + 0.5) / H * HALF * 2 - HALF, (j + 0.5) / H * HALF * 2 - HALF));
  const ht = new THREE.DataTexture(h, H, H, THREE.RedFormat, THREE.HalfFloatType); ht.magFilter = ht.minFilter = THREE.LinearFilter; ht.needsUpdate = true;
  return { map: t, height: ht, data: d.slice() };
}
/** Player roofs keep the sky and the lamps of others out. */
export function roofsOnMap(m: ReturnType<typeof makeMap>, roofs: { x: number; z: number; y: number }[], bare: { x: number; z: number; r: number }[] = []) {
  const d = m.map.image.data as unknown as Uint8Array; d.set(m.data); const M = (HALF * 2) / MAP;
  for (const r of roofs) for (let j = Math.floor((r.z + HALF) / M); j < (r.z + 2 + HALF) / M; j++) for (let i = Math.floor((r.x + HALF) / M); i < (r.x + 2 + HALF) / M; i++) { const k = (j * MAP + i) * 4; d[k] = Math.min(d[k], 60); d[k + 1] = 7 * 16; d[k + 3] = clamp(Math.round((r.y + 6) * 8), 0, 254); }
  for (const b of bare) for (let j = Math.max(0, Math.floor((b.z - b.r + HALF) / M)); j < Math.min(MAP, (b.z + b.r + HALF) / M); j++) for (let i = Math.max(0, Math.floor((b.x - b.r + HALF) / M)); i < Math.min(MAP, (b.x + b.r + HALF) / M); i++) d[(j * MAP + i) * 4 + 2] = Math.max(d[(j * MAP + i) * 4 + 2], 210);
  m.map.needsUpdate = true;
}
export const U = { uDbg: { value: new THREE.Vector4(0, 0, 0, 0) }, uMap: { value: null as THREE.Texture | null }, uHeight: { value: null as THREE.Texture | null }, uTime: { value: 0 }, uWind, uBlow, uRain: { value: 0 }, uWet: { value: 0.3 }, uCam: { value: new THREE.Vector3() }, uRooms: { value: new Array(8).fill(0) as number[] }, uFogC: { value: new THREE.Color(0.02, 0.025, 0.035) }, uFogD: { value: 0.012 }, /** x: in thick fog, how far anything can be seen at all. y: how thick, 0 to 1. */ uFar: { value: new THREE.Vector2(1e5, 0) }, /** Toward the sun or moon, and how much it lights up the haze in front of it. */ uSunD: { value: new THREE.Vector3(0, 1, 0) }, uSunC: { value: new THREE.Color(0, 0, 0) }, /** How dark the shadows of clouds are. */ uCloud: { value: 0 }, /** Sunlight thrown back up by the ground. */ uGround: { value: new THREE.Color(0, 0, 0) }, uIndoor: { value: 0 }, uBounce: { value: 0.0 }, /** Light worked out ahead of time for the insides of buildings: sky, morning sun, evening sun, lamps. */ uBake: { value: null as THREE.Data3DTexture | null }, uBakeK: { value: new THREE.Vector4(0, 0, 0, 0) }, uBakeE: { value: new THREE.Color(0, 0, 0) }, uBakeW: { value: new THREE.Color(0, 0, 0) }, uLamps: { value: new Array(BUILDINGS.length).fill(0) as number[] }, uMist: { value: 0 }, /** How much detail is being cut to keep up, 1 for none. */ uCut: { value: 1 }, /** Where trees become pictures, and where they end. */ uTree: { value: new THREE.Vector2(30, 110) } };
/** On the lowest setting every surface uses a much simpler sum for shine. */
export const cheap = { on: false };
/** Medium and high look twice at the light inside buildings. */
export const fine = { on: true };
/** Haze takes its color from where you look: warm toward the sun, cooler away from it. */
export const AIR = `uniform vec3 uSunD; uniform vec3 uSunC; vec3 air_(vec3 fogc,vec3 v){ float m=max(0.,dot(v,uSunD)); float a=m*m; a*=a; return fogc*mix(vec3(.86,.96,1.12),vec3(1.),m)+uSunC*(a*.32+a*a*a*.5); }`;
/** Shadows of clouds drifting over the land. */
const CLOUD = `uniform float uCloud; float ch_(vec2 p){ p=fract(p*vec2(.1031,.1030)); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x); } float cn_(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(ch_(i),ch_(i+vec2(1,0)),f.x),mix(ch_(i+vec2(0,1)),ch_(i+vec2(1,1)),f.x),f.y); } float cloud_(vec3 p){ if(uCloud<.01) return 1.; vec2 q=(p.xz-uSunD.xz/max(.25,uSunD.y)*p.y)/62.+uTime*vec2(.021,.012); return 1.-uCloud*smoothstep(.42,.66,cn_(q)*.7+cn_(q*2.7+9.)*.3); }
/** Past the reach of the real shadows: looks along the sun over the picture of the land from above, where every tree and roof is drawn. */
float farsh_(vec3 p){ float d=distance(p,cameraPosition), k=smoothstep(24.,33.,d)*step(.06,uSunD.y); if(k<=0.) return 1.; vec2 s=uSunD.xz/max(.12,uSunD.y); float up=max(0.,p.y-texture2D(uHeight,(p.xz+240.)/480.).r), o=1.; for(int i=0;i<4;i++){ float h=1.2+float(i)*2.3; vec2 u=(p.xz+s*h+240.)/480.; vec4 f=texture2D(uMap,clamp(u,0.,1.)); float H=up+h, in_=step(0.,min(u.x,u.y))*step(max(u.x,u.y),1.), roof=step(.02,f.g); o=min(o,1.-in_*mix(smoothstep(.06+H*.05,.3+H*.055,1.-f.r),step(p.y+h,f.a*255./8.-6.),roof)); } return mix(1.,o,k); }`;
export const roomOf = (x: number, z: number, lvl: number) => { if (lvl) return 6; const b = buildingAt(x, z); return b ? roomId(b.i) : 0; };
const f1 = (n: number) => n.toFixed(4), v3 = (a: number, b: number, c: number) => `vec3(${f1(a)},${f1(b)},${f1(c)})`;
/** Every building with light of its own. */ const INDOORS = BUILDINGS.map((b) => b.i).filter((i) => roomId(i));
/** Reads the light inside a building that was worked out ahead of time. A second look a little further out shows which way the light comes from. */
const BAKED = `uniform mediump sampler3D uBake; uniform vec4 uBakeK; uniform vec3 uBakeE; uniform vec3 uBakeW; uniform float uLamps[${BUILDINGS.length}]; vec4 gBake; float gLamp;
vec4 bk_(vec3 p,vec3 o,vec3 s,float f){ vec3 t=clamp((p-o)*${v3(1 / STEP, 1 / RISE, 1 / STEP)},vec3(.5),s-.5); vec4 v=textureLod(uBake,vec3(t.x,t.z,t.y+f)*${v3(1 / SIZE[0], 1 / SIZE[1], 1 / SIZE[2])},0.); return vec4(v.rgb*sqrt(v.rgb)*uBakeK.rgb*DAYIN,v.a*v.a*uBakeK.a*2.); }
void bake_(vec3 p,vec3 n){ vec3 o,s; float f; ${INDOORS.map((i, k) => [SPOTS[i], i, k] as const).map(([s, i, k]) => `${k ? 'else ' : ''}${k < INDOORS.length - 1 ? `if(gRoom<${roomId(i)}.5)` : ''}{ o=${v3(s.x, s.y, s.z)}; s=${v3(s.w, s.h, s.d)}; f=${f1(s.o)}; gLamp=uLamps[${i}]; }`).join(' ')} vec4 a=bk_(p+n*.3,o,s,f);
#ifdef FINE
vec4 b=bk_(p+n*.75,o,s,f); a*=clamp((b+1e-4)/(a+1e-4),.45,1.7);
#endif
gBake=a; }`;
/** tools/parts.mjs turns pieces of the shading off to see what each one costs. The real game has none of these switches. */
const PARTS = typeof location !== 'undefined' && /[?&]parts/.test(location.search);
const PARS = `
#define HOUSE (gRoom>.5&&gRoom<5.5||gRoom>7.5)
${PARTS ? 'uniform vec4 uDbg;' : ''} float gTop;
uniform sampler2D uMap; uniform sampler2D uHeight; uniform vec2 uTree; uniform float uMist; uniform float uRooms[8]; uniform vec3 uFogC; uniform float uFogD; uniform vec2 uFar; uniform float uWet; uniform float uTime; uniform float uIndoor; uniform float uBounce; uniform vec3 uGround; varying vec3 vWP; float gSky; float gRoom; ${AIR}
${CLOUD}
#ifdef BAKE
${BAKED}
#endif
void readRoom(vec3 p, vec3 n){ gTop=1.; if(p.y<-5.4){gRoom=6.;gSky=0.;return;} vec3 q=p+n*.33; vec2 uv=(q.xz+240.)/480.; if(uv.x<0.||uv.y<0.||uv.x>1.||uv.y>1.||distance(p,cameraPosition)>uTree.y+16.){gRoom=0.;gSky=1.;return;} vec4 f=texelFetch(uMap,ivec2(uv*${MAP}.),0); float c=f.a*255./8.-6.; if(q.y<c){gRoom=floor(f.g*15.9375+.5); gTop=step(p.y,c-.42); gSky=texture2D(uMap,uv).r; if(gRoom>14.5) gRoom=0.;
#ifdef BAKE
if(HOUSE){ bake_(p,n); gSky=min(1.,gBake.r); }
#endif
}else{gRoom=0.;gSky=1.;} }
float roomMask(float r){ return abs(r-gRoom)<.5?1.:(gRoom==6.||r==6.?0.:.035); }
`;
/** What the sky mirrors in a surface. On rough ones it is a blur that looks the same as the light already gathered there, so only smooth ones are looked up. */
const MAPS = THREE.ShaderChunk.lights_fragment_maps.replace(/vec3 iblRadiance = (getIBLRadiance\([^;]*);/, (_, f) => `vec3 iblRadiance = irradiance*RECIPROCAL_PI;\n#ifndef PLAIN\nif(material.roughness<.8) iblRadiance=mix(${f},iblRadiance,smoothstep(.7,.8,material.roughness));\n#endif`);
if (import.meta.env?.DEV && !MAPS.includes('PLAIN')) console.error('The reflection shortcut no longer fits this version of three');
type Extra = { key?: string; vert?: string; vertPars?: string; frag?: string; fragPars?: string; uniforms?: Record<string, THREE.IUniform>; desat?: number; wet?: boolean; wind?: boolean; normalFrag?: string; after?: string; /** Thin leaves let light through: how much. */ leaf?: number; /** Skin: light spreads under it and comes out red. */ skin?: number };
/** Adds what every surface on the ranch shares: indoor darkness, lamps kept to their own room, wet ground and fog. */
export function patch<T extends THREE.Material>(m: T, x: Extra = {}): T {
  if (cheap.on) { const q = m as unknown as THREE.MeshStandardMaterial; if (q.normalMap) q.normalMap = null; }
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U, x.uniforms ?? {});
    if (cheap.on) s.fragmentShader = s.fragmentShader.replace('#include <lights_physical_pars_fragment>', THREE.ShaderChunk.lights_physical_pars_fragment.replace('vec3 specularBRDF = BRDF_GGX( directLight.direction, geometryViewDir, geometryNormal, material );', 'vec3 specularBRDF = material.specularColor * pow( saturate( dot( geometryNormal, normalize( directLight.direction + geometryViewDir ) ) ), mix( 90., 6., material.roughness ) ) * mix( 4., .3, material.roughness );')).replace('#include <lights_fragment_maps>', MAPS + '\n//maps');
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vWP; uniform float uTime; uniform vec3 uCam; uniform float uCut; uniform vec2 uTree; uniform vec2 uFar; uniform sampler2D uHeight;\n${WIND}\n${x.vertPars ?? ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${x.vert ?? ''}`)
      .replace('#include <project_vertex>', `#include <project_vertex>\n{ vec4 w_=vec4(transformed,1.);\n#ifdef USE_INSTANCING\nw_=instanceMatrix*w_;\n#endif\nvWP=(modelMatrix*w_).xyz; }`);
    const begin = THREE.ShaderChunk.lights_fragment_begin.replace('getPointLightInfo( pointLight, geometryPosition, directLight );', 'getPointLightInfo( pointLight, geometryPosition, directLight ); directLight.color *= roomMask(uRooms[ i ]);')
      .replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight );\n directLight.color *= gRoom==6. ? 0. : (gRoom>.5 ? DIRIN*gTop : mix(gSky,1.,DIRIN*.55));\n directLight.color *= ' + (PARTS ? 'uDbg.z>0. ? 1. : ' : '') + 'CLOUDY;').replace(/(getShadow\( directionalShadowMap[\s\S]*?RE_Direct\([^;]*;)/, x.leaf ? `$1\n{ float th_=max(0.,dot(-geometryViewDir,directLight.direction)); th_*=th_; reflectedLight.directDiffuse+=directLight.color*material.diffuseColor*vec3(1.15,1.12,.62)*(${x.leaf.toFixed(2)}*RECIPROCAL_PI)*(th_*th_*1.6+.35*max(0.,dot(-geometryNormal,directLight.direction))); }` : '$1');
    const lit = x.skin ? begin.replace(/RE_Direct\( directLight,[^;]*;/g, `$&\n{ float nl_=dot(geometryNormal,directLight.direction), w_=max(0.,(nl_+.45)/1.45)-max(0.,nl_), t_=max(0.,dot(-geometryViewDir,directLight.direction)); reflectedLight.directDiffuse+=directLight.color*material.diffuseColor*RECIPROCAL_PI*${x.skin.toFixed(2)}*(w_*vec3(1.,.42,.3)+t_*t_*t_*vec3(.9,.22,.12)*.6); }`) : begin;
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${x.leaf || cheap.on ? '#define PLAIN' : ''}\n${x.leaf || x.wind || /^(sc_|still)/.test(x.key ?? '') ? '' : '#define BAKE'}\n#define DAYIN 26.\n${fine.on ? '#define FINE' : ''}\n#define CLOUDY ${cheap.on ? '1.' : 'cloud_(vWP)*(DIRIN>.5?farsh_(vWP):1.)'}\n#if NUM_DIR_LIGHT_SHADOWS > 0\n#define DIRIN 1.\n#else\n#define DIRIN .0\n#endif\n${PARS}\n${x.wind ? WIND : ''}\n${x.fragPars ?? ''}`)
      .replace('#include <map_fragment>', `${PARTS ? 'if(uDbg.y>0.){ gl_FragColor=vec4(.05); return; }' : ''}\n#include <map_fragment>\n${x.desat ? `diffuseColor.rgb=mix(diffuseColor.rgb,vec3(dot(diffuseColor.rgb,vec3(.3,.59,.11))),${x.desat.toFixed(2)});` : ''}\n${x.frag ?? ''}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${x.normalFrag ?? ''}\nvec3 wN_=inverseTransformDirection(normal,viewMatrix); vec3 gN_=normalize(cross(dFdx(vWP),dFdy(vWP))); if(dot(gN_,cameraPosition-vWP)<0.) gN_=-gN_; readRoom(vWP,gN_);\n${x.wet === false ? '' : 'float wet_=gRoom<.5?uWet*gSky*smoothstep(-.4,.7,wN_.y):0.; roughnessFactor=mix(roughnessFactor,roughnessFactor*.42+.06,wet_); diffuseColor.rgb*=1.-.38*wet_;'}`)
      // three works every lamp out in full for every pixel, also those that are switched off, out of reach or in another room. Lowest goes without this: the choice itself brings down the graphics of Google's simulated phone, and old chips are poor at it.
      .replace('#include <lights_fragment_begin>', (PARTS ? 'if(uDbg.w>0.){ gl_FragColor=vec4(diffuseColor.rgb*.1,1.); return; }\n' : '') + lit.replace(cheap.on ? /^$/ : /RE_Direct\( directLight,[^;]*;/g, `if(${PARTS ? 'uDbg.x>0.||' : ''}directLight.visible&&directLight.color.r+directLight.color.g+directLight.color.b>1e-6) $&`))
      .replace(cheap.on ? '//maps' : '#include <lights_fragment_maps>', `${cheap.on ? '' : MAPS}\n#if defined( RE_IndirectDiffuse )\n#ifdef BAKE\nif(HOUSE) irradiance=irradiance*gSky+uBakeE*gBake.g+uBakeW*gBake.b+vec3(1.,.68,.36)*(gLamp*gBake.a); else\n#endif\nirradiance=irradiance*gSky*(gRoom>.5?1.35:1.)+uGround*gSky*(gRoom>.5?.8:.5-.5*inverseTransformDirection(normal,viewMatrix).y)*(gRoom==6.?0.:1.)+mix(vec3(1.,.72,.45),vec3(.95,1.,1.05),smoothstep(.0,.02,uFogC.g*.2))*(gRoom<.5||gRoom==6.?0.:uBounce);\n#endif\n#if defined( RE_IndirectSpecular ) && defined( USE_ENVMAP )\nradiance*=gSky*gSky;\n#endif`)
      .replace('#include <fog_fragment>', `{ float d_=length(vWP-cameraPosition); float h_=exp(-max(0.,vWP.y-1.)*.06); float f_=1.-exp(-pow(d_*uFogD,1.35)*(gRoom<.5?1.:.25)*mix(1.,h_,.6*(1.-uFar.y))); if(gRoom<.5) f_=max(f_,smoothstep(uFar.x*.62,uFar.x*.96,d_)); if(uMist>0.&&gRoom<.5){ float up_=vWP.y-texture2D(uHeight,(vWP.xz+240.)/480.).r; vec2 q_=vWP.xz*.055+vec2(uTime*.021,uTime*.013); float n_=.5+.5*sin(q_.x+sin(q_.y*1.7)*1.4)*sin(q_.y*1.3+cos(q_.x*.8)*1.6); f_=max(f_,uMist*(.25+.75*n_)*exp(-max(0.,up_-.15)*1.15)*(1.-exp(-d_*d_*.0035))); } if(gRoom!=6.) gl_FragColor.rgb=mix(gl_FragColor.rgb,air_(uFogC,(vWP-cameraPosition)/max(d_,.01))*(uIndoor>.5&&gRoom>.5?.05:1.),f_); }\n${x.after ?? ''}`);
  };
  m.customProgramCacheKey = () => `ranch|${cheap.on ? 1 : 0}|${x.key ?? ''}|${x.desat ?? 0}|${x.wet === false}|${x.leaf ?? 0}|${x.skin ?? 0}`; return m;
}
/** Leaves and grass hide each other many times over. Before anything is lit, a very cheap pass finds the front-most one of every pixel, and then only that one gets its color and light.
 *  It uses the surface's own shader, cut short right after the holes are punched, so shape, wind and fading are always the same in both. */
export class FrontPass {
  private list: { m: THREE.Mesh; t: THREE.Mesh }[] = []; private mats = new Map<THREE.Material, THREE.Material>(); on = true;
  add(root: THREE.Object3D) {
    const found: THREE.Mesh[] = []; root.traverse((o) => { if ((o as THREE.Mesh).isMesh) found.push(o as THREE.Mesh); });
    for (const m of found) { const from = m.material as THREE.Material; if (Array.isArray(from) || from.transparent) continue; let q = this.mats.get(from); if (!q) { q = from.clone(); q.onBeforeCompile = (s, r) => { from.onBeforeCompile(s, r); s.fragmentShader = s.fragmentShader.replace('#include <alphatest_fragment>', '#include <alphatest_fragment>\ngl_FragColor=vec4(0.);\nif(gl_FragCoord.x>-1.) return;'); }; q.customProgramCacheKey = () => 'front|' + from.customProgramCacheKey(); q.colorWrite = false; q.polygonOffset = true; q.polygonOffsetFactor = 0; q.polygonOffsetUnits = 4; this.mats.set(from, q); }
      const i = m as THREE.InstancedMesh, t = i.isInstancedMesh ? new THREE.InstancedMesh(m.geometry, q, 1) : new THREE.Mesh(m.geometry, q); if (i.isInstancedMesh) (t as THREE.InstancedMesh).instanceMatrix = i.instanceMatrix; t.frustumCulled = false; t.castShadow = false; t.renderOrder = -6; m.parent!.add(t); this.list.push({ m, t }); }
  }
  sync() { for (const { m, t } of this.list) { t.visible = m.visible && this.on; t.layers.mask = m.layers.mask; if ((m as THREE.InstancedMesh).isInstancedMesh) (t as THREE.InstancedMesh).count = (m as THREE.InstancedMesh).count; } }
}
/** Surfaces: meters per tile, tint, how gray, bump. */
const SETS: Record<string, { tex: string; m: number; tint?: [number, number, number]; desat?: number; bump?: number; rough?: number; metal?: number; side?: boolean; dry?: boolean }> = {
  clap: { tex: 'weathered_brown_planks', m: 1.8, tint: [1.75, 1.8, 1.75], desat: 0.86, bump: 1.2 }, barnwood: { tex: 'wood_planks_dirt', m: 2, tint: [0.95, 0.62, 0.52], desat: 0.3, bump: 1.2 }, gray: { tex: 'brown_planks_03', m: 1.25, bump: 1.2 }, stone: { tex: 'rustic_stone_wall_02', m: 1.5, tint: [0.72, 0.72, 0.74], desat: 0.5, bump: 1.3 }, iron: { tex: 'corrugated_iron', m: 1.12, tint: [0.42, 0.41, 0.39], bump: 1.2, metal: 0.4 },
  plaster: { tex: 'painted_plaster_wall', m: 2, tint: [0.66, 0.63, 0.53] }, dirtyplaster: { tex: 'grey_plaster', m: 1.6, tint: [0.8, 0.77, 0.68] }, floor: { tex: 'weathered_planks', m: 2, tint: [1.15, 1.1, 1.05], bump: 1.1 }, concrete: { tex: 'concrete_floor_02', m: 2, desat: 0.4, tint: [0.75, 0.75, 0.75] }, dirt: { tex: 'brown_mud_03', m: 1.7 }, wood: { tex: 'rough_wood', m: 0.9, tint: [0.82, 0.76, 0.7], bump: 1.1 }, trim: { tex: 'rough_wood', m: 1.1, tint: [1.5, 1.5, 1.42], desat: 0.6 }, darkwood: { tex: 'rough_wood', m: 0.9, tint: [0.42, 0.34, 0.28] },
  ash: { tex: 'brown_mud_03', m: 0.7, tint: [5.2, 5.1, 5], desat: 1, bump: 1.2, dry: true }, hay: { tex: 'forest_leaves_02', m: 1.1, tint: [1.15, 0.95, 0.6], desat: 0.75 }, shingle: { tex: 'grey_roof_01', m: 5.6, tint: [0.75, 0.72, 0.7], bump: 1.3 }, rusty: { tex: 'rusty_metal_sheet', m: 2, metal: 0.35, tint: [0.62, 0.55, 0.5] }, rust: { tex: 'rusty_metal_02', m: 1, tint: [0.42, 0.36, 0.33], metal: 0.45 }, plate: { tex: 'metal_plate_02', m: 2, metal: 0.55, tint: [0.95, 0.95, 1] }, rock: { tex: 'rock_face_03', m: 2.7, desat: 0.55, tint: [0.52, 0.52, 0.55], bump: 1.4 }, leather: { tex: 'brown_leather', m: 0.4 }, cloth: { tex: 'denmin_fabric_02', m: 0.35, desat: 1 }, bark: { tex: 'pine_bark', m: 1.6, tint: [0.6, 0.58, 0.56], desat: 0.5 },
};
/** Everything the shared surface can show, in order. */
export const SOLO = /^(leather|cloth|ash)$/; const LAYERS = [...new Set(Object.entries(SETS).filter(([n]) => !SOLO.test(n)).map(([, s]) => s.tex))];
/** Where one board ends and the next begins, in 1024ths of the picture. `up`: the boards run up the picture. */
const BOARDS: Record<string, { up: boolean; at: number[] }> = { weathered_brown_planks: { up: false, at: [40, 118, 197, 276, 355, 434, 512, 590, 669, 748, 826, 906, 986] }, wood_planks_dirt: { up: true, at: [53, 104, 208, 297, 416, 561, 649, 780, 939] }, brown_planks_03: { up: true, at: [1, 125, 247, 358, 469, 573, 678, 793, 904] }, weathered_planks: { up: true, at: [62, 172, 286, 403, 516, 631, 746, 861, 973] } };
/** Surfaces without any order to them. These can be cut and shifted anywhere. */
const LOOSE = /mud|concrete|plaster|rock_face|rusty_metal|leaves/;
/** How a picture may be broken up so it never repeats. 1: loose. 2: boards that run up. 3: boards that run across. */
const kindOf = (tex: string) => BOARDS[tex] ? BOARDS[tex].up ? 2 : 3 : LOOSE.test(tex) ? 1 : 0;
/** Which board every spot belongs to, one row for each picture. */
function boardMap() { const d = new Uint8Array(512 * LAYERS.length); LAYERS.forEach((n, l) => { const at = BOARDS[n]?.at; if (at) for (let i = 0; i < 512; i++) { const x = i * 2 + 1, k = at.filter((e) => e <= x).length; d[l * 512 + i] = k; } }); const t = new THREE.DataTexture(d, 512, LAYERS.length, THREE.RedFormat); t.magFilter = t.minFilter = THREE.NearestFilter; t.wrapS = THREE.RepeatWrapping; t.unpackAlignment = 1; t.needsUpdate = true; return t; }
/** Marks a shape as made of one or more of the shared surfaces. runs: which surface, and how many corners. */
export function dress(g: THREE.BufferGeometry, runs: [string, number][]) { const n = runs.reduce((a, r) => a + r[1], 0), s = new Uint8Array(n * 4), d = new Uint8Array(n * 4); let k = 0; for (const [m, c] of runs) { const q = SETS[m], t = q.tint ?? [1, 1, 1], a = [LAYERS.indexOf(q.tex), Math.round((q.bump ?? 1) * 100), Math.round((q.metal ?? 0) * 255), kindOf(q.tex)], b = [...t.map((v) => Math.min(255, Math.round(v / 6 * 255))), Math.round((q.desat ?? 0) * 255)]; for (let i = 0; i < c; i++, k += 4) { s.set(a, k); d.set(b, k); } } g.setAttribute('srf', new THREE.BufferAttribute(s, 4, true)); g.setAttribute('dye', new THREE.BufferAttribute(d, 4, true)); g.setAttribute('uv2_', g.attributes.uv); g.deleteAttribute('uv'); return g; }
/** Models that arrive at the wrong size or turned sideways. */
const FIX: Record<string, { s: [number, number, number]; y?: number; r?: number }> = { steel_frame_shelves_01: { s: [0.1, 0.1, 0.1] }, bench_vice_01: { s: [0.11, 0.135, 0.2], y: 0.135 }, wooden_crate_02: { s: [1, 1, 1], r: Math.PI / 2 } };
export type Mat = keyof typeof SETS & string;
/** Glass that bends light makes three draw the whole scene a second time whenever it is in sight, so it becomes ordinary clear glass. Phones also do without lacquer and special shine. */
function simple(q: THREE.Material, low: boolean) {
  const p = q as THREE.MeshPhysicalMaterial; if (!p.isMeshPhysicalMaterial) return q; const glass = p.transmission > 0; if (glass) { p.transmission = 0; p.transparent = true; p.opacity = 0.3; p.depthWrite = false; } if (!low && !glass) return q;
  const s = new THREE.MeshStandardMaterial(); THREE.MeshStandardMaterial.prototype.copy.call(s, p); s.defines = { STANDARD: '' }; return s;
}
export class Kit {
  ktx: KTX2Loader; gltf: GLTFLoader; mgr = new THREE.LoadingManager(); private texs = new Map<string, Promise<THREE.Texture>>(); mats = new Map<string, THREE.MeshStandardMaterial>(); models = new Map<string, THREE.Group>(); map!: ReturnType<typeof makeMap>; land: Land;
  constructor(public r: THREE.WebGLRenderer, public q: Quality) {
    this.land = new Land(q.ground); this.map = makeMap(this.land); U.uMap.value = this.map.map; U.uHeight.value = this.map.height; this.ktx = new KTX2Loader(this.mgr).setTranscoderPath('basis/').detectSupport(r); this.ktx.setWorkerLimit(q.level === 'low' ? 2 : 4); this.gltf = new GLTFLoader(this.mgr).setKTX2Loader(this.ktx).setMeshoptDecoder(MeshoptDecoder);
  }
  tex(name: string, srgb = false): Promise<THREE.Texture> {
    // The lowest setting leaves out bumps and roughness, which is also a much smaller download.
    if (this.q.min && /_(normal|arm)$/.test(name)) { const flat = new THREE.DataTexture(new Uint8Array(name.endsWith('arm') ? [255, 220, 0, 255] : [128, 128, 255, 255]), 1, 1); flat.needsUpdate = true; return Promise.resolve(flat); }
    let p = this.texs.get(name); if (!p) { p = this.ktx.loadAsync(`tex/${name}.ktx2`).then((t) => { this.smaller(t); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = this.q.aniso; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.needsUpdate = true; return t; }); this.texs.set(name, p); } return p; }
  /** Phones leave out the largest size of every big picture. Their screens are too small to show it, and memory is what they run out of. */
  private cutDown = new WeakSet<THREE.Texture>(); private smaller(t: THREE.Texture | null) { const c = t as THREE.CompressedTexture | null; if (!c || this.q.level !== 'low' || this.cutDown.has(c)) return; this.cutDown.add(c); const m = c.mipmaps; if (!m || m.length < 4 || m[0].width < 1024) return; const rest = c.mipmaps = m.slice(1); (c as unknown as { image: unknown }).image = { width: rest[0].width, height: rest[0].height }; c.needsUpdate = true; }
  mat(name: string): THREE.MeshStandardMaterial {
    let m = this.mats.get(name); if (m) return m; const s = SETS[name]; m = patch(new THREE.MeshStandardMaterial({ color: new THREE.Color(...(s.tint ?? [1, 1, 1])), roughness: s.rough ?? 1, metalness: s.metal ?? 0, vertexColors: true, normalScale: new THREE.Vector2(s.bump ?? 1, -(s.bump ?? 1)) }), { desat: s.desat, ...(s.dry ? { wet: false, normalFrag: 'roughnessFactor=1.;' } : {}), key: s.dry ? 'dry' : '' }); m.name = name; this.mats.set(name, m); return m;
  }
  /** One surface that holds every wall, board and metal sheet as layers of the same pictures, so a whole house is drawn in one go. */
  multi: THREE.MeshStandardMaterial | null = null; private sheets = { sC: { value: null as THREE.Texture | null }, sN: { value: null as THREE.Texture | null }, sA: { value: null as THREE.Texture | null }, sB: { value: boardMap() } };
  all() { return this.multi ??= Object.assign(patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }), { key: 'all', uniforms: this.sheets, vertPars: 'attribute vec2 uv2_; attribute vec4 srf; attribute vec4 dye; varying vec2 vS_; flat varying vec4 vSrf; flat varying vec4 vDye;', vert: 'vS_=uv2_; vSrf=srf*255.; vDye=dye;',
    fragPars: `uniform mediump sampler2DArray sC; uniform sampler2D sB; vec2 ua_,ub_,gx_,gy_; float ab_; ${this.q.min ? '' : 'uniform mediump sampler2DArray sN; uniform mediump sampler2DArray sA;'} varying vec2 vS_; flat varying vec4 vSrf; flat varying vec4 vDye;
      float last_(float l){ ${LAYERS.map((n, i) => BOARDS[n] ? `if(l<${i}.5) return ${BOARDS[n].at.length}.;` : '').join(' ')} return 0.; }
      vec4 pic_(mediump sampler2DArray s){ vec4 a=textureGrad(s,vec3(ua_,vSrf.x),gx_,gy_); return ab_<.004?a:mix(a,textureGrad(s,vec3(ub_,vSrf.x),gx_,gy_),ab_); }
      float ny_(vec2 p){ return cn_(p)*.62+cn_(p*2.7+7.)*.26+cn_(p*7.1+3.)*.12; }
      /** Picks which part of the picture this spot shows, so no two stretches of wall look alike. Returns how light this board is. */
      float cut_(){ ua_=ub_=vS_; ab_=0.; gx_=dFdx(vS_); gy_=dFdy(vS_); float kind=floor(vSrf.w+.5); if(kind<.5) return 1.;
        if(kind<1.5){ float l=cn_(vS_*.85+vSrf.x*9.)*9., i=floor(l), f=l-i; ua_+=vec2(ch_(vec2(i,3.)),ch_(vec2(i,17.))); ub_+=vec2(ch_(vec2(i+1.,3.)),ch_(vec2(i+1.,17.))); ab_=smoothstep(.62,.98,f+(cn_(vS_*11.)-.5)*.3); return 1.; }
        bool up=kind<2.5; float a=up?vS_.x:vS_.y, l=up?vS_.y:vS_.x, n=texture(sB,vec2(a,(vSrf.x+.5)/${LAYERS.length}.)).r*255., id=floor(a)*17.+n; if(n<.5) id=floor(a)*17.-17.+last_(vSrf.x);
        l+=ch_(vec2(id,5.))*7.; float seg=floor(l/2.6), e=l-seg*2.6, r=ch_(vec2(id*1.7+3.,seg)); if(up) ua_.y+=ch_(vec2(id,seg+31.)); else ua_.x+=ch_(vec2(id,seg+31.)); ub_=ua_;
        float w=max(length(vec2(up?gx_.y:gx_.x,up?gy_.y:gy_.x)),.0016); return mix(.84,1.3,r*r*.5+r*.5)*mix(.22,1.,clamp(min(e,2.6-e)/w-.4,0.,1.)); }`,
    frag: `{ float tone_=cut_(); diffuseColor.rgb*=pic_(sC).rgb*vDye.rgb*6.*tone_; } diffuseColor.rgb=mix(diffuseColor.rgb,vec3(dot(diffuseColor.rgb,vec3(.3,.59,.11))),vDye.a);
      // Years of use: broad light and dark patches, water that dried with a brown rim, and soot or old burns here and there.
      { vec3 fn_=abs(normalize(cross(dFdx(vWP),dFdy(vWP)))); vec2 p_=fn_.y>.6?vWP.xz:vec2(vWP.x+vWP.z,vWP.y); float hi_=fn_.y>.6?0.:1., q_=ny_(p_*vec2(.42,.42-.1*hi_)+vWP.y*step(fn_.y,2.)*(1.-hi_)*1.3+4.); diffuseColor.rgb*=mix(.82,1.28,smoothstep(.25,.7,q_));
        float metal_=step(40.,vSrf.z), damp_=ny_(p_*.55+31.+(1.-hi_)*vWP.y*.7), in_=smoothstep(.6,.625,damp_)*(1.-metal_); diffuseColor.rgb*=mix(vec3(1.),vec3(.8,.7,.54),in_*.8)*(1.-.4*(1.-metal_)*smoothstep(.024,.0,abs(damp_-.617)));
        float burn_=ny_(p_*.38+77.+(1.-hi_)*vWP.y*.9)+(cn_(p_*5.)-.5)*.07, ch0_=smoothstep(.68,.76,burn_); diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.2,.17,.15),ch0_*.9*(1.-metal_)); }`,
    normalFrag: `metalnessFactor=vSrf.z/255.;${this.q.min ? '' : ` roughnessFactor=pic_(sA).g; { vec3 e_=-vViewPosition,q0=dFdx(e_),q1=dFdy(e_); vec2 s0=dFdx(vS_),s1=dFdy(vS_); vec3 a_=cross(q1,normal),b_=cross(normal,q0),T_=a_*s0.x+b_*s1.x,B_=a_*s0.y+b_*s1.y; float d_=max(dot(T_,T_),dot(B_,B_)),c_=d_==0.?0.:inversesqrt(d_); vec3 m_=pic_(sN).xyz*2.-1.; m_.xy*=vec2(1.,-1.)*vSrf.y/100.; normal=normalize(T_*(m_.x*c_)+B_*(m_.y*c_)+normal*m_.z); }`}` }), { name: 'all' }); }
  /** Stacks the pictures. Phones start one size down: at arm's length nobody can tell, and it takes a quarter of the memory. */
  async stack() { const skip = this.q.level === 'low' ? 1 : 0, load = async (kind: string, srgb: boolean, s0: number) => { const l = await Promise.all(LAYERS.map((n) => this.ktx.loadAsync(`tex/${n}_${kind}.ktx2`))) as THREE.CompressedTexture[], a = l[0], N = l.map((t) => t.mipmaps!.length), want = Math.min(...N, Math.max(...N) - s0), mips = a.mipmaps!.slice(-want).map((m, k) => { const n = (m.data as Uint8Array).byteLength, d = new Uint8Array(n * l.length); l.forEach((t, i) => { const q = t.mipmaps![t.mipmaps!.length - want + k].data as Uint8Array; if (t.format !== a.format || q.byteLength !== n) throw new Error(`${LAYERS[i]} does not match the others`); d.set(new Uint8Array(q.buffer, q.byteOffset, n), i * n); }); return { data: d, width: m.width, height: m.height }; });
      const t = new THREE.CompressedArrayTexture(mips as unknown as THREE.CompressedTextureMipmap[], mips[0].width, mips[0].height, l.length, a.format as THREE.CompressedPixelFormat, a.type); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = this.q.aniso; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.generateMipmaps = false; t.needsUpdate = true; for (const q of l) q.dispose(); return t; };
    const [c, n, m] = await Promise.all([load('color', true, skip), ...(this.q.min ? [] : [load('normal', false, skip), load('arm', false, 0)])]); this.sheets.sC.value = c; if (n) { this.sheets.sN.value = n; this.sheets.sA.value = m; } }
  /** The light inside every building, from tools/bake.mjs. */
  async light() { const b = await new THREE.FileLoader(this.mgr).setResponseType('arraybuffer').loadAsync('data/light.bin') as ArrayBuffer, [w, d, h] = SIZE; U.uBakeK.value.fromArray(new Float32Array(b, 0, 4)); const t = new THREE.Data3DTexture(new Uint8Array(b, 16), w, d, h); t.format = THREE.RGBAFormat; t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; U.uBake.value = t; }
  /** Fills in the pictures for every surface asked for so far. */
  async loadMats() { await Promise.all([this.sheets.sC.value || !this.multi ? null : this.stack(), ...[...this.mats].map(([n, m]) => [n.replace(/I$/, ''), m] as const).filter(([n]) => SETS[n]).map(async ([n, m]) => { const t = SETS[n].tex, [c, nn, arm] = await Promise.all([this.tex(t + '_color', true), this.tex(t + '_normal'), this.tex(t + '_arm')]); m.map = c; if (!this.q.min) { m.normalMap = nn; m.roughnessMap = arm; } m.needsUpdate = true; })]); }
  async model(name: string): Promise<THREE.Group> {
    const have = this.models.get(name); if (have) return have; const g = await this.gltf.loadAsync(`models/${name}.glb`);
    const fix = FIX[name]; if (fix) { const w = new THREE.Group(); w.add(...g.scene.children); w.scale.set(...fix.s); w.position.y = fix.y ?? 0; w.rotation.y = fix.r ?? 0; g.scene.add(w); } g.scene.updateMatrixWorld(true); const plain = new Map<THREE.Material, THREE.Material>(); g.scene.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { const swap = (q: THREE.Material) => { let n = plain.get(q); if (!n) plain.set(q, n = simple(q, this.q.level === 'low')); return n; }; m.material = Array.isArray(m.material) ? m.material.map(swap) : swap(m.material); const l = Array.isArray(m.material) ? m.material : [m.material]; for (const q of l) { const s = q as THREE.MeshStandardMaterial; for (const t of [s.map, s.normalMap, s.roughnessMap, s.metalnessMap, s.aoMap, s.emissiveMap]) this.smaller(t); if (s.map) s.map.anisotropy = this.q.aniso; for (const t of [s.normalMap, s.roughnessMap, s.metalnessMap, s.aoMap]) if (t && t.colorSpace !== THREE.NoColorSpace) { t.colorSpace = THREE.NoColorSpace; t.needsUpdate = true; } s.envMapIntensity = 1; if (!s.userData.p) { patch(s, { wet: true }); s.userData.p = 1; } } m.castShadow = m.receiveShadow = true; } }); this.models.set(name, g.scene); return g.scene;
  }
  /** All parts of a model as plain geometry in model space, ready for instancing. */
  parts(name: string): { geo: THREE.BufferGeometry; mat: THREE.Material; name: string }[] { const out: { geo: THREE.BufferGeometry; mat: THREE.Material; name: string }[] = []; this.models.get(name)?.traverse((o) => { const m = o as THREE.Mesh; if (!m.isMesh) return; let g = m.userData.flat as THREE.BufferGeometry | undefined; if (!g) { g = unquant(m.geometry).applyMatrix4(m.matrixWorld); m.userData.flat = g; } out.push({ geo: g, mat: m.material as THREE.Material, name: (m.parent as THREE.Group | null)?.isGroup && m.parent!.name && m.parent!.parent?.parent ? m.parent!.name : m.name }); }); return out; }
}
/** Compressed meshes store small integers. This turns them back into plain numbers. */
export function unquant(g: THREE.BufferGeometry) { const o = new THREE.BufferGeometry(); for (const [k, a] of Object.entries(g.attributes)) { if (k === 'tangent') continue; const n = a.itemSize, f = new Float32Array(a.count * n); for (let i = 0; i < a.count; i++) for (let j = 0; j < n; j++) f[i * n + j] = a.getComponent(i, j); o.setAttribute(k, new THREE.BufferAttribute(f, n)); } if (g.index) o.setIndex(g.index.clone()); return o; }
/** The same shape with fewer triangles. */
export function less(g: THREE.BufferGeometry, part: number) { const ix = new Uint32Array(g.index!.array), a = g.attributes.position, p = new Float32Array(a.count * 3); for (let i = 0; i < a.count; i++) p.set([a.getX(i), a.getY(i), a.getZ(i)], i * 3); const [out] = MeshoptSimplifier.simplify(ix, p, 3, Math.max(24, Math.floor(ix.length / 3 * part)) * 3, 0.2), o = new THREE.BufferGeometry(); for (const [k, q] of Object.entries(g.attributes)) o.setAttribute(k, q); o.setIndex(new THREE.BufferAttribute(new Uint32Array(out), 1)); return o; }
type V3 = [number, number, number]; const metersOf = (m: string) => SETS[m]?.m ?? 1;
/** Collects boards, panels and beams into one mesh per surface. Texture scale always follows real size. */
export class Builder {
  b = new Map<string, { p: number[]; n: number[]; u: number[]; c: number[] }>(); m = new THREE.Matrix4(); private seed = 1;
  private rnd() { this.seed = (this.seed * 16807) % 2147483647; return this.seed / 2147483647; }
  private bucket(m: string) { let q = this.b.get(m); if (!q) this.b.set(m, q = { p: [], n: [], u: [], c: [] }); return q; }
  /** Four corners, counter-clockwise from the front. uv in meters. */
  quad(mat: string, a: V3, b: V3, c: V3, d: V3, uv: [number, number][], tint: number | number[] = 1) {
    const q = this.bucket(mat), s = metersOf(mat), v = [a, b, c, d].map((k) => new THREE.Vector3(...k).applyMatrix4(this.m)), n = v[1].clone().sub(v[0]).cross(v[3].clone().sub(v[0])); if (n.lengthSq() < 1e-12) n.copy(v[2]).sub(v[1]).cross(v[3].clone().sub(v[1])); n.normalize(); const t = Array.isArray(tint) ? tint : [tint, tint, tint, tint];
    for (const i of [0, 1, 2, 0, 2, 3]) { q.p.push(v[i].x, v[i].y, v[i].z); q.n.push(n.x, n.y, n.z); q.u.push(uv[i][0] / s, uv[i][1] / s); q.c.push(t[i], t[i], t[i]); }
  }
  tri(mat: string, a: V3, b: V3, c: V3, uv: [number, number][], tint = 1) { this.quad(mat, a, b, c, c, [uv[0], uv[1], uv[2], uv[2]], tint); const q = this.bucket(mat); q.p.length -= 9; q.n.length -= 9; q.u.length -= 6; q.c.length -= 9; }
  /** A box with real-size texture. `along` is the axis the wood grain follows. */
  box(mat: string, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, o: { along?: 'x' | 'y' | 'z'; skip?: string; tint?: number; grain?: boolean; foot?: number } = {}) {
    const W = x1 - x0, H = y1 - y0, D = z1 - z0, al = o.along ?? (H >= W && H >= D ? 'y' : W >= D ? 'x' : 'z'), g = o.grain ?? /wood|trim/.test(mat), ox = g ? this.rnd() * 3 : 0, oy = g ? this.rnd() * 3 : 0, t = (o.tint ?? 1) * (g ? 0.82 + this.rnd() * 0.3 : 1), f = o.foot ?? 1, sk = o.skip ?? '';
    const uv = (a: number, b: number, w: number, h: number, vert: boolean): [number, number][] => { const p: [number, number][] = [[a, b], [a + w, b], [a + w, b + h], [a, b + h]]; return g ? (vert ? p : p.map(([u, v]) => [v, u] as [number, number])).map(([u, v]) => [u + ox, v + oy]) : p; }, side = [t * f, t * f, t, t];
    if (!sk.includes('s')) this.quad(mat, [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], uv(x0, y0, W, H, al === 'y'), side); if (!sk.includes('n')) this.quad(mat, [x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], uv(-x1, y0, W, H, al === 'y'), side);
    if (!sk.includes('e')) this.quad(mat, [x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], uv(-z1, y0, D, H, al === 'y'), side); if (!sk.includes('w')) this.quad(mat, [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], uv(z0, y0, D, H, al === 'y'), side);
    if (!sk.includes('t')) this.quad(mat, [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], uv(x0, -z1, W, D, al === 'z'), t); if (!sk.includes('b')) this.quad(mat, [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], uv(x0, z0, W, D, al === 'z'), t * 0.9);
  }
  /** A square or round beam between two points. */
  beam(mat: string, a: V3, b: V3, w: number, h = w, sides = 4, tint = 1) {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), L = d.length(); d.normalize(); const up = Math.abs(d.y) > 0.95 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0), x = up.clone().cross(d).normalize(), y = d.clone().cross(x), ring: V3[][] = [], off = this.rnd() * 3, t = tint * (0.85 + this.rnd() * 0.25);
    for (const P of [A, B]) ring.push(Array.from({ length: sides }, (_, i) => { const an = (i + 0.5) / sides * Math.PI * 2, k = sides === 4 ? Math.SQRT2 : 1, v = P.clone().addScaledVector(x, Math.cos(an) * w / 2 * k).addScaledVector(y, Math.sin(an) * h / 2 * k); return [v.x, v.y, v.z] as V3; }));
    const per = sides === 4 ? w : Math.PI * w / sides; for (let i = 0; i < sides; i++) { const j = (i + 1) % sides; this.quad(mat, ring[0][i], ring[0][j], ring[1][j], ring[1][i], [[i * per + off, 0], [i * per + per + off, 0], [i * per + per + off, L], [i * per + off, L]], t); }
    for (let i = 1; i + 1 < sides; i++) { this.tri(mat, ring[1][0], ring[1][i], ring[1][i + 1], [[0, 0], [w, 0], [w, h]], t); this.tri(mat, ring[0][0], ring[0][i + 1], ring[0][i], [[0, 0], [w, 0], [w, h]], t); }
  }
  /** A rough field stone sitting around a point. */
  lump(mat: string, c: V3, rx: number, ry: number, rz: number, tint = 1, soot?: [number, number]) {
    const S = (p: V3) => { if (!soot) return 1; const ax = soot[0] - c[0], az = soot[1] - c[2], l = Math.hypot(ax, az) || 1, d = ((p[0] - c[0]) * ax + (p[2] - c[2]) * az) / l / rx; return 1 - 0.88 * smooth(-0.35, 0.65, d + (this.rnd() - 0.5) * 0.3); };
    const n = 7, rows = 4, t = tint * (0.8 + this.rnd() * 0.35), ph = this.rnd() * 6.28, P: V3[][] = []; for (let j = 0; j <= rows; j++) { const v = -0.9 + j / rows * 2.47, one = j === rows ? 0 : 1; P.push(Array.from({ length: n }, (_, i) => { const a = ph + i / n * 6.283, k = 0.86 + this.rnd() * 0.24; return [c[0] + Math.cos(a) * Math.cos(v) * rx * k * one, c[1] + Math.sin(v) * ry * (0.92 + this.rnd() * 0.12 * one), c[2] + Math.sin(a) * Math.cos(v) * rz * k * one] as V3; })); }
    for (let j = 0; j < rows; j++) for (let i = 0; i < n; i++) { const k = (i + 1) % n, u = i * 0.12, w = j * 0.1; this.quad(mat, P[j][k], P[j][i], P[j + 1][i], P[j + 1][k], [[u + 0.12, w], [u, w], [u, w + 0.1], [u + 0.12, w + 0.1]], soot ? [S(P[j][k]) * t, S(P[j][i]) * t, S(P[j + 1][i]) * t, S(P[j + 1][k]) * t] : t); }
  }
  /** Several surfaces as one shape for the shared surface. */
  whole(keys = [...this.b.keys()]) { const l = keys.map((k) => this.b.get(k)!), join = (k: 'p' | 'n' | 'u' | 'c') => { const a = new Float32Array(l.reduce((s, q) => s + q[k].length, 0)); let o = 0; for (const q of l) { a.set(q[k], o); o += q[k].length; } return a; }, g = new THREE.BufferGeometry(), nn = join('n'), n8 = new Int8Array(nn.length / 3 * 4); for (let i = 0; i < nn.length / 3; i++) for (let j = 0; j < 3; j++) n8[i * 4 + j] = Math.round(nn[i * 3 + j] * 127); g.setAttribute('position', new THREE.BufferAttribute(join('p'), 3)); g.setAttribute('normal', new THREE.BufferAttribute(n8, 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(join('u'), 2)); g.setAttribute('color', new THREE.BufferAttribute(join('c'), 3)); return dress(g, keys.map((k, i) => [k, l[i].p.length / 3])); }
  geometry(mat: string) { const q = this.b.get(mat)!, g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(q.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(q.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(q.u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(q.c, 3)); return g; }
  group(kit: Kit, shadow = true) { const g = new THREE.Group(), own: string[] = [], shared: string[] = []; for (const k of this.b.keys()) (SOLO.test(k) ? own : shared).push(k); if (shared.length) { const m = new THREE.Mesh(this.whole(shared), kit.all()); m.castShadow = shadow; m.receiveShadow = true; g.add(m); } for (const k of own) { const m = new THREE.Mesh(this.geometry(k), kit.mat(k)); m.castShadow = shadow; m.receiveShadow = true; g.add(m); } return g; }
}
export const mergeGeos = (l: THREE.BufferGeometry[]) => BGU.mergeGeometries(l, false)!;
/** Smooth picture of a soft round blob, for contact shadows and puffs. */
export function softDot(size = 64, pow = 2) { const d = new Uint8Array(size * size * 4); for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) { const r = Math.min(1, Math.hypot(i + 0.5 - size / 2, j + 0.5 - size / 2) / (size / 2)), k = (j * size + i) * 4; d[k] = d[k + 1] = d[k + 2] = 255; d[k + 3] = Math.pow(1 - r * r, pow) * 255; } const t = new THREE.DataTexture(d, size, size); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t; }
export { BUILDINGS };
