/** The last step of every frame: contact shading, tone, color, grain, screen edges and dithering. */
import * as THREE from 'three';
import type { Quality } from './kit';
const VERT = 'varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }';
export class Post {
  target!: THREE.WebGLRenderTarget; mat: THREE.ShaderMaterial; private scene = new THREE.Scene(); private cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); scale = 1; private w = 1; private h = 1;
  constructor(private r: THREE.WebGLRenderer, private q: Quality) {
    this.mat = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, defines: q.ao ? { AO: q.level === 'high' ? 12 : 7 } : {}, uniforms: { c: { value: null }, d: { value: null }, res: { value: new THREE.Vector2() }, time: { value: 0 }, exposure: { value: 1 }, gamma: { value: 1 }, hurt: { value: 0 }, cold: { value: 0 }, dead: { value: 0 }, grain: { value: 1 }, fade: { value: 1 }, near: { value: 0.05 }, far: { value: 400 }, tanY: { value: 0.6 }, night: { value: 0 }, hide: { value: 0 } }, vertexShader: VERT,
      fragmentShader: `varying vec2 v; uniform sampler2D c; uniform highp sampler2D d; uniform vec2 res; uniform float time,exposure,gamma,hurt,cold,dead,grain,fade,near,far,tanY,night,hide;
      float h21(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
      float n21(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
      float lin(float z){ return near*far/(far-z*(far-near)); }
      vec3 tone(vec3 x){ x*=.72; return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
      void main(){ vec2 uv=v; float e=length((v-.5)*vec2(1.,.92)); vec3 col=texture2D(c,uv).rgb;
      #ifdef AO
      { vec2 u0=(floor(uv*res)+.5)/res; float z0=texture2D(d,u0).r; if(z0>.42){ float z=lin((z0-.4)/.6); if(z<45.){ float rad=.42/(z*tanY*2.); rad=clamp(rad,.003,.11); float a0=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.2831; float oc=0.,wt=0.; vec2 asp=vec2(res.y/res.x,1.); vec2 px=1./res; float zx=lin((texture2D(d,u0+vec2(px.x,0.)).r-.4)/.6)-lin((texture2D(d,u0-vec2(px.x,0.)).r-.4)/.6); float zy=lin((texture2D(d,u0+vec2(0.,px.y)).r-.4)/.6)-lin((texture2D(d,u0-vec2(0.,px.y)).r-.4)/.6); vec2 grd=vec2(zx,zy)/(2.*px); grd=clamp(grd,-z*14.,z*14.);
        for(int i=0;i<AO;i++){ float f=(float(i)+.5)/float(AO); float a=a0+float(i)*2.39996; vec2 o=vec2(cos(a),sin(a))*asp*rad*sqrt(f); o=(floor((u0+o)*res)+.5)/res-u0; float s=lin((texture2D(d,u0+o).r-.4)/.6); float plane=z+dot(grd,o); float dz=plane-s; float w=1.-smoothstep(.35,1.1,dz); oc+=smoothstep(.012*z*.25+.012,.16,dz)*w; wt+=1.; } col*=1.-.78*pow(oc/wt,.85)*smoothstep(45.,25.,z); } } }
      #endif
      col*=exposure; float l=dot(col,vec3(.2126,.7152,.0722)); col=mix(col,vec3(l)*vec3(.8,.95,1.2),night*(1.-smoothstep(.0,.16,l))*.55); col=tone(col); l=dot(col,vec3(.3,.59,.11)); col=mix(vec3(l),col,.88-dead*.7);
      col=pow(col,vec3(1./2.2)); col=mix(col,col*col*(3.-2.*col),.12);
      float vg=1.-smoothstep(.42,.98,e)*.46; col*=vg;
      float edge=smoothstep(.34,.78,e+n21(v*vec2(9.,6.)+time*.13)*.13); col=mix(col,vec3(.12,.008,.004)+col*vec3(.45,.08,.05),edge*hurt*.85);
      float fr=n21(v*vec2(26.,16.))*.5+n21(v*vec2(70.,44.))*.35+n21(v*170.)*.15; float ice=smoothstep(.40,.92,e+fr*.34-.18+cold*.16)*cold; col=mix(col,vec3(.62,.70,.76)*(.18+l*1.4)+vec3(.02,.03,.04),ice*.72);
      col*=1.-hide*smoothstep(.16,.34,abs(v.y-.52+n21(vec2(v.x*7.,2.))*.05))*.97;
      col=pow(max(col,0.),vec3(1./gamma)); float g=h21(gl_FragCoord.xy+fract(time)*vec2(911.,373.))-.5; col+=g*grain*(.032+.018*night)*(1.-.6*l); col*=fade; col+=(h21(gl_FragCoord.xy+17.3)+h21(gl_FragCoord.xy+91.7)-1.)/255.; gl_FragColor=vec4(col,1.); }` });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat); m.frustumCulled = false; this.scene.add(m);
  }
  resize(w: number, h: number) { this.w = w; this.h = h; const W = Math.max(2, Math.round(w * this.scale)), H = Math.max(2, Math.round(h * this.scale)); if (this.target && this.target.width === W && this.target.height === H) return; this.target?.depthTexture?.dispose(); this.target?.dispose(); this.target = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: this.q.msaa, depthTexture: new THREE.DepthTexture(W, H, THREE.UnsignedIntType) }); this.mat.uniforms.c.value = this.target.texture; this.mat.uniforms.d.value = this.target.depthTexture; this.mat.uniforms.res.value.set(W, H); }
  setScale(s: number) { if (Math.abs(s - this.scale) < 0.02) return; this.scale = s; this.resize(this.w, this.h); }
  render(scene: THREE.Scene, cam: THREE.PerspectiveCamera, t: number) { const u = this.mat.uniforms; u.time.value = t % 97; u.near.value = cam.near; u.far.value = cam.far; u.tanY.value = Math.tan(cam.fov * Math.PI / 360); this.r.setRenderTarget(this.target); this.r.render(scene, cam); this.r.setRenderTarget(null); this.r.render(this.scene, this.cam); }
}
/** Keeps the world behind the hands: the world uses the back 60% of the depth range, hands use the front. */
export const DEPTH_WORLD = 0.4;
