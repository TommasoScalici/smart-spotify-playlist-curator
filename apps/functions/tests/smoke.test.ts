import { SCHEMA_VERSION } from '@smart-spotify-curator/shared';
import { describe, expect, it } from 'vitest';

describe('functions smoke test', () => {
  it('resolves shared workspace ESM package', () => {
    expect(SCHEMA_VERSION).toBe('2.0.0');
  });
});
