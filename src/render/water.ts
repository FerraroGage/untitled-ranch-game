/** The stock pond. Ripples run with the wind, build up toward the far shore, and gusts cross it as dark ruffled patches, the way they do on real water. */
import * as THREE from 'three';
import { CREEKS, POND, lakeEdge, shoreEdge } from '../sim/layout';
import { type Kit, patch } from './kit';
import { SKY } from './sky';
export function makeWater(kit: Kit, sky: Record<string, THREE.IUniform>) {
  // A sheet that follows the shoreline. It is flat, and everything on it is worked out per pixel, so a few triangles do.
  const N = 160, M = 3, pos: number[] = [], idx: number[] = []; for (let i = 0; i < N; i++) { const a = i / N * 6.28318; let R = 6; while (shoreEdge(POND.x + Math.cos(a) * R, POND.z + Math.sin(a) * R) < 0.7) R += 0.1; for (let k = 0; k <= M; k++) { const f = 1 - (1 - k / M) ** 1.3; pos.push(POND.x + Math.cos(a) * R * f, POND.y, POND.z + Math.sin(a) * R * f); } }
  for (let i = 0; i < N; i++) for (let k = 0; k < M; k++) { const a = i * (M + 1) + k, b = ((i + 1) % N) * (M + 1) + k; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.setIndex(idx); g.computeBoundingSphere();
  const push = { value: [new THREE.Vector4(0, -99, 0, 0), new THREE.Vector4(0, -99, 0, 0)] }, low = kit.q.level === 'low';
  // Eight wave trains fanned around the wind. Each moves at the speed real ripples of its length do, and short ones only show up in gusts.
  const waves = Array.from({ length: low ? 5 : 9 }, (_, i, ) => { const L = 1.9 * Math.pow(low ? 0.56 : 0.7, i), k = 6.2832 / L, a = [0.1, -0.5, 0.62, -0.18, 0.95, -0.85, 0.35, -1.15, 0.7][i], x = 0.882 * Math.cos(a) - 0.471 * Math.sin(a), z = 0.471 * Math.cos(a) + 0.882 * Math.sin(a); return `if(px<${(L * 0.5).toFixed(3)}){ vec2 dr=vec2(${x.toFixed(3)},${z.toFixed(3)}); float ph=dot(p+wp*${(0.9 / (i + 1.5) + 0.1).toFixed(3)},dr)*${k.toFixed(3)}-uTime*${Math.sqrt(9.8 * k + 0.000074 * k ** 3).toFixed(3)}+${(i * 2.4).toFixed(1)}; float am=${(0.062 * Math.pow(0.93, i)).toFixed(4)}*mix(1.,ru,${Math.min(1, 0.25 + i * 0.12).toFixed(2)})*(1.-smoothstep(${(L * 0.16).toFixed(3)},${(L * 0.5).toFixed(3)},px)); s+=dr*cos(ph)*am*en; lost+=${(0.062 * Math.pow(0.93, i)).toFixed(4)}*en-am*en; } else lost+=${(0.062 * Math.pow(0.93, i)).toFixed(4)}*en;`; }).join('\n');
  const m = patch(new THREE.MeshStandardMaterial({ color: 0x000000, roughness: 0.07, metalness: 0, transparent: true, depthWrite: false }), { key: 'water' + kit.q.level, wet: false, wind: true, uniforms: { ...sky, uPush: push }, vert: '', fragPars: `uniform float uRain; uniform vec4 uPush[2]; float wDeep,wFres,wFoam; vec2 wS; ${SKY}
    vec2 ring_(vec2 p,float sc,float sd){ vec2 c=floor(p*sc),f=fract(p*sc)-.5; float h=h1_(c+sd),t=fract(uTime*(.9+h*.5)+h*9.); float n=h1_(c+sd+floor(uTime*(.9+h*.5)+h*9.)*3.7); vec2 q=f-(vec2(h1_(c+n*31.),h1_(c+n*57.))-.5)*.5; float r=length(q),w=r-t*.3; return step(n,uRain*1.5)*normalize(q+.0001)*sin(w*70.)*exp(-w*w*1400.)*(1.-t)*(1.-t)*.8; }`,
    frag: `vec2 p=vWP.xz; float bed=texture2D(uHeight,(p+240.)/480.).r; wDeep=vWP.y-bed; // The edge moves: every few seconds a low wave runs up the bank and slides back.
      float px=max(length(dFdx(p)),length(dFdy(p))); float lapN=vn_(p*.22)*6.28, lap=.5+.5*sin(uTime*.95+lapN+vn_(p*.9)*1.3); wDeep+=(lap-.55)*.05; if(wDeep<.002) discard;
      float gu=gust_(p); float fetch=smoothstep(-${POND.r.toFixed(1)},${POND.r.toFixed(1)},dot(p-vec2(${POND.x}.,${POND.z}.),WD)); float en=(.1+gu*1.05)*mix(.4,1.15,fetch)*smoothstep(0.,.35,wDeep+.08); float ru=smoothstep(.15,.85,gu+(vn_(p*.8-uBlow*.35)-.5)*.5);
      vec2 wp=vec2(vn_(p*.55-uBlow*.06),vn_(p*.55+31.-uBlow*.05))*2.; vec2 s=vec2(0.); float lost=0.;
      ${waves}
      if(uRain>.02&&px<.12){ s+=(ring_(p,3.4,0.)+ring_(p+.37,5.1,5.))*(1.-smoothstep(.03,.12,px)); }
      // Rings around legs in the water.
      for(int i=0;i<2;i++){ vec4 u=uPush[i]; vec2 q=p-u.xz; float r=length(q); if(u.w>0.&&r<5.) s+=q/max(r,.05)*sin(r*17.-uTime*11.)*.3*u.w*exp(-r*1.1)*smoothstep(.12,.3,r); }
      wS=s; vec3 body=mix(vec3(.05,.047,.03),vec3(.0065,.0125,.0115),smoothstep(.0,.8,wDeep));
      // Foam: a broken line at the very edge, and one or two low crests that roll in over the shallows.
      wFoam=0.; if(px<.35&&wDeep<.45){ float br=vn_(p*3.1+s*.6)*.6+vn_(p*8.3-uBlow*.1)*.4, roll=fract(wDeep*4.6+uTime*.15+lapN*.16+vn_(p*.35)*.5), crest=smoothstep(.8,.97,roll)*smoothstep(1.,.985,roll)*smoothstep(.42,.12,wDeep)*(.35+en); wFoam=max(smoothstep(.05,.008,wDeep)*(.35+.65*lap),crest)*smoothstep(.36,.66,br)*smoothstep(.35,.1,px); }
      // Light bent by the ripples draws a bright net on the bottom of the shallows.
      if(px<.08&&wDeep<.7){ vec2 q=p*2.1+s*.35; float a=sin(q.x+1.7*sin(q.y*.9+uTime*.7)),b=sin(q.y*1.1+1.6*sin(q.x*1.1-uTime*.6)),n=pow(max(0.,1.-abs(a+b)*.62),5.); body+=vec3(.16,.17,.11)*n*smoothstep(.7,.15,wDeep)*smoothstep(.02,.12,wDeep)*(1.-px/.08); } body*=.22+.75*smoothstep(-.22,.3,dot(s,normalize(cameraPosition.xz-p))); diffuseColor.rgb=body; float edge=smoothstep(.0,.05,wDeep); diffuseColor.a=mix(.1,.97,smoothstep(.0,.72,wDeep))*edge; diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.42,.44,.43),wFoam); diffuseColor.a=max(diffuseColor.a,wFoam*.85);`,
    normalFrag: `vec3 wn=normalize(vec3(-wS.x,1.,-wS.y)); vec3 ev=normalize(cameraPosition-vWP); float px2=max(length(dFdx(vWP.xz)),length(dFdy(vWP.xz))); roughnessFactor=clamp(.13+lost*1.1,.13,.45); normal=normalize((viewMatrix*vec4(wn,0.)).xyz);
      // Seen flat, water is a mirror; seen from above, you look into it. Waves too small to draw still tilt the mirror, so they darken and blur it.
      float cs=clamp(dot(wn,ev),0.,1.); wFres=(.02+.9*pow(1.-cs,5.)/(1.+lost*9.))*.86; vec3 rf=reflect(-ev,wn); rf.y=abs(rf.y)+lost*.12; rf=normalize(rf);
      vec3 sk=skyLow_(rf,2.5+lost*14.); float az=atan(rf.z,rf.x)*9.; float top=.075+.075*vn_(vec2(az,3.))+.06*vn_(vec2(az*4.3,9.))+.03*vn_(vec2(az*13.,1.)); float tree=1.-smoothstep(top-.012-lost*.1,top+.012+lost*.1,rf.y); sk=mix(sk,mix(uFogC*.55,uFogC*.9,smoothstep(0.,top,rf.y)*.6),tree*.8);
      totalEmissiveRadiance+=sk*(1.-wFoam*.8)*wFres*gSky_(vWP.xz); diffuseColor.a=max(diffuseColor.a,min(1.,wFres*1.6)*smoothstep(0.,.05,wDeep));`.replace('*gSky_(vWP.xz)', '') });
  const mesh = new THREE.Mesh(g, m); mesh.receiveShadow = true; mesh.renderOrder = 2; mesh.name = 'pond';
  return { mesh, update(feet: THREE.Vector3 | null, moving: number, rake: THREE.Vector3 | null, rakeMoving: number) { const P = push.value; if (feet) P[0].set(feet.x, feet.y, feet.z, moving); else P[0].w = 0; if (rake) P[1].set(rake.x, rake.y, rake.z, rakeMoving); else P[1].w = 0; } };
}
/** The creeks: one narrow sheet each that runs downhill. Ripples move with the water, faster and whiter where the ground drops. */
export function makeCreeks(kit: Kit, sky: Record<string, THREE.IUniform>) {
  const group = new THREE.Group(), low = kit.q.level === 'low'; group.name = 'creeks';
  const m = patch(new THREE.MeshStandardMaterial({ color: 0x000000, roughness: 0.1, metalness: 0, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -6 }), { key: 'creek' + kit.q.level, wet: false, wind: true, uniforms: { ...sky }, vertPars: 'attribute vec4 run; varying vec4 vRun; attribute vec2 way; varying vec2 vWay;', vert: 'vRun=run; vWay=way;', fragPars: `uniform float uRain; varying vec4 vRun; varying vec2 vWay; float cFoam,cFres; vec2 cS; ${SKY}`,
    frag: `float across=vRun.x,along=vRun.y,drop=vRun.z; float px=max(length(dFdx(vWP.xz)),length(dFdy(vWP.xz))); vec2 q=vec2(across*vRun.w,along); float sp=.55+drop*3.2; cS=vec2(0.); float soft=1.-smoothstep(.05,.3,px);
      for(int i=0;i<${low ? 2 : 4};i++){ float f=4.1*pow(1.75,float(i)),am=.3/(1.+float(i)*.45)*(.55+drop*2.); vec2 d_=normalize(vec2(sin(float(i)*2.4+.7)*.9,1.)); vec2 w_=vec2(vn_(q*(.7+float(i)*.45)+float(i)*7.3-vec2(0.,uTime*sp*.55)),vn_(q*(.9+float(i)*.5)+19.-vec2(0.,uTime*sp*.7)))*2.6; float ph=dot(q+w_*.55,d_)*f-uTime*sp*f*.55; cS+=d_*cos(ph)*am*soft*(.35+w_.x*.4); }
      float edge=1.-smoothstep(.72,1.02,abs(across)+(vn_(vWP.xz*1.7)-.5)*.22); if(edge<.01) discard; float n=vn_(vec2(q.x*2.6,q.y*1.3-uTime*sp*1.5))*.6+vn_(vec2(q.x*7.,q.y*3.4-uTime*sp*3.))*.4;
      float fine=vn_(vec2(q.x*17.,q.y*9.-uTime*sp*5.)); cFoam=smoothstep(.78-drop*.42,1.02-drop*.3,n*.72+fine*.3+.1*abs(across))*smoothstep(.1,.42,drop)*.75*soft; float deep=(1.-across*across)*edge; diffuseColor.rgb=mix(mix(vec3(.034,.03,.018),vec3(.007,.011,.009),deep),vec3(.4,.42,.41),cFoam); diffuseColor.a=max(mix(.12,.78,smoothstep(0.,.9,deep))*smoothstep(0.,.4,edge),cFoam*edge);`,
    normalFrag: `vec2 dw=cS.x*vec2(-vWay.y,vWay.x)+cS.y*vWay; vec3 wn=normalize(vec3(-dw.x,1.,-dw.y)),ev=normalize(cameraPosition-vWP); roughnessFactor=.16; normal=normalize((viewMatrix*vec4(wn,0.)).xyz); float cs=clamp(dot(wn,ev),0.,1.); cFres=(.025+.9*pow(1.-cs,4.))*.9; vec3 rf=reflect(-ev,wn); rf.y=abs(rf.y); vec3 sk=skyLow_(normalize(rf),3.5); float az=atan(rf.z,rf.x)*7.; float top=.2+.3*vn_(vec2(az,3.))+.12*vn_(vec2(az*4.,9.)); sk=mix(sk,uFogC*.22,(1.-smoothstep(top-.2,top+.22,rf.y))*.85); totalEmissiveRadiance+=sk*(1.-cFoam*.8)*cFres*edge; diffuseColor.a=max(diffuseColor.a,min(1.,cFres*1.5)*edge);` });
  for (const c of CREEKS) {
    // Cut into lengths, so only those in view are drawn. Each ends a little way into the lake.
    let end = c.p.findIndex(([x, z]) => lakeEdge(x, z) < -2.5); if (end < 0) end = c.p.length - 1; const A = 6, L = 16;
    for (let from = 0; from < end; from += L) {
      const to = Math.min(end, from + L), pos: number[] = [], run: number[] = [], way: number[] = [], nor: number[] = [], idx: number[] = [];
      for (let i = from; i <= to; i++) { const a = c.p[Math.max(0, i - 1)], b = c.p[Math.min(c.p.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, dx = (b[0] - a[0]) / l, dz = (b[1] - a[1]) / l, w = c.w[i] * 1.12 * Math.min(1, 0.35 + i / 6), fall = Math.min(1, (c.y[Math.max(0, i - 1)] - c.y[Math.min(c.y.length - 1, i + 1)]) / l * 3); for (let k = 0; k <= A; k++) { const u = k / A * 2 - 1; pos.push(c.p[i][0] - dz * u * w, c.y[i] + 0.012, c.p[i][1] + dx * u * w); run.push(u * 1.12, i * 2, fall, w); way.push(dx, dz); nor.push(0, 1, 0); } }
      for (let i = 0; i < to - from; i++) for (let k = 0; k < A; k++) { const a = i * (A + 1) + k, b = a + A + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('run', new THREE.Float32BufferAttribute(run, 4)); g.setAttribute('way', new THREE.Float32BufferAttribute(way, 2)); g.setIndex(idx); g.computeBoundingSphere(); const mesh = new THREE.Mesh(g, m); mesh.receiveShadow = true; mesh.renderOrder = 3; mesh.matrixAutoUpdate = false; group.add(mesh);
    }
  }
  return { group, update(far: number, cam: THREE.Vector3, sees: (x: number, y: number, z: number, r: number) => boolean) { for (const o of group.children as THREE.Mesh[]) { const s = o.geometry.boundingSphere!, c = s.center; o.visible = Math.hypot(c.x - cam.x, c.z - cam.z) - s.radius < far && sees(c.x, c.y, c.z, s.radius); } } };
}
