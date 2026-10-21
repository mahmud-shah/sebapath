import { describe, expect, it } from 'vitest';

import { scoreSearchText } from './score-search-text';

describe('scoreSearchText', () => {
  it.each([
    ['ECG', 'ecg', true],
    ['এক্স-রে', 'এক্স রে', true],
    ['xray', 'X-ray', true],
    ['xrsy', 'xray', true],
    ['ecgg', 'ecg', true],
    ['রুম৩১২', 'রুম 312', true],
    ['cardio', 'Cardiology', true],
    ['bloood count', 'Complete Blood Count Demo', true],
    ['সিবিস', 'সিবিসি', true],
    ['ct', 'ecg', false],
    ['zzzzzz', 'CBC', false],
    ['---', 'ecg', false],
    ['১০১', 'DEMO-101', true],
    ['১০১', 'DEMO-201', false],
    ['101', 'DEMO-1010', false],
    ['DEMO 101', 'DEMO 201', false],
    ['room101', 'room201', false],
  ] as const)('scores query "%s" against "%s"', (query, candidate, shouldMatch) => {
    const score = scoreSearchText(query, candidate);

    if (shouldMatch) {
      expect(score).toBeGreaterThan(0);
    } else {
      expect(score).toBe(0);
    }
  });

  it('ranks exact matches above prefix matches and typo matches', () => {
    const exact = scoreSearchText('ecg', 'ecg');
    const prefix = scoreSearchText('ecg', 'ecg test');
    const typo = scoreSearchText('ecg', 'ecx');

    expect(exact).toBeGreaterThan(prefix);
    expect(prefix).toBeGreaterThan(typo);
    expect(typo).toBeGreaterThan(0);
  });
});
