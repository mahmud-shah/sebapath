import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { staffApiConfig } from '@/shared/config/staff-api';

import type { StaffTest, StaffTestChange } from '../types/staff-test';
import { sendStaffTestChange } from './send-staff-test-change';

const fetchMock = vi.fn<typeof fetch>();

const hospitalId = '10000000-0000-4000-8000-000000000001';
const departmentId = 'a2000000-0000-4000-8000-000000000001';
const roomId = 'a3000000-0000-4000-8000-000000000001';
const paymentRoomId = 'a3000000-0000-4000-8000-000000000002';
const testId = 'a4000000-0000-4000-8000-000000000001';
const verifiedAt = '2026-01-01T00:00:00.123456+00:00';

const change: StaffTestChange = {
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

const test: StaffTest = {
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

const detailedChange: StaffTestChange = {
  ...change,
  testId,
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
  costType: 'paid',
  costAmount: 150,
  priceSource: 'Fee list 2026',
  priceVerified: true,
  expectedRevision: 4,
};

const detailedTest: StaffTest = {
  ...test,
  room_id: roomId,
  payment_room_id: paymentRoomId,
  operating_hours_bn: detailedChange.operatingHoursBn,
  operating_hours_en: detailedChange.operatingHoursEn,
  sample_collection_hours_bn: detailedChange.sampleCollectionHoursBn,
  sample_collection_hours_en: detailedChange.sampleCollectionHoursEn,
  report_delivery_bn: detailedChange.reportDeliveryBn,
  report_delivery_en: detailedChange.reportDeliveryEn,
  fasting_required: true,
  token_required: false,
  appointment_required: true,
  cost_type: 'paid',
  cost_amount: 150,
  price_source: 'Fee list 2026',
  price_verified_at: verifiedAt,
  revision: 5,
};

const longChange: StaffTestChange = {
  ...detailedChange,
  nameBn: 'ক'.repeat(240),
  nameEn: 'x'.repeat(240),
  explanationBn: 'ক'.repeat(3000),
  explanationEn: 'x'.repeat(3000),
  operatingHoursBn: 'ক'.repeat(500),
  operatingHoursEn: 'x'.repeat(500),
  sampleCollectionHoursBn: 'ক'.repeat(500),
  sampleCollectionHoursEn: 'x'.repeat(500),
  reportDeliveryBn: 'ক'.repeat(1000),
  reportDeliveryEn: 'x'.repeat(1000),
  priceSource: 'ক'.repeat(1000),
};

const longTest: StaffTest = {
  ...detailedTest,
  name_bn: longChange.nameBn,
  name_en: longChange.nameEn,
  explanation_bn: longChange.explanationBn,
  explanation_en: longChange.explanationEn,
  operating_hours_bn: longChange.operatingHoursBn,
  operating_hours_en: longChange.operatingHoursEn,
  sample_collection_hours_bn: longChange.sampleCollectionHoursBn,
  sample_collection_hours_en: longChange.sampleCollectionHoursEn,
  report_delivery_bn: longChange.reportDeliveryBn,
  report_delivery_en: longChange.reportDeliveryEn,
  price_source: longChange.priceSource,
};

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('sendStaffTestChange', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
    fetchMock.mockResolvedValue(jsonResponse({ data: test }));
  });

  afterEach(() => {
    vi.clearAllTimers();
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it.each([
    null,
    {},
    { ...change, expectedRevision: 0 },
    { ...change, testId, expectedRevision: null },
    { ...change, role: 'super-admin' },
    { ...change, reportDeliveryBn: 'পরের দিন' },
    { ...change, costType: 'free', costAmount: 10 },
    { ...change, priceVerified: true },
    { ...change, priceVerifiedAt: verifiedAt },
    { ...change, explanationBn: 'x'.repeat(3001) },
  ])('rejects invalid input before fetching or starting a timer', async (input) => {
    expect(await sendStaffTestChange(input)).toEqual({ status: 'invalid' });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('posts the complete validated change with session cookies and no caching', async () => {
    expect(await sendStaffTestChange(change)).toEqual({ status: 'saved', data: test });

    expect(fetchMock).toHaveBeenCalledExactlyOnceWith(staffApiConfig.testsPath, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      credentials: 'same-origin',
      cache: 'no-store',
      redirect: 'error',
      body: JSON.stringify(change),
      signal: expect.any(AbortSignal),
    });
    expect(vi.getTimerCount()).toBe(0);
  });

  it('normalizes UUIDs and surrounding ordinary spaces before sending', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ data: detailedTest }));

    expect(
      await sendStaffTestChange({
        ...detailedChange,
        departmentId: departmentId.toUpperCase(),
        paymentRoomId: paymentRoomId.toUpperCase(),
        nameEn: '  Blood Test  ',
        reportDeliveryEn: ' Next working day ',
        priceSource: ' Fee list 2026 ',
      }),
    ).toEqual({ status: 'saved', data: detailedTest });

    expect(fetchMock).toHaveBeenCalledWith(
      staffApiConfig.testsPath,
      expect.objectContaining({ body: JSON.stringify(detailedChange) }),
    );
  });

  it.each([4, 5])('accepts an unchanged or incremented update revision: %s', async (revision) => {
    const data = { ...detailedTest, revision };
    fetchMock.mockResolvedValue(jsonResponse({ data }));

    expect(await sendStaffTestChange(detailedChange)).toEqual({ status: 'saved', data });
  });

  it.each([3, 6])('rejects an invalid update revision: %s', async (revision) => {
    fetchMock.mockResolvedValue(jsonResponse({ data: { ...detailedTest, revision } }));

    expect(await sendStaffTestChange(detailedChange)).toEqual({ status: 'outcome-unknown' });
  });

  it('rejects an update response identifying another test', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({ data: { ...detailedTest, test_id: 'a4000000-0000-4000-8000-000000000002' } }),
    );

    expect(await sendStaffTestChange(detailedChange)).toEqual({ status: 'outcome-unknown' });
  });

  it.each([
    ['hospital_id', '10000000-0000-4000-8000-000000000002'],
    ['department_id', 'a2000000-0000-4000-8000-000000000002'],
    ['room_id', null],
    ['payment_room_id', roomId],
    ['slug', 'urine-test'],
    ['name_bn', 'প্রস্রাব পরীক্ষা'],
    ['name_en', 'Urine Test'],
    ['explanation_bn', 'অন্য ব্যাখ্যা'],
    ['explanation_en', 'Another explanation'],
    ['operating_hours_bn', 'দুপুর'],
    ['operating_hours_en', 'Noon'],
    ['sample_collection_hours_bn', 'দুপুর'],
    ['sample_collection_hours_en', 'Noon'],
    ['report_delivery_bn', 'দুই দিন পরে'],
    ['report_delivery_en', 'In two days'],
    ['fasting_required', false],
    ['token_required', null],
    ['appointment_required', false],
    ['cost_type', 'subsidized'],
    ['cost_amount', 200],
    ['price_source', 'Another notice'],
    ['price_verified_at', null],
    ['is_active', false],
  ] as const)('rejects a mismatched returned %s', async (field, value) => {
    fetchMock.mockResolvedValue(jsonResponse({ data: { ...detailedTest, [field]: value } }));

    expect(await sendStaffTestChange(detailedChange)).toEqual({ status: 'outcome-unknown' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('accepts an earlier verification kept for an unticked, unchanged price', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ data: detailedTest }));

    expect(await sendStaffTestChange({ ...detailedChange, priceVerified: false })).toEqual({
      status: 'saved',
      data: detailedTest,
    });
  });

  it.each([
    null,
    {},
    { data: null },
    { data: test, extra: true },
    { data: { ...test, extra: true } },
    { data: { ...test, revision: '0' } },
    { data: { ...test, test_id: 'invalid' } },
    { data: { ...test, cost_type: 'free', cost_amount: 10 } },
  ])('rejects malformed success data', async (body) => {
    fetchMock.mockResolvedValue(jsonResponse(body));

    expect(await sendStaffTestChange(change)).toEqual({ status: 'outcome-unknown' });
  });

  it.each([
    [400, 'INVALID_TEST_CHANGE', 'invalid'],
    [401, 'AUTHENTICATION_REQUIRED', 'signed-out'],
    [403, 'MFA_REQUIRED', 'mfa-required'],
    [403, 'STAFF_ACCOUNT_UNAVAILABLE', 'account-unavailable'],
    [403, 'HOSPITAL_ACCESS_REQUIRED', 'forbidden'],
    [409, 'TEST_CHANGE_CONFLICT', 'conflict'],
    [409, 'TEST_SLUG_CONFLICT', 'slug-conflict'],
    [404, 'HOSPITAL_NOT_FOUND', 'hospital-not-found'],
    [404, 'DEPARTMENT_NOT_FOUND', 'department-not-found'],
    [404, 'ROOM_NOT_FOUND', 'room-not-found'],
    [404, 'TEST_NOT_FOUND', 'test-not-found'],
    [422, 'TEST_REVISION_LIMIT', 'revision-limit'],
    [503, 'TEST_SAVE_UNAVAILABLE', 'unavailable'],
    [503, 'TEST_SAVE_OUTCOME_UNKNOWN', 'outcome-unknown'],
  ] as const)('maps HTTP %s with %s', async (httpStatus, code, status) => {
    fetchMock.mockResolvedValue(jsonResponse({ error: { code } }, httpStatus));

    expect(await sendStaffTestChange(change)).toEqual({ status });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it.each([
    [500, { error: { code: 'MFA_REQUIRED' } }],
    [403, { error: { code: 'UNKNOWN_ERROR' } }],
    [403, { error: { code: 'MFA_REQUIRED', detail: 'Unexpected' } }],
    [403, { error: { code: 'MFA_REQUIRED' }, extra: true }],
    [503, {}],
    [201, { data: test }],
    [413, { error: { code: 'REQUEST_BODY_TOO_LARGE' } }],
  ] as const)('does not trust an unexpected status or error shape', async (status, body) => {
    fetchMock.mockResolvedValue(jsonResponse(body, status));

    expect(await sendStaffTestChange(change)).toEqual({ status: 'outcome-unknown' });
  });

  it.each(['text/html', 'text/plain', 'application/problem+json'])(
    'rejects an unsupported response content type: %s',
    async (contentType) => {
      fetchMock.mockResolvedValue(
        new Response(JSON.stringify({ data: test }), {
          headers: { 'Content-Type': contentType },
        }),
      );

      expect(await sendStaffTestChange(change)).toEqual({ status: 'outcome-unknown' });
    },
  );

  it('rejects a missing response content type', async () => {
    const response = jsonResponse({ data: test });
    response.headers.delete('Content-Type');
    fetchMock.mockResolvedValue(response);

    expect(await sendStaffTestChange(change)).toEqual({ status: 'outcome-unknown' });
  });

  it('accepts JSON with a charset parameter', async () => {
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ data: test }), {
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
      }),
    );

    expect(await sendStaffTestChange(change)).toEqual({ status: 'saved', data: test });
  });

  it('rejects malformed JSON and clears the timer', async () => {
    fetchMock.mockResolvedValue(
      new Response('{', { headers: { 'Content-Type': 'application/json' } }),
    );

    expect(await sendStaffTestChange(change)).toEqual({ status: 'outcome-unknown' });
    expect(vi.getTimerCount()).toBe(0);
  });

  it('accepts the largest valid test within the test request limit', async () => {
    const bytes = new TextEncoder().encode(JSON.stringify(longChange)).byteLength;
    fetchMock.mockResolvedValue(jsonResponse({ data: longTest }));

    expect(bytes).toBeGreaterThan(staffApiConfig.mutationMaxBodyBytes);
    expect(bytes).toBeLessThanOrEqual(staffApiConfig.testMutationMaxBodyBytes);
    expect(await sendStaffTestChange(longChange)).toEqual({ status: 'saved', data: longTest });
  });

  it('does not retry after a network failure', async () => {
    fetchMock.mockRejectedValue(new Error('Private network detail'));

    expect(await sendStaffTestChange(change)).toEqual({ status: 'outcome-unknown' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('aborts a timed-out request without retrying', async () => {
    let signal: AbortSignal | null | undefined;

    fetchMock.mockImplementation(
      (_input, options) =>
        new Promise<Response>((_resolve, reject) => {
          signal = options?.signal;
          signal?.addEventListener(
            'abort',
            () => reject(new DOMException('Aborted', 'AbortError')),
            { once: true },
          );
        }),
    );

    const pending = sendStaffTestChange(change);
    await vi.advanceTimersByTimeAsync(staffApiConfig.requestTimeoutMs);

    expect(await pending).toEqual({ status: 'outcome-unknown' });
    expect(signal?.aborted).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('rejects a response arriving after the timeout', async () => {
    let complete: ((response: Response) => void) | undefined;

    fetchMock.mockImplementation(
      () =>
        new Promise<Response>((resolve) => {
          complete = resolve;
        }),
    );

    const pending = sendStaffTestChange(change);
    await vi.advanceTimersByTimeAsync(staffApiConfig.requestTimeoutMs);
    complete?.(jsonResponse({ data: test }));

    expect(await pending).toEqual({ status: 'outcome-unknown' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('rejects a response body finishing after the timeout', async () => {
    let completeBody: ((body: unknown) => void) | undefined;
    const response = jsonResponse({ data: test });

    vi.spyOn(response, 'json').mockImplementation(
      () =>
        new Promise<unknown>((resolve) => {
          completeBody = resolve;
        }),
    );
    fetchMock.mockResolvedValue(response);

    const pending = sendStaffTestChange(change);
    await vi.advanceTimersByTimeAsync(staffApiConfig.requestTimeoutMs);
    completeBody?.({ data: test });

    expect(await pending).toEqual({ status: 'outcome-unknown' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });
});
