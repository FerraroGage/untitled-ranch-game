/** Light you can see in the air. Walks a few steps along every line of sight and adds up the fog, and whatever the flashlight, lamps and moon light up in it. */
import * as THREE from 'three';
import { HALF } from '../sim/layout';
import { type Quality, U } from './kit';
/** size: how many times smaller than the screen. steps: how often each line of sight is sampled. */
const LEVELS = { low: { size: 4, steps: 7, far: 34 }, medium: { size: 3, steps: 13, far: 46 }, high: { size: 2, steps: 20, far: 58 } } as const;
const VERT = 'varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }';
export const VOL_OUTDOOR = 0.0032;
export class Volume {
  private a: THREE.WebGLRenderTarget; private b: THREE.WebGLRenderTarget; private scene = new THREE.Scene(); private cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); private quad: THREE.Mesh; private march: THREE.ShaderMaterial; private soft: THREE.ShaderMaterial; readonly size: number; on = true; private P: number;
  constructor(private r: THREE.WebGLRenderer, q: Quality, private sun: THREE.DirectionalLight, private spot: THREE.SpotLight, private others: THREE.SpotLight[], private pool: THREE.PointLight[]) {
    const L = LEVELS[q.level]; this.size = L.size; const P = this.P = Math.min(pool.length, q.level === 'low' ? 2 : 4), O = others.length, shadow = q.sunShadow > 0, opt = { type: THREE.HalfFloatType, depthBuffer: false, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter }; this.a = new THREE.WebGLRenderTarget(2, 2, opt); this.b = new THREE.WebGLRenderTarget(2, 2, opt); const v3 = () => new THREE.Vector3(), W = (HALF * 2).toFixed(1), H = HALF.toFixed(1);
    this.march = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, vertexShader: VERT, uniforms: { d: { value: null }, k: { value: new THREE.Vector2(1, 1) }, near: { value: 0.05 }, far: { value: 400 }, eye: { value: v3() }, ex: { value: v3() }, ey: { value: v3() }, ez: { value: v3() }, uMap: U.uMap, uHeight: U.uHeight, uTime: U.uTime, uBlow: U.uBlow, uFogC: U.uFogC, uFogD: U.uFogD, haze: { value: 0 }, mist: { value: 0 }, dust: { value: 0 }, sunC: { value: v3() }, sunD: { value: v3() }, sunM: { value: new THREE.Matrix4() }, sunMap: { value: null }, sp: { value: Array.from({ length: O + 1 }, v3) }, sd: { value: Array.from({ length: O + 1 }, v3) }, sc: { value: Array.from({ length: O + 1 }, v3) }, sa: { value: Array.from({ length: O + 1 }, () => new THREE.Vector2()) }, lp: { value: Array.from({ length: P }, () => new THREE.Vector4()) }, lc: { value: Array.from({ length: P }, v3) }, lr: { value: new Array(P).fill(0) } },
      fragmentShader: `varying vec2 v; uniform highp sampler2D d; uniform vec2 k; uniform float near,far,uTime,uFogD,haze,mist,dust; uniform vec3 eye,ex,ey,ez,uFogC,sunC,sunD; uniform vec2 uBlow; uniform sampler2D uMap,uHeight; uniform mat4 sunM; ${shadow ? 'uniform highp sampler2DShadow sunMap;' : ''}
      uniform vec3 sp[${O + 1}],sd[${O + 1}],sc[${O + 1}]; uniform vec2 sa[${O + 1}]; uniform vec4 lp[${P}]; uniform vec3 lc[${P}]; uniform float lr[${P}];
      float h31(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
      float n3(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z); }
      float hg(float c,float g){ float q=1.+g*g-2.*g*c; return (1.-g*g)/(q*sqrt(q)); }
      void main(){ float z0=texture2D(d,v*k).r; float z=z0<.4?.6:near*far/(far-(z0-.4)/.6*(far-near)); vec3 ray=ex*(v.x*2.-1.)+ey*(v.y*2.-1.)+ez; float len=length(ray); vec3 dir=ray/len; float L=min(z*len,${L.far.toFixed(1)});
        float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))); float T=1.; vec3 S=vec3(0.); float was=0.; float mu=dot(dir,sunD); float ps=.35+.65*hg(mu,.62); 
        for(int i=0;i<${L.steps};i++){ float e=(float(i)+1.)/${L.steps.toFixed(1)}; e=e*(.35+.65*e)*L; float dt=e-was; vec3 p=eye+dir*(was+dt*j); was=e;
          float room=0.,sky=1.,den=haze,m=0.; vec2 mu2=(p.xz+${H})/${W};
          if(p.y<-5.4){ room=6.; sky=0.; den=dust; m=dust*3.*exp(-max(0.,p.y+9.)*2.2)*n3(vec3(p.xz*.7+uTime*.05,uTime*.06)); }
          else if(mu2.x>0.&&mu2.y>0.&&mu2.x<1.&&mu2.y<1.){ vec4 f=texture2D(uMap,mu2); if(f.g>.02&&p.y<f.a*255./8.-6.){ room=floor(f.g*8.5+.5); sky=0.; den=dust; } else { sky=p.y<14.?f.r:1.;
            if(mist>0.){ float up=p.y-texture2D(uHeight,mu2).r; float n=n3(vec3(p.xz*.13-uBlow*.09,uTime*.035)+vec3(0.,0.,p.y*.2))*.65+n3(vec3(p.xz*.41-uBlow*.2,uTime*.06+p.y*.5))*.35; m=mist*smoothstep(.22,.78,n)*exp(-max(0.,up-.1)*mix(1.5,.5,n)); } } }
          vec3 l=vec3(0.);
          if(room<.5){ float sh=1.; ${shadow ? 'vec3 q=(sunM*vec4(p,1.)).xyz; if(q.x>0.&&q.x<1.&&q.y>0.&&q.y<1.&&q.z<1.) sh=texture(sunMap,vec3(q.xy,q.z-.001)); else sh=sky;' : 'sh=sky*sky;'} l+=sunC*sh*ps; }
          for(int s=0;s<${O + 1};s++){ if(sc[s].x<=0.) continue; vec3 t=p-sp[s]; float q=dot(t,t),r=sqrt(q); vec3 u=t/r; float c=smoothstep(sa[s].x,sa[s].y,dot(u,sd[s])); if(c>0.) l+=sc[s]*c/(q+2.2)*(.12+.88*hg(-dot(u,dir),.5))*.13; }
          for(int s=0;s<${P};s++){ if(abs(lr[s]-room)>.5) continue; vec3 t=p-lp[s].xyz; float q=dot(t,t); float w=max(0.,1.-q*q*lp[s].w); l+=lc[s]*w*w/(q+.35)*.24; }
          float ext=(den+m)*dt; float t=exp(-ext); S+=T*(1.-t)*(l+uFogC*(room>.5&&room<5.5?.05:1.)*m/(den+m)); T*=exp(-m*dt); }
        gl_FragColor=vec4(S,T); }` });
    this.soft = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, vertexShader: VERT, uniforms: { c: { value: this.a.texture }, d: { value: null }, k: { value: new THREE.Vector2() }, kd: { value: new THREE.Vector2() }, px: { value: new THREE.Vector2() }, near: { value: 0.05 }, far: { value: 400 } }, fragmentShader: `varying vec2 v; uniform sampler2D c; uniform highp sampler2D d; uniform vec2 k,kd,px; uniform float near,far; float Z(vec2 u){ float z=texture2D(d,u*kd).r; return z<.4?.3:near*far/(far-(z-.4)/.6*(far-near)); }
      void main(){ float z=Z(v); vec4 s=vec4(0.); float w=0.; for(int y=-1;y<3;y++) for(int x=-1;x<3;x++){ vec2 u=clamp(v+(vec2(x,y)-.5)*px,px*.5,1.-px*.5); float q=exp(-abs(Z(u)-z)/(z*.12+.1)); s+=texture2D(c,u*k)*q; w+=q; } gl_FragColor=w>.01?s/w:texture2D(c,v*k); }` });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.march); this.quad.frustumCulled = false; this.scene.add(this.quad);
  }
  resize(w: number, h: number) { const W = Math.ceil(w / this.size), H = Math.ceil(h / this.size); this.a.setSize(W, H); this.b.setSize(W, H); }
  get texture() { return this.b.texture; }
  /** haze: how thick the open air is. mist: how much lies on the ground. dust: the air indoors. sky: how bright the sun or moon is. */
  set(o: { haze: number; mist: number; dust: number; sky: number; aim: THREE.Vector3 }) {
    const u = this.march.uniforms; u.haze.value = o.haze; u.mist.value = o.mist; u.dust.value = o.dust; const s = this.sun; (u.sunC.value as THREE.Vector3).set(s.color.r, s.color.g, s.color.b).multiplyScalar(s.intensity * o.sky); (u.sunD.value as THREE.Vector3).copy(s.position).sub(s.target.position).normalize();
    [this.spot, ...this.others].forEach((l, i) => { u.sp.value[i].copy(l.position); u.sd.value[i].copy(l.target.position).sub(l.position).normalize(); u.sc.value[i].set(l.color.r, l.color.g, l.color.b).multiplyScalar(l.intensity * (i ? 0.7 : 1)); u.sa.value[i].set(Math.cos(l.angle), Math.cos(l.angle * (1 - l.penumbra * 0.85))); });
    for (let i = 0; i < this.P; i++) { const l = this.pool[i]; u.lp.value[i].set(l.position.x, l.position.y, l.position.z, 1 / Math.pow(l.distance || 1, 4)); u.lc.value[i].set(l.color.r, l.color.g, l.color.b).multiplyScalar(l.intensity); u.lr.value[i] = l.intensity > 0 ? U.uRooms.value[i] : -9; }
  }
  /** Draws the lit air for the picture that was just made. vw, vh: the part of the full picture in use. */
  render(cam: THREE.PerspectiveCamera, depth: THREE.Texture, w: number, h: number, vw: number, vh: number) {
    const W = Math.max(2, Math.ceil(vw / this.size)), H = Math.max(2, Math.ceil(vh / this.size)), u = this.march.uniforms, s = this.soft.uniforms, ty = Math.tan(cam.fov * Math.PI / 360) / cam.zoom, e = cam.matrixWorld.elements; for (const t of [this.a, this.b]) { t.viewport.set(0, 0, W, H); t.scissor.set(0, 0, W, H); t.scissorTest = true; }
    u.d.value = s.d.value = depth; (u.k.value as THREE.Vector2).set(vw / w, vh / h); (s.kd.value as THREE.Vector2).set(vw / w, vh / h); (s.k.value as THREE.Vector2).set(W / this.a.width, H / this.a.height); (s.px.value as THREE.Vector2).set(1 / W, 1 / H); u.near.value = s.near.value = cam.near; u.far.value = s.far.value = cam.far; (u.eye.value as THREE.Vector3).setFromMatrixPosition(cam.matrixWorld); (u.ex.value as THREE.Vector3).set(e[0], e[1], e[2]).multiplyScalar(ty * cam.aspect); (u.ey.value as THREE.Vector3).set(e[4], e[5], e[6]).multiplyScalar(ty); (u.ez.value as THREE.Vector3).set(-e[8], -e[9], -e[10]);
    (u.sunM.value as THREE.Matrix4).copy(this.sun.shadow.matrix); u.sunMap.value = this.sun.shadow.map?.depthTexture ?? null;
    this.quad.material = this.march; this.r.setRenderTarget(this.a); this.r.render(this.scene, this.cam); this.quad.material = this.soft; this.r.setRenderTarget(this.b); this.r.render(this.scene, this.cam);
  }
  /** The part of the texture in use. */
  part(vw: number, vh: number, out: THREE.Vector2) { return out.set(Math.max(2, Math.ceil(vw / this.size)) / this.a.width, Math.max(2, Math.ceil(vh / this.size)) / this.a.height); }
}
