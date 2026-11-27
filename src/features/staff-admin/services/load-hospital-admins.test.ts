import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createStaffServerClient } from '@/shared/lib/supabase/create-staff-server-client';

import { loadHospitalAdmins } from './load-hospital-admins';

vi.mock('server-only', () => ({}));
vi.mock('@/shared/lib/supabase/create-staff-server-client', () => ({
  createStaffServerClient: vi.fn(),
}));

const createClient = vi.mocked(createStaffServerClient);
const getUser = vi.fn();
const abortSignal = vi.fn();
const rpc = vi.fn(() => ({ abortSignal }));
const cookies = { getAll: vi.fn(() => []), setAll: vi.fn() };

const userId = '98000000-0000-4000-8000-00000000000a';
const hospitalId = '10000000-0000-4000-8000-00000000000a';
const adminId = '98000000-0000-4000-8000-00000000000b';

const data = {
  user_id: userId,
  hospital_id: hospitalId,
  admins: [{ user_id: adminId, email: 'admin@example.com', is_active: true, revision: 1 }],
};

function failure(code: string, message: string) {
  return { data: null, error: { code, message } };
}

describe('loadHospitalAdmins', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    createClient.mockReset();
    createClient.mockReturnValue({
      auth: { getUser },
      rpc,
    } as unknown as ReturnType<typeof createStaffServerClient>);
    getUser.mockResolvedValue({
      data: { user: { id: userId, is_anonymous: false } },
      error: null,
    });
    abortSignal.mockResolvedValue({ data, error: null });
  });

  it('lists the hospital admins with one session client', async () => {
    await expect(loadHospitalAdmins(cookies, { hospitalId })).resolves.toEqual({
      status: 'resolved',
      data,
    });
    expect(createClient).toHaveBeenCalledExactlyOnceWith(cookies);
    expect(rpc).toHaveBeenCalledExactlyOnceWith('get_hospital_admins', {
      p_hospital_id: hospitalId,
    });
    expect(abortSignal).toHaveBeenCalledWith(expect.any(AbortSignal));
  });

  it('lowercases the requested ID', async () => {
    await loadHospitalAdmins(cookies, { hospitalId: hospitalId.toUpperCase() });
    expect(rpc).toHaveBeenCalledWith('get_hospital_admins', { p_hospital_id: hospitalId });
  });

  it.each([null, {}, { hospitalId: 'x' }, { hospitalId, extra: 1 }])(
    'rejects invalid input %j before creating a client',
    async (input) => {
      await expect(loadHospitalAdmins(cookies, input)).resolves.toEqual({ status: 'invalid' });
      expect(createClient).not.toHaveBeenCalled();
    },
  );

  it.each([null, { id: userId, is_anonymous: true }])(
    'rejects a missing or anonymous user',
    async (user) => {
      getUser.mockResolvedValue({ data: { user }, error: null });
      await expect(loadHospitalAdmins(cookies, { hospitalId })).resolves.toEqual({
        status: 'signed-out',
      });
      expect(rpc).not.toHaveBeenCalled();
    },
  );

  it.each([
    ['AuthSessionMissingError', 'signed-out'],
    ['AuthRetryableFetchError', 'unavailable'],
  ])('handles authentication error %s', async (name, status) => {
    getUser.mockResolvedValue({ data: { user: null }, error: { name } });
    await expect(loadHospitalAdmins(cookies, { hospitalId })).resolves.toEqual({ status });
  });

  it.each([
    ['42501', 'AUTHENTICATION_REQUIRED', 'signed-out'],
    ['42501', 'MFA_REQUIRED', 'mfa-required'],
    ['42501', 'STAFF_ACCOUNT_UNAVAILABLE', 'account-unavailable'],
    ['42501', 'SUPER_ADMIN_REQUIRED', 'forbidden'],
    ['22023', 'INVALID_HOSPITAL_ID', 'invalid'],
    ['22023', 'HOSPITAL_NOT_FOUND', 'hospital-not-found'],
    ['42501', 'HOSPITAL_ACCESS_REQUIRED', 'unavailable'],
    ['22023', 'SUPER_ADMIN_REQUIRED', 'unavailable'],
    ['42501', 'HOSPITAL_NOT_FOUND', 'unavailable'],
    ['XX000', 'Private detail', 'unavailable'],
  ])('maps database error %s/%s to %s', async (code, message, status) => {
    abortSignal.mockResolvedValue(failure(code, message));
    await expect(loadHospitalAdmins(cookies, { hospitalId })).resolves.toEqual({ status });
  });

  it.each([
    { ...data, user_id: adminId },
    { ...data, hospital_id: '10000000-0000-4000-8000-00000000000b' },
    { ...data, admins: [{ ...data.admins[0], revision: -1 }] },
    { ...data, extra: true },
    null,
  ])('rejects a mismatched or malformed response', async (response) => {
    abortSignal.mockResolvedValue({ data: response, error: null });
    await expect(loadHospitalAdmins(cookies, { hospitalId })).resolves.toEqual({
      status: 'unavailable',
    });
  });

  it('accepts an uppercase caller ID in the response', async () => {
    abortSignal.mockResolvedValue({
      data: { ...data, user_id: userId.toUpperCase() },
      error: null,
    });
    await expect(loadHospitalAdmins(cookies, { hospitalId })).resolves.toMatchObject({
      status: 'resolved',
    });
  });

  it('reports a thrown database call as unavailable', async () => {
    abortSignal.mockRejectedValue(new DOMException('Timed out', 'TimeoutError'));
    await expect(loadHospitalAdmins(cookies, { hospitalId })).resolves.toEqual({
      status: 'unavailable',
    });
  });
});
