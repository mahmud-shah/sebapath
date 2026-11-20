import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { staffApiConfig } from '@/shared/config/staff-api';

import type {
  SavedTestChecklistItems,
  StaffTestChecklistItemsChange,
} from '../types/staff-test-checklist-items';
import { sendStaffTestChecklistItemsChange } from './send-staff-test-checklist-items-change';

const fetchMock = vi.fn<typeof fetch>();

const hospitalId = '10000000-0000-4000-8000-000000000001';
const testId = 'a4000000-0000-4000-8000-000000000001';
const cardId = 'a6000000-0000-4000-8000-000000000001';
const slipId = 'a6000000-0000-4000-8000-000000000002';
const reportsId = 'a6000000-0000-4000-8000-000000000003';

const change: StaffTestChecklistItemsChange = {
  hospitalId,
  testId,
  expectedItemIds: [cardId],
  itemIds: [slipId, cardId],
};

const test: SavedTestChecklistItems = {
  hospital_id: hospitalId,
  test_id: testId,
  item_ids: [cardId, slipId],
};

function itemIds(prefix: string) {
  return Array.from(
    { length: 50 },
    (_, index) => `${prefix}000000-0000-4000-8000-${String(index).padStart(12, '0')}`,
  );
}

function maximumChange(): StaffTestChecklistItemsChange {
  return {
    ...change,
    expectedItemIds: itemIds('b6'),
    itemIds: itemIds('c6'),
  };
}

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('sendStaffTestChecklistItemsChange', () => {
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
    { ...change, expectedItemIds: undefined },
    { ...change, role: 'super-admin' },
    { ...change, itemIds: [cardId, cardId] },
    { ...change, itemIds: [null] },
    { ...change, itemIds: [...itemIds('c6'), reportsId] },
  ])('rejects invalid input before fetching or starting a timer', async (input) => {
    expect(await sendStaffTestChecklistItemsChange(input)).toEqual({ status: 'invalid' });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('posts the validated change with session cookies and no caching', async () => {
    expect(await sendStaffTestChecklistItemsChange(change)).toEqual({
      status: 'saved',
      data: test,
    });

    expect(fetchMock).toHaveBeenCalledExactlyOnceWith(staffApiConfig.testChecklistItemsPath, {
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

  it('normalizes IDs before sending', async () => {
    await sendStaffTestChecklistItemsChange({
      ...change,
      testId: testId.toUpperCase(),
      expectedItemIds: [cardId.toUpperCase()],
      itemIds: [slipId.toUpperCase(), cardId],
    });

    expect(fetchMock).toHaveBeenCalledWith(
      staffApiConfig.testChecklistItemsPath,
      expect.objectContaining({ body: JSON.stringify(change) }),
    );
  });

  it('accepts the saved items in any order', async () => {
    const data = { ...test, item_ids: [slipId, cardId] };
    fetchMock.mockResolvedValue(jsonResponse({ data }));

    expect(await sendStaffTestChecklistItemsChange(change)).toEqual({ status: 'saved', data });
  });

  it.each<{ name: string; data: unknown }>([
    {
      name: 'another hospital',
      data: { ...test, hospital_id: '10000000-0000-4000-8000-000000000002' },
    },
    { name: 'another test', data: { ...test, test_id: 'a4000000-0000-4000-8000-000000000002' } },
    { name: 'a missing item', data: { ...test, item_ids: [cardId] } },
    { name: 'an extra item', data: { ...test, item_ids: [cardId, slipId, reportsId] } },
    { name: 'a different item', data: { ...test, item_ids: [cardId, reportsId] } },
  ])('rejects a saved response with $name', async ({ data }) => {
    fetchMock.mockResolvedValue(jsonResponse({ data }));

    expect(await sendStaffTestChecklistItemsChange(change)).toEqual({ status: 'outcome-unknown' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it.each([
    null,
    {},
    { data: null },
    { data: test, extra: true },
    { data: { ...test, user_id: 'a8000000-0000-4000-8000-000000000001' } },
    { data: { ...test, item_ids: ['invalid'] } },
    { data: { ...test, item_ids: [cardId, cardId] } },
  ])('rejects malformed success data', async (body) => {
    fetchMock.mockResolvedValue(jsonResponse(body));

    expect(await sendStaffTestChecklistItemsChange(change)).toEqual({ status: 'outcome-unknown' });
  });

  it.each([
    [400, 'INVALID_TEST_CHECKLIST_ITEMS_CHANGE', 'invalid'],
    [401, 'AUTHENTICATION_REQUIRED', 'signed-out'],
    [403, 'MFA_REQUIRED', 'mfa-required'],
    [403, 'STAFF_ACCOUNT_UNAVAILABLE', 'account-unavailable'],
    [403, 'HOSPITAL_ACCESS_REQUIRED', 'forbidden'],
    [409, 'TEST_CHECKLIST_ITEMS_CHANGE_CONFLICT', 'conflict'],
    [404, 'HOSPITAL_NOT_FOUND', 'hospital-not-found'],
    [404, 'TEST_NOT_FOUND', 'test-not-found'],
    [404, 'CHECKLIST_ITEM_NOT_FOUND', 'checklist-item-not-found'],
    [503, 'TEST_CHECKLIST_ITEMS_SAVE_UNAVAILABLE', 'unavailable'],
    [503, 'TEST_CHECKLIST_ITEMS_SAVE_OUTCOME_UNKNOWN', 'outcome-unknown'],
  ] as const)('maps HTTP %s with %s', async (httpStatus, code, status) => {
    fetchMock.mockResolvedValue(jsonResponse({ error: { code } }, httpStatus));

    expect(await sendStaffTestChecklistItemsChange(change)).toEqual({ status });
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
    [400, { error: { code: 'CHECKLIST_ITEM_NOT_FOUND' } }],
    [422, { error: { code: 'TEST_REVISION_LIMIT' } }],
  ] as const)('does not trust an unexpected status or error shape', async (status, body) => {
    fetchMock.mockResolvedValue(jsonResponse(body, status));

    expect(await sendStaffTestChecklistItemsChange(change)).toEqual({ status: 'outcome-unknown' });
  });

  it.each(['text/html', 'text/plain', 'application/problem+json'])(
    'rejects an unsupported response content type: %s',
    async (contentType) => {
      fetchMock.mockResolvedValue(
        new Response(JSON.stringify({ data: test }), {
          headers: { 'Content-Type': contentType },
        }),
      );

      expect(await sendStaffTestChecklistItemsChange(change)).toEqual({
        status: 'outcome-unknown',
      });
    },
  );

  it('rejects a missing response content type', async () => {
    const response = jsonResponse({ data: test });
    response.headers.delete('Content-Type');
    fetchMock.mockResolvedValue(response);

    expect(await sendStaffTestChecklistItemsChange(change)).toEqual({ status: 'outcome-unknown' });
  });

  it('accepts JSON with a charset parameter', async () => {
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ data: test }), {
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
      }),
    );

    expect(await sendStaffTestChecklistItemsChange(change)).toEqual({
      status: 'saved',
      data: test,
    });
  });

  it('rejects malformed JSON and clears the timer', async () => {
    fetchMock.mockResolvedValue(
      new Response('{', { headers: { 'Content-Type': 'application/json' } }),
    );

    expect(await sendStaffTestChecklistItemsChange(change)).toEqual({ status: 'outcome-unknown' });
    expect(vi.getTimerCount()).toBe(0);
  });

  it('accepts the largest valid change within the request limit', async () => {
    const input = maximumChange();
    const data: SavedTestChecklistItems = { ...test, item_ids: itemIds('c6') };
    const bytes = new TextEncoder().encode(JSON.stringify(input)).byteLength;
    fetchMock.mockResolvedValue(jsonResponse({ data }));

    expect(bytes).toBeGreaterThan(staffApiConfig.mutationMaxBodyBytes);
    expect(bytes).toBeLessThanOrEqual(staffApiConfig.testChecklistItemMutationMaxBodyBytes);
    expect(await sendStaffTestChecklistItemsChange(input)).toEqual({ status: 'saved', data });
  });

  it('does not retry after a network failure', async () => {
    fetchMock.mockRejectedValue(new Error('Private network detail'));

    expect(await sendStaffTestChecklistItemsChange(change)).toEqual({ status: 'outcome-unknown' });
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

    const pending = sendStaffTestChecklistItemsChange(change);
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

    const pending = sendStaffTestChecklistItemsChange(change);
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

    const pending = sendStaffTestChecklistItemsChange(change);
    await vi.advanceTimersByTimeAsync(staffApiConfig.requestTimeoutMs);
    completeBody?.({ data: test });

    expect(await pending).toEqual({ status: 'outcome-unknown' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });
});
