import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createStaffServerClient } from '@/shared/lib/supabase/create-staff-server-client';

import { loadStaffAccess } from './load-staff-access';

vi.mock('server-only', () => ({}));

vi.mock('@/shared/lib/supabase/create-staff-server-client', () => ({
  createStaffServerClient: vi.fn(),
}));

const userId = '98000000-0000-4000-8000-000000000001';
const otherUserId = '98000000-0000-4000-8000-000000000002';
const hospitalId = '10000000-0000-4000-8000-000000000001';

const getUser = vi.fn();
const abortSignal = vi.fn();
const rpc = vi.fn();

const clientMock = vi.mocked(createStaffServerClient);

const cookies: Parameters<typeof createStaffServerClient>[0] = {
  getAll: () => [],
  setAll: vi.fn(),
};

describe('loadStaffAccess', () => {
  beforeEach(() => {
    vi.resetAllMocks();

    getUser.mockResolvedValue({
      data: {
        user: {
          id: userId,
          is_anonymous: false,
        },
      },
      error: null,
    });

    abortSignal.mockResolvedValue({
      data: {
        user_id: userId,
        role: 'none',
        hospital_ids: [],
      },
      error: null,
    });

    rpc.mockReturnValue({ abortSignal });

    clientMock.mockReturnValue({
      auth: { getUser },
      rpc,
    } as unknown as ReturnType<typeof createStaffServerClient>);
  });

  it.each([
    { role: 'none', hospital_ids: [] },
    { role: 'super-admin', hospital_ids: [] },
    { role: 'hospital-admin', hospital_ids: [hospitalId] },
  ])('resolves a validated $role response', async (access) => {
    const response = {
      user_id: userId,
      ...access,
    };

    abortSignal.mockResolvedValue({
      data: response,
      error: null,
    });

    expect(await loadStaffAccess(cookies)).toEqual({
      status: 'resolved',
      access: response,
    });

    expect(clientMock).toHaveBeenCalledWith(cookies);
    expect(getUser).toHaveBeenCalledTimes(1);
    expect(rpc).toHaveBeenCalledExactlyOnceWith('get_staff_access');
    expect(abortSignal).toHaveBeenCalledWith(expect.any(AbortSignal));
  });

  it('returns signed-out when the session is missing', async () => {
    getUser.mockResolvedValue({
      data: { user: null },
      error: { name: 'AuthSessionMissingError' },
    });

    expect(await loadStaffAccess(cookies)).toEqual({ status: 'signed-out' });
    expect(rpc).not.toHaveBeenCalled();
  });

  it.each([
    null,
    {
      id: userId,
      is_anonymous: true,
    },
  ])('rejects an absent or anonymous user', async (user) => {
    getUser.mockResolvedValue({
      data: { user },
      error: null,
    });

    expect(await loadStaffAccess(cookies)).toEqual({ status: 'signed-out' });
    expect(rpc).not.toHaveBeenCalled();
  });

  it('does not query access when identity verification fails', async () => {
    getUser.mockResolvedValue({
      data: { user: null },
      error: {
        name: 'AuthApiError',
        message: 'Internal authentication details',
      },
    });

    expect(await loadStaffAccess(cookies)).toEqual({ status: 'unavailable' });
    expect(rpc).not.toHaveBeenCalled();
  });

  it.each([
    ['AUTHENTICATION_REQUIRED', 'signed-out'],
    ['MFA_REQUIRED', 'mfa-required'],
    ['STAFF_ACCOUNT_UNAVAILABLE', 'account-unavailable'],
  ])('handles the expected database rejection %s', async (message, status) => {
    abortSignal.mockResolvedValue({
      data: null,
      error: {
        code: '42501',
        message,
      },
    });

    expect(await loadStaffAccess(cookies)).toEqual({ status });
  });

  it.each([
    { code: '42501', message: 'Unexpected permission error' },
    { code: 'XX000', message: 'MFA_REQUIRED' },
    { code: '57014', message: 'Query cancelled' },
  ])('does not expose unexpected database errors', async (error) => {
    abortSignal.mockResolvedValue({
      data: null,
      error,
    });

    expect(await loadStaffAccess(cookies)).toEqual({ status: 'unavailable' });
  });

  it.each([
    null,
    {
      user_id: userId,
      role: 'owner',
      hospital_ids: [],
    },
    {
      user_id: userId,
      role: 'hospital-admin',
      hospital_ids: [],
    },
    {
      user_id: userId,
      role: 'super-admin',
      hospital_ids: [],
      permissions: ['everything'],
    },
  ])('rejects malformed access responses', async (data) => {
    abortSignal.mockResolvedValue({
      data,
      error: null,
    });

    expect(await loadStaffAccess(cookies)).toEqual({ status: 'unavailable' });
  });

  it('rejects a response belonging to another user', async () => {
    abortSignal.mockResolvedValue({
      data: {
        user_id: otherUserId,
        role: 'super-admin',
        hospital_ids: [],
      },
      error: null,
    });

    expect(await loadStaffAccess(cookies)).toEqual({ status: 'unavailable' });
  });

  it('rejects data returned alongside an error', async () => {
    abortSignal.mockResolvedValue({
      data: {
        user_id: userId,
        role: 'super-admin',
        hospital_ids: [],
      },
      error: {
        code: '42501',
        message: 'MFA_REQUIRED',
      },
    });

    expect(await loadStaffAccess(cookies)).toEqual({ status: 'mfa-required' });
  });

  it('handles client initialization failure', async () => {
    clientMock.mockImplementation(() => {
      throw new Error('Configuration unavailable');
    });

    expect(await loadStaffAccess(cookies)).toEqual({ status: 'unavailable' });
    expect(rpc).not.toHaveBeenCalled();
  });

  it('handles an authentication request exception', async () => {
    getUser.mockRejectedValue(new Error('Network failure'));

    expect(await loadStaffAccess(cookies)).toEqual({ status: 'unavailable' });
    expect(rpc).not.toHaveBeenCalled();
  });

  it('handles an aborted database request', async () => {
    abortSignal.mockRejectedValue(new DOMException('Request aborted', 'AbortError'));

    expect(await loadStaffAccess(cookies)).toEqual({ status: 'unavailable' });
  });

  it('reads current access again on each call', async () => {
    abortSignal
      .mockResolvedValueOnce({
        data: {
          user_id: userId,
          role: 'super-admin',
          hospital_ids: [],
        },
        error: null,
      })
      .mockResolvedValueOnce({
        data: {
          user_id: userId,
          role: 'none',
          hospital_ids: [],
        },
        error: null,
      });

    expect(await loadStaffAccess(cookies)).toEqual({
      status: 'resolved',
      access: {
        user_id: userId,
        role: 'super-admin',
        hospital_ids: [],
      },
    });

    expect(await loadStaffAccess(cookies)).toEqual({
      status: 'resolved',
      access: {
        user_id: userId,
        role: 'none',
        hospital_ids: [],
      },
    });

    expect(clientMock).toHaveBeenCalledTimes(2);
    expect(getUser).toHaveBeenCalledTimes(2);
    expect(rpc).toHaveBeenCalledTimes(2);
  });
});
