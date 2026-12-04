import { describe, expect, it } from 'vitest';

import { mapStaffSessionError } from './map-staff-session-error';

describe('mapStaffSessionError', () => {
  it.each([
    ['AUTHENTICATION_REQUIRED', 'signed-out'],
    ['MFA_REQUIRED', 'mfa-required'],
    ['STAFF_ACCOUNT_UNAVAILABLE', 'account-unavailable'],
    ['SUPER_ADMIN_REQUIRED', 'forbidden'],
  ])('maps 42501 %s to %s', (message, status) => {
    expect(mapStaffSessionError({ code: '42501', message })).toBe(status);
  });

  it.each([
    { code: '42501', message: 'HOSPITAL_ACCESS_REQUIRED' },
    { code: '22023', message: 'MFA_REQUIRED' },
    { message: 'AUTHENTICATION_REQUIRED' },
  ])('ignores $code / $message', (error) => {
    expect(mapStaffSessionError(error)).toBeNull();
  });
});
