import { expect, it } from 'vitest';
// @ts-expect-error no node types here
import fs from 'node:fs'; import { HALF } from '../src/sim/layout';
it('every shader reads the map at its real size', () => { for (const f of fs.readdirSync('src/render')) for (const m of (fs.readFileSync(`src/render/${f}`, "utf8") as string).matchAll(/\+(\d+)\.\)\/(\d+)\.\)?[;,.]/g)) if (+m[1] > 99) expect([f, +m[1], +m[2]]).toEqual([f, HALF, HALF * 2]); });
