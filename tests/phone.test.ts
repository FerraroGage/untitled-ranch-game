// @ts-expect-error no node types here
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { loadSave } from '../src/save/save';
describe('phones', () => {
  it('the developer screen never takes a touch: everything in #ui does unless a rule as strong says otherwise', () => { const css = readFileSync('src/ui/style.css', 'utf8') as string; expect(css).toContain('#ui>*{pointer-events:auto}'); expect(css).toContain('#ui>.dev{pointer-events:none}'); });
  it('saving power above 60 is on, also in older saves, and stays off once turned off', () => { expect(loadSave(null).settings.between).toBe(true); const s = loadSave(null); expect(loadSave(JSON.parse(JSON.stringify({ ...s, settings: { ...s.settings, between: undefined } }))).settings.between).toBe(true); s.settings.between = false; expect(loadSave(JSON.parse(JSON.stringify(s))).settings.between).toBe(false); });
});
