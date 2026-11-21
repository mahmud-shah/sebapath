import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createStaffServerClient } from '@/shared/lib/supabase/create-staff-server-client';

import { changeSuperAdmin } from './change-super-admin';

vi.mock('server-only', () => ({}));

vi.mock('@/shared/lib/supabase/create-staff-server-client', () => ({
  createStaffServerClient: vi.fn(),
}));

const actorId = '99000000-0000-4000-8000-000000000001';
const targetId = '99000000-0000-4000-8000-000000000002';
const hospitalId = '10000000-0000-4000-8000-000000000001';

const input = {
  userId: targetId,
  isActive: true,
  expectedRevision: null,
};

type RpcResult = {
  data: unknown;
  error: { code: string; message: string } | null;
};

type UserResult = {
  data: {
    user: { id: string; is_anonymous: boolean } | null;
  };
  error: { name: string } | null;
};

const createClientMock = vi.mocked(createStaffServerClient);
const getUserMock = vi.fn<() => Promise<UserResult>>();
const accessMock = vi.fn<(signal: AbortSignal) => Promise<RpcResult>>();
const changeMock = vi.fn<(signal: AbortSignal) => Promise<RpcResult>>();

const rpcMock = vi.fn<
  (name: string, args?: Record<string, unknown>) => { abortSignal: typeof accessMock }
>((name) => ({
  abortSignal: name === 'get_staff_access' ? accessMock : changeMock,
}));

const cookies: Parameters<typeof createStaffServerClient>[0] = {
  getAll: () => [],
  setAll: vi.fn(),
};

function expectNoWrite() {
  expect(changeMock).not.toHaveBeenCalled();
  expect(rpcMock.mock.calls.some(([name]) => name === 'set_super_admin_status')).toBe(false);
}

describe('changeSuperAdmin', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getUserMock.mockReset();
    accessMock.mockReset();
    changeMock.mockReset();
    createClientMock.mockReset();

    createClientMock.mockReturnValue({
      auth: { getUser: getUserMock },
      rpc: rpcMock,
    } as unknown as ReturnType<typeof createStaffServerClient>);

    getUserMock.mockResolvedValue({
      data: { user: { id: actorId, is_anonymous: false } },
      error: null,
    });

    accessMock.mockResolvedValue({
      data: {
        user_id: actorId,
        role: 'super-admin',
        hospital_ids: [],
      },
      error: null,
    });

    changeMock.mockResolvedValue({
      data: 0,
      error: null,
    });
  });

  it('rejects invalid input before creating a client', async () => {
    expect(await changeSuperAdmin(cookies, { ...input, role: 'super-admin' })).toEqual({
      status: 'invalid',
    });

    expect(createClientMock).not.toHaveBeenCalled();
  });

  it('uses one session client and passes the exact mutation arguments', async () => {
    expect(await changeSuperAdmin(cookies, input)).toEqual({
      status: 'saved',
      revision: 0,
    });

    expect(createClientMock).toHaveBeenCalledExactlyOnceWith(cookies);
    expect(rpcMock).toHaveBeenNthCalledWith(1, 'get_staff_access');
    expect(rpcMock).toHaveBeenNthCalledWith(2, 'set_super_admin_status', {
      p_user_id: targetId,
      p_is_active: true,
      p_expected_revision: null,
    });
    expect(accessMock).toHaveBeenCalledWith(expect.any(AbortSignal));
    expect(changeMock).toHaveBeenCalledWith(expect.any(AbortSignal));
    expect(rpcMock).toHaveBeenCalledTimes(2);
  });

  it.each([4, 5])('accepts unchanged or incremented revision %s', async (revision) => {
    changeMock.mockResolvedValue({ data: revision, error: null });

    expect(
      await changeSuperAdmin(cookies, {
        ...input,
        isActive: false,
        expectedRevision: 4,
      }),
    ).toEqual({ status: 'saved', revision });

    expect(rpcMock).toHaveBeenLastCalledWith('set_super_admin_status', {
      p_user_id: targetId,
      p_is_active: false,
      p_expected_revision: 4,
    });
  });

  it.each([
    ['AuthSessionMissingError', 'signed-out'],
    ['AuthRetryableFetchError', 'unavailable'],
  ])('handles user lookup error %s', async (name, status) => {
    getUserMock.mockResolvedValue({
      data: { user: null },
      error: { name },
    });

    expect(await changeSuperAdmin(cookies, input)).toEqual({ status });
    expect(rpcMock).not.toHaveBeenCalled();
  });

  it.each([null, { id: actorId, is_anonymous: true }])(
    'rejects missing or anonymous users',
    async (user) => {
      getUserMock.mockResolvedValue({ data: { user }, error: null });

      expect(await changeSuperAdmin(cookies, input)).toEqual({
        status: 'signed-out',
      });
      expect(rpcMock).not.toHaveBeenCalled();
    },
  );

  it.each([
    ['AUTHENTICATION_REQUIRED', 'signed-out'],
    ['MFA_REQUIRED', 'mfa-required'],
    ['STAFF_ACCOUNT_UNAVAILABLE', 'account-unavailable'],
  ])('handles access rejection %s', async (message, status) => {
    accessMock.mockResolvedValue({
      data: null,
      error: { code: '42501', message },
    });

    expect(await changeSuperAdmin(cookies, input)).toEqual({ status });
    expectNoWrite();
  });

  it.each([
    null,
    { user_id: targetId, role: 'super-admin', hospital_ids: [] },
    { user_id: actorId, role: 'super-admin', hospital_ids: [hospitalId] },
  ])('rejects invalid or mismatched access responses', async (data) => {
    accessMock.mockResolvedValue({ data, error: null });

    expect(await changeSuperAdmin(cookies, input)).toEqual({
      status: 'unavailable',
    });
    expectNoWrite();
  });

  it.each([
    { role: 'none', hospital_ids: [] },
    { role: 'hospital-admin', hospital_ids: [hospitalId] },
  ])('rejects the $role role', async (access) => {
    accessMock.mockResolvedValue({
      data: { user_id: actorId, ...access },
      error: null,
    });

    expect(await changeSuperAdmin(cookies, input)).toEqual({
      status: 'forbidden',
    });
    expectNoWrite();
  });

  it('does not treat an error message alone as an authentication rejection', async () => {
    accessMock.mockResolvedValue({
      data: null,
      error: { code: 'OTHER', message: 'MFA_REQUIRED' },
    });

    expect(await changeSuperAdmin(cookies, input)).toEqual({
      status: 'unavailable',
    });
    expectNoWrite();
  });

  it('does not write when access verification throws', async () => {
    accessMock.mockRejectedValue(new Error('NETWORK_FAILURE'));

    expect(await changeSuperAdmin(cookies, input)).toEqual({
      status: 'unavailable',
    });
    expectNoWrite();
  });

  it('handles client initialization failure', async () => {
    createClientMock.mockImplementation(() => {
      throw new Error('CONFIGURATION_FAILURE');
    });

    expect(await changeSuperAdmin(cookies, input)).toEqual({
      status: 'unavailable',
    });
    expectNoWrite();
  });

  it.each([
    ['42501', 'SUPER_ADMIN_REQUIRED', 'forbidden'],
    ['P0001', 'ROLE_CHANGE_CONFLICT', 'conflict'],
    ['P0001', 'LAST_SUPER_ADMIN', 'last-super-admin'],
    ['22023', 'INVALID_ROLE_CHANGE', 'invalid'],
    ['22023', 'SUPER_ADMIN_NOT_FOUND', 'membership-not-found'],
    ['22023', 'AUTH_USER_NOT_FOUND', 'user-not-found'],
  ])('maps database rejection %s / %s', async (code, message, status) => {
    changeMock.mockResolvedValue({
      data: null,
      error: { code, message },
    });

    expect(await changeSuperAdmin(cookies, input)).toEqual({ status });
    expect(changeMock).toHaveBeenCalledTimes(1);
  });

  it('keeps an unrecognized write failure uncertain without retrying', async () => {
    changeMock.mockResolvedValue({
      data: null,
      error: { code: '', message: 'Network request failed' },
    });

    expect(await changeSuperAdmin(cookies, input)).toEqual({
      status: 'outcome-unknown',
    });
    expect(changeMock).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['OTHER', 'ROLE_CHANGE_CONFLICT'],
    ['22023', 'LAST_SUPER_ADMIN'],
    ['P0001', 'SUPER_ADMIN_NOT_FOUND'],
    ['P0001', 'AUTH_USER_NOT_FOUND'],
    ['P0001', 'INVALID_ROLE_CHANGE'],
    ['22023', 'HOSPITAL_ADMIN_NOT_FOUND'],
    ['55000', 'ROLE_LOCK_UNAVAILABLE'],
  ])('keeps %s / %s uncertain', async (code, message) => {
    changeMock.mockResolvedValue({
      data: null,
      error: { code, message },
    });

    expect(await changeSuperAdmin(cookies, input)).toEqual({
      status: 'outcome-unknown',
    });
  });

  it('does not retry a write that throws', async () => {
    changeMock.mockRejectedValue(new Error('RESPONSE_LOST'));

    expect(await changeSuperAdmin(cookies, input)).toEqual({
      status: 'outcome-unknown',
    });
    expect(changeMock).toHaveBeenCalledTimes(1);
  });

  it.each([null, '0', -1, 0.5, Number.MAX_SAFE_INTEGER + 1, 1])(
    'does not confirm a new membership with invalid revision %s',
    async (data) => {
      changeMock.mockResolvedValue({ data, error: null });

      expect(await changeSuperAdmin(cookies, input)).toEqual({
        status: 'outcome-unknown',
      });
    },
  );

  it.each([3, 6])('rejects an unexpected existing revision %s', async (data) => {
    changeMock.mockResolvedValue({ data, error: null });

    expect(
      await changeSuperAdmin(cookies, {
        ...input,
        expectedRevision: 4,
      }),
    ).toEqual({ status: 'outcome-unknown' });
  });
});
