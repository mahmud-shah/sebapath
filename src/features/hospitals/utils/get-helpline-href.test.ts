import { describe, expect, it } from 'vitest';

import { getHelplineHref } from './get-helpline-href';

const hospital = {
  helpline: '+123456789',
  helpline_verified_at: '2026-10-21T10:00:00+06:00',
  is_demo: false,
};

describe('getHelplineHref', () => {
  it('creates a call link for a verified number', () => {
    expect(getHelplineHref(hospital)).toBe('tel:+123456789');
  });

  it('supports short numbers', () => {
    expect(
      getHelplineHref({
        ...hospital,
        helpline: '12345',
      }),
    ).toBe('tel:12345');
  });

  it('normalizes presentation spaces, parentheses, and hyphens', () => {
    expect(
      getHelplineHref({
        ...hospital,
        helpline: ' +12 (345) 67-89 ',
      }),
    ).toBe('tel:+123456789');
  });

  it('hides call links for demo data', () => {
    expect(
      getHelplineHref({
        ...hospital,
        is_demo: true,
      }),
    ).toBeNull();
  });

  it.each([null, 'invalid-date'])('requires a valid verification date: %j', (verifiedAt) => {
    expect(
      getHelplineHref({
        ...hospital,
        helpline_verified_at: verifiedAt,
      }),
    ).toBeNull();
  });

  it.each(['', 'call me', 'https://example.com', '++12345', '12', '1'.repeat(16)])(
    'rejects invalid phone text: %j',
    (phone) => {
      expect(
        getHelplineHref({
          ...hospital,
          helpline: phone,
        }),
      ).toBeNull();
    },
  );

  it('handles a missing hospital', () => {
    expect(getHelplineHref(null)).toBeNull();
  });
});
