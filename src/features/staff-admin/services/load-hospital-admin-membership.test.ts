import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createStaffServerClient } from '@/shared/lib/supabase/create-staff-server-client';

import { loadHospitalAdminMembership } from './load-hospital-admin-membership';

vi.mock('server-only', () => ({}));

vi.mock('@/shared/lib/supabase/create-staff-server-client', () => ({
  createStaffServerClient: vi.fn(),
}));

const actorId = '99000000-0000-4000-8000-000000000001';
const targetId = '99000000-0000-4000-8000-000000000002';
const hospitalId = '10000000-0000-4000-8000-000000000001';
const otherHospitalId = '10000000-0000-4000-8000-000000000002';

const input = {
  hospitalId,
  userId: targetId,
};

const membershipData = {
  hospital_id: hospitalId,
  user_id: targetId,
  membership: {
    is_active: true,
    revision: 7,
  },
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
const lookupMock = vi.fn<(signal: AbortSignal) => Promise<RpcResult>>();

const rpcMock = vi.fn<
  (name: string, args?: Record<string, unknown>) => { abortSignal: typeof accessMock }
>((name) => ({
  abortSignal: name === 'get_staff_access' ? accessMock : lookupMock,
}));

const cookies: Parameters<typeof createStaffServerClient>[0] = {
  getAll: () => [],
  setAll: vi.fn(),
};

function expectNoLookup() {
  expect(lookupMock).not.toHaveBeenCalled();
  expect(rpcMock.mock.calls.some(([name]) => name === 'get_hospital_admin_membership')).toBe(false);
}

describe('loadHospitalAdminMembership', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    createClientMock.mockReset();
    getUserMock.mockReset();
    accessMock.mockReset();
    lookupMock.mockReset();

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

    lookupMock.mockResolvedValue({
      data: membershipData,
      error: null,
    });
  });

  it('returns the requested membership using one session client', async () => {
    expect(await loadHospitalAdminMembership(cookies, input)).toEqual({
      status: 'resolved',
      data: membershipData,
    });

    expect(createClientMock).toHaveBeenCalledExactlyOnceWith(cookies);
    expect(rpcMock).toHaveBeenNthCalledWith(1, 'get_staff_access');
    expect(rpcMock).toHaveBeenNthCalledWith(2, 'get_hospital_admin_membership', {
      p_hospital_id: hospitalId,
      p_user_id: targetId,
    });
    expect(rpcMock).toHaveBeenCalledTimes(2);
    expect(accessMock).toHaveBeenCalledWith(expect.any(AbortSignal));
    expect(lookupMock).toHaveBeenCalledWith(expect.any(AbortSignal));
  });

  it.each([null, { is_active: false, revision: 8 }])(
    'preserves absent and inactive memberships',
    async (membership) => {
      const data = { ...membershipData, membership };
      lookupMock.mockResolvedValue({ data, error: null });

      expect(await loadHospitalAdminMembership(cookies, input)).toEqual({
        status: 'resolved',
        data,
      });
    },
  );

  it('normalizes uppercase UUID input before querying and comparing', async () => {
    const uppercaseId = 'AAAAAAAA-AAAA-4AAA-8AAA-AAAAAAAAAAAA';
    const lowercaseId = uppercaseId.toLowerCase();

    lookupMock.mockResolvedValue({
      data: {
        ...membershipData,
        user_id: lowercaseId,
      },
      error: null,
    });

    const result = await loadHospitalAdminMembership(cookies, {
      hospitalId,
      userId: uppercaseId,
    });

    expect(result.status).toBe('resolved');
    expect(rpcMock).toHaveBeenLastCalledWith('get_hospital_admin_membership', {
      p_hospital_id: hospitalId,
      p_user_id: lowercaseId,
    });
  });

  it.each([
    null,
    {},
    { hospitalId },
    { ...input, userId: 'invalid' },
    { ...input, hospitalId: null },
    { ...input, role: 'super-admin' },
  ])('rejects invalid input before creating a client', async (value) => {
    expect(await loadHospitalAdminMembership(cookies, value)).toEqual({
      status: 'invalid',
    });
    expect(createClientMock).not.toHaveBeenCalled();
  });

  it.each([
    ['AuthSessionMissingError', 'signed-out'],
    ['AuthRetryableFetchError', 'unavailable'],
  ])('handles user lookup error %s', async (name, status) => {
    getUserMock.mockResolvedValue({
      data: { user: null },
      error: { name },
    });

    expect(await loadHospitalAdminMembership(cookies, input)).toEqual({ status });
    expect(rpcMock).not.toHaveBeenCalled();
  });

  it.each([null, { id: actorId, is_anonymous: true }])(
    'rejects missing and anonymous users',
    async (user) => {
      getUserMock.mockResolvedValue({ data: { user }, error: null });

      expect(await loadHospitalAdminMembership(cookies, input)).toEqual({
        status: 'signed-out',
      });
      expect(rpcMock).not.toHaveBeenCalled();
    },
  );

  it.each([
    null,
    { user_id: targetId, role: 'super-admin', hospital_ids: [] },
    { user_id: actorId, role: 'super-admin', hospital_ids: [hospitalId] },
  ])('rejects malformed or mismatched caller access', async (data) => {
    accessMock.mockResolvedValue({ data, error: null });

    expect(await loadHospitalAdminMembership(cookies, input)).toEqual({
      status: 'unavailable',
    });
    expectNoLookup();
  });

  it.each([
    { role: 'none', hospital_ids: [] },
    { role: 'hospital-admin', hospital_ids: [hospitalId] },
  ])('rejects the $role role', async (access) => {
    accessMock.mockResolvedValue({
      data: { user_id: actorId, ...access },
      error: null,
    });

    expect(await loadHospitalAdminMembership(cookies, input)).toEqual({
      status: 'forbidden',
    });
    expectNoLookup();
  });

  const authorizationErrors = [
    ['AUTHENTICATION_REQUIRED', 'signed-out'],
    ['MFA_REQUIRED', 'mfa-required'],
    ['STAFF_ACCOUNT_UNAVAILABLE', 'account-unavailable'],
    ['SUPER_ADMIN_REQUIRED', 'forbidden'],
  ] as const;

  it.each(authorizationErrors)('handles initial access rejection %s', async (message, status) => {
    accessMock.mockResolvedValue({
      data: null,
      error: { code: '42501', message },
    });

    expect(await loadHospitalAdminMembership(cookies, input)).toEqual({ status });
    expectNoLookup();
  });

  it.each(authorizationErrors)(
    'handles authorization rejection during the lookup: %s',
    async (message, status) => {
      lookupMock.mockResolvedValue({
        data: null,
        error: { code: '42501', message },
      });

      expect(await loadHospitalAdminMembership(cookies, input)).toEqual({ status });
    },
  );

  it.each([
    ['INVALID_MEMBERSHIP_QUERY', 'invalid'],
    ['HOSPITAL_NOT_FOUND', 'hospital-not-found'],
  ])('handles lookup validation rejection %s', async (message, status) => {
    lookupMock.mockResolvedValue({
      data: null,
      error: { code: '22023', message },
    });

    expect(await loadHospitalAdminMembership(cookies, input)).toEqual({ status });
  });

  it.each([
    { ...membershipData, hospital_id: otherHospitalId },
    { ...membershipData, user_id: actorId },
    { hospital_id: hospitalId, user_id: targetId },
    { ...membershipData, membership: {} },
    { ...membershipData, membership: { is_active: 'true', revision: 7 } },
    { ...membershipData, membership: { is_active: true, revision: -1 } },
    { ...membershipData, membership: { is_active: true, revision: 0.5 } },
    {
      ...membershipData,
      membership: { is_active: true, revision: Number.MAX_SAFE_INTEGER + 1 },
    },
    { ...membershipData, membership: { is_active: true, revision: '7' } },
    { ...membershipData, unexpected: true },
    null,
  ])('rejects mismatched or malformed membership responses', async (data) => {
    lookupMock.mockResolvedValue({ data, error: null });

    expect(await loadHospitalAdminMembership(cookies, input)).toEqual({
      status: 'unavailable',
    });
  });

  it('does not interpret an error message without its expected code', async () => {
    lookupMock.mockResolvedValue({
      data: null,
      error: { code: 'OTHER', message: 'HOSPITAL_NOT_FOUND' },
    });

    expect(await loadHospitalAdminMembership(cookies, input)).toEqual({
      status: 'unavailable',
    });
  });

  it('does not treat a failed lookup as an absent membership', async () => {
    lookupMock.mockResolvedValue({
      data: null,
      error: { code: '', message: 'Network request failed' },
    });

    expect(await loadHospitalAdminMembership(cookies, input)).toEqual({
      status: 'unavailable',
    });
  });

  it('handles a thrown lookup failure', async () => {
    lookupMock.mockRejectedValue(new Error('NETWORK_FAILURE'));

    expect(await loadHospitalAdminMembership(cookies, input)).toEqual({
      status: 'unavailable',
    });
    expect(lookupMock).toHaveBeenCalledTimes(1);
  });

  it('does not query memberships when access verification throws', async () => {
    accessMock.mockRejectedValue(new Error('ACCESS_FAILURE'));

    expect(await loadHospitalAdminMembership(cookies, input)).toEqual({
      status: 'unavailable',
    });
    expectNoLookup();
  });

  it('handles client initialization failure', async () => {
    createClientMock.mockImplementation(() => {
      throw new Error('CONFIGURATION_FAILURE');
    });

    expect(await loadHospitalAdminMembership(cookies, input)).toEqual({
      status: 'unavailable',
    });
    expect(rpcMock).not.toHaveBeenCalled();
  });
});
