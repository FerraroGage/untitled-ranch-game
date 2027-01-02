/** Light you can see in the air. Walks a few steps along every line of sight and adds up the fog, and whatever the flashlight, lamps and moon light up in it. */
import * as THREE from 'three';
import { HALF } from '../sim/layout';
import { type Quality, U } from './kit';
/** The air is cut into a coarse grid of boxes in front of the camera: w across, n deep, far meters away. Every pixel then reads the grid at its own depth, so thin grass and edges never flicker. */
const LEVELS = { low: { w: 88, n: 16, cols: 4, far: 40 }, medium: { w: 128, n: 24, cols: 6, far: 54 }, high: { w: 160, n: 32, cols: 8, far: 64 }, ultra: { w: 208, n: 40, cols: 8, far: 80 } } as const;
/** Boxes get deeper further out. */
export const BEND = 1.8;
const VERT = 'varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }';
export class Volume {
  private a: THREE.WebGLRenderTarget; private b: THREE.WebGLRenderTarget; private scene = new THREE.Scene(); private cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); private quad: THREE.Mesh; private march: THREE.ShaderMaterial; private soft: THREE.ShaderMaterial; readonly L: (typeof LEVELS)[keyof typeof LEVELS]; private th = 45; private rows: number; on = true; /** How much of it shows. It comes and goes slowly with the weather. */ k = 0; private P: number;
  constructor(private r: THREE.WebGLRenderer, q: Quality, private sun: THREE.DirectionalLight, private spot: THREE.SpotLight, private others: THREE.SpotLight[], private pool: THREE.PointLight[]) {
    const L = LEVELS[q.max ? 'ultra' : q.level]; this.L = L; this.rows = Math.ceil(L.n / L.cols); const P = this.P = Math.min(pool.length, q.level === 'low' ? 2 : 4), O = others.length, shadow = q.sunShadow > 0, opt = { type: THREE.HalfFloatType, depthBuffer: false, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter }; this.a = new THREE.WebGLRenderTarget(2, 2, opt); this.b = new THREE.WebGLRenderTarget(2, 2, opt); const v3 = () => new THREE.Vector3(), W = (HALF * 2).toFixed(1), H = HALF.toFixed(1);
    this.march = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, vertexShader: VERT, uniforms: { eye: { value: v3() }, ex: { value: v3() }, ey: { value: v3() }, ez: { value: v3() }, uMap: U.uMap, uHeight: U.uHeight, uTime: U.uTime, uBlow: U.uBlow, uFogC: U.uFogC, uFogD: U.uFogD, haze: { value: 0 }, mist: { value: 0 }, dust: { value: 0 }, sunC: { value: v3() }, sunD: { value: v3() }, sunM: { value: new THREE.Matrix4() }, sunMap: { value: null }, sp: { value: Array.from({ length: O + 1 }, v3) }, sd: { value: Array.from({ length: O + 1 }, v3) }, sc: { value: Array.from({ length: O + 1 }, v3) }, sa: { value: Array.from({ length: O + 1 }, () => new THREE.Vector2()) }, sr: { value: Array.from({ length: O + 1 }, () => 1e3) }, lp: { value: Array.from({ length: P }, () => new THREE.Vector4()) }, lc: { value: Array.from({ length: P }, v3) }, lr: { value: new Array(P).fill(0) }, tile: { value: new THREE.Vector2(1, 1) } },
      fragmentShader: `uniform float uTime,uFogD,haze,mist,dust; uniform highp vec3 eye,ex,ey,ez,uFogC,sunC,sunD; uniform vec2 uBlow; uniform sampler2D uMap,uHeight; uniform mat4 sunM; ${shadow ? 'uniform highp sampler2DShadow sunMap;' : ''}
      uniform vec3 sp[${O + 1}],sd[${O + 1}],sc[${O + 1}]; uniform vec2 sa[${O + 1}]; uniform float sr[${O + 1}]; uniform vec4 lp[${P}]; uniform vec3 lc[${P}]; uniform float lr[${P}];
      float h31(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
      float n3(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z); }
      float hg(float c,float g){ float q=1.+g*g-2.*g*c; return (1.-g*g)/(q*sqrt(q)); }
      uniform vec2 tile;
      void main(){ vec2 cell=floor(gl_FragCoord.xy/tile); float s0=cell.x+cell.y*${L.cols}.; vec2 q0=(gl_FragCoord.xy-cell*tile)/tile; if(s0>=${L.n}.){ gl_FragColor=vec4(0.,0.,0.,1.); return; }
        vec3 ray=ex*(q0.x*2.-1.)+ey*(q0.y*2.-1.)+ez; float len=length(ray); vec3 dir=ray/len; float za=${L.far.toFixed(1)}*pow(s0/${L.n}.,${BEND}),zb=${L.far.toFixed(1)}*pow((s0+1.)/${L.n}.,${BEND}),dt=(zb-za)*len; vec3 p=eye+ray*mix(za,zb,.5); float mu=dot(dir,sunD); float ps=.35+.65*hg(mu,.62);
          float room=0.,sky=1.,den=haze,m=0.; vec2 mu2=(p.xz+${H})/${W};
          if(p.y<-5.4){ room=6.; sky=0.; den=dust; m=dust*3.*exp(-max(0.,p.y+9.)*2.2)*n3(vec3(p.xz*.7+uTime*.05,uTime*.06)); }
          else if(mu2.x>0.&&mu2.y>0.&&mu2.x<1.&&mu2.y<1.){ vec4 f=texture2D(uMap,mu2); if(f.g>.02&&p.y<f.a*255./8.-6.){ room=floor(f.g*15.9375+.5); sky=0.; if(room>14.5){ room=0.; sky=f.r; } den=dust; } else { sky=p.y<14.?f.r:1.;
            if(mist>0.){ float up=p.y-texture2D(uHeight,mu2).r; float n=n3(vec3(p.xz*.13-uBlow*.09,uTime*.035)+vec3(0.,0.,p.y*.2))*.65+n3(vec3(p.xz*.41-uBlow*.2,uTime*.06+p.y*.5))*.35; m=mist*smoothstep(.22,.78,n)*exp(-max(0.,up-.1)*mix(1.5,.5,n)); } } }
          vec3 l=vec3(0.);
          if(room<.5&&dot(sunC,sunC)>1e-9){ float sh=1.; ${shadow ? 'vec3 q=(sunM*vec4(p,1.)).xyz; if(q.x>0.&&q.x<1.&&q.y>0.&&q.y<1.&&q.z<1.) { vec3 h=(sunM*vec4(ray*(zb-za)*.3,0.)).xyz; q.z-=.001; sh=(texture(sunMap,q-h)+texture(sunMap,q)+texture(sunMap,q+h))/3.; } else sh=sky;' : 'sh=sky*sky;'} l+=sunC*sh*ps; }
          ${Array.from({ length: O + 1 }, (_, i) => `if(sc[${i}].x>0.){ vec3 t=p-sp[${i}]; float q=dot(t,t),r=sqrt(q); vec3 u=t/r; float c=smoothstep(sa[${i}].x,sa[${i}].y,dot(u,sd[${i}])); l+=sc[${i}]*c*step(r,sr[${i}])/(q+2.2)*(.12+.88*hg(-dot(u,dir),.5))*.13; }`).join('\n          ')}
          ${Array.from({ length: P }, (_, i) => `if(abs(lr[${i}]-room)<.5){ vec3 t=p-lp[${i}].xyz; float q=dot(t,t),w=max(0.,1.-q*q*lp[${i}].w); l+=lc[${i}]*w*w/(q+.35)*.24; }`).join('\n          ')}
                    gl_FragColor=vec4((1.-exp(-(den+m)*dt))*(l+uFogC*(room>.5&&room<5.5?.05:1.)*m/max(den+m,1e-5)),exp(-m*dt)); }` });
    // Adds the boxes up from the eye outward, so each one holds all the air in front of its far side.
    this.soft = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, vertexShader: VERT, uniforms: { c: { value: this.a.texture }, tile: { value: new THREE.Vector2(1, 1) } }, fragmentShader: `uniform highp sampler2D c; uniform vec2 tile;
      void main(){ ivec2 g=ivec2(gl_FragCoord.xy),t=ivec2(tile),cell=g/t,q=g-cell*t; int s0=cell.x+cell.y*${L.cols}; vec3 S=vec3(0.); float T=1.; for(int i=0;i<${L.n};i++){ if(i>s0) break; vec4 e=texelFetch(c,ivec2(i-(i/${L.cols})*${L.cols},i/${L.cols})*t+q,0); S+=T*e.rgb; T*=e.a; } gl_FragColor=vec4(S,T); }` });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.march); this.quad.frustumCulled = false; this.scene.add(this.quad);
  }
  resize(w: number, h: number) { const L = this.L; this.th = Math.max(24, Math.min(L.w, Math.round(L.w * h / w))); for (const t of [this.a, this.b]) t.setSize(L.w * L.cols, this.th * this.rows); for (const m of [this.march, this.soft]) (m.uniforms.tile.value as THREE.Vector2).set(L.w, this.th); }
  /** How far the own flashlight gets before a wall. */ reach = 1e3;
  get texture() { return this.b.texture; }
  /** haze: how thick the open air is. mist: how much lies on the ground. dust: the air indoors. sky: how bright the sun or moon is. */
  set(o: { haze: number; mist: number; dust: number; sky: number; /** How brightly the air catches flashlights. */ lamp: number; aim: THREE.Vector3 }) {
    const u = this.march.uniforms; u.haze.value = o.haze; u.mist.value = o.mist; u.dust.value = o.dust; const s = this.sun; (u.sunC.value as THREE.Vector3).set(s.color.r, s.color.g, s.color.b).multiplyScalar(s.intensity * o.sky); (u.sunD.value as THREE.Vector3).copy(s.position).sub(s.target.position).normalize();
    [this.spot, ...this.others].forEach((l, i) => { u.sp.value[i].copy(l.position); u.sd.value[i].copy(l.target.position).sub(l.position).normalize(); u.sc.value[i].set(l.color.r, l.color.g, l.color.b).multiplyScalar(l.intensity * (i ? 0.7 * (1 - 0.88 * ((l.userData.face as number) || 0)) : 1) * o.lamp); u.sr.value[i] = i ? l.distance / 1.3 : this.reach; u.sa.value[i].set(Math.cos(l.angle), Math.cos(l.angle * (1 - l.penumbra * 0.85))); });
    for (let i = 0; i < this.P; i++) { const l = this.pool[i]; u.lp.value[i].set(l.position.x, l.position.y, l.position.z, 1 / Math.pow(l.distance || 1, 4)); u.lc.value[i].set(l.color.r, l.color.g, l.color.b).multiplyScalar(l.intensity); u.lr.value[i] = l.intensity > 0 ? U.uRooms.value[i] : -9; }
  }
  /** Works out the lit air in front of the camera. */
  render(cam: THREE.PerspectiveCamera) {
    const u = this.march.uniforms, ty = Math.tan(cam.fov * Math.PI / 360) / cam.zoom, e = cam.matrixWorld.elements; (u.eye.value as THREE.Vector3).setFromMatrixPosition(cam.matrixWorld); (u.ex.value as THREE.Vector3).set(e[0], e[1], e[2]).multiplyScalar(ty * cam.aspect); (u.ey.value as THREE.Vector3).set(e[4], e[5], e[6]).multiplyScalar(ty); (u.ez.value as THREE.Vector3).set(-e[8], -e[9], -e[10]);
    (u.sunM.value as THREE.Matrix4).copy(this.sun.shadow.matrix); u.sunMap.value = this.sun.shadow.map?.depthTexture ?? null;
    this.quad.material = this.march; this.r.setRenderTarget(this.a); this.r.render(this.scene, this.cam); this.quad.material = this.soft; this.r.setRenderTarget(this.b); this.r.render(this.scene, this.cam);
  }
  /** How to find a box: size of one picture, how many side by side and in all, how far they reach. */
  grid(out: THREE.Vector4, far: { value: number }) { out.set(this.L.w, this.th, this.L.cols, this.L.n); far.value = this.L.far; return out; }
}
