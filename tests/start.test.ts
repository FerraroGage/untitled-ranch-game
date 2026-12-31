import { expect, it } from 'vitest';
import { Client } from '../src/net/client';
import { Host } from '../src/net/host';
import { newSave } from '../src/save/save';

// The menu only opens the ranch once everything has arrived, and the ranch only runs once the menu has let go. So one message has to be enough.
for (const alone of [true, false]) it(`a new game ${alone ? 'alone' : 'with friends'} has all it needs before the first step`, () => {
  const s = newSave(), h = new Host(7, alone); let end: ReturnType<Host['connect']>;
  const c = new Client({ send: (m) => end.receive(structuredClone(m)), close() {} }, () => 0, s.upgrades.stamina, alone); end = h.connect({ send: (m) => c.receive(structuredClone(m)), close() {} });
  c.hello('Stranger', s.settings.look, s.settings.cls, 0, false, 'token-token-token'); c.gear(s.stash, s.upgrades); h.start();
  expect([c.started, !!c.fast, !!c.slow, !!c.me, c.bad]).toEqual([true, true, true, true, 0]);
});
