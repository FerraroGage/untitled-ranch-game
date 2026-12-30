// The pictures and frame rates used for the last check on each quality level.
const J = (s) => new Function(s), R = (o) => `clearInterval(window.rk);window.rk=setInterval(()=>Object.assign(S().rake,${JSON.stringify(o)}),8);`;
const get = J('return new Promise(d=>{let n=0,w=0,l=performance.now(),t=l;const f=()=>{const k=performance.now();w=Math.max(w,k-l);l=k;n++;k-t>1500?d({fps:Math.round(n/((k-t)/1000)),worst:Math.round(w),calls:G.view.r.info.render.calls,tris:G.view.r.info.render.triangles}):requestAnimationFrame(f)};requestAnimationFrame(f)})');
export default [
  { js: J('for(const k of ["move","house","search","bag","gather","build","watch","light","quiet","insects","warm","gate"])G.save().settings.taught.push(k);G.ui.title(" ");time("day",200)'), wait: 200 },
  { n: 'wide', js: J('at(-14,66,0.75,0.02)'), get }, { n: 'camp', js: J('at(-94,69,0.2,-0.5)'), get }, { n: 'barn', js: J('at(46,20,0.1,0.02)'), get },
  { n: 'kitchen', js: J('at(-32,41,2.2,0.25,0,0.6)'), get }, { n: 'dusk', js: J('time("day",455);at(-14,66,0.75,0.02)'), get },
  { n: 'dark', js: J('time("night",100,2);at(-27,41,1.4,-0.1,0,0.6);P().light=true'), get },
  { n: 'rake', js: J(R({ state: 'watch', x: -1.7, z: 53.4, y: 0.4, lvl: 0, t: 99, tension: 0.2 }) + 'at(0,60,0.25,0);P().light=true'), wait: 1300, get },
  { n: 'close', js: J(R({ state: 'watch', x: -0.9, z: 57.2, y: 0.4, lvl: 0, t: 99, tension: 0.2 }) + 'at(0,60,0.3,-0.02)'), wait: 1300, get },
  { n: 'tunnel', js: J('clearInterval(window.rk);S().rake.x=80;S().rake.z=80;S().rake.state="distant";const t=S();at(46,8,0,-0.05,1)'), get }];
