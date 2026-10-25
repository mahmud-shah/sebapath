import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  createStaffBrowserClient: vi.fn(),
  getUser: vi.fn(),
  getAuthenticatorAssuranceLevel: vi.fn(),
  listFactors: vi.fn(),
}));

vi.mock('@/shared/lib/supabase/create-staff-browser-client', () => ({
  createStaffBrowserClient: mocks.createStaffBrowserClient,
}));

import { loadStaffMfaState } from './load-staff-mfa-state';

const userId = '99000000-0000-4000-8000-000000000001';
const factorId = '98000000-0000-4000-8000-000000000001';

function factor(status = 'verified', factorType = 'totp', id = factorId) {
  return {
    id,
    status,
    factor_type: factorType,
    friendly_name: 'Staff authenticator',
  };
}

function setFactors(all: ReturnType<typeof factor>[]) {
  mocks.listFactors.mockResolvedValue({
    data: { all },
    error: null,
  });
}

describe('loadStaffMfaState', () => {
  beforeEach(() => {
    vi.resetAllMocks();

    mocks.createStaffBrowserClient.mockReturnValue({
      auth: {
        getUser: mocks.getUser,
        mfa: {
          getAuthenticatorAssuranceLevel: mocks.getAuthenticatorAssuranceLevel,
          listFactors: mocks.listFactors,
        },
      },
    });

    mocks.getUser.mockResolvedValue({
      data: {
        user: {
          id: userId,
          is_anonymous: false,
        },
      },
      error: null,
    });

    mocks.getAuthenticatorAssuranceLevel.mockResolvedValue({
      data: {
        currentLevel: 'aal1',
        nextLevel: 'aal1',
      },
      error: null,
    });

    setFactors([]);
  });

  it('returns signed out when there is no session', async () => {
    mocks.getUser.mockResolvedValue({
      data: { user: null },
      error: { name: 'AuthSessionMissingError' },
    });

    expect(await loadStaffMfaState()).toEqual({
      status: 'signed-out',
    });
    expect(mocks.getAuthenticatorAssuranceLevel).not.toHaveBeenCalled();
    expect(mocks.listFactors).not.toHaveBeenCalled();
  });

  it('does not treat an identity lookup failure as a valid session', async () => {
    mocks.getUser.mockResolvedValue({
      data: { user: null },
      error: { name: 'AuthRetryableFetchError' },
    });

    expect(await loadStaffMfaState()).toEqual({
      status: 'unavailable',
    });
    expect(mocks.getAuthenticatorAssuranceLevel).not.toHaveBeenCalled();
  });

  it('requires sign-in for an anonymous user', async () => {
    mocks.getUser.mockResolvedValue({
      data: {
        user: {
          id: userId,
          is_anonymous: true,
        },
      },
      error: null,
    });

    expect(await loadStaffMfaState()).toEqual({
      status: 'signed-out',
    });
    expect(mocks.getAuthenticatorAssuranceLevel).not.toHaveBeenCalled();
  });

  it('requires enrollment when no verified factor exists', async () => {
    expect(await loadStaffMfaState()).toEqual({
      status: 'enrollment-required',
      userId,
    });
  });

  it('identifies an unfinished enrollment without treating it as verified', async () => {
    setFactors([factor('unverified')]);

    expect(await loadStaffMfaState()).toEqual({
      status: 'unfinished-enrollment',
      userId,
      factors: [
        {
          id: factorId,
          friendlyName: 'Staff authenticator',
        },
      ],
    });
  });

  it('requires a code for verified TOTP factors at aal1', async () => {
    mocks.getAuthenticatorAssuranceLevel.mockResolvedValue({
      data: {
        currentLevel: 'aal1',
        nextLevel: 'aal2',
      },
      error: null,
    });

    setFactors([factor(), factor('unverified', 'totp', '98000000-0000-4000-8000-000000000002')]);

    expect(await loadStaffMfaState()).toEqual({
      status: 'verification-required',
      userId,
      factors: [
        {
          id: factorId,
          friendlyName: 'Staff authenticator',
        },
      ],
    });
  });

  it('recognizes aal2 without interpreting it as an administrator role', async () => {
    mocks.getAuthenticatorAssuranceLevel.mockResolvedValue({
      data: {
        currentLevel: 'aal2',
        nextLevel: 'aal2',
      },
      error: null,
    });

    expect(await loadStaffMfaState()).toEqual({
      status: 'mfa-verified',
      userId,
    });
    expect(mocks.listFactors).not.toHaveBeenCalled();
  });

  it('reports unsupported factors rather than suggesting a new enrollment', async () => {
    setFactors([factor('verified', 'phone')]);

    expect(await loadStaffMfaState()).toEqual({
      status: 'unsupported-factor',
    });
  });

  it('does not suggest enrollment when the factor lookup fails', async () => {
    mocks.listFactors.mockResolvedValue({
      data: null,
      error: { message: 'Internal provider details' },
    });

    expect(await loadStaffMfaState()).toEqual({
      status: 'unavailable',
    });
  });

  it('rejects inconsistent assurance and factor results', async () => {
    mocks.getAuthenticatorAssuranceLevel.mockResolvedValue({
      data: {
        currentLevel: 'aal1',
        nextLevel: 'aal2',
      },
      error: null,
    });

    setFactors([]);

    expect(await loadStaffMfaState()).toEqual({
      status: 'unavailable',
    });
  });

  it('does not accept a missing current assurance level', async () => {
    mocks.getAuthenticatorAssuranceLevel.mockResolvedValue({
      data: {
        currentLevel: null,
        nextLevel: null,
      },
      error: null,
    });

    expect(await loadStaffMfaState()).toEqual({
      status: 'unavailable',
    });
    expect(mocks.listFactors).not.toHaveBeenCalled();
  });

  it('does not accept assurance data accompanied by an error', async () => {
    mocks.getAuthenticatorAssuranceLevel.mockResolvedValue({
      data: {
        currentLevel: 'aal2',
        nextLevel: 'aal2',
      },
      error: { message: 'Unable to verify session' },
    });

    expect(await loadStaffMfaState()).toEqual({
      status: 'unavailable',
    });
  });

  it('handles unexpected failures without exposing internal details', async () => {
    mocks.getUser.mockRejectedValue(new Error('Synthetic internal authentication details'));

    expect(await loadStaffMfaState()).toEqual({
      status: 'unavailable',
    });
  });

  it('handles invalid client configuration', async () => {
    mocks.createStaffBrowserClient.mockImplementation(() => {
      throw new Error('STAFF_AUTH_CONFIGURATION_INVALID');
    });

    expect(await loadStaffMfaState()).toEqual({
      status: 'unavailable',
    });
  });

  it('returns all unfinished TOTP factors without selecting one automatically', async () => {
    const secondFactorId = '98000000-0000-4000-8000-000000000002';

    setFactors([factor('unverified'), factor('unverified', 'totp', secondFactorId)]);

    expect(await loadStaffMfaState()).toEqual({
      status: 'unfinished-enrollment',
      userId,
      factors: [
        {
          id: factorId,
          friendlyName: 'Staff authenticator',
        },
        {
          id: secondFactorId,
          friendlyName: 'Staff authenticator',
        },
      ],
    });
  });

  it('prioritizes verified factors over unfinished enrollments', async () => {
    const unfinishedFactorId = '98000000-0000-4000-8000-000000000002';

    setFactors([factor('unverified', 'totp', unfinishedFactorId), factor('verified')]);

    expect(await loadStaffMfaState()).toEqual({
      status: 'verification-required',
      userId,
      factors: [
        {
          id: factorId,
          friendlyName: 'Staff authenticator',
        },
      ],
    });
  });

  it('does not offer new enrollment for an unsupported unfinished factor', async () => {
    setFactors([factor('unverified', 'phone')]);

    expect(await loadStaffMfaState()).toEqual({
      status: 'unsupported-factor',
    });
  });
});
