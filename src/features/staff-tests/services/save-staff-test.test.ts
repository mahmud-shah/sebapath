import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createStaffServerClient } from '@/shared/lib/supabase/create-staff-server-client';

import { saveStaffTest } from './save-staff-test';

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
const departmentId = '20000000-0000-4000-8000-000000000001';
const otherDepartmentId = '20000000-0000-4000-8000-000000000002';
const roomId = '30000000-0000-4000-8000-000000000001';
const paymentRoomId = '30000000-0000-4000-8000-000000000002';
const testId = '40000000-0000-4000-8000-000000000001';
const otherTestId = '40000000-0000-4000-8000-000000000002';
const verifiedAt = '2026-01-01T00:00:00.123456+00:00';

const change = {
  hospitalId,
  testId: null,
  departmentId,
  roomId: null,
  paymentRoomId: null,
  slug: 'blood-test',
  nameBn: 'রক্ত পরীক্ষা',
  nameEn: 'Blood Test',
  explanationBn: 'রক্তের নমুনা নেওয়া হয়।',
  explanationEn: 'A blood sample is taken.',
  operatingHoursBn: null,
  operatingHoursEn: null,
  sampleCollectionHoursBn: null,
  sampleCollectionHoursEn: null,
  reportDeliveryBn: null,
  reportDeliveryEn: null,
  fastingRequired: null,
  tokenRequired: null,
  appointmentRequired: null,
  costType: null,
  costAmount: null,
  priceSource: null,
  priceVerified: false,
  isActive: true,
  expectedRevision: null,
};

const saved = {
  test_id: testId,
  hospital_id: hospitalId,
  department_id: departmentId,
  room_id: null,
  payment_room_id: null,
  slug: change.slug,
  name_bn: change.nameBn,
  name_en: change.nameEn,
  explanation_bn: change.explanationBn,
  explanation_en: change.explanationEn,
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
  revision: 0,
};

const pricedChange = {
  ...change,
  costType: 'paid',
  costAmount: 150,
  priceSource: 'Fee list 2026',
};

const pricedSaved = {
  ...saved,
  cost_type: 'paid',
  cost_amount: 150,
  price_source: 'Fee list 2026',
};

const complete = {
  ...pricedChange,
  roomId,
  paymentRoomId,
  operatingHoursBn: 'সকাল ৮টা–দুপুর ২টা',
  operatingHoursEn: '8 am–2 pm',
  sampleCollectionHoursBn: 'সকাল ৮টা–১১টা',
  sampleCollectionHoursEn: '8–11 am',
  reportDeliveryBn: 'পরের কর্মদিবস',
  reportDeliveryEn: 'Next working day',
  fastingRequired: true,
  tokenRequired: false,
  appointmentRequired: true,
  priceVerified: true,
  isActive: false,
};
const completeSaved = {
  ...pricedSaved,
  room_id: roomId,
  payment_room_id: paymentRoomId,
  operating_hours_bn: complete.operatingHoursBn,
  operating_hours_en: complete.operatingHoursEn,
  sample_collection_hours_bn: complete.sampleCollectionHoursBn,
  sample_collection_hours_en: complete.sampleCollectionHoursEn,
  report_delivery_bn: complete.reportDeliveryBn,
  report_delivery_en: complete.reportDeliveryEn,
  fasting_required: true,
  token_required: false,
  appointment_required: true,
  price_verified_at: verifiedAt,
  is_active: false,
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

describe('saveStaffTest', () => {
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
      if (name === 'save_staff_test') {
        return { abortSignal: saveRequest };
      }
      throw new Error('Unexpected RPC');
    });
  });

  it('rejects invalid input before creating a client', async () => {
    expect(await saveStaffTest(cookies, { ...change, expectedRevision: 0 })).toEqual({
      status: 'invalid',
    });
    expect(createClient).not.toHaveBeenCalled();
  });

  it('rejects verification without a price source before creating a client', async () => {
    expect(
      await saveStaffTest(cookies, { ...pricedChange, priceSource: null, priceVerified: true }),
    ).toEqual({ status: 'invalid' });
    expect(createClient).not.toHaveBeenCalled();
  });

  it('uses caller cookies and all 25 exact RPC parameters', async () => {
    expect(await saveStaffTest(cookies, change)).toEqual({ status: 'saved', data: saved });

    expect(createClient).toHaveBeenCalledWith(cookies);
    expect(rpc).toHaveBeenNthCalledWith(1, 'get_staff_access');
    expect(rpc).toHaveBeenNthCalledWith(2, 'save_staff_test', {
      p_hospital_id: hospitalId,
      p_test_id: null,
      p_department_id: departmentId,
      p_room_id: null,
      p_payment_room_id: null,
      p_slug: change.slug,
      p_name_bn: change.nameBn,
      p_name_en: change.nameEn,
      p_explanation_bn: change.explanationBn,
      p_explanation_en: change.explanationEn,
      p_operating_hours_bn: null,
      p_operating_hours_en: null,
      p_sample_collection_hours_bn: null,
      p_sample_collection_hours_en: null,
      p_report_delivery_bn: null,
      p_report_delivery_en: null,
      p_fasting_required: null,
      p_token_required: null,
      p_appointment_required: null,
      p_cost_type: null,
      p_cost_amount: null,
      p_price_source: null,
      p_price_verified: false,
      p_is_active: true,
      p_expected_revision: null,
    });
    expect(accessRequest).toHaveBeenCalledWith(expect.any(AbortSignal));
    expect(saveRequest).toHaveBeenCalledWith(expect.any(AbortSignal));
    expect(rpc).toHaveBeenCalledTimes(2);
  });

  it('sends a complete test with rooms, timings, requirements and a verified price', async () => {
    saveRequest.mockResolvedValue({ data: completeSaved, error: null });

    expect(await saveStaffTest(cookies, complete)).toEqual({
      status: 'saved',
      data: completeSaved,
    });

    expect(rpc).toHaveBeenLastCalledWith(
      'save_staff_test',
      expect.objectContaining({
        p_room_id: roomId,
        p_payment_room_id: paymentRoomId,
        p_operating_hours_en: '8 am–2 pm',
        p_sample_collection_hours_en: '8–11 am',
        p_report_delivery_en: 'Next working day',
        p_fasting_required: true,
        p_token_required: false,
        p_appointment_required: true,
        p_cost_type: 'paid',
        p_cost_amount: 150,
        p_price_source: 'Fee list 2026',
        p_price_verified: true,
        p_is_active: false,
      }),
    );
  });

  it('sends normalized test text', async () => {
    expect(
      await saveStaffTest(cookies, {
        ...change,
        nameEn: '  Blood Test  ',
        explanationEn: '  A blood sample is taken.  ',
      }),
    ).toEqual({ status: 'saved', data: saved });

    expect(rpc).toHaveBeenLastCalledWith(
      'save_staff_test',
      expect.objectContaining({
        p_name_en: 'Blood Test',
        p_explanation_en: 'A blood sample is taken.',
      }),
    );
  });

  it('allows an administrator assigned to the hospital', async () => {
    accessRequest.mockResolvedValue(access('hospital-admin', [hospitalId]));
    expect(await saveStaffTest(cookies, change)).toEqual({ status: 'saved', data: saved });
  });

  it.each([access('none'), access('hospital-admin', [otherHospitalId])])(
    'rejects a caller without hospital authority',
    async (response) => {
      accessRequest.mockResolvedValue(response);
      expect(await saveStaffTest(cookies, change)).toEqual({ status: 'forbidden' });
      expect(saveRequest).not.toHaveBeenCalled();
      expect(rpc).toHaveBeenCalledTimes(1);
    },
  );

  it.each([null, { id: userId, is_anonymous: true }])(
    'rejects a missing or anonymous user',
    async (user) => {
      getUser.mockResolvedValue({ data: { user }, error: null });
      expect(await saveStaffTest(cookies, change)).toEqual({ status: 'signed-out' });
      expect(rpc).not.toHaveBeenCalled();
    },
  );

  it.each([
    ['AuthSessionMissingError', 'signed-out'],
    ['AuthRetryableFetchError', 'unavailable'],
  ])('handles authentication error %s', async (name, status) => {
    getUser.mockResolvedValue({ data: { user: null }, error: { name } });
    expect(await saveStaffTest(cookies, change)).toEqual({ status });
    expect(rpc).not.toHaveBeenCalled();
  });

  it.each([
    ['AUTHENTICATION_REQUIRED', 'signed-out'],
    ['MFA_REQUIRED', 'mfa-required'],
    ['STAFF_ACCOUNT_UNAVAILABLE', 'account-unavailable'],
    ['HOSPITAL_ACCESS_REQUIRED', 'forbidden'],
  ])('handles access rejection %s before writing', async (message, status) => {
    accessRequest.mockResolvedValue(failure('42501', message));
    expect(await saveStaffTest(cookies, change)).toEqual({ status });
    expect(saveRequest).not.toHaveBeenCalled();
  });

  it.each([
    null,
    { user_id: otherUserId, role: 'super-admin', hospital_ids: [] },
    { user_id: userId, role: 'unknown', hospital_ids: [] },
    { user_id: userId, role: 'super-admin', hospital_ids: [], extra: true },
  ])('rejects malformed or mismatched access data', async (data) => {
    accessRequest.mockResolvedValue({ data, error: null });
    expect(await saveStaffTest(cookies, change)).toEqual({ status: 'unavailable' });
    expect(saveRequest).not.toHaveBeenCalled();
  });

  it('requires the expected SQLSTATE for access error mapping', async () => {
    accessRequest.mockResolvedValue(failure('XX000', 'MFA_REQUIRED'));
    expect(await saveStaffTest(cookies, change)).toEqual({ status: 'unavailable' });
    expect(saveRequest).not.toHaveBeenCalled();
  });

  it.each([4, 5])('accepts an unchanged or incremented revision %s', async (revision) => {
    const data = { ...saved, revision };
    saveRequest.mockResolvedValue({ data, error: null });

    expect(await saveStaffTest(cookies, { ...change, testId, expectedRevision: 4 })).toEqual({
      status: 'saved',
      data,
    });

    expect(rpc).toHaveBeenLastCalledWith(
      'save_staff_test',
      expect.objectContaining({ p_test_id: testId, p_expected_revision: 4 }),
    );
  });

  it.each([
    ['42501', 'AUTHENTICATION_REQUIRED', 'signed-out'],
    ['42501', 'MFA_REQUIRED', 'mfa-required'],
    ['42501', 'STAFF_ACCOUNT_UNAVAILABLE', 'account-unavailable'],
    ['42501', 'HOSPITAL_ACCESS_REQUIRED', 'forbidden'],
    ['P0001', 'TEST_CHANGE_CONFLICT', 'conflict'],
    ['P0001', 'TEST_SLUG_CONFLICT', 'slug-conflict'],
    ['22023', 'INVALID_TEST_CHANGE', 'invalid'],
    ['22023', 'HOSPITAL_NOT_FOUND', 'hospital-not-found'],
    ['22023', 'DEPARTMENT_NOT_FOUND', 'department-not-found'],
    ['22023', 'ROOM_NOT_FOUND', 'room-not-found'],
    ['22023', 'TEST_NOT_FOUND', 'test-not-found'],
    ['22023', 'TEST_REVISION_LIMIT', 'revision-limit'],
  ])('maps save rejection %s/%s', async (code, message, status) => {
    saveRequest.mockResolvedValue(failure(code, message));
    expect(await saveStaffTest(cookies, change)).toEqual({ status });
    expect(saveRequest).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['XX000', 'TEST_CHANGE_CONFLICT'],
    ['P0001', 'TEST_NOT_FOUND'],
    ['22023', 'TEST_SLUG_CONFLICT'],
    ['P0001', 'Unexpected database detail'],
    ['42501', 'Unexpected permission detail'],
    ['22023', 'Unexpected validation detail'],
    ['', 'Network failure'],
  ])('treats an unrecognized save error %s/%s as uncertain', async (code, message) => {
    saveRequest.mockResolvedValue(failure(code, message));
    expect(await saveStaffTest(cookies, change)).toEqual({ status: 'outcome-unknown' });
    expect(saveRequest).toHaveBeenCalledTimes(1);
  });

  it.each([
    { hospital_id: otherHospitalId },
    { department_id: otherDepartmentId },
    { room_id: roomId },
    { payment_room_id: paymentRoomId },
    { slug: 'urine-test' },
    { name_bn: 'প্রস্রাব পরীক্ষা' },
    { name_en: 'Urine Test' },
    { explanation_bn: 'অন্য ব্যাখ্যা' },
    { explanation_en: 'Another explanation' },
    { operating_hours_bn: 'সকাল', operating_hours_en: 'Morning' },
    { sample_collection_hours_bn: 'সকাল', sample_collection_hours_en: 'Morning' },
    { report_delivery_bn: 'পরের দিন', report_delivery_en: 'Next day' },
    { fasting_required: false },
    { token_required: true },
    { appointment_required: false },
    { cost_type: 'subsidized' },
    { is_active: false },
    { revision: 1 },
    { revision: '0' },
    { extra: true },
  ])('rejects a mismatched or malformed creation response %j', async (patch) => {
    saveRequest.mockResolvedValue({ data: { ...saved, ...patch }, error: null });
    expect(await saveStaffTest(cookies, change)).toEqual({ status: 'outcome-unknown' });
    expect(saveRequest).toHaveBeenCalledTimes(1);
  });

  it.each([
    { room_id: paymentRoomId },
    { payment_room_id: roomId },
    { operating_hours_bn: 'দুপুর' },
    { operating_hours_en: 'Noon' },
    { sample_collection_hours_bn: 'দুপুর' },
    { sample_collection_hours_en: 'Noon' },
    { report_delivery_bn: 'দুই দিন পরে' },
    { report_delivery_en: 'In two days' },
    { fasting_required: null },
    { token_required: null },
    { appointment_required: null },
  ])('rejects a single mismatched detail in a complete response %j', async (patch) => {
    saveRequest.mockResolvedValue({ data: { ...completeSaved, ...patch }, error: null });
    expect(await saveStaffTest(cookies, complete)).toEqual({ status: 'outcome-unknown' });
  });

  it.each([{ cost_amount: 200 }, { price_source: 'Another notice' }, { cost_type: 'subsidized' }])(
    'rejects a mismatched price in the response %j',
    async (patch) => {
      saveRequest.mockResolvedValue({ data: { ...pricedSaved, ...patch }, error: null });
      expect(await saveStaffTest(cookies, pricedChange)).toEqual({ status: 'outcome-unknown' });
    },
  );

  it('rejects a null save response', async () => {
    saveRequest.mockResolvedValue({ data: null, error: null });
    expect(await saveStaffTest(cookies, change)).toEqual({ status: 'outcome-unknown' });
  });

  it('rejects an update response for another test', async () => {
    saveRequest.mockResolvedValue({
      data: { ...saved, test_id: otherTestId, revision: 1 },
      error: null,
    });

    expect(await saveStaffTest(cookies, { ...change, testId, expectedRevision: 0 })).toEqual({
      status: 'outcome-unknown',
    });
  });

  it.each([3, 6, Number.MAX_SAFE_INTEGER + 1])(
    'rejects an invalid update revision %s',
    async (revision) => {
      saveRequest.mockResolvedValue({ data: { ...saved, revision }, error: null });

      expect(await saveStaffTest(cookies, { ...change, testId, expectedRevision: 4 })).toEqual({
        status: 'outcome-unknown',
      });
    },
  );

  it('accepts an unchanged maximum safe revision', async () => {
    const data = { ...saved, revision: Number.MAX_SAFE_INTEGER };
    saveRequest.mockResolvedValue({ data, error: null });

    expect(
      await saveStaffTest(cookies, {
        ...change,
        testId,
        expectedRevision: Number.MAX_SAFE_INTEGER,
      }),
    ).toEqual({ status: 'saved', data });
  });

  it('requires a verification time when the price was verified', async () => {
    saveRequest.mockResolvedValue({ data: pricedSaved, error: null });

    expect(await saveStaffTest(cookies, { ...pricedChange, priceVerified: true })).toEqual({
      status: 'outcome-unknown',
    });
  });

  it.each([null, verifiedAt])(
    'accepts verification time %j for an unticked price that may keep its earlier check',
    async (priceVerifiedAt) => {
      const data = { ...pricedSaved, price_verified_at: priceVerifiedAt, revision: 3 };
      saveRequest.mockResolvedValue({ data, error: null });

      expect(
        await saveStaffTest(cookies, { ...pricedChange, testId, expectedRevision: 2 }),
      ).toEqual({ status: 'saved', data });
    },
  );

  it.each([
    { name: 'no price', input: change },
    {
      name: 'an amount without a source',
      input: { ...pricedChange, priceSource: null },
    },
  ])('rejects a verification time for $name', async ({ input }) => {
    saveRequest.mockResolvedValue({
      data: {
        ...pricedSaved,
        cost_amount: input.costAmount,
        cost_type: input.costType,
        price_source: input.priceSource,
        price_verified_at: verifiedAt,
      },
      error: null,
    });

    expect(await saveStaffTest(cookies, input)).toEqual({ status: 'outcome-unknown' });
  });

  it('handles client creation failure before a write', async () => {
    createClient.mockImplementation(() => {
      throw new Error('Private configuration detail');
    });

    expect(await saveStaffTest(cookies, change)).toEqual({ status: 'unavailable' });
    expect(saveRequest).not.toHaveBeenCalled();
  });

  it('handles authentication failure before a write', async () => {
    getUser.mockRejectedValue(new Error('Private authentication detail'));

    expect(await saveStaffTest(cookies, change)).toEqual({ status: 'unavailable' });
    expect(rpc).not.toHaveBeenCalled();
  });

  it('handles an access timeout before a write', async () => {
    accessRequest.mockRejectedValue(new DOMException('Timed out', 'TimeoutError'));

    expect(await saveStaffTest(cookies, change)).toEqual({ status: 'unavailable' });
    expect(saveRequest).not.toHaveBeenCalled();
  });

  it.each([new Error('Private network detail'), new DOMException('Timed out', 'TimeoutError')])(
    'does not retry after losing a save response',
    async (error) => {
      saveRequest.mockRejectedValue(error);

      expect(await saveStaffTest(cookies, change)).toEqual({ status: 'outcome-unknown' });
      expect(saveRequest).toHaveBeenCalledTimes(1);
      expect(rpc).toHaveBeenCalledTimes(2);
    },
  );
});
