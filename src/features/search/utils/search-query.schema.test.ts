import { describe, expect, it } from 'vitest';

import { searchConfig } from '@/shared/config/search';

import { searchQuerySchema } from './search-query.schema';

describe('searchQuerySchema', () => {
  it.each([
    [' X-RAY ', 'x ray'],
    ['ইসিজি', 'ইসিজি'],
    ['buker xray', 'buker xray'],
  ])('accepts and normalizes "%s"', (input, expected) => {
    expect(searchQuerySchema.parse({ q: input })).toEqual({
      q: expected,
    });
  });

  it('rejects a missing query', () => {
    expect(searchQuerySchema.safeParse({}).success).toBe(false);
  });

  it.each(['   ', '---', '\u200B'])('rejects input without searchable characters: "%s"', (q) => {
    expect(searchQuerySchema.safeParse({ q }).success).toBe(false);
  });

  it('rejects an oversized query', () => {
    const q = 'a'.repeat(searchConfig.maxQueryLength + 1);

    expect(searchQuerySchema.safeParse({ q }).success).toBe(false);
  });

  it('rejects unsupported parameters', () => {
    expect(
      searchQuerySchema.safeParse({
        q: 'ecg',
        unexpected: 'value',
      }).success,
    ).toBe(false);
  });
});
