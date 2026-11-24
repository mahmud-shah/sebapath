import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createStaffServerClient } from '@/shared/lib/supabase/create-staff-server-client';

import { saveStaffHospital } from './save-staff-hospital';

vi.mock('server-only', () => ({}));
vi.mock('@/shared/lib/supabase/create-staff-server-client', () => ({
  createStaffServerClient: vi.fn(),
}));

const createClient = vi.mocked(createStaffServerClient);
const getUser = vi.fn();
const rpc = vi.fn();
const accessRequest = vi.fn();
const saveRequest = vi.fn();
const cookies = { getAll: vi.fn(() => []), setAll: vi.fn() };

const userId = '98000000-0000-4000-8000-000000000001';
const otherUserId = '98000000-0000-4000-8000-000000000002';
const hospitalId = '10000000-0000-4000-8000-000000000001';
const otherHospitalId = '10000000-0000-4000-8000-000000000002';

const change = {
  hospitalId: null,
  slug: 'sylhet-osmani',
  nameBn: 'সিলেট ওসমানী',
  nameEn: 'Sylhet Osmani',
  helpline: null,
  helplineVerified: false,
  mapLatitude: null,
  mapLongitude: null,
  mapTargetType: null,
  mapVerifiedAt: null,
  isDemo: true,
  isActive: false,
  expectedRevision: null,
};

const saved = {
  hospital_id: hospitalId,
  slug: change.slug,
  name_bn: change.nameBn,
  name_en: change.nameEn,
  helpline: null,
  helpline_verified_at: null,
  map_latitude: null,
  map_longitude: null,
  map_target_type: null,
  map_verified_at: null,
  is_demo: true,
  is_active: false,
  revision: 0,
};

const edit = {
  ...change,
  hospitalId,
  helpline: '16263',
  helplineVerified: true,
  mapLatitude: 24.900345,
  mapLongitude: 91.865234,
  mapTargetType: 'entrance',
  mapVerifiedAt: '2026-01-01T06:00:00.123456+06:00',
  isDemo: false,
  isActive: true,
  expectedRevision: 4,
};

const editSaved = {
  ...saved,
  helpline: '16263',
  helpline_verified_at: '2026-02-01T00:00:00.5+00:00',
  map_latitude: 24.900345,
  map_longitude: 91.865234,
  map_target_type: 'entrance',
  map_verified_at: '2026-01-01T00:00:00.123456+00:00',
  is_demo: false,
  is_active: true,
  revision: 5,
};

function access(role: 'super-admin' | 'hospital-admin' | 'none', hospitalIds: string[] = []) {
  return {
    data: { user_id: userId, role, hospital_ids: hospitalIds },
    error: null,
  };
}

function failure(code: string, message: string) {
  return { data: null, error: { code, message } };
}

describe('saveStaffHospital', () => {
  beforeEach(() => {
    vi.resetAllMocks();

    createClient.mockReturnValue({
      auth: { getUser },
      rpc,
    } as unknown as ReturnType<typeof createStaffServerClient>);

    getUser.mockResolvedValue({
      data: { user: { id: userId, is_anonymous: false } },
      error: null,
    });

    accessRequest.mockResolvedValue(access('super-admin'));
    saveRequest.mockResolvedValue({ data: saved, error: null });

    rpc.mockImplementation((name: string) => {
      if (name === 'get_staff_access') {
        return { abortSignal: accessRequest };
      }
      if (name === 'save_staff_hospital') {
        return { abortSignal: saveRequest };
      }
      throw new Error('Unexpected RPC');
    });
  });

  it.each([
    { ...change, expectedRevision: 0 },
    { ...change, helplineVerified: true },
    { ...change, helpline: 'call us' },
    { ...change, role: 'super-admin' },
  ])('rejects invalid input before creating a client', async (input) => {
    expect(await saveStaffHospital(cookies, input)).toEqual({ status: 'invalid' });
    expect(createClient).not.toHaveBeenCalled();
  });

  it('uses caller cookies and all 13 exact RPC parameters for a new hospital', async () => {
    expect(await saveStaffHospital(cookies, change)).toEqual({ status: 'saved', data: saved });

    expect(createClient).toHaveBeenCalledWith(cookies);
    expect(rpc).toHaveBeenNthCalledWith(1, 'get_staff_access');
    expect(rpc).toHaveBeenNthCalledWith(2, 'save_staff_hospital', {
      p_hospital_id: null,
      p_slug: 'sylhet-osmani',
      p_name_bn: 'সিলেট ওসমানী',
      p_name_en: 'Sylhet Osmani',
      p_helpline: null,
      p_helpline_verified: false,
      p_map_latitude: null,
      p_map_longitude: null,
      p_map_target_type: null,
      p_map_verified_at: null,
      p_is_demo: true,
      p_is_active: false,
      p_expected_revision: null,
    });
    expect(accessRequest).toHaveBeenCalledWith(expect.any(AbortSignal));
    expect(saveRequest).toHaveBeenCalledWith(expect.any(AbortSignal));
    expect(rpc).toHaveBeenCalledTimes(2);
  });

  it('sends an edit with helpline, map and revision, and trims names', async () => {
    saveRequest.mockResolvedValue({ data: editSaved, error: null });

    expect(await saveStaffHospital(cookies, { ...edit, nameEn: '  Sylhet Osmani  ' })).toEqual({
      status: 'saved',
      data: editSaved,
    });

    expect(rpc).toHaveBeenLastCalledWith('save_staff_hospital', {
      p_hospital_id: hospitalId,
      p_slug: 'sylhet-osmani',
      p_name_bn: 'সিলেট ওসমানী',
      p_name_en: 'Sylhet Osmani',
      p_helpline: '16263',
      p_helpline_verified: true,
      p_map_latitude: 24.900345,
      p_map_longitude: 91.865234,
      p_map_target_type: 'entrance',
      p_map_verified_at: '2026-01-01T06:00:00.123456+06:00',
      p_is_demo: false,
      p_is_active: true,
      p_expected_revision: 4,
    });
  });

  it.each([access('none'), access('hospital-admin', [hospitalId])])(
    'rejects a caller who is not a super admin before writing',
    async (response) => {
      accessRequest.mockResolvedValue(response);
      expect(await saveStaffHospital(cookies, edit)).toEqual({ status: 'forbidden' });
      expect(saveRequest).not.toHaveBeenCalled();
      expect(rpc).toHaveBeenCalledTimes(1);
    },
  );

  it.each([null, { id: userId, is_anonymous: true }])(
    'rejects a missing or anonymous user',
    async (user) => {
      getUser.mockResolvedValue({ data: { user }, error: null });
      expect(await saveStaffHospital(cookies, change)).toEqual({ status: 'signed-out' });
      expect(rpc).not.toHaveBeenCalled();
    },
  );

  it.each([
    ['AuthSessionMissingError', 'signed-out'],
    ['AuthRetryableFetchError', 'unavailable'],
  ])('handles authentication error %s', async (name, status) => {
    getUser.mockResolvedValue({ data: { user: null }, error: { name } });
    expect(await saveStaffHospital(cookies, change)).toEqual({ status });
    expect(rpc).not.toHaveBeenCalled();
  });

  it.each([
    ['AUTHENTICATION_REQUIRED', 'signed-out'],
    ['MFA_REQUIRED', 'mfa-required'],
    ['STAFF_ACCOUNT_UNAVAILABLE', 'account-unavailable'],
    ['SUPER_ADMIN_REQUIRED', 'forbidden'],
    ['HOSPITAL_ACCESS_REQUIRED', 'unavailable'],
  ])('handles access rejection %s before writing', async (message, status) => {
    accessRequest.mockResolvedValue(failure('42501', message));
    expect(await saveStaffHospital(cookies, change)).toEqual({ status });
    expect(saveRequest).not.toHaveBeenCalled();
  });

  it.each([
    null,
    { user_id: otherUserId, role: 'super-admin', hospital_ids: [] },
    { user_id: userId, role: 'unknown', hospital_ids: [] },
    { user_id: userId, role: 'super-admin', hospital_ids: [], extra: true },
  ])('rejects malformed or mismatched access data', async (data) => {
    accessRequest.mockResolvedValue({ data, error: null });
    expect(await saveStaffHospital(cookies, change)).toEqual({ status: 'unavailable' });
    expect(saveRequest).not.toHaveBeenCalled();
  });

  it('accepts an access response with an uppercase user ID', async () => {
    accessRequest.mockResolvedValue({
      data: { user_id: userId.toUpperCase(), role: 'super-admin', hospital_ids: [] },
      error: null,
    });
    expect(await saveStaffHospital(cookies, change)).toEqual({ status: 'saved', data: saved });
  });

  it('requires the expected SQLSTATE for access error mapping', async () => {
    accessRequest.mockResolvedValue(failure('XX000', 'MFA_REQUIRED'));
    expect(await saveStaffHospital(cookies, change)).toEqual({ status: 'unavailable' });
    expect(saveRequest).not.toHaveBeenCalled();
  });

  it.each([
    ['42501', 'AUTHENTICATION_REQUIRED', 'signed-out'],
    ['42501', 'MFA_REQUIRED', 'mfa-required'],
    ['42501', 'STAFF_ACCOUNT_UNAVAILABLE', 'account-unavailable'],
    ['42501', 'SUPER_ADMIN_REQUIRED', 'forbidden'],
    ['P0001', 'HOSPITAL_CHANGE_CONFLICT', 'conflict'],
    ['P0001', 'HOSPITAL_SLUG_CONFLICT', 'slug-conflict'],
    ['22023', 'INVALID_HOSPITAL_CHANGE', 'invalid'],
    ['22023', 'HOSPITAL_NOT_FOUND', 'hospital-not-found'],
    ['22023', 'HOSPITAL_REVISION_LIMIT', 'revision-limit'],
  ])('maps save rejection %s/%s', async (code, message, status) => {
    saveRequest.mockResolvedValue(failure(code, message));
    expect(await saveStaffHospital(cookies, change)).toEqual({ status });
    expect(saveRequest).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['XX000', 'HOSPITAL_CHANGE_CONFLICT'],
    ['22023', 'HOSPITAL_SLUG_CONFLICT'],
    ['P0001', 'HOSPITAL_NOT_FOUND'],
    ['P0001', 'INVALID_HOSPITAL_CHANGE'],
    ['P0001', 'HOSPITAL_REVISION_LIMIT'],
    ['22023', 'HOSPITAL_CHANGE_CONFLICT'],
    ['42501', 'HOSPITAL_ACCESS_REQUIRED'],
    ['55000', 'ROLE_LOCK_UNAVAILABLE'],
    ['', 'Network failure'],
  ])('treats unrecognized save error %s/%s as uncertain', async (code, message) => {
    saveRequest.mockResolvedValue(failure(code, message));
    expect(await saveStaffHospital(cookies, change)).toEqual({ status: 'outcome-unknown' });
    expect(saveRequest).toHaveBeenCalledTimes(1);
  });

  it.each([
    { slug: 'different' },
    { name_bn: 'অন্য' },
    { is_active: true },
    { revision: 1 },
    { revision: '0' },
    { extra: true },
  ])('rejects a mismatched or malformed creation response %j', async (patch) => {
    saveRequest.mockResolvedValue({ data: { ...saved, ...patch }, error: null });
    expect(await saveStaffHospital(cookies, change)).toEqual({ status: 'outcome-unknown' });
  });

  it('rejects a null save response', async () => {
    saveRequest.mockResolvedValue({ data: null, error: null });
    expect(await saveStaffHospital(cookies, change)).toEqual({ status: 'outcome-unknown' });
  });

  it('rejects an update response for another hospital', async () => {
    saveRequest.mockResolvedValue({
      data: { ...editSaved, hospital_id: otherHospitalId },
      error: null,
    });
    expect(await saveStaffHospital(cookies, edit)).toEqual({ status: 'outcome-unknown' });
  });

  it('rejects a confirmed helpline that came back unverified', async () => {
    saveRequest.mockResolvedValue({
      data: { ...editSaved, helpline: null, helpline_verified_at: null },
      error: null,
    });
    expect(await saveStaffHospital(cookies, edit)).toEqual({ status: 'outcome-unknown' });
  });

  it('rejects nonzero precision beyond microseconds before writing', async () => {
    expect(
      await saveStaffHospital(cookies, { ...edit, mapVerifiedAt: '2026-01-01T00:00:00.1234567Z' }),
    ).toEqual({ status: 'invalid' });
    expect(createClient).not.toHaveBeenCalled();
  });

  it('handles client creation failure before a write', async () => {
    createClient.mockImplementation(() => {
      throw new Error('Private configuration detail');
    });

    expect(await saveStaffHospital(cookies, change)).toEqual({ status: 'unavailable' });
  });

  it('handles an access timeout before a write', async () => {
    accessRequest.mockRejectedValue(new DOMException('Timed out', 'TimeoutError'));

    expect(await saveStaffHospital(cookies, change)).toEqual({ status: 'unavailable' });
    expect(saveRequest).not.toHaveBeenCalled();
  });

  it.each([new Error('Private network detail'), new DOMException('Timed out', 'TimeoutError')])(
    'does not retry after losing a save response',
    async (error) => {
      saveRequest.mockRejectedValue(error);

      expect(await saveStaffHospital(cookies, change)).toEqual({ status: 'outcome-unknown' });
      expect(saveRequest).toHaveBeenCalledTimes(1);
      expect(rpc).toHaveBeenCalledTimes(2);
    },
  );
});
