/** The last step of every frame: contact shading, tone, color, grain, screen edges and dithering. */
import * as THREE from 'three';
import type { Quality } from './kit';
import type { Volume } from './volume';
const VERT = 'varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }';
export class Post {
  target!: THREE.WebGLRenderTarget; mat: THREE.ShaderMaterial; private scene = new THREE.Scene(); private cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); scale = 1; /** The lit air, on devices that can draw it. */ air: Volume | null = null; private w = 1; private h = 1;
  constructor(private r: THREE.WebGLRenderer, private q: Quality) {
    this.mat = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, defines: q.ao ? { AO: q.level === 'high' ? 12 : 7 } : {}, uniforms: { c: { value: null }, d: { value: null }, res: { value: new THREE.Vector2() }, k: { value: new THREE.Vector2(1, 1) }, sharp: { value: 0 }, time: { value: 0 }, exposure: { value: 1 }, gamma: { value: 1 }, hurt: { value: 0 }, cold: { value: 0 }, dead: { value: 0 }, grain: { value: 1 }, fade: { value: 1 }, near: { value: 0.05 }, far: { value: 400 }, tanY: { value: 0.6 }, night: { value: 0 }, hide: { value: 0 }, va: { value: null }, vk: { value: new THREE.Vector2(1, 1) }, vp: { value: new THREE.Vector2(1, 1) }, vOn: { value: 0 }, fear: { value: 0 }, split: { value: 0 } }, vertexShader: VERT,
      fragmentShader: `varying vec2 v; uniform sampler2D c; uniform highp sampler2D d; uniform vec2 res,k; uniform float sharp,time,exposure,gamma,hurt,cold,dead,grain,fade,near,far,tanY,night,hide; uniform sampler2D va; uniform vec2 vk,vp; uniform float vOn,fear,split;
      float h21(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
      float n21(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
      float lin(float z){ return near*far/(far-z*(far-near)); }
      vec3 tone(vec3 x){ x*=.72; return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
      vec4 C(vec2 u){ return texture2D(c,clamp(u,.5/res,1.-.5/res)*k); } float D(vec2 u){ return texture2D(d,clamp(u,.5/res,1.-.5/res)*k).r; }
      void main(){ vec2 uv=v; float e=length((v-.5)*vec2(1.,.92)); vec2 off=v-.5; uv=.5+off*(1.-fear*.05*(1.-dot(off,off)*2.)); vec3 col=C(uv).rgb; float sp=split*.011+fear*.0022; if(sp>.0004){ vec2 o=off*dot(off,off)*4.*sp; col.r=C(uv+o).r; col.b=C(uv-o).b; }
      if(sharp>.01&&sp<.0004){ vec2 p=1./res; vec3 a=C(uv+vec2(p.x,0.)).rgb,b=C(uv-vec2(p.x,0.)).rgb,u=C(uv+vec2(0.,p.y)).rgb,w=C(uv-vec2(0.,p.y)).rgb; vec3 lo=min(col,min(min(a,b),min(u,w))),hi=max(col,max(max(a,b),max(u,w))); col=clamp(col+(col*4.-a-b-u-w)*sharp,lo,hi); }
      #ifdef AO
      { vec2 u0=(floor(uv*res)+.5)/res; float z0=D(u0); if(z0>.42){ float z=lin((z0-.4)/.6); if(z<45.){ float rad=.42/(z*tanY*2.); rad=clamp(rad,.003,.11); float a0=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.2831; float oc=0.,wt=0.; vec2 asp=vec2(res.y/res.x,1.); vec2 px=1./res; float zx=lin((D(u0+vec2(px.x,0.))-.4)/.6)-lin((D(u0-vec2(px.x,0.))-.4)/.6); float zy=lin((D(u0+vec2(0.,px.y))-.4)/.6)-lin((D(u0-vec2(0.,px.y))-.4)/.6); vec2 grd=vec2(zx,zy)/(2.*px); grd=clamp(grd,-z*14.,z*14.);
        for(int i=0;i<AO;i++){ float f=(float(i)+.5)/float(AO); float a=a0+float(i)*2.39996; vec2 o=vec2(cos(a),sin(a))*asp*rad*sqrt(f); o=(floor((u0+o)*res)+.5)/res-u0; float s=lin((D(u0+o)-.4)/.6); float plane=z+dot(grd,o); float dz=plane-s; float w=1.-smoothstep(.35,1.1,dz); oc+=smoothstep(.012*z*.25+.012,.16,dz)*w; wt+=1.; } col*=1.-.78*pow(oc/wt,.85)*smoothstep(45.,25.,z); } } }
      #endif
      // The air was worked out on a smaller picture. Each pixel only borrows from neighbors at about its own distance.
      if(vOn>.5){ float z0=D(uv); float z=z0<.4?.3:lin((z0-.4)/.6); vec2 g=uv*vp-.5,b=floor(g),f=g-b; vec4 s=vec4(0.); float w=0.; for(int i=0;i<4;i++){ vec2 o=vec2(float(i-(i/2)*2),float(i/2)); vec2 u=clamp((b+o+.5)/vp,.5/vp,1.-.5/vp); float zz=D(u); zz=zz<.4?.3:lin((zz-.4)/.6); vec2 q=mix(1.-f,f,o); float a=q.x*q.y*(exp(-abs(zz-z)/(z*.08+.05))+.002); s+=texture2D(va,u*vk)*a; w+=a; } s/=max(w,1e-5); col=col*s.a+s.rgb; }
      col*=exposure; float l=dot(col,vec3(.2126,.7152,.0722)); col=mix(col,vec3(l)*vec3(.8,.95,1.2),night*(1.-smoothstep(.0,.16,l))*.55); col=tone(col); l=dot(col,vec3(.3,.59,.11)); col=mix(vec3(l),col,.88-dead*.7);
      col=pow(col,vec3(1./2.2)); col=mix(col,col*col*(3.-2.*col),.12);
      float vg=1.-smoothstep(.42-fear*.14,.98-fear*.16,e)*(.46+fear*.4); col*=vg;
      float edge=smoothstep(.34,.78,e+n21(v*vec2(9.,6.)+time*.13)*.13); col=mix(col,vec3(.12,.008,.004)+col*vec3(.45,.08,.05),edge*hurt*.85);
      float fr=n21(v*vec2(26.,16.))*.5+n21(v*vec2(70.,44.))*.35+n21(v*170.)*.15; float ice=smoothstep(.40,.92,e+fr*.34-.18+cold*.16)*cold; col=mix(col,vec3(.62,.70,.76)*(.18+l*1.4)+vec3(.02,.03,.04),ice*.72);
      col*=1.-hide*smoothstep(.16,.34,abs(v.y-.52+n21(vec2(v.x*7.,2.))*.05))*.97;
      col=pow(max(col,0.),vec3(1./gamma)); float g=h21(gl_FragCoord.xy+fract(time)*vec2(911.,373.))-.5; col+=g*grain*(.032+.018*night)*(1.-.6*l); col*=fade; col+=(h21(gl_FragCoord.xy+17.3)+h21(gl_FragCoord.xy+91.7)-1.)/255.; gl_FragColor=vec4(col,1.); }` });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat); m.frustumCulled = false; this.scene.add(m);
  }
  /** The picture is always drawn into the same full-size buffer. A lower scale just uses less of it, so changing it costs nothing. */
  resize(w: number, h: number) { const W = this.w = Math.max(2, w), H = this.h = Math.max(2, h); if (this.target && this.target.width === W && this.target.height === H) { this.fit(); return; } this.target?.depthTexture?.dispose(); this.target?.dispose(); this.target = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: this.q.msaa, depthTexture: new THREE.DepthTexture(W, H, THREE.UnsignedIntType) }); this.mat.uniforms.c.value = this.target.texture; this.mat.uniforms.d.value = this.target.depthTexture; this.air?.resize(W, H); this.fit(); }
  /** Size of the part that is drawn, in pixels. */
  vw = 1; vh = 1; private fit() { const t = this.target; this.vw = Math.max(2, Math.round(this.w * this.scale)); this.vh = Math.max(2, Math.round(this.h * this.scale)); t.viewport.set(0, 0, this.vw, this.vh); t.scissor.set(0, 0, this.vw, this.vh); t.scissorTest = true; const u = this.mat.uniforms; u.res.value.set(this.vw, this.vh); u.k.value.set(this.vw / this.w, this.vh / this.h); u.sharp.value = this.scale > 0.95 ? 0 : 0.05 + (1 - this.scale) * 0.3; }
  setScale(s: number) { if (Math.abs(s - this.scale) < 0.02) return; this.scale = s; this.fit(); }
  render(scene: THREE.Scene, cam: THREE.PerspectiveCamera, t: number) { const u = this.mat.uniforms; u.time.value = t % 97; u.near.value = cam.near; u.far.value = cam.far; u.tanY.value = Math.tan(cam.fov * Math.PI / 360); this.r.setRenderTarget(this.target); this.r.render(scene, cam); const v = this.air; u.vOn.value = v?.on ? 1 : 0; if (v?.on) { v.render(cam, this.target.depthTexture!, this.w, this.h, this.vw, this.vh); u.va.value = v.texture; v.part(this.vw, this.vh, u.vk.value); u.vp.value.set(Math.ceil(this.vw / v.size), Math.ceil(this.vh / v.size)); } this.r.setRenderTarget(null); this.r.render(this.scene, this.cam); }
}
/** Keeps the world behind the hands: the world uses the back 60% of the depth range, hands use the front. */
export const DEPTH_WORLD = 0.4;
