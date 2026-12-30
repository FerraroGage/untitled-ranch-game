const J = (s) => new Function(s), R = (o) => `clearInterval(window.rk);window.rk=setInterval(()=>Object.assign(S().rake,${JSON.stringify(o)},{y:S().world.floorAt(${o.x},${o.z},50,0)}),8);`;
export default [
  { js: J('for(const k of ["move","house","search","bag","gather","build","watch","light","quiet","insects","warm","gate"])G.save().settings.taught.push(k);G.ui.title(" ");time("day",200)'), wait: 100 },
  ...[0, 1, 2].map((i) => ({ n: 'note' + i, js: J(`const n=S().notes.filter(q=>q.lvl===0)[${i}];const f=S().world.nearestFree(n.x,n.z,0)||[n.x+.6,n.z+.6];at(f[0],f[1],Math.atan2(-(n.x-f[0]),-(n.z-f[1])),-0.6,0,n.y+.2);G.ui.say(n.x.toFixed(1)+','+n.y.toFixed(1)+','+n.z.toFixed(1))`) })),
  { n: 'carcass', js: J('at(20,90,0,-0.45);S().carcass={x:20,z:87.5};S().rev++') },
  { n: 'watch_state', js: J('time("night",100,2);' + R({ state: 'watch', x: -1.5, z: 51, lvl: 0, t: 99, tension: 0.2 }) + 'at(0,60,0.1,0);P().light=true;P().gear.flashlight=1'), wait: 1500 },
  { n: 'hunt', js: J(R({ state: 'hunt', x: -0.6, z: 56.8, lvl: 0, t: 99, speed: 5 }) + 'at(0,60,0.1,0);P().hp=60'), wait: 700 },
  { n: 'nolight', js: J(R({ state: 'stalk', x: -1.6, z: 48, lvl: 0, t: 99, speed: 1 }) + 'P().light=false'), wait: 1500 },
];
