const J = (s) => new Function(s);
export default [
  { n: 'dawn', js: J('at(0,139,0,0)'), wait: 1500 },
  { n: 'road', js: J('time("day",120);at(-12,62,0.7,0.02)') },
  { n: 'house', js: J('at(-30,43,0.3,-0.1,0,1.2)') },
  { n: 'build', js: J('const q=P().pouch;q.wood=60;q.scrap=40;q.metal=20;at(-8,70,0.4,-0.35)'), keys: ['b'] },
  { n: 'placed', keys: ['click'], wait: 2500 },
  { n: 'wall', keys: ['2', 'click'], wait: 2500 },
  { n: 'bag', js: J('P().items.push("radio","watch","copper","tools");P().gear.medkit=1;P().gear.pistol=1;P().gear.pistolAmmo=6'), keys: ['b', 'Tab'] }, { js: J('') },
  { n: 'note', js: J('G.ui.closeOver();G.c.events.push({e:"note",d:"' + 'n01' + '"})') },
  { n: 'night', js: J('time("night",60);at(-12,62,0.7,0.02)'), keys: ['Escape', 'f'], wait: 1500 },
  { n: 'pause', keys: ['Escape'] },
];
