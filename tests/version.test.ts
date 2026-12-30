import { expect, it } from 'vitest';
import { PROTOCOL } from '../src/config';
// The map is part of what players must agree on. Raise PROTOCOL whenever the ground, buildings or messages change.
it('keeps out versions from before the pond', () => expect(PROTOCOL).toBeGreaterThanOrEqual(2));
