const J = (s) => new Function(s);
export default [
  { js: J('for(const k of ["move","house","search","bag","gather","build","watch","light","quiet","insects","warm","gate"])G.save().settings.taught.push(k);G.ui.title(" ");time("day",200)'), wait: 100 },
  { n: 'post', js: J('at(-3.2,141,3.4,-0.15)') }, { n: 'gate', js: J('time("day",120,2);at(3,139,3.3,-0.05)'), wait: 1500 }, { n: 'camp', js: J('at(-94,69,0.2,-0.5)') }, { n: 'grass', js: J('at(20,90,0,-0.35)') }];
