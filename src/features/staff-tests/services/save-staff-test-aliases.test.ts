import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createStaffServerClient } from '@/shared/lib/supabase/create-staff-server-client';

import { saveStaffTestAliases } from './save-staff-test-aliases';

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
const testId = '40000000-0000-4000-8000-000000000001';
const otherTestId = '40000000-0000-4000-8000-000000000002';
const aliasId = '50000000-0000-4000-8000-000000000001';
const newAliasId = '50000000-0000-4000-8000-000000000002';

const change = {
  hospitalId,
  testId,
  expectedAliases: [{ aliasId, alias: 'cbc', language: 'en' }],
  aliases: [
    { alias: 'CBC', language: 'en' },
    { alias: 'সিবিসি', language: 'bn' },
  ],
};

const saved = {
  hospital_id: hospitalId,
  test_id: testId,
  aliases: [
    { alias_id: newAliasId, alias: 'সিবিসি', language: 'bn' },
    { alias_id: aliasId, alias: 'CBC', language: 'en' },
  ],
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

describe('saveStaffTestAliases', () => {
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
      if (name === 'save_staff_test_aliases') {
        return { abortSignal: saveRequest };
      }
      throw new Error('Unexpected RPC');
    });
  });

  it.each([
    { ...change, testId: 'invalid' },
    {
      ...change,
      aliases: [
        { alias: 'cbc', language: 'en' },
        { alias: ' CBC ', language: 'bn' },
      ],
    },
    { ...change, expectedAliases: undefined },
  ])('rejects invalid input before creating a client', async (input) => {
    expect(await saveStaffTestAliases(cookies, input)).toEqual({ status: 'invalid' });
    expect(createClient).not.toHaveBeenCalled();
  });

  it('uses caller cookies and sends the loaded and new lists in database form', async () => {
    expect(await saveStaffTestAliases(cookies, change)).toEqual({ status: 'saved', data: saved });

    expect(createClient).toHaveBeenCalledWith(cookies);
    expect(rpc).toHaveBeenNthCalledWith(1, 'get_staff_access');
    expect(rpc).toHaveBeenNthCalledWith(2, 'save_staff_test_aliases', {
      p_hospital_id: hospitalId,
      p_test_id: testId,
      p_expected_aliases: [{ alias_id: aliasId, alias: 'cbc', language: 'en' }],
      p_aliases: [
        { alias: 'CBC', language: 'en' },
        { alias: 'সিবিসি', language: 'bn' },
      ],
    });
    expect(accessRequest).toHaveBeenCalledWith(expect.any(AbortSignal));
    expect(saveRequest).toHaveBeenCalledWith(expect.any(AbortSignal));
    expect(rpc).toHaveBeenCalledTimes(2);
  });

  it('sends trimmed new names and normalized IDs', async () => {
    await saveStaffTestAliases(cookies, {
      ...change,
      hospitalId: hospitalId.toUpperCase(),
      expectedAliases: [{ aliasId: aliasId.toUpperCase(), alias: 'cbc', language: 'en' }],
      aliases: [
        { alias: '  CBC  ', language: 'en' },
        { alias: 'সিবিসি', language: 'bn' },
      ],
    });

    expect(rpc).toHaveBeenLastCalledWith(
      'save_staff_test_aliases',
      expect.objectContaining({
        p_hospital_id: hospitalId,
        p_expected_aliases: [{ alias_id: aliasId, alias: 'cbc', language: 'en' }],
        p_aliases: [
          { alias: 'CBC', language: 'en' },
          { alias: 'সিবিসি', language: 'bn' },
        ],
      }),
    );
  });

  it('accepts removing every alias', async () => {
    const data = { ...saved, aliases: [] };
    saveRequest.mockResolvedValue({ data, error: null });

    expect(await saveStaffTestAliases(cookies, { ...change, aliases: [] })).toEqual({
      status: 'saved',
      data,
    });
  });

  it('allows an administrator assigned to the hospital', async () => {
    accessRequest.mockResolvedValue(access('hospital-admin', [hospitalId]));
    expect(await saveStaffTestAliases(cookies, change)).toEqual({ status: 'saved', data: saved });
  });

  it.each([access('none'), access('hospital-admin', [otherHospitalId])])(
    'rejects a caller without hospital authority',
    async (response) => {
      accessRequest.mockResolvedValue(response);
      expect(await saveStaffTestAliases(cookies, change)).toEqual({ status: 'forbidden' });
      expect(saveRequest).not.toHaveBeenCalled();
    },
  );

  it.each([null, { id: userId, is_anonymous: true }])(
    'rejects a missing or anonymous user',
    async (user) => {
      getUser.mockResolvedValue({ data: { user }, error: null });
      expect(await saveStaffTestAliases(cookies, change)).toEqual({ status: 'signed-out' });
      expect(rpc).not.toHaveBeenCalled();
    },
  );

  it.each([
    ['AuthSessionMissingError', 'signed-out'],
    ['AuthRetryableFetchError', 'unavailable'],
  ])('handles authentication error %s', async (name, status) => {
    getUser.mockResolvedValue({ data: { user: null }, error: { name } });
    expect(await saveStaffTestAliases(cookies, change)).toEqual({ status });
    expect(rpc).not.toHaveBeenCalled();
  });

  it.each([
    ['AUTHENTICATION_REQUIRED', 'signed-out'],
    ['MFA_REQUIRED', 'mfa-required'],
    ['STAFF_ACCOUNT_UNAVAILABLE', 'account-unavailable'],
    ['HOSPITAL_ACCESS_REQUIRED', 'forbidden'],
  ])('handles access rejection %s before writing', async (message, status) => {
    accessRequest.mockResolvedValue(failure('42501', message));
    expect(await saveStaffTestAliases(cookies, change)).toEqual({ status });
    expect(saveRequest).not.toHaveBeenCalled();
  });

  it.each([
    null,
    { user_id: otherUserId, role: 'super-admin', hospital_ids: [] },
    { user_id: userId, role: 'super-admin', hospital_ids: [], extra: true },
  ])('rejects malformed or mismatched access data', async (data) => {
    accessRequest.mockResolvedValue({ data, error: null });
    expect(await saveStaffTestAliases(cookies, change)).toEqual({ status: 'unavailable' });
    expect(saveRequest).not.toHaveBeenCalled();
  });

  it.each([
    ['42501', 'AUTHENTICATION_REQUIRED', 'signed-out'],
    ['42501', 'MFA_REQUIRED', 'mfa-required'],
    ['42501', 'STAFF_ACCOUNT_UNAVAILABLE', 'account-unavailable'],
    ['42501', 'HOSPITAL_ACCESS_REQUIRED', 'forbidden'],
    ['P0001', 'TEST_ALIASES_CHANGE_CONFLICT', 'conflict'],
    ['22023', 'INVALID_TEST_ALIASES_CHANGE', 'invalid'],
    ['22023', 'HOSPITAL_NOT_FOUND', 'hospital-not-found'],
    ['22023', 'TEST_NOT_FOUND', 'test-not-found'],
  ])('maps save rejection %s/%s', async (code, message, status) => {
    saveRequest.mockResolvedValue(failure(code, message));
    expect(await saveStaffTestAliases(cookies, change)).toEqual({ status });
    expect(saveRequest).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['XX000', 'TEST_ALIASES_CHANGE_CONFLICT'],
    ['22023', 'TEST_ALIASES_CHANGE_CONFLICT'],
    ['P0001', 'TEST_NOT_FOUND'],
    ['22023', 'INVALID_TEST_CHANGE'],
    ['55000', 'ROLE_LOCK_UNAVAILABLE'],
    ['', 'Network failure'],
  ])('treats an unrecognized save error %s/%s as uncertain', async (code, message) => {
    saveRequest.mockResolvedValue(failure(code, message));
    expect(await saveStaffTestAliases(cookies, change)).toEqual({ status: 'outcome-unknown' });
    expect(saveRequest).toHaveBeenCalledTimes(1);
  });

  it.each<{ name: string; data: unknown }>([
    { name: 'another hospital', data: { ...saved, hospital_id: otherHospitalId } },
    { name: 'another test', data: { ...saved, test_id: otherTestId } },
    { name: 'a missing alias', data: { ...saved, aliases: saved.aliases.slice(0, 1) } },
    {
      name: 'an extra alias',
      data: {
        ...saved,
        aliases: [
          ...saved.aliases,
          { alias_id: '50000000-0000-4000-8000-000000000003', alias: 'x', language: 'en' },
        ],
      },
    },
    {
      name: 'a changed name',
      data: { ...saved, aliases: [saved.aliases[0], { ...saved.aliases[1], alias: 'cbc' }] },
    },
    {
      name: 'a changed language',
      data: {
        ...saved,
        aliases: [saved.aliases[0], { ...saved.aliases[1], language: 'banglish' }],
      },
    },
    { name: 'a caller field', data: { ...saved, user_id: userId } },
    { name: 'no data', data: null },
  ])('rejects a saved response with $name', async ({ data }) => {
    saveRequest.mockResolvedValue({ data, error: null });
    expect(await saveStaffTestAliases(cookies, change)).toEqual({ status: 'outcome-unknown' });
  });

  it('accepts the saved aliases in any order', async () => {
    const data = { ...saved, aliases: [...saved.aliases].reverse() };
    saveRequest.mockResolvedValue({ data, error: null });

    expect(await saveStaffTestAliases(cookies, change)).toEqual({ status: 'saved', data });
  });

  it('handles client creation failure before a write', async () => {
    createClient.mockImplementation(() => {
      throw new Error('Private configuration detail');
    });

    expect(await saveStaffTestAliases(cookies, change)).toEqual({ status: 'unavailable' });
  });

  it('handles an access timeout before a write', async () => {
    accessRequest.mockRejectedValue(new DOMException('Timed out', 'TimeoutError'));

    expect(await saveStaffTestAliases(cookies, change)).toEqual({ status: 'unavailable' });
    expect(saveRequest).not.toHaveBeenCalled();
  });

  it.each([new Error('Private network detail'), new DOMException('Timed out', 'TimeoutError')])(
    'does not retry after losing a save response',
    async (error) => {
      saveRequest.mockRejectedValue(error);

      expect(await saveStaffTestAliases(cookies, change)).toEqual({ status: 'outcome-unknown' });
      expect(saveRequest).toHaveBeenCalledTimes(1);
      expect(rpc).toHaveBeenCalledTimes(2);
    },
  );
});
