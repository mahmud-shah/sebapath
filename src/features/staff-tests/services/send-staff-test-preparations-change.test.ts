import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { staffApiConfig } from '@/shared/config/staff-api';

import type {
  SavedTestPreparations,
  StaffTestPreparationsChange,
} from '../types/staff-test-preparations';
import { sendStaffTestPreparationsChange } from './send-staff-test-preparations-change';

const fetchMock = vi.fn<typeof fetch>();

const hospitalId = '10000000-0000-4000-8000-000000000001';
const testId = 'a4000000-0000-4000-8000-000000000001';
const stepId = 'a5000000-0000-4000-8000-000000000001';
const newStepId = 'a5000000-0000-4000-8000-000000000002';

const change: StaffTestPreparationsChange = {
  hospitalId,
  testId,
  expectedPreparations: [
    { preparationId: stepId, instructionBn: 'রাতে খাবার খান', instructionEn: 'Eat dinner' },
  ],
  preparations: [
    { instructionBn: 'সকালে আসুন', instructionEn: 'Come in the morning' },
    { instructionBn: 'রাতে খাবার খান', instructionEn: 'Eat dinner' },
  ],
};

const savedSteps = [
  {
    preparation_id: newStepId,
    instruction_bn: 'সকালে আসুন',
    instruction_en: 'Come in the morning',
  },
  { preparation_id: stepId, instruction_bn: 'রাতে খাবার খান', instruction_en: 'Eat dinner' },
];

const test: SavedTestPreparations = {
  hospital_id: hospitalId,
  test_id: testId,
  preparations: savedSteps,
};

function maximumChange(): StaffTestPreparationsChange {
  const text = 'ক'.repeat(1500);

  return {
    ...change,
    expectedPreparations: Array.from({ length: 20 }, (_, index) => ({
      preparationId: `a5000000-0000-4000-8000-${String(index).padStart(12, '0')}`,
      instructionBn: text,
      instructionEn: text,
    })),
    preparations: Array.from({ length: 20 }, () => ({ instructionBn: text, instructionEn: text })),
  };
}

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('sendStaffTestPreparationsChange', () => {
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
    { ...change, testId: 'invalid' },
    { ...change, expectedPreparations: undefined },
    { ...change, role: 'super-admin' },
    { ...change, preparations: [{ instructionBn: 'সকালে আসুন', instructionEn: ' ' }] },
    { ...change, preparations: [{ instructionBn: 'সকালে আসুন' }] },
  ])('rejects invalid input before fetching or starting a timer', async (input) => {
    expect(await sendStaffTestPreparationsChange(input)).toEqual({ status: 'invalid' });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('posts the validated change with session cookies and no caching', async () => {
    expect(await sendStaffTestPreparationsChange(change)).toEqual({ status: 'saved', data: test });

    expect(fetchMock).toHaveBeenCalledExactlyOnceWith(staffApiConfig.testPreparationsPath, {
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

  it('trims new steps and normalizes IDs before sending', async () => {
    await sendStaffTestPreparationsChange({
      ...change,
      testId: testId.toUpperCase(),
      expectedPreparations: [
        {
          preparationId: stepId.toUpperCase(),
          instructionBn: 'রাতে খাবার খান',
          instructionEn: 'Eat dinner',
        },
      ],
      preparations: [
        { instructionBn: '  সকালে আসুন  ', instructionEn: ' Come in the morning ' },
        { instructionBn: 'রাতে খাবার খান', instructionEn: 'Eat dinner' },
      ],
    });

    expect(fetchMock).toHaveBeenCalledWith(
      staffApiConfig.testPreparationsPath,
      expect.objectContaining({ body: JSON.stringify(change) }),
    );
  });

  it.each<{ name: string; data: unknown }>([
    {
      name: 'another hospital',
      data: { ...test, hospital_id: '10000000-0000-4000-8000-000000000002' },
    },
    { name: 'another test', data: { ...test, test_id: 'a4000000-0000-4000-8000-000000000002' } },
    { name: 'a missing step', data: { ...test, preparations: savedSteps.slice(0, 1) } },
    { name: 'another order', data: { ...test, preparations: [...savedSteps].reverse() } },
    {
      name: 'a changed instruction',
      data: {
        ...test,
        preparations: [savedSteps[0], { ...savedSteps[1], instruction_bn: 'অন্য' }],
      },
    },
  ])('rejects a saved response with $name', async ({ data }) => {
    fetchMock.mockResolvedValue(jsonResponse({ data }));

    expect(await sendStaffTestPreparationsChange(change)).toEqual({ status: 'outcome-unknown' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it.each([
    null,
    {},
    { data: null },
    { data: test, extra: true },
    { data: { ...test, user_id: 'a8000000-0000-4000-8000-000000000001' } },
    { data: { ...test, preparations: [{ ...savedSteps[0], preparation_id: 'invalid' }] } },
  ])('rejects malformed success data', async (body) => {
    fetchMock.mockResolvedValue(jsonResponse(body));

    expect(await sendStaffTestPreparationsChange(change)).toEqual({ status: 'outcome-unknown' });
  });

  it.each([
    [400, 'INVALID_TEST_PREPARATIONS_CHANGE', 'invalid'],
    [401, 'AUTHENTICATION_REQUIRED', 'signed-out'],
    [403, 'MFA_REQUIRED', 'mfa-required'],
    [403, 'STAFF_ACCOUNT_UNAVAILABLE', 'account-unavailable'],
    [403, 'HOSPITAL_ACCESS_REQUIRED', 'forbidden'],
    [409, 'TEST_PREPARATIONS_CHANGE_CONFLICT', 'conflict'],
    [404, 'HOSPITAL_NOT_FOUND', 'hospital-not-found'],
    [404, 'TEST_NOT_FOUND', 'test-not-found'],
    [503, 'TEST_PREPARATIONS_SAVE_UNAVAILABLE', 'unavailable'],
    [503, 'TEST_PREPARATIONS_SAVE_OUTCOME_UNKNOWN', 'outcome-unknown'],
  ] as const)('maps HTTP %s with %s', async (httpStatus, code, status) => {
    fetchMock.mockResolvedValue(jsonResponse({ error: { code } }, httpStatus));

    expect(await sendStaffTestPreparationsChange(change)).toEqual({ status });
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
    [404, { error: { code: 'ROOM_NOT_FOUND' } }],
    [422, { error: { code: 'TEST_REVISION_LIMIT' } }],
  ] as const)('does not trust an unexpected status or error shape', async (status, body) => {
    fetchMock.mockResolvedValue(jsonResponse(body, status));

    expect(await sendStaffTestPreparationsChange(change)).toEqual({ status: 'outcome-unknown' });
  });

  it.each(['text/html', 'text/plain', 'application/problem+json'])(
    'rejects an unsupported response content type: %s',
    async (contentType) => {
      fetchMock.mockResolvedValue(
        new Response(JSON.stringify({ data: test }), {
          headers: { 'Content-Type': contentType },
        }),
      );

      expect(await sendStaffTestPreparationsChange(change)).toEqual({ status: 'outcome-unknown' });
    },
  );

  it('rejects a missing response content type', async () => {
    const response = jsonResponse({ data: test });
    response.headers.delete('Content-Type');
    fetchMock.mockResolvedValue(response);

    expect(await sendStaffTestPreparationsChange(change)).toEqual({ status: 'outcome-unknown' });
  });

  it('accepts JSON with a charset parameter', async () => {
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ data: test }), {
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
      }),
    );

    expect(await sendStaffTestPreparationsChange(change)).toEqual({ status: 'saved', data: test });
  });

  it('rejects malformed JSON and clears the timer', async () => {
    fetchMock.mockResolvedValue(
      new Response('{', { headers: { 'Content-Type': 'application/json' } }),
    );

    expect(await sendStaffTestPreparationsChange(change)).toEqual({ status: 'outcome-unknown' });
    expect(vi.getTimerCount()).toBe(0);
  });

  it('accepts the largest valid change within the preparation request limit', async () => {
    const input = maximumChange();
    const data: SavedTestPreparations = {
      ...test,
      preparations: input.preparations.map((step, index) => ({
        preparation_id: `a5000000-0000-4000-8000-${String(index).padStart(12, '0')}`,
        instruction_bn: step.instructionBn,
        instruction_en: step.instructionEn,
      })),
    };
    const bytes = new TextEncoder().encode(JSON.stringify(input)).byteLength;
    fetchMock.mockResolvedValue(jsonResponse({ data }));

    expect(bytes).toBeGreaterThan(staffApiConfig.testAliasMutationMaxBodyBytes);
    expect(bytes).toBeLessThanOrEqual(staffApiConfig.testPreparationMutationMaxBodyBytes);
    expect(await sendStaffTestPreparationsChange(input)).toEqual({ status: 'saved', data });
  });

  it('does not retry after a network failure', async () => {
    fetchMock.mockRejectedValue(new Error('Private network detail'));

    expect(await sendStaffTestPreparationsChange(change)).toEqual({ status: 'outcome-unknown' });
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

    const pending = sendStaffTestPreparationsChange(change);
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

    const pending = sendStaffTestPreparationsChange(change);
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

    const pending = sendStaffTestPreparationsChange(change);
    await vi.advanceTimersByTimeAsync(staffApiConfig.requestTimeoutMs);
    completeBody?.({ data: test });

    expect(await pending).toEqual({ status: 'outcome-unknown' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });
});
