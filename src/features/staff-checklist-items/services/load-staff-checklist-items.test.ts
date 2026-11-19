import { beforeEach, describe, expect, it, vi } from 'vitest';

import { apiConfig } from '@/shared/config/api';
import { createStaffServerClient } from '@/shared/lib/supabase/create-staff-server-client';

import { loadStaffChecklistItems } from './load-staff-checklist-items';

vi.mock('server-only', () => ({}));

vi.mock('@/shared/lib/supabase/create-staff-server-client', () => ({
  createStaffServerClient: vi.fn(),
}));

const createClient = vi.mocked(createStaffServerClient);

const userId = '98000000-0000-4000-8000-00000000000a';
const hospitalId = '10000000-0000-4000-8000-00000000000a';
const otherHospitalId = '10000000-0000-4000-8000-00000000000b';

const item = {
  item_id: '20000000-0000-4000-8000-00000000000a',
  hospital_id: hospitalId,
  slug: 'national-id-card',
  name_bn: 'জাতীয় পরিচয়পত্র',
  name_en: 'National ID card',
  description_bn: null,
  description_en: null,
  is_active: true,
  revision: 3,
};

function response() {
  return {
    user_id: userId,
    hospital_id: hospitalId,
    items: [{ ...item }],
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

describe('loadStaffChecklistItems', () => {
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

  it('returns a validated item listing', async () => {
    await expect(loadStaffChecklistItems(cookies, { hospitalId })).resolves.toEqual({
      status: 'resolved',
      data: response(),
    });

    expect(createClient).toHaveBeenCalledWith(cookies);
    expect(getUser).toHaveBeenCalledTimes(1);
    expect(rpc).toHaveBeenCalledExactlyOnceWith('get_staff_checklist_items', {
      p_hospital_id: hospitalId,
    });
    expect(abortSignal).toHaveBeenCalledWith(expect.any(AbortSignal));
  });

  it('uses the configured database timeout', async () => {
    const timeout = vi.spyOn(AbortSignal, 'timeout');

    try {
      await loadStaffChecklistItems(cookies, { hospitalId });

      expect(timeout).toHaveBeenCalledWith(apiConfig.databaseTimeoutMs);
    } finally {
      timeout.mockRestore();
    }
  });

  it('normalizes the requested hospital ID', async () => {
    await expect(
      loadStaffChecklistItems(cookies, {
        hospitalId: hospitalId.toUpperCase(),
      }),
    ).resolves.toEqual({
      status: 'resolved',
      data: response(),
    });

    expect(rpc).toHaveBeenCalledWith('get_staff_checklist_items', {
      p_hospital_id: hospitalId,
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

    await expect(loadStaffChecklistItems(cookies, { hospitalId })).resolves.toEqual({
      status: 'resolved',
      data: response(),
    });
  });

  it.each([
    null,
    undefined,
    {},
    { hospitalId: 'invalid' },
    { hospitalId: null },
    { hospitalId, role: 'super-admin' },
  ])('rejects invalid input before creating a client: %j', async (input) => {
    await expect(loadStaffChecklistItems(cookies, input)).resolves.toEqual({
      status: 'invalid',
    });

    expect(createClient).not.toHaveBeenCalled();
    expect(rpc).not.toHaveBeenCalled();
  });

  it('handles a missing session', async () => {
    getUser.mockResolvedValue({
      data: { user: null },
      error: { name: 'AuthSessionMissingError' },
    });

    await expect(loadStaffChecklistItems(cookies, { hospitalId })).resolves.toEqual({
      status: 'signed-out',
    });

    expect(rpc).not.toHaveBeenCalled();
  });

  it('handles other authentication errors without requesting items', async () => {
    getUser.mockResolvedValue({
      data: { user: null },
      error: { name: 'AuthRetryableFetchError' },
    });

    await expect(loadStaffChecklistItems(cookies, { hospitalId })).resolves.toEqual({
      status: 'unavailable',
    });

    expect(rpc).not.toHaveBeenCalled();
  });

  it('rejects a missing user', async () => {
    getUser.mockResolvedValue({
      data: { user: null },
      error: null,
    });

    await expect(loadStaffChecklistItems(cookies, { hospitalId })).resolves.toEqual({
      status: 'signed-out',
    });

    expect(rpc).not.toHaveBeenCalled();
  });

  it('rejects an anonymous user', async () => {
    getUser.mockResolvedValue({
      data: {
        user: {
          id: userId,
          is_anonymous: true,
        },
      },
      error: null,
    });

    await expect(loadStaffChecklistItems(cookies, { hospitalId })).resolves.toEqual({
      status: 'signed-out',
    });

    expect(rpc).not.toHaveBeenCalled();
  });

  it.each([
    ['42501', 'AUTHENTICATION_REQUIRED', 'signed-out'],
    ['42501', 'MFA_REQUIRED', 'mfa-required'],
    ['42501', 'STAFF_ACCOUNT_UNAVAILABLE', 'account-unavailable'],
    ['42501', 'HOSPITAL_ACCESS_REQUIRED', 'forbidden'],
    ['22023', 'INVALID_HOSPITAL_ID', 'invalid'],
    ['22023', 'HOSPITAL_NOT_FOUND', 'hospital-not-found'],
  ] as const)('maps %s / %s to %s', async (code, message, status) => {
    abortSignal.mockResolvedValue({
      data: null,
      error: { code, message },
    });

    await expect(loadStaffChecklistItems(cookies, { hospitalId })).resolves.toEqual({
      status,
    });
  });

  it.each([
    ['XX000', 'MFA_REQUIRED'],
    ['42501', 'HOSPITAL_NOT_FOUND'],
    ['22023', 'HOSPITAL_ACCESS_REQUIRED'],
    ['42501', 'Unexpected permission failure'],
    ['57014', 'canceling statement due to statement timeout'],
  ])('does not misclassify an unexpected error: %s / %s', async (code, message) => {
    abortSignal.mockResolvedValue({
      data: null,
      error: { code, message },
    });

    await expect(loadStaffChecklistItems(cookies, { hospitalId })).resolves.toEqual({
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

    await expect(loadStaffChecklistItems(cookies, { hospitalId })).resolves.toEqual({
      status: 'forbidden',
    });
  });

  it('accepts an empty authorized listing', async () => {
    const data = {
      ...response(),
      items: [],
    };

    abortSignal.mockResolvedValue({ data, error: null });

    await expect(loadStaffChecklistItems(cookies, { hospitalId })).resolves.toEqual({
      status: 'resolved',
      data,
    });
  });

  it('preserves inactive items and current revisions', async () => {
    const data = {
      ...response(),
      items: [{ ...item, is_active: false, revision: 12 }],
    };

    abortSignal.mockResolvedValue({ data, error: null });

    await expect(loadStaffChecklistItems(cookies, { hospitalId })).resolves.toEqual({
      status: 'resolved',
      data,
    });
  });

  it('rejects a response belonging to another caller', async () => {
    abortSignal.mockResolvedValue({
      data: {
        ...response(),
        user_id: '98000000-0000-4000-8000-00000000000b',
      },
      error: null,
    });

    await expect(loadStaffChecklistItems(cookies, { hospitalId })).resolves.toEqual({
      status: 'unavailable',
    });
  });

  it('rejects an internally consistent response for the wrong hospital', async () => {
    abortSignal.mockResolvedValue({
      data: {
        ...response(),
        hospital_id: otherHospitalId,
        items: [{ ...item, hospital_id: otherHospitalId }],
      },
      error: null,
    });

    await expect(loadStaffChecklistItems(cookies, { hospitalId })).resolves.toEqual({
      status: 'unavailable',
    });
  });

  it('rejects an empty response for the wrong hospital', async () => {
    abortSignal.mockResolvedValue({
      data: {
        ...response(),
        hospital_id: otherHospitalId,
        items: [],
      },
      error: null,
    });

    await expect(loadStaffChecklistItems(cookies, { hospitalId })).resolves.toEqual({
      status: 'unavailable',
    });
  });

  it('rejects items mixed in from another hospital', async () => {
    abortSignal.mockResolvedValue({
      data: {
        ...response(),
        items: [{ ...item, hospital_id: otherHospitalId }],
      },
      error: null,
    });

    await expect(loadStaffChecklistItems(cookies, { hospitalId })).resolves.toEqual({
      status: 'unavailable',
    });
  });

  it('rejects duplicate items', async () => {
    abortSignal.mockResolvedValue({
      data: {
        ...response(),
        items: [item, item],
      },
      error: null,
    });

    await expect(loadStaffChecklistItems(cookies, { hospitalId })).resolves.toEqual({
      status: 'unavailable',
    });
  });

  it.each([null, {}, [], 'invalid', { data: response() }])(
    'rejects malformed database data: %j',
    async (data) => {
      abortSignal.mockResolvedValue({ data, error: null });

      await expect(loadStaffChecklistItems(cookies, { hospitalId })).resolves.toEqual({
        status: 'unavailable',
      });
    },
  );

  it('handles client initialization failure', async () => {
    createClient.mockImplementation(() => {
      throw new Error('Configuration failure');
    });

    await expect(loadStaffChecklistItems(cookies, { hospitalId })).resolves.toEqual({
      status: 'unavailable',
    });

    expect(rpc).not.toHaveBeenCalled();
  });

  it('handles a rejected user verification request', async () => {
    getUser.mockRejectedValue(new Error('Authentication request failed'));

    await expect(loadStaffChecklistItems(cookies, { hospitalId })).resolves.toEqual({
      status: 'unavailable',
    });

    expect(rpc).not.toHaveBeenCalled();
  });

  it('handles a rejected database request without retrying', async () => {
    abortSignal.mockRejectedValue(new Error('Database request failed'));

    await expect(loadStaffChecklistItems(cookies, { hospitalId })).resolves.toEqual({
      status: 'unavailable',
    });

    expect(rpc).toHaveBeenCalledTimes(1);
  });

  it('handles an aborted database request', async () => {
    abortSignal.mockRejectedValue(new DOMException('Request timed out', 'TimeoutError'));

    await expect(loadStaffChecklistItems(cookies, { hospitalId })).resolves.toEqual({
      status: 'unavailable',
    });

    expect(rpc).toHaveBeenCalledTimes(1);
  });
});
