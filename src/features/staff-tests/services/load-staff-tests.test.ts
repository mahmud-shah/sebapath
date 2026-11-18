import { beforeEach, describe, expect, it, vi } from 'vitest';

import { apiConfig } from '@/shared/config/api';
import { createStaffServerClient } from '@/shared/lib/supabase/create-staff-server-client';

import type { StaffTest } from '../types/staff-test';
import { loadStaffTests } from './load-staff-tests';

vi.mock('server-only', () => ({}));

vi.mock('@/shared/lib/supabase/create-staff-server-client', () => ({
  createStaffServerClient: vi.fn(),
}));

const createClient = vi.mocked(createStaffServerClient);

const userId = '98000000-0000-4000-8000-00000000000a';
const hospitalId = '10000000-0000-4000-8000-00000000000a';
const otherHospitalId = '10000000-0000-4000-8000-00000000000b';
const otherTestId = '40000000-0000-4000-8000-00000000000b';

const test: StaffTest = {
  test_id: '40000000-0000-4000-8000-00000000000a',
  hospital_id: hospitalId,
  department_id: '20000000-0000-4000-8000-00000000000a',
  room_id: null,
  payment_room_id: null,
  slug: 'blood-test',
  name_bn: 'রক্ত পরীক্ষা',
  name_en: 'Blood Test',
  explanation_bn: 'রক্তের নমুনা নেওয়া হয়।',
  explanation_en: 'A blood sample is taken.',
  operating_hours_bn: null,
  operating_hours_en: null,
  sample_collection_hours_bn: null,
  sample_collection_hours_en: null,
  report_delivery_bn: null,
  report_delivery_en: null,
  fasting_required: null,
  token_required: null,
  appointment_required: null,
  cost_type: null,
  cost_amount: null,
  price_source: null,
  price_verified_at: null,
  is_active: true,
  revision: 3,
};

function response() {
  return {
    user_id: userId,
    hospital_id: hospitalId,
    tests: [{ ...test }],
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

describe('loadStaffTests', () => {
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

  it('returns a validated test listing using the supplied cookie adapter', async () => {
    await expect(loadStaffTests(cookies, { hospitalId })).resolves.toEqual({
      status: 'resolved',
      data: response(),
    });

    expect(createClient).toHaveBeenCalledExactlyOnceWith(cookies);
    expect(getUser).toHaveBeenCalledTimes(1);
    expect(rpc).toHaveBeenCalledExactlyOnceWith('get_staff_tests', {
      p_hospital_id: hospitalId,
    });
    expect(abortSignal).toHaveBeenCalledWith(expect.any(AbortSignal));
  });

  it('uses the configured database timeout', async () => {
    const timeout = vi.spyOn(AbortSignal, 'timeout');

    try {
      await loadStaffTests(cookies, { hospitalId });

      expect(timeout).toHaveBeenCalledWith(apiConfig.databaseTimeoutMs);
    } finally {
      timeout.mockRestore();
    }
  });

  it('normalizes the requested hospital ID', async () => {
    await expect(
      loadStaffTests(cookies, { hospitalId: hospitalId.toUpperCase() }),
    ).resolves.toEqual({
      status: 'resolved',
      data: response(),
    });

    expect(rpc).toHaveBeenCalledWith('get_staff_tests', {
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

    await expect(loadStaffTests(cookies, { hospitalId })).resolves.toEqual({
      status: 'resolved',
      data: response(),
    });
  });

  it('normalizes returned UUIDs before checking identities', async () => {
    abortSignal.mockResolvedValue({
      data: {
        user_id: userId.toUpperCase(),
        hospital_id: hospitalId.toUpperCase(),
        tests: [
          {
            ...test,
            test_id: test.test_id.toUpperCase(),
            hospital_id: hospitalId.toUpperCase(),
          },
        ],
      },
      error: null,
    });

    await expect(loadStaffTests(cookies, { hospitalId })).resolves.toEqual({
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
    { hospitalId, userId },
  ])('rejects invalid input before creating a client: %j', async (input) => {
    await expect(loadStaffTests(cookies, input)).resolves.toEqual({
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

    await expect(loadStaffTests(cookies, { hospitalId })).resolves.toEqual({
      status: 'signed-out',
    });

    expect(rpc).not.toHaveBeenCalled();
  });

  it('handles other authentication errors without requesting tests', async () => {
    getUser.mockResolvedValue({
      data: { user: null },
      error: { name: 'AuthRetryableFetchError' },
    });

    await expect(loadStaffTests(cookies, { hospitalId })).resolves.toEqual({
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

    await expect(loadStaffTests(cookies, { hospitalId })).resolves.toEqual({
      status: 'unavailable',
    });

    expect(rpc).not.toHaveBeenCalled();
  });

  it('rejects a missing user', async () => {
    getUser.mockResolvedValue({
      data: { user: null },
      error: null,
    });

    await expect(loadStaffTests(cookies, { hospitalId })).resolves.toEqual({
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

    await expect(loadStaffTests(cookies, { hospitalId })).resolves.toEqual({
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

    await expect(loadStaffTests(cookies, { hospitalId })).resolves.toEqual({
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

    await expect(loadStaffTests(cookies, { hospitalId })).resolves.toEqual({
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

    await expect(loadStaffTests(cookies, { hospitalId })).resolves.toEqual({
      status: 'forbidden',
    });
  });

  it('accepts an empty authorized listing', async () => {
    const data = { ...response(), tests: [] };
    abortSignal.mockResolvedValue({ data, error: null });

    await expect(loadStaffTests(cookies, { hospitalId })).resolves.toEqual({
      status: 'resolved',
      data,
    });
  });

  it('preserves inactive tests and current revisions', async () => {
    const data = {
      ...response(),
      tests: [{ ...test, is_active: false, revision: 12 }],
    };
    abortSignal.mockResolvedValue({ data, error: null });

    await expect(loadStaffTests(cookies, { hospitalId })).resolves.toEqual({
      status: 'resolved',
      data,
    });
  });

  it('preserves rooms, timings, requirements and precise price verification', async () => {
    const detailedTest: StaffTest = {
      ...test,
      room_id: '30000000-0000-4000-8000-00000000000a',
      payment_room_id: '30000000-0000-4000-8000-00000000000b',
      operating_hours_bn: 'সকাল ৮টা–দুপুর ২টা',
      operating_hours_en: '8 am–2 pm',
      fasting_required: true,
      token_required: false,
      cost_type: 'paid',
      cost_amount: 150,
      price_source: 'Fee list',
      price_verified_at: '2026-01-01T00:00:00.123456+00:00',
    };
    const data = { ...response(), tests: [detailedTest] };
    abortSignal.mockResolvedValue({ data, error: null });

    await expect(loadStaffTests(cookies, { hospitalId })).resolves.toEqual({
      status: 'resolved',
      data,
    });
  });

  it('preserves the returned test order', async () => {
    const data = {
      ...response(),
      tests: [test, { ...test, test_id: otherTestId, slug: 'urine-test' }],
    };
    abortSignal.mockResolvedValue({ data, error: null });

    await expect(loadStaffTests(cookies, { hospitalId })).resolves.toEqual({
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

    await expect(loadStaffTests(cookies, { hospitalId })).resolves.toEqual({
      status: 'unavailable',
    });
  });

  it('rejects an internally consistent response for the wrong hospital', async () => {
    abortSignal.mockResolvedValue({
      data: {
        ...response(),
        hospital_id: otherHospitalId,
        tests: [{ ...test, hospital_id: otherHospitalId }],
      },
      error: null,
    });

    await expect(loadStaffTests(cookies, { hospitalId })).resolves.toEqual({
      status: 'unavailable',
    });
  });

  it('rejects an empty response for the wrong hospital', async () => {
    abortSignal.mockResolvedValue({
      data: {
        ...response(),
        hospital_id: otherHospitalId,
        tests: [],
      },
      error: null,
    });

    await expect(loadStaffTests(cookies, { hospitalId })).resolves.toEqual({
      status: 'unavailable',
    });
  });

  it.each<{ name: string; tests: unknown[] }>([
    { name: 'a test from another hospital', tests: [{ ...test, hospital_id: otherHospitalId }] },
    { name: 'a duplicate test ID', tests: [test, { ...test, slug: 'urine-test' }] },
    { name: 'a duplicate slug', tests: [test, { ...test, test_id: otherTestId }] },
    { name: 'a negative revision', tests: [{ ...test, revision: -1 }] },
    {
      name: 'a price that does not match its type',
      tests: [{ ...test, cost_type: 'free', cost_amount: 10 }],
    },
    { name: 'an untranslated report time', tests: [{ ...test, report_delivery_bn: 'পরের দিন' }] },
    { name: 'an unexpected field', tests: [{ ...test, internal_note: 'private' }] },
  ])('rejects test data containing $name', async ({ tests }) => {
    abortSignal.mockResolvedValue({
      data: { ...response(), tests },
      error: null,
    });

    await expect(loadStaffTests(cookies, { hospitalId })).resolves.toEqual({
      status: 'unavailable',
    });
  });

  it.each([null, {}, [], 'invalid', { data: response() }, { ...response(), role: 'super-admin' }])(
    'rejects malformed database data: %j',
    async (data) => {
      abortSignal.mockResolvedValue({ data, error: null });

      await expect(loadStaffTests(cookies, { hospitalId })).resolves.toEqual({
        status: 'unavailable',
      });
    },
  );

  it('handles client initialization failure', async () => {
    createClient.mockImplementation(() => {
      throw new Error('Configuration failure');
    });

    await expect(loadStaffTests(cookies, { hospitalId })).resolves.toEqual({
      status: 'unavailable',
    });

    expect(rpc).not.toHaveBeenCalled();
  });

  it('handles a rejected user verification request', async () => {
    getUser.mockRejectedValue(new Error('Authentication request failed'));

    await expect(loadStaffTests(cookies, { hospitalId })).resolves.toEqual({
      status: 'unavailable',
    });

    expect(rpc).not.toHaveBeenCalled();
  });

  it('handles a synchronous RPC failure', async () => {
    rpc.mockImplementation(() => {
      throw new Error('RPC initialization failed');
    });

    await expect(loadStaffTests(cookies, { hospitalId })).resolves.toEqual({
      status: 'unavailable',
    });

    expect(rpc).toHaveBeenCalledTimes(1);
  });

  it('handles a rejected database request without retrying', async () => {
    abortSignal.mockRejectedValue(new Error('Database request failed'));

    await expect(loadStaffTests(cookies, { hospitalId })).resolves.toEqual({
      status: 'unavailable',
    });

    expect(rpc).toHaveBeenCalledTimes(1);
  });

  it('handles an aborted database request', async () => {
    abortSignal.mockRejectedValue(new DOMException('Request timed out', 'TimeoutError'));

    await expect(loadStaffTests(cookies, { hospitalId })).resolves.toEqual({
      status: 'unavailable',
    });

    expect(rpc).toHaveBeenCalledTimes(1);
  });
});
