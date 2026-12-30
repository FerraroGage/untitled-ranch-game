const J = (s) => new Function(s), R = (o) => `clearInterval(window.rk);window.rk=setInterval(()=>Object.assign(S().rake,${JSON.stringify(o)}),8);`;
export default [
  { n: 'strips', js: J('for(const k of ["move","house","search","bag","gather","build","watch","light","quiet","insects","warm","gate"])G.save().settings.taught.push(k);time("day",200);at(0,146.2,3.14,0);S().rev++') },
  { n: 'gate_open', js: J('time("day",120,2);at(3,139,3.3,-0.05);P().items=["radio","watch","tools"]'), wait: 1800 },
  { n: 'dropbox', js: J('at(4.6,140.6,3.14,-0.35)') },
  { n: 'sold', keys: ['+e'], wait: 1500 }, { keys: ['-e'], wait: 100 },
  { n: 'drops', js: J('at(-8,70,0.4,-0.5);const p=P();["copper","tools","radio","watch","rifle","gold"].forEach((i,k)=>S().drops.push({id:900+k,item:i,x:p.x-0.9-(k%3)*0.5,y:G.view.groundAt?.(p.x,p.z)??p.y,z:p.z-1.3-(k>2?0.7:0),lvl:0}));S().rev++') },
  { n: 'note_world', js: J('const n=S().notes.find(q=>q.lvl===0);at(n.x+0.7,n.z+0.9,0.66,-0.75,0,n.y+0.3)') },
  { n: 'carcass', js: J('const p=P();at(20,90,0,-0.3);S().carcass={x:20,z:86.5};S().rev++') },
  { n: 'ufo', js: J('time("night",100,2);at(0,60,0,0.45);G.c.events.push({e:"strange",d:"lights",x:0,z:0,y:0})'), wait: 5000 },
  { n: 'watch_state', js: J(R({ state: 'watch', x: -1.5, z: 51, lvl: 0, t: 99, tension: 0.2 }) + 'at(0,60,0.1,0);P().light=true;P().gear.flashlight=1') },
  { n: 'hunt', js: J(R({ state: 'hunt', x: -0.6, z: 56.5, lvl: 0, t: 99, speed: 5 }) + 'at(0,60,0.1,0);P().hp=60'), wait: 500 },
  { n: 'hide', js: J('clearInterval(window.rk);S().rake.state="distant";S().rake.x=80;S().rake.z=80;P().hp=30;const q=[...Array(1)];P().hide=0;P().light=false'), wait: 1200 },
  { n: 'dead', js: J('P().hide=-1;S().hurt(P(),500,true)'), wait: 1500 },
  { n: 'slip', wait: 2500 }, { n: 'home', keys: ['.slip .stamp'], wait: 2000 },
];
