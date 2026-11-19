import { beforeEach, describe, expect, it, vi } from 'vitest';

import { apiConfig } from '@/shared/config/api';
import { createStaffServerClient } from '@/shared/lib/supabase/create-staff-server-client';

import type { StaffTestAlias } from '../types/staff-test-aliases';
import { loadStaffTestAliases } from './load-staff-test-aliases';

vi.mock('server-only', () => ({}));

vi.mock('@/shared/lib/supabase/create-staff-server-client', () => ({
  createStaffServerClient: vi.fn(),
}));

const createClient = vi.mocked(createStaffServerClient);

const userId = '98000000-0000-4000-8000-00000000000a';
const hospitalId = '10000000-0000-4000-8000-00000000000a';
const otherHospitalId = '10000000-0000-4000-8000-00000000000b';
const testId = '40000000-0000-4000-8000-00000000000a';
const otherTestId = '40000000-0000-4000-8000-00000000000b';
const query = { hospitalId, testId };

const aliases: StaffTestAlias[] = [
  { alias_id: '50000000-0000-4000-8000-00000000000a', alias: 'সিবিসি', language: 'bn' },
  { alias_id: '50000000-0000-4000-8000-00000000000b', alias: 'cbc', language: 'en' },
];

function response() {
  return {
    user_id: userId,
    hospital_id: hospitalId,
    test_id: testId,
    aliases: aliases.map((alias) => ({ ...alias })),
  };
}

type UserResult = {
  data: {
    user: {
      id: string;
      is_anonymous: boolean;
    } | null;
  };
  error: {
    name: string;
  } | null;
};

type RpcResult = {
  data: unknown;
  error: {
    code: string;
    message: string;
  } | null;
};

const getUser = vi.fn<() => Promise<UserResult>>();
const abortSignal = vi.fn<(signal: AbortSignal) => Promise<RpcResult>>();
const rpc = vi.fn();

const cookies: Parameters<typeof createStaffServerClient>[0] = {
  getAll: () => [],
  setAll: () => {},
};

describe('loadStaffTestAliases', () => {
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
      data: response(),
      error: null,
    });

    rpc.mockReturnValue({ abortSignal });

    createClient.mockReturnValue({
      auth: { getUser },
      rpc,
    } as unknown as ReturnType<typeof createStaffServerClient>);
  });

  it('returns validated aliases using the supplied cookie adapter', async () => {
    await expect(loadStaffTestAliases(cookies, query)).resolves.toEqual({
      status: 'resolved',
      data: response(),
    });

    expect(createClient).toHaveBeenCalledExactlyOnceWith(cookies);
    expect(getUser).toHaveBeenCalledTimes(1);
    expect(rpc).toHaveBeenCalledExactlyOnceWith('get_staff_test_aliases', {
      p_hospital_id: hospitalId,
      p_test_id: testId,
    });
    expect(abortSignal).toHaveBeenCalledWith(expect.any(AbortSignal));
  });

  it('uses the configured database timeout', async () => {
    const timeout = vi.spyOn(AbortSignal, 'timeout');

    try {
      await loadStaffTestAliases(cookies, query);

      expect(timeout).toHaveBeenCalledWith(apiConfig.databaseTimeoutMs);
    } finally {
      timeout.mockRestore();
    }
  });

  it('normalizes the requested IDs', async () => {
    await expect(
      loadStaffTestAliases(cookies, {
        hospitalId: hospitalId.toUpperCase(),
        testId: testId.toUpperCase(),
      }),
    ).resolves.toEqual({
      status: 'resolved',
      data: response(),
    });

    expect(rpc).toHaveBeenCalledWith('get_staff_test_aliases', {
      p_hospital_id: hospitalId,
      p_test_id: testId,
    });
  });

  it('compares caller UUIDs without case differences', async () => {
    getUser.mockResolvedValue({
      data: {
        user: {
          id: userId.toUpperCase(),
          is_anonymous: false,
        },
      },
      error: null,
    });

    await expect(loadStaffTestAliases(cookies, query)).resolves.toEqual({
      status: 'resolved',
      data: response(),
    });
  });

  it('normalizes returned UUIDs before checking identities', async () => {
    abortSignal.mockResolvedValue({
      data: {
        user_id: userId.toUpperCase(),
        hospital_id: hospitalId.toUpperCase(),
        test_id: testId.toUpperCase(),
        aliases: aliases.map((alias) => ({ ...alias, alias_id: alias.alias_id.toUpperCase() })),
      },
      error: null,
    });

    await expect(loadStaffTestAliases(cookies, query)).resolves.toEqual({
      status: 'resolved',
      data: response(),
    });
  });

  it.each([
    null,
    undefined,
    {},
    { hospitalId },
    { hospitalId, testId: 'invalid' },
    { hospitalId: null, testId },
    { ...query, role: 'super-admin' },
    { ...query, userId },
  ])('rejects invalid input before creating a client: %j', async (input) => {
    await expect(loadStaffTestAliases(cookies, input)).resolves.toEqual({
      status: 'invalid',
    });

    expect(createClient).not.toHaveBeenCalled();
    expect(getUser).not.toHaveBeenCalled();
    expect(rpc).not.toHaveBeenCalled();
  });

  it('handles a missing session', async () => {
    getUser.mockResolvedValue({
      data: { user: null },
      error: { name: 'AuthSessionMissingError' },
    });

    await expect(loadStaffTestAliases(cookies, query)).resolves.toEqual({
      status: 'signed-out',
    });

    expect(rpc).not.toHaveBeenCalled();
  });

  it('handles other authentication errors without requesting aliases', async () => {
    getUser.mockResolvedValue({
      data: { user: null },
      error: { name: 'AuthRetryableFetchError' },
    });

    await expect(loadStaffTestAliases(cookies, query)).resolves.toEqual({
      status: 'unavailable',
    });

    expect(rpc).not.toHaveBeenCalled();
  });

  it('prioritizes an authentication error over an accompanying user', async () => {
    getUser.mockResolvedValue({
      data: {
        user: { id: userId, is_anonymous: false },
      },
      error: { name: 'AuthRetryableFetchError' },
    });

    await expect(loadStaffTestAliases(cookies, query)).resolves.toEqual({
      status: 'unavailable',
    });

    expect(rpc).not.toHaveBeenCalled();
  });

  it('rejects a missing user', async () => {
    getUser.mockResolvedValue({
      data: { user: null },
      error: null,
    });

    await expect(loadStaffTestAliases(cookies, query)).resolves.toEqual({
      status: 'signed-out',
    });

    expect(rpc).not.toHaveBeenCalled();
  });

  it('rejects an anonymous user', async () => {
    getUser.mockResolvedValue({
      data: {
        user: { id: userId, is_anonymous: true },
      },
      error: null,
    });

    await expect(loadStaffTestAliases(cookies, query)).resolves.toEqual({
      status: 'signed-out',
    });

    expect(rpc).not.toHaveBeenCalled();
  });

  it.each([
    ['42501', 'AUTHENTICATION_REQUIRED', 'signed-out'],
    ['42501', 'MFA_REQUIRED', 'mfa-required'],
    ['42501', 'STAFF_ACCOUNT_UNAVAILABLE', 'account-unavailable'],
    ['42501', 'HOSPITAL_ACCESS_REQUIRED', 'forbidden'],
    ['22023', 'INVALID_TEST_ALIASES_QUERY', 'invalid'],
    ['22023', 'HOSPITAL_NOT_FOUND', 'hospital-not-found'],
    ['22023', 'TEST_NOT_FOUND', 'test-not-found'],
  ] as const)('maps %s / %s to %s', async (code, message, status) => {
    abortSignal.mockResolvedValue({
      data: null,
      error: { code, message },
    });

    await expect(loadStaffTestAliases(cookies, query)).resolves.toEqual({
      status,
    });
  });

  it.each([
    ['XX000', 'MFA_REQUIRED'],
    ['42501', 'HOSPITAL_NOT_FOUND'],
    ['22023', 'HOSPITAL_ACCESS_REQUIRED'],
    ['42501', 'TEST_NOT_FOUND'],
    ['22023', 'INVALID_HOSPITAL_ID'],
    ['42501', 'Unexpected permission failure'],
    ['57014', 'canceling statement due to statement timeout'],
  ])('does not misclassify an unexpected error: %s / %s', async (code, message) => {
    abortSignal.mockResolvedValue({
      data: null,
      error: { code, message },
    });

    await expect(loadStaffTestAliases(cookies, query)).resolves.toEqual({
      status: 'unavailable',
    });
  });

  it('prioritizes a database error over accompanying data', async () => {
    abortSignal.mockResolvedValue({
      data: response(),
      error: {
        code: '42501',
        message: 'HOSPITAL_ACCESS_REQUIRED',
      },
    });

    await expect(loadStaffTestAliases(cookies, query)).resolves.toEqual({
      status: 'forbidden',
    });
  });

  it('accepts a test without aliases', async () => {
    const data = { ...response(), aliases: [] };
    abortSignal.mockResolvedValue({ data, error: null });

    await expect(loadStaffTestAliases(cookies, query)).resolves.toEqual({
      status: 'resolved',
      data,
    });
  });

  it.each([
    { name: 'another caller', patch: { user_id: '98000000-0000-4000-8000-00000000000b' } },
    { name: 'another hospital', patch: { hospital_id: otherHospitalId } },
    { name: 'another test', patch: { test_id: otherTestId } },
  ])('rejects a response for $name', async ({ patch }) => {
    abortSignal.mockResolvedValue({ data: { ...response(), ...patch }, error: null });

    await expect(loadStaffTestAliases(cookies, query)).resolves.toEqual({
      status: 'unavailable',
    });
  });

  it.each<{ name: string; aliases: unknown[] }>([
    { name: 'a repeated name', aliases: [aliases[0], { ...aliases[1], alias: ' সিবিসি ' }] },
    {
      name: 'a repeated alias ID',
      aliases: [aliases[0], { ...aliases[1], alias_id: aliases[0]?.alias_id }],
    },
    { name: 'an unknown language', aliases: [{ ...aliases[0], language: 'hindi' }] },
    { name: 'an unexpected field', aliases: [{ ...aliases[0], revision: 1 }] },
  ])('rejects aliases containing $name', async ({ aliases: list }) => {
    abortSignal.mockResolvedValue({ data: { ...response(), aliases: list }, error: null });

    await expect(loadStaffTestAliases(cookies, query)).resolves.toEqual({
      status: 'unavailable',
    });
  });

  it.each([null, {}, [], 'invalid', { data: response() }, { ...response(), role: 'super-admin' }])(
    'rejects malformed database data: %j',
    async (data) => {
      abortSignal.mockResolvedValue({ data, error: null });

      await expect(loadStaffTestAliases(cookies, query)).resolves.toEqual({
        status: 'unavailable',
      });
    },
  );

  it('handles client initialization failure', async () => {
    createClient.mockImplementation(() => {
      throw new Error('Configuration failure');
    });

    await expect(loadStaffTestAliases(cookies, query)).resolves.toEqual({
      status: 'unavailable',
    });

    expect(rpc).not.toHaveBeenCalled();
  });

  it('handles a rejected user verification request', async () => {
    getUser.mockRejectedValue(new Error('Authentication request failed'));

    await expect(loadStaffTestAliases(cookies, query)).resolves.toEqual({
      status: 'unavailable',
    });

    expect(rpc).not.toHaveBeenCalled();
  });

  it('handles a synchronous RPC failure', async () => {
    rpc.mockImplementation(() => {
      throw new Error('RPC initialization failed');
    });

    await expect(loadStaffTestAliases(cookies, query)).resolves.toEqual({
      status: 'unavailable',
    });

    expect(rpc).toHaveBeenCalledTimes(1);
  });

  it('handles a rejected database request without retrying', async () => {
    abortSignal.mockRejectedValue(new Error('Database request failed'));

    await expect(loadStaffTestAliases(cookies, query)).resolves.toEqual({
      status: 'unavailable',
    });

    expect(rpc).toHaveBeenCalledTimes(1);
  });

  it('handles an aborted database request', async () => {
    abortSignal.mockRejectedValue(new DOMException('Request timed out', 'TimeoutError'));

    await expect(loadStaffTestAliases(cookies, query)).resolves.toEqual({
      status: 'unavailable',
    });

    expect(rpc).toHaveBeenCalledTimes(1);
  });
});
