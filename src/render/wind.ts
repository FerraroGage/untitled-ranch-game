/** One wind for the whole ranch. Gusts travel across the ground as long fronts, and grass, trees, plants, smoke, flames, water and the sound of it all read the same ones. */
import * as THREE from 'three';
/** Which way it blows where you are. It turns slowly, as fronts pass and as you walk. */ export const DIR = { x: 0.882, z: 0.471 }, SCALE = 0.05;
/** The pattern of gusts always lies the same way round: turning it would sweep the far end of it across the whole valley. */ const AX = 0.882, AZ = 0.471;
/** How far the air has moved so far. Adding it up, instead of multiplying time by speed, means a change of wind never makes anything jump. */
export const uBlow = { value: new THREE.Vector2() }, uWind = { value: 0.4 }, uWD = { value: new THREE.Vector2(AX, AZ) };
const fr = (x: number) => x - Math.floor(x), h1 = (x: number, y: number) => { let a = fr(x * 0.1031), b = fr(y * 0.1031), c = a; const d = a * (b + 33.33) + b * (c + 33.33) + c * (a + 33.33); a += d; b += d; c += d; return fr((a + b) * c); };
const vn = (x: number, y: number) => { const i = Math.floor(x), j = Math.floor(y); let f = x - i, g = y - j; f = f * f * (3 - 2 * f); g = g * g * (3 - 2 * g); const a = h1(i, j), b = h1(i + 1, j), c = h1(i, j + 1), d = h1(i + 1, j + 1); return (a + (b - a) * f) * (1 - g) + (c + (d - c) * f) * g; };
const ss = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** The same sum in shader code. gust_ is about 0.1 in a lull and up to about 1.3 as a hard gust passes. */
export const WIND = `uniform float uWind; uniform vec2 uBlow; uniform vec2 uWD;
#define WD uWD
const vec2 W0=vec2(${AX},${AZ});
float h1_(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float vn_(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h1_(i),h1_(i+vec2(1,0)),f.x),mix(h1_(i+vec2(0,1)),h1_(i+vec2(1,1)),f.x),f.y); }
float gust_(vec2 p){ vec2 q=(p-uBlow)*${SCALE}; vec2 r=vec2(dot(q,W0)*1.25,dot(q,vec2(-W0.y,W0.x))*.5); float a=vn_(r+7.)*.68+vn_((p-uBlow*1.2)*.19)*.32; return (.12+uWind*.95)*(.2+1.1*smoothstep(.22,.8,a)); }`;
/** The gust at one place, for things worked out off the graphics card. */
export function gustAt(x: number, z: number) { const bx = uBlow.value.x, bz = uBlow.value.y, qx = (x - bx) * SCALE, qz = (z - bz) * SCALE, a = vn((qx * AX + qz * AZ) * 1.25 + 7, (-qx * AZ + qz * AX) * 0.5 + 7) * 0.68 + vn((x - bx * 1.2) * 0.19, (z - bz * 1.2) * 0.19) * 0.32; return (0.12 + uWind.value * 0.95) * (0.2 + 1.1 * ss(0.22, 0.8, a)); }
export function blow(dt: number, wind: number, dx = AX, dz = AZ) { uWind.value = wind; uWD.value.set(DIR.x = dx, DIR.z = dz); const v = (2.2 + wind * 6.5) * dt; uBlow.value.x += DIR.x * v; uBlow.value.y += DIR.z * v; }
/** For anything placed with an instance matrix: the wind as seen from its own, possibly turned and scaled, space. */
export const LOCAL = 'vec2 ip_w=vec2(instanceMatrix[3][0],instanceMatrix[3][2]); float g_w=gust_(ip_w); mat3 im_w=mat3(instanceMatrix); vec3 wl_w=vec3(WD.x,0.,WD.y)*im_w/dot(im_w[0],im_w[0]); float ph_w=h1_(ip_w*3.1)*6.283;';
