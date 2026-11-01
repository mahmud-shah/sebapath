import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createStaffServerClient } from '@/shared/lib/supabase/create-staff-server-client';

import { loadStaffHospitals } from './load-staff-hospitals';

vi.mock('server-only', () => ({}));

vi.mock('@/shared/lib/supabase/create-staff-server-client', () => ({
  createStaffServerClient: vi.fn(),
}));

const mocks = vi.hoisted(() => ({
  getUser: vi.fn(),
  rpc: vi.fn(),
  abortSignal: vi.fn(),
}));

const createClientMock = vi.mocked(createStaffServerClient);

const userId = 'a8000000-0000-4000-8000-000000000001';
const otherUserId = 'a8000000-0000-4000-8000-000000000002';

const hospital = {
  hospital_id: 'a0000000-0000-4000-8000-000000000001',
  name_bn: 'ডেমো হাসপাতাল',
  name_en: 'Demo Hospital',
  is_demo: true,
  is_active: false,
};

const cookies: Parameters<typeof createStaffServerClient>[0] = {
  getAll: () => [],
  setAll: vi.fn(),
};

function resolveHospitals(data: unknown) {
  mocks.abortSignal.mockResolvedValue({
    data,
    error: null,
  });
}

describe('loadStaffHospitals', () => {
  beforeEach(() => {
    vi.resetAllMocks();

    createClientMock.mockReturnValue({
      auth: {
        getUser: mocks.getUser,
      },
      rpc: mocks.rpc,
    } as unknown as ReturnType<typeof createStaffServerClient>);

    mocks.getUser.mockResolvedValue({
      data: {
        user: {
          id: userId,
          is_anonymous: false,
        },
      },
      error: null,
    });

    mocks.rpc.mockReturnValue({
      abortSignal: mocks.abortSignal,
    });

    resolveHospitals({
      user_id: userId,
      hospitals: [hospital],
    });
  });

  it('loads validated hospital summaries for the current user', async () => {
    expect(await loadStaffHospitals(cookies)).toEqual({
      status: 'resolved',
      data: {
        user_id: userId,
        hospitals: [hospital],
      },
    });

    expect(createClientMock).toHaveBeenCalledExactlyOnceWith(cookies);
    expect(mocks.getUser).toHaveBeenCalledOnce();
    expect(mocks.rpc).toHaveBeenCalledExactlyOnceWith('get_staff_hospitals');
    expect(mocks.abortSignal).toHaveBeenCalledWith(expect.any(AbortSignal));
  });

  it('accepts an empty authorized hospital list', async () => {
    resolveHospitals({
      user_id: userId,
      hospitals: [],
    });

    expect(await loadStaffHospitals(cookies)).toEqual({
      status: 'resolved',
      data: {
        user_id: userId,
        hospitals: [],
      },
    });
  });

  it('normalizes UUID case before checking response identity', async () => {
    resolveHospitals({
      user_id: userId.toUpperCase(),
      hospitals: [
        {
          ...hospital,
          hospital_id: hospital.hospital_id.toUpperCase(),
        },
      ],
    });

    expect(await loadStaffHospitals(cookies)).toEqual({
      status: 'resolved',
      data: {
        user_id: userId,
        hospitals: [hospital],
      },
    });
  });

  it('rejects a response belonging to another account', async () => {
    resolveHospitals({
      user_id: otherUserId,
      hospitals: [hospital],
    });

    expect(await loadStaffHospitals(cookies)).toEqual({
      status: 'unavailable',
    });
  });

  it.each([
    ['missing response', null],
    ['missing caller', { hospitals: [hospital] }],
    ['invalid caller', { user_id: 'invalid', hospitals: [hospital] }],
    ['missing hospitals', { user_id: userId }],
    ['null hospitals', { user_id: userId, hospitals: null }],
    ['invalid hospital', { user_id: userId, hospitals: [{}] }],
    ['duplicate hospitals', { user_id: userId, hospitals: [hospital, hospital] }],
    ['unexpected response field', { user_id: userId, hospitals: [hospital], role: 'super-admin' }],
    [
      'unexpected hospital field',
      { user_id: userId, hospitals: [{ ...hospital, can_edit: true }] },
    ],
  ])('rejects %s', async (_label, data) => {
    resolveHospitals(data);

    expect(await loadStaffHospitals(cookies)).toEqual({
      status: 'unavailable',
    });
  });

  it('returns signed-out when the session is missing', async () => {
    mocks.getUser.mockResolvedValue({
      data: { user: null },
      error: { name: 'AuthSessionMissingError' },
    });

    expect(await loadStaffHospitals(cookies)).toEqual({
      status: 'signed-out',
    });
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it('returns signed-out when no user is returned', async () => {
    mocks.getUser.mockResolvedValue({
      data: { user: null },
      error: null,
    });

    expect(await loadStaffHospitals(cookies)).toEqual({
      status: 'signed-out',
    });
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it('rejects anonymous users before requesting hospitals', async () => {
    mocks.getUser.mockResolvedValue({
      data: {
        user: {
          id: userId,
          is_anonymous: true,
        },
      },
      error: null,
    });

    expect(await loadStaffHospitals(cookies)).toEqual({
      status: 'signed-out',
    });
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it('does not request hospitals when user verification fails', async () => {
    mocks.getUser.mockResolvedValue({
      data: { user: null },
      error: { name: 'AuthRetryableFetchError' },
    });

    expect(await loadStaffHospitals(cookies)).toEqual({
      status: 'unavailable',
    });
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it.each([
    ['AUTHENTICATION_REQUIRED', 'signed-out'],
    ['MFA_REQUIRED', 'mfa-required'],
    ['STAFF_ACCOUNT_UNAVAILABLE', 'account-unavailable'],
    ['STAFF_ACCESS_REQUIRED', 'forbidden'],
  ] as const)('maps the database error %s to %s', async (message, status) => {
    mocks.abortSignal.mockResolvedValue({
      data: null,
      error: {
        code: '42501',
        message,
      },
    });

    expect(await loadStaffHospitals(cookies)).toEqual({ status });
  });

  it('requires the expected SQL error code before mapping an error message', async () => {
    mocks.abortSignal.mockResolvedValue({
      data: null,
      error: {
        code: 'XX000',
        message: 'MFA_REQUIRED',
      },
    });

    expect(await loadStaffHospitals(cookies)).toEqual({
      status: 'unavailable',
    });
  });

  it('handles unknown permission errors without exposing their details', async () => {
    mocks.abortSignal.mockResolvedValue({
      data: null,
      error: {
        code: '42501',
        message: 'Internal permission details',
      },
    });

    expect(await loadStaffHospitals(cookies)).toEqual({
      status: 'unavailable',
    });
  });

  it('rejects data returned alongside a database error', async () => {
    mocks.abortSignal.mockResolvedValue({
      data: {
        user_id: userId,
        hospitals: [hospital],
      },
      error: {
        code: 'XX000',
        message: 'Database failure',
      },
    });

    expect(await loadStaffHospitals(cookies)).toEqual({
      status: 'unavailable',
    });
  });

  it('handles client initialization failure', async () => {
    createClientMock.mockImplementation(() => {
      throw new Error('Configuration failure');
    });

    expect(await loadStaffHospitals(cookies)).toEqual({
      status: 'unavailable',
    });
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it('handles a rejected user verification request', async () => {
    mocks.getUser.mockRejectedValue(new Error('Network failure'));

    expect(await loadStaffHospitals(cookies)).toEqual({
      status: 'unavailable',
    });
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it('handles a rejected hospital request without retrying', async () => {
    mocks.abortSignal.mockRejectedValue(new Error('Network failure'));

    expect(await loadStaffHospitals(cookies)).toEqual({
      status: 'unavailable',
    });
    expect(mocks.rpc).toHaveBeenCalledOnce();
  });

  it('handles a database timeout', async () => {
    mocks.abortSignal.mockRejectedValue(new DOMException('Timed out', 'TimeoutError'));

    expect(await loadStaffHospitals(cookies)).toEqual({
      status: 'unavailable',
    });
  });
});
