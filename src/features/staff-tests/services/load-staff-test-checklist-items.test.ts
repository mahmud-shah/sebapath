import { beforeEach, describe, expect, it, vi } from 'vitest';

import { apiConfig } from '@/shared/config/api';
import { createStaffServerClient } from '@/shared/lib/supabase/create-staff-server-client';

import type { StaffTestChecklistItem } from '../types/staff-test-checklist-items';
import { loadStaffTestChecklistItems } from './load-staff-test-checklist-items';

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

const items: StaffTestChecklistItem[] = [
  {
    item_id: '60000000-0000-4000-8000-00000000000a',
    slug: 'national-id-card',
    name_bn: 'জাতীয় পরিচয়পত্র',
    name_en: 'National ID card',
    is_active: true,
    linked: true,
  },
  {
    item_id: '60000000-0000-4000-8000-00000000000b',
    slug: 'payment-slip',
    name_bn: 'টাকা জমার রসিদ',
    name_en: 'Payment slip',
    is_active: false,
    linked: false,
  },
];

function response() {
  return {
    user_id: userId,
    hospital_id: hospitalId,
    test_id: testId,
    items: items.map((item) => ({ ...item })),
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

describe('loadStaffTestChecklistItems', () => {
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

  it('returns validated items using the supplied cookie adapter', async () => {
    await expect(loadStaffTestChecklistItems(cookies, query)).resolves.toEqual({
      status: 'resolved',
      data: response(),
    });

    expect(createClient).toHaveBeenCalledExactlyOnceWith(cookies);
    expect(getUser).toHaveBeenCalledTimes(1);
    expect(rpc).toHaveBeenCalledExactlyOnceWith('get_staff_test_checklist_items', {
      p_hospital_id: hospitalId,
      p_test_id: testId,
    });
    expect(abortSignal).toHaveBeenCalledWith(expect.any(AbortSignal));
  });

  it('uses the configured database timeout', async () => {
    const timeout = vi.spyOn(AbortSignal, 'timeout');

    try {
      await loadStaffTestChecklistItems(cookies, query);

      expect(timeout).toHaveBeenCalledWith(apiConfig.databaseTimeoutMs);
    } finally {
      timeout.mockRestore();
    }
  });

  it('normalizes the requested IDs', async () => {
    await expect(
      loadStaffTestChecklistItems(cookies, {
        hospitalId: hospitalId.toUpperCase(),
        testId: testId.toUpperCase(),
      }),
    ).resolves.toEqual({
      status: 'resolved',
      data: response(),
    });

    expect(rpc).toHaveBeenCalledWith('get_staff_test_checklist_items', {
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

    await expect(loadStaffTestChecklistItems(cookies, query)).resolves.toEqual({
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
        items: items.map((item) => ({ ...item, item_id: item.item_id.toUpperCase() })),
      },
      error: null,
    });

    await expect(loadStaffTestChecklistItems(cookies, query)).resolves.toEqual({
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
    await expect(loadStaffTestChecklistItems(cookies, input)).resolves.toEqual({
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

    await expect(loadStaffTestChecklistItems(cookies, query)).resolves.toEqual({
      status: 'signed-out',
    });

    expect(rpc).not.toHaveBeenCalled();
  });

  it('handles other authentication errors without requesting items', async () => {
    getUser.mockResolvedValue({
      data: { user: null },
      error: { name: 'AuthRetryableFetchError' },
    });

    await expect(loadStaffTestChecklistItems(cookies, query)).resolves.toEqual({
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

    await expect(loadStaffTestChecklistItems(cookies, query)).resolves.toEqual({
      status: 'unavailable',
    });

    expect(rpc).not.toHaveBeenCalled();
  });

  it('rejects a missing user', async () => {
    getUser.mockResolvedValue({
      data: { user: null },
      error: null,
    });

    await expect(loadStaffTestChecklistItems(cookies, query)).resolves.toEqual({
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

    await expect(loadStaffTestChecklistItems(cookies, query)).resolves.toEqual({
      status: 'signed-out',
    });

    expect(rpc).not.toHaveBeenCalled();
  });

  it.each([
    ['42501', 'AUTHENTICATION_REQUIRED', 'signed-out'],
    ['42501', 'MFA_REQUIRED', 'mfa-required'],
    ['42501', 'STAFF_ACCOUNT_UNAVAILABLE', 'account-unavailable'],
    ['42501', 'HOSPITAL_ACCESS_REQUIRED', 'forbidden'],
    ['22023', 'INVALID_TEST_CHECKLIST_ITEMS_QUERY', 'invalid'],
    ['22023', 'HOSPITAL_NOT_FOUND', 'hospital-not-found'],
    ['22023', 'TEST_NOT_FOUND', 'test-not-found'],
  ] as const)('maps %s / %s to %s', async (code, message, status) => {
    abortSignal.mockResolvedValue({
      data: null,
      error: { code, message },
    });

    await expect(loadStaffTestChecklistItems(cookies, query)).resolves.toEqual({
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

    await expect(loadStaffTestChecklistItems(cookies, query)).resolves.toEqual({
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

    await expect(loadStaffTestChecklistItems(cookies, query)).resolves.toEqual({
      status: 'forbidden',
    });
  });

  it('accepts a hospital without checklist items', async () => {
    const data = { ...response(), items: [] };
    abortSignal.mockResolvedValue({ data, error: null });

    await expect(loadStaffTestChecklistItems(cookies, query)).resolves.toEqual({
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

    await expect(loadStaffTestChecklistItems(cookies, query)).resolves.toEqual({
      status: 'unavailable',
    });
  });

  it.each<{ name: string; items: unknown[] }>([
    {
      name: 'a repeated item ID',
      items: [items[0], { ...items[1], item_id: items[0]?.item_id }],
    },
    { name: 'a missing link state', items: [{ ...items[0], linked: undefined }] },
    { name: 'a non-boolean link state', items: [{ ...items[0], linked: 'true' }] },
    { name: 'a blank name', items: [{ ...items[0], name_en: '' }] },
    { name: 'an unexpected field', items: [{ ...items[0], revision: 1 }] },
  ])('rejects items containing $name', async ({ items: list }) => {
    abortSignal.mockResolvedValue({ data: { ...response(), items: list }, error: null });

    await expect(loadStaffTestChecklistItems(cookies, query)).resolves.toEqual({
      status: 'unavailable',
    });
  });

  it.each([null, {}, [], 'invalid', { data: response() }, { ...response(), role: 'super-admin' }])(
    'rejects malformed database data: %j',
    async (data) => {
      abortSignal.mockResolvedValue({ data, error: null });

      await expect(loadStaffTestChecklistItems(cookies, query)).resolves.toEqual({
        status: 'unavailable',
      });
    },
  );

  it('handles client initialization failure', async () => {
    createClient.mockImplementation(() => {
      throw new Error('Configuration failure');
    });

    await expect(loadStaffTestChecklistItems(cookies, query)).resolves.toEqual({
      status: 'unavailable',
    });

    expect(rpc).not.toHaveBeenCalled();
  });

  it('handles a rejected user verification request', async () => {
    getUser.mockRejectedValue(new Error('Authentication request failed'));

    await expect(loadStaffTestChecklistItems(cookies, query)).resolves.toEqual({
      status: 'unavailable',
    });

    expect(rpc).not.toHaveBeenCalled();
  });

  it('handles a synchronous RPC failure', async () => {
    rpc.mockImplementation(() => {
      throw new Error('RPC initialization failed');
    });

    await expect(loadStaffTestChecklistItems(cookies, query)).resolves.toEqual({
      status: 'unavailable',
    });

    expect(rpc).toHaveBeenCalledTimes(1);
  });

  it('handles a rejected database request without retrying', async () => {
    abortSignal.mockRejectedValue(new Error('Database request failed'));

    await expect(loadStaffTestChecklistItems(cookies, query)).resolves.toEqual({
      status: 'unavailable',
    });

    expect(rpc).toHaveBeenCalledTimes(1);
  });

  it('handles an aborted database request', async () => {
    abortSignal.mockRejectedValue(new DOMException('Request timed out', 'TimeoutError'));

    await expect(loadStaffTestChecklistItems(cookies, query)).resolves.toEqual({
      status: 'unavailable',
    });

    expect(rpc).toHaveBeenCalledTimes(1);
  });
});
