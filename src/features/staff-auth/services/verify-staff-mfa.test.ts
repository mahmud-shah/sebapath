import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  createStaffBrowserClient: vi.fn(),
  challengeAndVerify: vi.fn(),
  getAuthenticatorAssuranceLevel: vi.fn(),
}));

vi.mock('@/shared/lib/supabase/create-staff-browser-client', () => ({
  createStaffBrowserClient: mocks.createStaffBrowserClient,
}));

import { verifyStaffMfa } from './verify-staff-mfa';

const factorId = '98000000-0000-4000-8000-000000000001';

const input = {
  factorId,
  code: '012345',
};

describe('verifyStaffMfa', () => {
  beforeEach(() => {
    vi.resetAllMocks();

    mocks.createStaffBrowserClient.mockReturnValue({
      auth: {
        mfa: {
          challengeAndVerify: mocks.challengeAndVerify,
          getAuthenticatorAssuranceLevel: mocks.getAuthenticatorAssuranceLevel,
        },
      },
    });

    mocks.challengeAndVerify.mockResolvedValue({
      data: {
        access_token: 'synthetic-access-token',
        refresh_token: 'synthetic-refresh-token',
      },
      error: null,
    });

    mocks.getAuthenticatorAssuranceLevel.mockResolvedValue({
      data: {
        currentLevel: 'aal2',
        nextLevel: 'aal2',
      },
      error: null,
    });
  });

  it('preserves leading zeros and trims surrounding whitespace', async () => {
    expect(
      await verifyStaffMfa({
        factorId,
        code: ' 012345 ',
      }),
    ).toEqual({
      status: 'verified',
    });

    expect(mocks.challengeAndVerify).toHaveBeenCalledExactlyOnceWith(input);
  });

  it.each([
    { name: 'missing input', value: undefined },
    { name: 'null input', value: null },
    { name: 'invalid factor ID', value: { ...input, factorId: 'invalid' } },
    { name: 'empty code', value: { ...input, code: '' } },
    { name: 'short code', value: { ...input, code: '12345' } },
    { name: 'long code', value: { ...input, code: '1234567' } },
    { name: 'letters', value: { ...input, code: '12345a' } },
    { name: 'internal spaces', value: { ...input, code: '123 456' } },
    { name: 'numeric value', value: { ...input, code: 123456 } },
    {
      name: 'unexpected property',
      value: { ...input, role: 'super_admin' },
    },
  ])('rejects $name before contacting Supabase', async ({ value }) => {
    expect(await verifyStaffMfa(value)).toEqual({
      status: 'error',
      kind: 'invalid-input',
    });

    expect(mocks.createStaffBrowserClient).not.toHaveBeenCalled();
    expect(mocks.challengeAndVerify).not.toHaveBeenCalled();
  });

  it('does not return session tokens', async () => {
    const result = await verifyStaffMfa(input);

    expect(result).toEqual({ status: 'verified' });
    expect(JSON.stringify(result)).not.toContain('synthetic-access-token');
    expect(JSON.stringify(result)).not.toContain('synthetic-refresh-token');
  });

  it.each([
    { status: 400, kind: 'rejected' },
    { status: 401, kind: 'rejected' },
    { status: 429, kind: 'rate-limited' },
    { status: 503, kind: 'unavailable' },
  ])('handles HTTP $status without retrying', async ({ status, kind }) => {
    mocks.challengeAndVerify.mockResolvedValue({
      data: null,
      error: {
        status,
        message: 'Internal provider details',
      },
    });

    expect(await verifyStaffMfa(input)).toEqual({
      status: 'error',
      kind,
    });

    expect(mocks.challengeAndVerify).toHaveBeenCalledTimes(1);
    expect(mocks.getAuthenticatorAssuranceLevel).not.toHaveBeenCalled();
  });

  it('does not accept aal1 even when aal2 is the next available level', async () => {
    mocks.getAuthenticatorAssuranceLevel.mockResolvedValue({
      data: {
        currentLevel: 'aal1',
        nextLevel: 'aal2',
      },
      error: null,
    });

    expect(await verifyStaffMfa(input)).toEqual({
      status: 'error',
      kind: 'unavailable',
    });
  });

  it('does not accept assurance data accompanied by an error', async () => {
    mocks.getAuthenticatorAssuranceLevel.mockResolvedValue({
      data: {
        currentLevel: 'aal2',
        nextLevel: 'aal2',
      },
      error: { message: 'Assurance lookup failed' },
    });

    expect(await verifyStaffMfa(input)).toEqual({
      status: 'error',
      kind: 'unavailable',
    });
  });

  it('does not accept an empty verification response', async () => {
    mocks.challengeAndVerify.mockResolvedValue({
      data: null,
      error: null,
    });

    expect(await verifyStaffMfa(input)).toEqual({
      status: 'error',
      kind: 'unavailable',
    });

    expect(mocks.getAuthenticatorAssuranceLevel).not.toHaveBeenCalled();
  });

  it('does not accept a missing assurance result', async () => {
    mocks.getAuthenticatorAssuranceLevel.mockResolvedValue({
      data: null,
      error: null,
    });

    expect(await verifyStaffMfa(input)).toEqual({
      status: 'error',
      kind: 'unavailable',
    });
  });

  it('handles network failures without exposing internal details', async () => {
    mocks.challengeAndVerify.mockRejectedValue(new Error('Synthetic internal network details'));

    expect(await verifyStaffMfa(input)).toEqual({
      status: 'error',
      kind: 'unavailable',
    });

    expect(mocks.challengeAndVerify).toHaveBeenCalledTimes(1);
  });

  it('handles client configuration failures', async () => {
    mocks.createStaffBrowserClient.mockImplementation(() => {
      throw new Error('STAFF_AUTH_CONFIGURATION_INVALID');
    });

    expect(await verifyStaffMfa(input)).toEqual({
      status: 'error',
      kind: 'unavailable',
    });

    expect(mocks.challengeAndVerify).not.toHaveBeenCalled();
  });
});
