import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createStaffServerClient } from '@/shared/lib/supabase/create-staff-server-client';

import type { StaffHospitalRecord } from '../types/staff-hospital-record';
import { loadStaffHospital } from './load-staff-hospital';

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
const otherHospitalId = '10000000-0000-4000-8000-00000000000b';

const hospital: StaffHospitalRecord = {
  hospital_id: hospitalId,
  slug: 'sylhet-osmani',
  name_bn: 'সিলেট ওসমানী',
  name_en: 'Sylhet Osmani',
  helpline: '16263',
  helpline_verified_at: '2026-01-01T00:00:00+00:00',
  map_latitude: null,
  map_longitude: null,
  map_target_type: null,
  map_verified_at: null,
  is_demo: true,
  is_active: false,
  revision: 7,
};

function failure(code: string, message: string) {
  return { data: null, error: { code, message } };
}

describe('loadStaffHospital', () => {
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

    abortSignal.mockResolvedValue({ data: { user_id: userId, hospital }, error: null });
  });

  it('loads one hospital with a single session client', async () => {
    await expect(loadStaffHospital(cookies, { hospitalId })).resolves.toEqual({
      status: 'resolved',
      data: { user_id: userId, hospital },
    });

    expect(createClient).toHaveBeenCalledExactlyOnceWith(cookies);
    expect(rpc).toHaveBeenCalledExactlyOnceWith('get_staff_hospital', {
      p_hospital_id: hospitalId,
    });
    expect(abortSignal).toHaveBeenCalledWith(expect.any(AbortSignal));
  });

  it('lowercases the requested ID before calling the database', async () => {
    await loadStaffHospital(cookies, { hospitalId: hospitalId.toUpperCase() });
    expect(rpc).toHaveBeenCalledWith('get_staff_hospital', { p_hospital_id: hospitalId });
  });

  it.each([null, {}, { hospitalId: 'x' }, { hospitalId, extra: true }])(
    'rejects invalid input %j before creating a client',
    async (input) => {
      await expect(loadStaffHospital(cookies, input)).resolves.toEqual({ status: 'invalid' });
      expect(createClient).not.toHaveBeenCalled();
    },
  );

  it.each([null, { id: userId, is_anonymous: true }])(
    'rejects a missing or anonymous user',
    async (user) => {
      getUser.mockResolvedValue({ data: { user }, error: null });
      await expect(loadStaffHospital(cookies, { hospitalId })).resolves.toEqual({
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
    await expect(loadStaffHospital(cookies, { hospitalId })).resolves.toEqual({ status });
    expect(rpc).not.toHaveBeenCalled();
  });

  it.each([
    ['42501', 'AUTHENTICATION_REQUIRED', 'signed-out'],
    ['42501', 'MFA_REQUIRED', 'mfa-required'],
    ['42501', 'STAFF_ACCOUNT_UNAVAILABLE', 'account-unavailable'],
    ['42501', 'HOSPITAL_ACCESS_REQUIRED', 'forbidden'],
    ['22023', 'INVALID_HOSPITAL_ID', 'invalid'],
    ['22023', 'HOSPITAL_NOT_FOUND', 'hospital-not-found'],
    ['22023', 'MFA_REQUIRED', 'unavailable'],
    ['42501', 'HOSPITAL_NOT_FOUND', 'unavailable'],
    ['XX000', 'Private detail', 'unavailable'],
  ])('maps database error %s/%s to %s', async (code, message, status) => {
    abortSignal.mockResolvedValue(failure(code, message));
    await expect(loadStaffHospital(cookies, { hospitalId })).resolves.toEqual({ status });
  });

  it.each([
    { user_id: '98000000-0000-4000-8000-00000000000b', hospital },
    { user_id: userId, hospital: { ...hospital, hospital_id: otherHospitalId } },
    { user_id: userId, hospital: { ...hospital, revision: -1 } },
    { user_id: userId, hospital: { ...hospital, helpline_verified_at: null } },
    { user_id: userId, hospital, extra: true },
    { hospital },
    null,
  ])('rejects a mismatched or malformed response', async (data) => {
    abortSignal.mockResolvedValue({ data, error: null });
    await expect(loadStaffHospital(cookies, { hospitalId })).resolves.toEqual({
      status: 'unavailable',
    });
  });

  it('accepts an uppercase caller ID in the response', async () => {
    abortSignal.mockResolvedValue({
      data: { user_id: userId.toUpperCase(), hospital },
      error: null,
    });
    await expect(loadStaffHospital(cookies, { hospitalId })).resolves.toMatchObject({
      status: 'resolved',
    });
  });

  it.each([
    () =>
      createClient.mockImplementation(() => {
        throw new Error('Private configuration detail');
      }),
    () => getUser.mockRejectedValue(new Error('Private detail')),
    () => abortSignal.mockRejectedValue(new DOMException('Timed out', 'TimeoutError')),
  ])('reports unexpected failures as unavailable', async (arrange) => {
    arrange();
    await expect(loadStaffHospital(cookies, { hospitalId })).resolves.toEqual({
      status: 'unavailable',
    });
  });
});
