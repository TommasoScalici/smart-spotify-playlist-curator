import { describe, expect, it } from 'vitest';

import { cn, decodeHtmlEntities, formatRelativeTime } from '@/lib/utils';

describe('utils', () => {
  it('merges Tailwind classes with cn', () => {
    expect(cn('px-2 py-1', 'px-4')).toBe('py-1 px-4');
  });

  it('decodes named and numeric HTML entities without HTML parsing', () => {
    expect(decodeHtmlEntities('Prog &amp; Math Rock &#39;27 &#x2014; &lt;script&gt;')).toBe(
      "Prog & Math Rock '27 — <script>"
    );
  });

  it('returns Never for nullish or invalid dates in formatRelativeTime', () => {
    expect(formatRelativeTime(null)).toBe('Never');
    expect(formatRelativeTime(undefined)).toBe('Never');
    expect(formatRelativeTime('not-a-date')).toBe('Never');
  });
});
