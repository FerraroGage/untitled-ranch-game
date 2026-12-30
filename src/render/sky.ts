/** Real photographed skies: overcast day and moonlit night, blended by the hour, and the light they give. */
import * as THREE from 'three';
import { clamp, lerp, smooth } from '../core/rng';
import type { Weather } from '../sim/sky';
import { type Quality, U } from './kit';
/** The sky again, softly, for whatever reflects it. */
export const SKY = `uniform sampler2D day; uniform sampler2D night; uniform float k; uniform vec2 lum; uniform vec3 tint; uniform float fog; uniform float flash;
vec3 skyLow_(vec3 v,float l){ float y=max(v.y,.004); vec2 uv=vec2(atan(v.z,v.x)/6.2831853+.5+uTime*.00012,1.-acos(clamp(y,-1.,1.))/1.5707963); uv.y=clamp(uv.y,.004,.996); vec3 a=textureLod(day,uv,l).rgb,b=textureLod(night,vec2(uv.x+.38,uv.y),l).rgb; a*=a; b*=b; b*=vec3(.8,.94,1.18); vec3 c=mix(a*tint*lum.x,b*lum.y,k); c+=vec3(.55,.62,.85)*flash*(.3+b.g*2.); return mix(uFogC,c,smoothstep(-.02,.1+fog*.45,v.y)*(1.-fog*.55)); }`;
export const MOON = new THREE.Vector3(0.42, 0.62, -0.66).normalize();
export class Sky {
  dome: THREE.Mesh; sun = new THREE.DirectionalLight(0xffffff, 1); private mat: THREE.ShaderMaterial; private envScene = new THREE.Scene(); private pm: THREE.PMREMGenerator; private envT: THREE.WebGLRenderTarget | null = null; private last = -1; flash = 0; ufo = 0;
  constructor(r: THREE.WebGLRenderer, private q: Quality) {
    this.mat = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, depthTest: false, uniforms: { day: { value: null }, night: { value: null }, k: { value: 0 }, lum: { value: new THREE.Vector2(1, 1) }, tint: { value: new THREE.Color(1, 1, 1) }, fogC: U.uFogC, fog: { value: 0.3 }, t: U.uTime, flash: { value: 0 }, ufo: { value: new THREE.Vector4(0, 0, 0, 0) } }, vertexShader: 'varying vec3 d; void main(){ d=position; vec4 p=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.); gl_Position=p.xyww; }',
      fragmentShader: `varying vec3 d; uniform sampler2D day; uniform sampler2D night; uniform float k; uniform vec2 lum; uniform vec3 tint; uniform vec3 fogC; uniform float fog; uniform float t; uniform float flash; uniform vec4 ufo;
      void main(){ vec3 v=normalize(d); float y=max(v.y,.004); vec2 uv=vec2(atan(v.z,v.x)/6.2831853+.5+t*.00012, 1.-acos(clamp(y,-1.,1.))/1.5707963); uv.y=clamp(uv.y,.004,.996); vec2 gx=dFdx(uv),gy=dFdy(uv); if(abs(gx.x)>.5)gx.x=0.; if(abs(gy.x)>.5)gy.x=0.;
      vec3 a=textureGrad(day,uv,gx,gy).rgb; vec3 b=textureGrad(night,vec2(uv.x+.38,uv.y),gx,gy).rgb; a*=a; b*=b; b*=vec3(.8,.94,1.18); vec3 c=mix(a*tint*lum.x,b*lum.y,k); c+=vec3(.55,.62,.85)*flash*(.3+b.g*2.);
      c+=vec3(.9,.95,1.)*ufo.w*(smoothstep(.99992,.99998,dot(v,normalize(ufo.xyz)))+.05*smoothstep(.9985,1.,dot(v,normalize(ufo.xyz)))); c=mix(fogC,c,smoothstep(-.02,.1+fog*.45,v.y)*(1.-fog*.55)); gl_FragColor=vec4(c,1.); }` });
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(50, 32, 20), this.mat); this.dome.frustumCulled = false; this.dome.renderOrder = -10; this.pm = new THREE.PMREMGenerator(r); const e = new THREE.Mesh(this.dome.geometry, this.mat); e.frustumCulled = false; this.envScene.add(e);
    const g = new THREE.Mesh(new THREE.CircleGeometry(40, 24).rotateX(-Math.PI / 2).translate(0, -1.2, 0), new THREE.MeshBasicMaterial({ color: 0x000000 })); g.name = 'floor'; this.envScene.add(g);
    if (q.sunShadow) { this.sun.castShadow = true; this.sun.shadow.mapSize.set(q.sunShadow, q.sunShadow); const c = this.sun.shadow.camera, R = q.level === 'high' ? 34 : 26; c.left = c.bottom = -R; c.right = c.top = R; c.near = 1; c.far = 140; this.sun.shadow.bias = -0.0006; this.sun.shadow.normalBias = 0.05; this.sun.shadow.radius = 3; }
  }
  /** What SKY needs. */
  get shared() { const u = this.mat.uniforms; return { day: u.day, night: u.night, k: u.k, lum: u.lum, tint: u.tint, fog: u.fog, flash: u.flash }; }
  async load() { const l = new THREE.TextureLoader(), [a, b] = await Promise.all([l.loadAsync('tex/sky_day.webp'), l.loadAsync('tex/sky_night.webp')]); for (const t of [a, b]) { t.wrapS = THREE.RepeatWrapping; t.colorSpace = THREE.NoColorSpace; t.anisotropy = 2; } this.mat.uniforms.day.value = a; this.mat.uniforms.night.value = b; }
  /** dark: 0 day to 1 night. */
  update(scene: THREE.Scene, r: THREE.WebGLRenderer, dark: number, w: Weather, cam: THREE.Vector3, dt: number, morning: boolean) {
    const u = this.mat.uniforms, k = smooth(0.35, 0.95, dark), dusk = clamp(1 - Math.abs(dark - 0.45) / 0.42, 0, 1); this.flash = Math.max(0, this.flash - dt * 3.2);
    const day = 1.25 * Math.pow(1 - dark, 1.6) + 0.02, night = 0.05 * (1 - w.cloud * 0.35) * (1 - w.rain * 0.35); u.k.value = k; u.lum.value.set(lerp(day, 0.05, k) * (1 - w.rain * 0.4), night); (u.tint.value as THREE.Color).setRGB(1 + dusk * (morning ? 0.35 : 0.55), 1 + dusk * 0.06, 1 - dusk * (morning ? 0.05 : 0.22)); u.fog.value = w.fog; u.flash.value = this.flash;
    const base = lerp(day * 0.3, 0.0088, smooth(0.2, 0.95, dark)) * (1 - w.rain * 0.3), f = U.uFogC.value; f.setRGB(base * lerp(0.93 + dusk * 0.4, 0.72, k), base * lerp(0.97 + dusk * 0.05, 0.9, k), base * lerp(1.02 - dusk * 0.12, 1.18, k)); f.r += this.flash * 0.05; f.g += this.flash * 0.055; f.b += this.flash * 0.075; U.uFogD.value = 0.0042 + w.fog * 0.017 + w.rain * 0.006 + k * 0.004;
    const lum = lerp(0.95 * Math.pow(1 - dark, 1.5), 0.085 * (1 - w.cloud * 0.45) * (1 - w.rain * 0.6), k) + this.flash * 1.6; this.sun.intensity = lum; this.sun.color.setRGB(lerp(1 + dusk * 0.35, 0.62, k), lerp(0.95, 0.8, k), lerp(0.86 - dusk * 0.2, 1.1, k)); const step = this.q.level === 'high' ? 68 / 2048 * 4 : 0.25; const cx = Math.round(cam.x / step) * step, cz = Math.round(cam.z / step) * step; this.sun.target.position.set(cx, cam.y, cz); this.sun.position.set(cx, cam.y, cz).addScaledVector(MOON, 70); this.sun.target.updateMatrixWorld();
    const key = Math.round(dark * 14) + Math.round(w.rain * 3) * 100; if (key !== this.last) { this.last = key; const old = this.envT; const fl = u.flash.value; u.flash.value = 0; ((this.envScene.getObjectByName('floor') as THREE.Mesh).material as THREE.MeshBasicMaterial).color.copy(f).multiplyScalar(0.45); this.envT = this.pm.fromScene(this.envScene, 0.02, 0.1, 60, { size: 64 }); u.flash.value = fl; scene.environment = this.envT.texture; old?.dispose(); void r; } scene.environmentIntensity = 1 + this.flash * 25 * k;
    (u.ufo.value as THREE.Vector4).set(Math.sin(this.ufo * 0.05) * 0.8 + 0.2, 0.42 + Math.sin(this.ufo * 0.31) * 0.05, -0.7 + Math.cos(this.ufo * 0.07) * 0.3, this.ufo > 0 ? smooth(0, 3, this.ufo) * smooth(0, 4, 38 - this.ufo) * (0.35 + 0.1 * Math.sin(this.ufo * 7)) : 0); if (this.ufo > 0) { this.ufo += dt; if (this.ufo > 38) this.ufo = 0; }
  }
}
