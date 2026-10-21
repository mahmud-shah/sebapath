import { describe, expect, it } from 'vitest';

import { normalizeSearchText } from './normalize-search-text';

describe('normalizeSearchText', () => {
  it.each([
    ['  ECG  ', 'ecg'],
    ['X-RAY', 'x ray'],
    ['X_RAY', 'x ray'],
    ['এক্স-রে', 'এক্স রে'],
    ['ইসিজি', 'ইসিজি'],
    ['  buker   xray  ', 'buker xray'],
    ['রুম ৩১২', 'রুম 312'],
    ['১২৩৪৫৬৭৮৯০', '1234567890'],
    ['ই\u200Bসিজি', 'ইসিজি'],
    ['ＥＣＧ', 'ecg'],
  ])('normalizes "%s" to "%s"', (input, expected) => {
    expect(normalizeSearchText(input)).toBe(expected);
  });

  it('produces the same result when normalized again', () => {
    const normalized = normalizeSearchText('  এক্স-রে / X-RAY ৩১২  ');

    expect(normalizeSearchText(normalized)).toBe(normalized);
  });
});
