import { describe, expect, it } from 'vitest';

import { boundedEditDistance } from './bounded-edit-distance';

describe('boundedEditDistance', () => {
  it.each([
    ['ecg', 'ecg', 1, 0],
    ['ecgg', 'ecg', 1, 1],
    ['ecg', 'ecgg', 1, 1],
    ['xrsy', 'xray', 1, 1],
    ['abc', 'xyz', 1, 2],
    ['ইসিজি', 'ইসিজি', 1, 0],
    ['ecg', 'ecgg', 0, 1],
    ['', 'ecg', 2, 3],
    ['blood', 'bloodtest', 2, 3],
  ] as const)('compares "%s" and "%s" with limit %i', (first, second, limit, expected) => {
    expect(boundedEditDistance(first, second, limit)).toBe(expected);
  });

  it.each([-1, 1.5, Number.NaN])('rejects an invalid distance limit: %s', (limit) => {
    expect(() => boundedEditDistance('ecg', 'ecgg', limit)).toThrow(RangeError);
  });
});
