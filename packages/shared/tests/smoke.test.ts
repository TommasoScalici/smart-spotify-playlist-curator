import { describe, expect, it } from 'vitest';

import { SCHEMA_VERSION } from '../src/index.js';

describe('shared smoke test', () => {
  it('exposes v2 schema version', () => {
    expect(SCHEMA_VERSION).toBe('2.0.0');
  });
});
