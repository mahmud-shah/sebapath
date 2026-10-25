import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  createStaffBrowserClient: vi.fn(),
  getUser: vi.fn(),
  listFactors: vi.fn(),
  enroll: vi.fn(),
  unenroll: vi.fn(),
}));

vi.mock('@/shared/lib/supabase/create-staff-browser-client', () => ({
  createStaffBrowserClient: mocks.createStaffBrowserClient,
}));

import { enrollStaffMfa } from './enroll-staff-mfa';

const userId = '99000000-0000-4000-8000-000000000001';
const factorId = '98000000-0000-4000-8000-000000000001';

function enrollmentData() {
  return {
    id: factorId,
    type: 'totp',
    totp: {
      qr_code: 'data:image/svg+xml;charset=utf-8,synthetic-test-image',
      secret: 'SYNTHETICTESTSECRET',
      uri: 'otpauth://totp/synthetic-test',
    },
  };
}

describe('enrollStaffMfa', () => {
  beforeEach(() => {
    vi.resetAllMocks();

    mocks.createStaffBrowserClient.mockReturnValue({
      auth: {
        getUser: mocks.getUser,
        mfa: {
          listFactors: mocks.listFactors,
          enroll: mocks.enroll,
          unenroll: mocks.unenroll,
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

    mocks.listFactors.mockResolvedValue({
      data: { all: [] },
      error: null,
    });

    mocks.enroll.mockResolvedValue({
      data: enrollmentData(),
      error: null,
    });
  });

  it('creates a TOTP enrollment and returns only the setup fields', async () => {
    expect(await enrollStaffMfa()).toEqual({
      status: 'enrollment-created',
      factorId,
      qrCode: enrollmentData().totp.qr_code,
      secret: enrollmentData().totp.secret,
    });

    expect(mocks.enroll).toHaveBeenCalledExactlyOnceWith({
      factorType: 'totp',
      friendlyName: 'Sebapath staff',
    });
    expect(mocks.unenroll).not.toHaveBeenCalled();
  });

  it('requires a signed-in user', async () => {
    mocks.getUser.mockResolvedValue({
      data: { user: null },
      error: { name: 'AuthSessionMissingError' },
    });

    expect(await enrollStaffMfa()).toEqual({
      status: 'error',
      kind: 'signed-out',
    });

    expect(mocks.listFactors).not.toHaveBeenCalled();
    expect(mocks.enroll).not.toHaveBeenCalled();
  });

  it('does not enroll anonymous users', async () => {
    mocks.getUser.mockResolvedValue({
      data: {
        user: {
          id: userId,
          is_anonymous: true,
        },
      },
      error: null,
    });

    expect(await enrollStaffMfa()).toEqual({
      status: 'error',
      kind: 'signed-out',
    });

    expect(mocks.enroll).not.toHaveBeenCalled();
  });

  it('stops when identity verification fails', async () => {
    mocks.getUser.mockResolvedValue({
      data: { user: null },
      error: { name: 'AuthRetryableFetchError' },
    });

    expect(await enrollStaffMfa()).toEqual({
      status: 'error',
      kind: 'unavailable',
    });

    expect(mocks.enroll).not.toHaveBeenCalled();
  });

  it.each(['totp', 'phone'])(
    'does not replace an existing verified %s factor',
    async (factorType) => {
      mocks.listFactors.mockResolvedValue({
        data: {
          all: [
            {
              id: factorId,
              status: 'verified',
              factor_type: factorType,
            },
          ],
        },
        error: null,
      });

      expect(await enrollStaffMfa()).toEqual({
        status: 'existing-factor',
      });

      expect(mocks.enroll).not.toHaveBeenCalled();
      expect(mocks.unenroll).not.toHaveBeenCalled();
    },
  );

  it('does not delete or duplicate an unfinished enrollment', async () => {
    mocks.listFactors.mockResolvedValue({
      data: {
        all: [
          {
            id: factorId,
            status: 'unverified',
            factor_type: 'totp',
          },
        ],
      },
      error: null,
    });

    expect(await enrollStaffMfa()).toEqual({
      status: 'unfinished-enrollment',
    });

    expect(mocks.enroll).not.toHaveBeenCalled();
    expect(mocks.unenroll).not.toHaveBeenCalled();
  });

  it('does not interpret a failed factor lookup as an empty list', async () => {
    mocks.listFactors.mockResolvedValue({
      data: null,
      error: { message: 'Internal provider details' },
    });

    expect(await enrollStaffMfa()).toEqual({
      status: 'error',
      kind: 'unavailable',
    });

    expect(mocks.enroll).not.toHaveBeenCalled();
  });

  it('reports rate limiting without retrying enrollment', async () => {
    mocks.enroll.mockResolvedValue({
      data: null,
      error: { status: 429 },
    });

    expect(await enrollStaffMfa()).toEqual({
      status: 'error',
      kind: 'rate-limited',
    });

    expect(mocks.enroll).toHaveBeenCalledTimes(1);
  });

  it('handles an ambiguous network failure without retrying or deleting factors', async () => {
    mocks.enroll.mockRejectedValue(new Error('Network connection lost'));

    expect(await enrollStaffMfa()).toEqual({
      status: 'error',
      kind: 'unavailable',
    });

    expect(mocks.enroll).toHaveBeenCalledTimes(1);
    expect(mocks.unenroll).not.toHaveBeenCalled();
  });

  it.each([
    null,
    { ...enrollmentData(), id: '' },
    {
      ...enrollmentData(),
      totp: { ...enrollmentData().totp, qr_code: '' },
    },
    {
      ...enrollmentData(),
      totp: { ...enrollmentData().totp, secret: '' },
    },
  ])('rejects incomplete enrollment responses', async (data) => {
    mocks.enroll.mockResolvedValue({
      data,
      error: null,
    });

    expect(await enrollStaffMfa()).toEqual({
      status: 'error',
      kind: 'unavailable',
    });
  });

  it('does not return setup secrets when the response includes an error', async () => {
    mocks.enroll.mockResolvedValue({
      data: enrollmentData(),
      error: { status: 500, message: 'Internal failure' },
    });

    expect(await enrollStaffMfa()).toEqual({
      status: 'error',
      kind: 'unavailable',
    });
  });

  it('handles client configuration failures', async () => {
    mocks.createStaffBrowserClient.mockImplementation(() => {
      throw new Error('STAFF_AUTH_CONFIGURATION_INVALID');
    });

    expect(await enrollStaffMfa()).toEqual({
      status: 'error',
      kind: 'unavailable',
    });
  });
});
