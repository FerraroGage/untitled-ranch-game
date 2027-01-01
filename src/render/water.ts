/** The stock pond. Ripples run with the wind, build up toward the far shore, and gusts cross it as dark ruffled patches, the way they do on real water. */
import * as THREE from 'three';
import { POND, shoreEdge } from '../sim/layout';
import { type Kit, patch } from './kit';
import { SKY } from './sky';
export function makeWater(kit: Kit, sky: Record<string, THREE.IUniform>) {
  // A sheet that follows the shoreline, finer near the edge.
  const N = 160, M = 30, pos: number[] = [], idx: number[] = []; for (let i = 0; i < N; i++) { const a = i / N * 6.28318; let R = 6; while (shoreEdge(POND.x + Math.cos(a) * R, POND.z + Math.sin(a) * R) < 0.7) R += 0.1; for (let k = 0; k <= M; k++) { const f = 1 - (1 - k / M) ** 1.3; pos.push(POND.x + Math.cos(a) * R * f, POND.y, POND.z + Math.sin(a) * R * f); } }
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
