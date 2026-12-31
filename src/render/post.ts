/** The last step of every frame: contact shading, tone, color, grain, screen edges and dithering. */
import * as THREE from 'three';
import type { Quality } from './kit';
import { BEND, type Volume } from './volume';
const VERT = 'varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }';
export class Post {
  target!: THREE.WebGLRenderTarget; mat: THREE.ShaderMaterial; private scene = new THREE.Scene(); private cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); scale = 1; /** The lit air, on devices that can draw it. */ air: Volume | null = null; private w = 1; private h = 1;
  private get has(): Record<string, number> { return { ...(this.q.ao ? { AO: this.q.level === 'high' ? 12 : 8, BLOOM: 1 } : {}), ...(this.q.level === 'high' ? { GI: 8 } : {}) }; }
  constructor(private r: THREE.WebGLRenderer, private q: Quality) {
    this.mat = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, defines: { VBEND: (1 / BEND).toFixed(5), ...this.has }, uniforms: { c: { value: null }, d: { value: null }, res: { value: new THREE.Vector2() }, k: { value: new THREE.Vector2(1, 1) }, sharp: { value: 0 }, time: { value: 0 }, exposure: { value: 1 }, gamma: { value: 1 }, hurt: { value: 0 }, cold: { value: 0 }, dead: { value: 0 }, grain: { value: 1 }, fade: { value: 1 }, near: { value: 0.05 }, far: { value: 400 }, tanY: { value: 0.6 }, night: { value: 0 }, hide: { value: 0 }, va: { value: null }, vg4: { value: new THREE.Vector4(1, 1, 1, 1) }, vfar: { value: 1 }, vOn: { value: 0 }, fear: { value: 0 }, split: { value: 0 }, sunV: { value: new THREE.Vector3(0, 1, 0) }, sunK: { value: 0 }, bloom: { value: null }, bloomK: { value: 0 }, lean: { value: 0 }, tunnel: { value: 0 }, ao: { value: null }, zh: { value: null }, hr: { value: new THREE.Vector2(1, 1) } }, vertexShader: VERT,
      fragmentShader: `varying vec2 v; uniform sampler2D c; uniform highp sampler2D d; uniform vec2 res,k; uniform float sharp,time,exposure,gamma,hurt,cold,dead,grain,fade,near,far,tanY,night,hide; uniform sampler2D va; uniform vec4 vg4; uniform float vfar; uniform float vOn,fear,split,sunK,bloomK; uniform vec3 sunV; uniform sampler2D bloom; uniform float lean,tunnel; uniform sampler2D ao; uniform highp sampler2D zh; uniform vec2 hr;
      float h21(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
      float n21(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
      float lin(float z){ return near*far/(far-z*(far-near)); }
      vec3 tone(vec3 x){ x*=.72; return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
      vec4 C(vec2 u){ return texture2D(c,clamp(u,.5/res,1.-.5/res)*k); } float D(vec2 u){ return texture2D(d,clamp(u,.5/res,1.-.5/res)*k).r; }
      vec4 box_(vec2 u,float i){ float y=floor(i/vg4.z+.001); return texture2D(va,(u+vec2(i-y*vg4.z,y)*vg4.xy)/vec2(textureSize(va,0))); }
      void main(){ vec2 uv=v; float e=length((v-.5)*vec2(1.,.92)); vec2 off=v-.5; uv=.5+off*(1.-fear*.05*(1.-dot(off,off)*2.)); vec3 col=C(uv).rgb; float sp=split*.011+fear*.0022; if(sp>.0004){ vec2 o=off*dot(off,off)*4.*sp; col.r=C(uv+o).r; col.b=C(uv-o).b; }
      if(sharp>.01&&sp<.0004){ vec2 p=1./res; vec3 a=C(uv+vec2(p.x,0.)).rgb,b=C(uv-vec2(p.x,0.)).rgb,u=C(uv+vec2(0.,p.y)).rgb,w=C(uv-vec2(0.,p.y)).rgb; vec3 lo=min(col,min(min(a,b),min(u,w))),hi=max(col,max(max(a,b),max(u,w))); col=clamp(col+(col*4.-a-b-u-w)*sharp,lo,hi); }
      // Contact shading and bounced light come from a half-size picture. Each pixel only takes from neighbors at its own depth, so edges stay sharp.
      #ifdef AO
      { float z0=D((floor(uv*res)+.5)/res); if(z0>.42&&lean<1.5&&hr.x>1.5){ float z=lin((z0-.4)/.6); if(z<45.){ vec2 p_=uv*hr-.5, b_=floor(p_), f_=p_-b_; vec4 a_=vec4(0.); float w_=0.; for(int i=0;i<4;i++){ vec2 o=vec2(float(i&1),float(i>>1)); ivec2 q=ivec2(clamp(b_+o,vec2(0.),hr-1.)); vec2 l=mix(1.-f_,f_,o); float w=(l.x*l.y+.02)/(.012*z+.004+abs(texelFetch(zh,q,0).r-z)); a_+=texelFetch(ao,q,0)*w; w_+=w; } a_/=w_; col*=a_.a; 
        #ifdef GI
        if(lean<.5){ vec3 own=col/max(max(col.r,max(col.g,col.b)),.0008); col+=own*(.25+.75*own)*a_.rgb; }
        #endif
      } } }
      #endif
      // The lit air is kept in a grid of boxes. Each pixel reads it at its own depth.
      if(vOn>.0){ float z0=D(uv); float z=z0<.4?.0:lin((z0-.4)/.6); float w=min(vg4.w,vg4.w*pow(z/vfar,VBEND)); float k0=floor(w); vec2 u=clamp(uv*vg4.xy,vec2(.5),vg4.xy-.5); vec4 A=k0<.5?vec4(0.,0.,0.,1.):box_(u,k0-1.), B=box_(u,min(k0,vg4.w-1.)); vec4 s=mix(A,B,w-k0); s=mix(vec4(0.,0.,0.,1.),s,vOn); col=col*s.a+s.rgb; }
      #ifdef BLOOM
      if(lean<.5&&bloomK>0.) col=mix(col,texture2D(bloom,v).rgb,bloomK);
      #endif
      col*=exposure; float l=dot(col,vec3(.2126,.7152,.0722)); col=mix(col,vec3(l)*vec3(.8,.95,1.2),night*(1.-smoothstep(.0,.16,l))*.55); col=tone(col); l=dot(col,vec3(.3,.59,.11)); col=mix(vec3(l),col,mix(1.08,.9,night)-dead*.75); col*=mix(vec3(.965,.995,1.05),vec3(1.035,1.,.95),smoothstep(.05,.6,l));
      col=pow(col,vec3(1./2.2)); col=mix(col,col*col*(3.-2.*col),.12);
      float vg=1.-smoothstep(.42-fear*.14,.98-fear*.16,e)*(.46+fear*.4); col*=vg; if(tunnel>.004) col*=1.-tunnel*smoothstep(.62-tunnel*.38,.7-tunnel*.2,e);
      float edge=smoothstep(.34,.78,e+n21(v*vec2(9.,6.)+time*.13)*.13); col=mix(col,vec3(.12,.008,.004)+col*vec3(.45,.08,.05),edge*hurt*.85);
      float fr=n21(v*vec2(26.,16.))*.5+n21(v*vec2(70.,44.))*.35+n21(v*170.)*.15; float ice=smoothstep(.40,.92,e+fr*.34-.18+cold*.16)*cold; col=mix(col,vec3(.62,.70,.76)*(.18+l*1.4)+vec3(.02,.03,.04),ice*.72);
      col*=1.-hide*smoothstep(.16,.34,abs(v.y-.52+n21(vec2(v.x*7.,2.))*.05))*.97;
      col=pow(max(col,0.),vec3(1./gamma)); float g=h21(gl_FragCoord.xy+fract(time)*vec2(911.,373.))-.5; col+=g*grain*(.017+.033*night)*(1.-.6*l); col*=fade; col+=(h21(gl_FragCoord.xy+17.3)+h21(gl_FragCoord.xy+91.7)-1.)/255.; gl_FragColor=vec4(col,1.); }` });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat); m.frustumCulled = false; this.scene.add(m);
  }
  /** The picture is always drawn into the same full-size buffer. A lower scale just uses less of it, so changing it costs nothing. */
  resize(w: number, h: number) { const W = this.w = Math.max(2, w), H = this.h = Math.max(2, h); if (this.target && this.target.width === W && this.target.height === H) { this.fit(); return; } this.target?.depthTexture?.dispose(); this.target?.dispose(); this.target = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: this.q.msaa, depthTexture: new THREE.DepthTexture(W, H, THREE.UnsignedIntType) }); this.mat.uniforms.c.value = this.target.texture; this.mat.uniforms.d.value = this.target.depthTexture; this.air?.resize(W, H); if (this.q.ao) { this.aoMat.defines = this.has; const half = (type: THREE.TextureDataType, format: THREE.PixelFormat) => new THREE.WebGLRenderTarget(Math.ceil(W / 2), Math.ceil(H / 2), { type, format, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); this.zh?.dispose(); this.ao?.dispose(); this.zh = half(THREE.FloatType, THREE.RedFormat); this.ao = half(THREE.HalfFloatType, THREE.RGBAFormat); for (const g of this.glow) g.dispose(); this.glow = [4, 8, 16, 32, 64].map((n) => new THREE.WebGLRenderTarget(Math.max(2, W / n | 0), Math.max(2, H / n | 0), { type: THREE.HalfFloatType, depthBuffer: false })); } this.fit(); }
  /** Size of the part that is drawn, in pixels. */
  vw = 1; vh = 1; private fit() { const t = this.target; this.vw = Math.max(2, Math.round(this.w * this.scale)); this.vh = Math.max(2, Math.round(this.h * this.scale)); t.viewport.set(0, 0, this.vw, this.vh); t.scissor.set(0, 0, this.vw, this.vh); t.scissorTest = true; const u = this.mat.uniforms; u.res.value.set(this.vw, this.vh); u.k.value.set(this.vw / this.w, this.vh / this.h); u.sharp.value = this.scale > 0.95 ? 0 : 0.05 + (1 - this.scale) * 0.3; }
  setScale(s: number) { if (Math.abs(s - this.scale) < 0.02) return; this.scale = s; this.fit(); }
  /** How much the Auto preset has given up. */ lean = 0; /** What the player turned off. */ off = { glow: false, haze: false, contact: false };
  render(scene: THREE.Scene, cam: THREE.PerspectiveCamera, t: number) { const u = this.mat.uniforms; u.time.value = t % 97; u.near.value = cam.near; u.far.value = cam.far; u.tanY.value = Math.tan(cam.fov * Math.PI / 360); this.r.setRenderTarget(this.target); this.r.render(scene, cam); const v = this.air; u.lean.value = this.lean; const airy = !!v?.on && this.lean < 2 && !this.off.haze; if (this.off.glow) u.bloomK.value = 0; u.vOn.value = airy ? v!.k : 0; if (airy && v) { v.render(cam); u.va.value = v.texture; v.grid(u.vg4.value, u.vfar); } const touch = !!this.ao && this.lean < 2 && !this.off.contact; if (this.glow.length && this.lean < 1 && (!this.off.glow || touch && this.q.level === 'high')) this.spread(); if (touch) this.contact(cam); else u.hr.value.set(1, 1); this.r.setRenderTarget(null); this.r.render(this.scene, this.cam); }
  private glow: THREE.WebGLRenderTarget[] = []; private down = this.step(`vec4 s=texture2D(c,(v+px)*k)+texture2D(c,(v-px)*k)+texture2D(c,(v+vec2(px.x,-px.y))*k)+texture2D(c,(v+vec2(-px.x,px.y))*k); s=min(s*.25,vec4(24.)); gl_FragColor=s;`, false); private up = this.step(`vec4 s=texture2D(c,v)*4.; s+=(texture2D(c,v+vec2(px.x,0.))+texture2D(c,v-vec2(px.x,0.))+texture2D(c,v+vec2(0.,px.y))+texture2D(c,v-vec2(0.,px.y)))*2.; s+=texture2D(c,v+px)+texture2D(c,v-px)+texture2D(c,v+vec2(px.x,-px.y))+texture2D(c,v+vec2(-px.x,px.y)); gl_FragColor=vec4(s.rgb/16.,.62);`, true); private pane = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); private stage = new THREE.Scene();
  /** Half-size depth in meters: 0 for the hands. */ private zh: THREE.WebGLRenderTarget | null = null; private ao: THREE.WebGLRenderTarget | null = null;
  private zMat = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { d: { value: null }, near: { value: 0.05 }, far: { value: 400 } }, vertexShader: VERT, fragmentShader: 'uniform highp sampler2D d; uniform float near,far; void main(){ float z=texelFetch(d,ivec2(gl_FragCoord.xy)*2,0).r; gl_FragColor=vec4(z<.42?0.:near*far/(far-(z-.4)/.6*(far-near)),0.,0.,1.); }' });
  private aoMat = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { zh: { value: null }, hr: { value: new THREE.Vector2(1, 1) }, tanY: { value: 0.6 }, lean: { value: 0 }, sunK: { value: 0 }, sunV: { value: new THREE.Vector3(0, 1, 0) }, bloom: { value: null } }, vertexShader: VERT, fragmentShader: `uniform highp sampler2D zh; uniform sampler2D bloom; uniform vec2 hr; uniform float tanY,lean,sunK; uniform vec3 sunV;
    float Z(vec2 u){ return texelFetch(zh,ivec2(clamp(u*hr,vec2(0.),hr-1.)),0).r; }
    void main(){ vec2 u0=gl_FragCoord.xy/hr; float z=Z(u0); gl_FragColor=vec4(0.,0.,0.,1.); if(z<=0.||z>45.) return; float rad=clamp(.42/(z*tanY*2.),.003,.11), a0=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.2831, oc=0.; vec2 asp=vec2(hr.y/hr.x,1.), px=1./hr;
      // The flatter of the two sides tells which way the surface leans, so edges do not get dark rims.
      float zl=z-Z(u0-vec2(px.x,0.)), zr=Z(u0+vec2(px.x,0.))-z, zd=z-Z(u0-vec2(0.,px.y)), zu=Z(u0+vec2(0.,px.y))-z; vec2 grd=vec2(abs(zl)<abs(zr)?zl:zr,abs(zd)<abs(zu)?zd:zu)/px; grd=clamp(grd,-z*14.,z*14.);
      for(int i=0;i<AO;i++){ float f=(float(i)+.5)/float(AO), a=a0+float(i)*2.39996; vec2 o=vec2(cos(a),sin(a))*asp*rad*sqrt(f); o=(floor((u0+o)*hr)+.5)*px-u0; float s=Z(u0+o); if(s<=0.) continue; float dz=z+dot(grd,o)-s, w=1.-smoothstep(.35,1.1,dz); oc+=smoothstep(.012*z*.25+.012,.16,dz)*w; } float k=1.-.78*pow(oc/float(AO),.85)*smoothstep(45.,25.,z);
      // Light bouncing between things: looks around for lit surfaces that stand in front of this one and takes on some of their color.
      #ifdef GI
      if(lean<.5){ vec3 gi=vec3(0.); float r2=clamp(1.1/(z*tanY*2.),.01,.24); for(int i=0;i<GI;i++){ float f=(float(i)+.5)/float(GI), a=a0*1.7+float(i)*2.39996; vec2 o=vec2(cos(a),sin(a))*asp*r2*sqrt(f), q=u0+o; if(q.x<0.||q.y<0.||q.x>1.||q.y>1.) continue; float s=Z(q); if(s<=0.) continue; float dz=z+dot(grd,o)-s; gi+=textureLod(bloom,q,0.).rgb*smoothstep(.02,.3,dz)*(1.-smoothstep(1.,2.2,dz)); } gl_FragColor.rgb=gi/float(GI)*.55*smoothstep(45.,25.,z); }
      #endif
      // Small shadows the big shadow map is too coarse for: walks a hand's length toward the sun and looks for something in the way.
      if(lean<.5&&sunK>.02&&z<30.){ vec2 ta=vec2(tanY*hr.x/hr.y,tanY); vec3 P=vec3((u0*2.-1.)*ta*z,-z); float len=.16+z*.022, j=fract(a0*.159155+.37), sh=0.; for(int i=0;i<8;i++){ float t=(float(i)+j+.25)/8.; vec3 q=P+sunV*len*t; if(q.z>-.3) break; vec2 w=q.xy/(-q.z*ta)*.5+.5; if(w.x<0.||w.y<0.||w.x>1.||w.y>1.) break; float s=Z(w); if(s<=0.) continue; float df=-q.z-s; if(df>.008+z*.0025&&df<.12+z*.02){ sh=1.-t*.6; break; } } k*=1.-sh*sunK*.55*smoothstep(30.,18.,z); } gl_FragColor.a=k; }` });
  /** Contact shading, bounced light and small shadows, at half size: a quarter of the work. */
  private contact(cam: THREE.PerspectiveCamera) {
    const r = this.r, p = this.pane, zh = this.zh!, ao = this.ao!, w = Math.ceil(this.vw / 2), h = Math.ceil(this.vh / 2), auto = r.autoClear, u = this.aoMat.uniforms, f = this.mat.uniforms; if (!p.parent) { p.frustumCulled = false; this.stage.add(p); } r.autoClear = false; for (const t of [zh, ao]) { t.viewport.set(0, 0, w, h); t.scissor.set(0, 0, w, h); t.scissorTest = true; }
    this.zMat.uniforms.d.value = this.target.depthTexture; this.zMat.uniforms.near.value = cam.near; this.zMat.uniforms.far.value = cam.far; p.material = this.zMat; r.setRenderTarget(zh); r.render(this.stage, this.cam);
    u.zh.value = f.zh.value = zh.texture; f.ao.value = ao.texture; (u.hr.value as THREE.Vector2).set(w, h); (f.hr.value as THREE.Vector2).set(this.vw / 2, this.vh / 2); u.tanY.value = f.tanY.value; u.lean.value = this.lean; u.sunK.value = f.sunK.value; u.sunV.value = f.sunV.value; u.bloom.value = this.glow[0].texture; p.material = this.aoMat; r.setRenderTarget(ao); r.render(this.stage, this.cam); r.autoClear = auto;
  }
  private step(body: string, mixed: boolean) { return new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, transparent: mixed, uniforms: { c: { value: null }, px: { value: new THREE.Vector2() }, k: { value: new THREE.Vector2(1, 1) } }, vertexShader: VERT, fragmentShader: `varying vec2 v; uniform sampler2D c; uniform vec2 px,k; void main(){ ${body} }` }); }
  /** Bright things glow a little, like they do in a lens or an eye: the picture is shrunk step by step and laid back over itself. */
  private spread() {
    const r = this.r, p = this.pane, g = this.glow, auto = r.autoClear; if (!p.parent) { p.frustumCulled = false; this.stage.add(p); } r.autoClear = false; p.material = this.down; let from = this.target.texture, fw = this.vw, fh = this.vh; this.down.uniforms.k.value.set(this.vw / this.w, this.vh / this.h);
    for (const t of g) { this.down.uniforms.c.value = from; this.down.uniforms.px.value.set(1 / fw, 1 / fh); r.setRenderTarget(t); r.render(this.stage, this.cam); from = t.texture; fw = t.width; fh = t.height; this.down.uniforms.k.value.set(1, 1); }
    p.material = this.up; for (let i = g.length - 1; i > 0; i--) { this.up.uniforms.c.value = g[i].texture; this.up.uniforms.px.value.set(1 / g[i].width, 1 / g[i].height); r.setRenderTarget(g[i - 1]); r.render(this.stage, this.cam); } r.autoClear = auto; this.mat.uniforms.bloom.value = g[0].texture;
  }
}
/** Keeps the world behind the hands: the world uses the back 60% of the depth range, hands use the front. */
export const DEPTH_WORLD = 0.4;
