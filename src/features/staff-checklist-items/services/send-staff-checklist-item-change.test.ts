import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { staffApiConfig } from '@/shared/config/staff-api';

import { sendStaffChecklistItemChange } from './send-staff-checklist-item-change';

const fetchMock = vi.fn<typeof fetch>();

const hospitalId = '10000000-0000-4000-8000-000000000001';
const itemId = 'a2000000-0000-4000-8000-000000000001';

const change = {
  hospitalId,
  itemId: null,
  slug: 'previous-reports',
  nameBn: 'আগের রিপোর্ট',
  nameEn: 'Previous reports',
  descriptionBn: null,
  descriptionEn: null,
  isActive: true,
  expectedRevision: null,
};

const item = {
  item_id: itemId,
  hospital_id: hospitalId,
  slug: change.slug,
  name_bn: change.nameBn,
  name_en: change.nameEn,
  description_bn: null,
  description_en: null,
  is_active: true,
  revision: 0,
};

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json',
    },
  });
}

describe('sendStaffChecklistItemChange', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
    fetchMock.mockResolvedValue(jsonResponse({ data: item }));
  });

  afterEach(() => {
    vi.clearAllTimers();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('sends the largest valid change', async () => {
    const input = {
      ...change,
      slug: 'a'.repeat(120),
      nameBn: '😀'.repeat(240),
      nameEn: '😀'.repeat(240),
      descriptionBn: '😀'.repeat(1000),
      descriptionEn: '😀'.repeat(1000),
    };
    const data = {
      ...item,
      slug: input.slug,
      name_bn: input.nameBn,
      name_en: input.nameEn,
      description_bn: input.descriptionBn,
      description_en: input.descriptionEn,
    };
    fetchMock.mockResolvedValue(jsonResponse({ data }));

    expect(new TextEncoder().encode(JSON.stringify(input)).byteLength).toBeLessThanOrEqual(
      staffApiConfig.checklistItemMutationMaxBodyBytes,
    );
    expect(await sendStaffChecklistItemChange(input)).toEqual({ status: 'saved', data });
    expect(fetchMock).toHaveBeenCalledWith(
      staffApiConfig.checklistItemsPath,
      expect.objectContaining({ body: JSON.stringify(input) }),
    );
  });

  it('rejects invalid input without sending a request', async () => {
    expect(
      await sendStaffChecklistItemChange({
        ...change,
        expectedRevision: 0,
      }),
    ).toEqual({ status: 'invalid' });

    expect(fetchMock).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('posts the validated change with session cookies and no caching', async () => {
    expect(await sendStaffChecklistItemChange(change)).toEqual({
      status: 'saved',
      data: item,
    });

    expect(fetchMock).toHaveBeenCalledExactlyOnceWith(staffApiConfig.checklistItemsPath, {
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

  it('normalizes names before sending', async () => {
    expect(
      await sendStaffChecklistItemChange({
        ...change,
        nameEn: '  Previous reports  ',
        descriptionBn: null,
        descriptionEn: null,
      }),
    ).toEqual({ status: 'saved', data: item });

    expect(fetchMock).toHaveBeenCalledWith(
      staffApiConfig.checklistItemsPath,
      expect.objectContaining({
        body: JSON.stringify(change),
      }),
    );
  });

  it.each([4, 5])('accepts an unchanged or incremented revision: %s', async (revision) => {
    const data = { ...item, revision };
    fetchMock.mockResolvedValue(jsonResponse({ data }));

    expect(
      await sendStaffChecklistItemChange({
        ...change,
        itemId,
        expectedRevision: 4,
      }),
    ).toEqual({ status: 'saved', data });
  });

  it('accepts a matching deactivation response', async () => {
    const data = { ...item, is_active: false, revision: 1 };
    fetchMock.mockResolvedValue(jsonResponse({ data }));

    expect(
      await sendStaffChecklistItemChange({
        ...change,
        itemId,
        expectedRevision: 0,
        isActive: false,
      }),
    ).toEqual({ status: 'saved', data });
  });

  it.each([
    [400, 'INVALID_CHECKLIST_ITEM_CHANGE', 'invalid'],
    [401, 'AUTHENTICATION_REQUIRED', 'signed-out'],
    [403, 'MFA_REQUIRED', 'mfa-required'],
    [403, 'STAFF_ACCOUNT_UNAVAILABLE', 'account-unavailable'],
    [403, 'HOSPITAL_ACCESS_REQUIRED', 'forbidden'],
    [409, 'CHECKLIST_ITEM_CHANGE_CONFLICT', 'conflict'],
    [409, 'CHECKLIST_ITEM_SLUG_CONFLICT', 'slug-conflict'],
    [404, 'HOSPITAL_NOT_FOUND', 'hospital-not-found'],
    [404, 'CHECKLIST_ITEM_NOT_FOUND', 'checklist-item-not-found'],
    [422, 'CHECKLIST_ITEM_REVISION_LIMIT', 'revision-limit'],
    [503, 'CHECKLIST_ITEM_SAVE_UNAVAILABLE', 'unavailable'],
    [503, 'CHECKLIST_ITEM_SAVE_OUTCOME_UNKNOWN', 'outcome-unknown'],
  ] as const)('maps HTTP %s with %s', async (httpStatus, code, status) => {
    fetchMock.mockResolvedValue(jsonResponse({ error: { code } }, httpStatus));

    expect(await sendStaffChecklistItemChange(change)).toEqual({ status });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it.each([
    null,
    {},
    { data: null },
    { data: item, extra: true },
    { data: { ...item, extra: true } },
    { data: { ...item, hospital_id: '10000000-0000-4000-8000-000000000002' } },
    { data: { ...item, slug: 'different-slug' } },
    { data: { ...item, name_bn: 'অন্য জিনিস' } },
    { data: { ...item, name_en: 'Different item' } },
    { data: { ...item, is_active: false } },
    { data: { ...item, revision: 1 } },
    { data: { ...item, revision: '0' } },
  ])('rejects malformed or mismatched success data', async (body) => {
    fetchMock.mockResolvedValue(jsonResponse(body));

    expect(await sendStaffChecklistItemChange(change)).toEqual({
      status: 'outcome-unknown',
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it.each([
    { description_bn: 'অন্য বিবরণ', description_en: 'Bring the original copy' },
    { description_bn: 'মূল কপি সঙ্গে আনুন', description_en: 'Different description' },
    { description_bn: null, description_en: null },
  ])('rejects success data whose description differs', async (description) => {
    fetchMock.mockResolvedValue(jsonResponse({ data: { ...item, ...description } }));

    expect(
      await sendStaffChecklistItemChange({
        ...change,
        descriptionBn: 'মূল কপি সঙ্গে আনুন',
        descriptionEn: 'Bring the original copy',
      }),
    ).toEqual({ status: 'outcome-unknown' });
  });

  it('rejects an update response for another item', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({
        data: {
          ...item,
          item_id: 'a2000000-0000-4000-8000-000000000002',
          revision: 1,
        },
      }),
    );

    expect(
      await sendStaffChecklistItemChange({
        ...change,
        itemId,
        expectedRevision: 0,
      }),
    ).toEqual({ status: 'outcome-unknown' });
  });

  it.each([3, 6, Number.MAX_SAFE_INTEGER + 1])(
    'rejects an invalid update revision: %s',
    async (revision) => {
      fetchMock.mockResolvedValue(jsonResponse({ data: { ...item, revision } }));

      expect(
        await sendStaffChecklistItemChange({
          ...change,
          itemId,
          expectedRevision: 4,
        }),
      ).toEqual({ status: 'outcome-unknown' });
    },
  );

  it('accepts an unchanged maximum safe revision', async () => {
    const data = { ...item, revision: Number.MAX_SAFE_INTEGER };
    fetchMock.mockResolvedValue(jsonResponse({ data }));

    expect(
      await sendStaffChecklistItemChange({
        ...change,
        itemId,
        expectedRevision: Number.MAX_SAFE_INTEGER,
      }),
    ).toEqual({ status: 'saved', data });
  });

  it.each([
    [500, { error: { code: 'MFA_REQUIRED' } }],
    [403, { error: { code: 'UNKNOWN_ERROR' } }],
    [403, { error: { code: 'MFA_REQUIRED', detail: 'Unexpected field' } }],
    [503, {}],
    [201, { data: item }],
  ] as const)('does not trust an unexpected status or error shape', async (status, body) => {
    fetchMock.mockResolvedValue(jsonResponse(body, status));

    expect(await sendStaffChecklistItemChange(change)).toEqual({
      status: 'outcome-unknown',
    });
  });

  it('rejects a non-JSON response', async () => {
    fetchMock.mockResolvedValue(
      new Response('<html>Unavailable</html>', {
        status: 503,
        headers: { 'Content-Type': 'text/html' },
      }),
    );

    expect(await sendStaffChecklistItemChange(change)).toEqual({
      status: 'outcome-unknown',
    });
  });

  it('rejects malformed JSON', async () => {
    fetchMock.mockResolvedValue(
      new Response('{', {
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    expect(await sendStaffChecklistItemChange(change)).toEqual({
      status: 'outcome-unknown',
    });
    expect(vi.getTimerCount()).toBe(0);
  });

  it('accepts JSON with a charset parameter', async () => {
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ data: item }), {
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
      }),
    );

    expect(await sendStaffChecklistItemChange(change)).toEqual({
      status: 'saved',
      data: item,
    });
  });

  it('does not retry after a network failure', async () => {
    fetchMock.mockRejectedValue(new Error('Private network detail'));

    expect(await sendStaffChecklistItemChange(change)).toEqual({
      status: 'outcome-unknown',
    });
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

    const pending = sendStaffChecklistItemChange(change);

    await vi.advanceTimersByTimeAsync(staffApiConfig.requestTimeoutMs);

    expect(await pending).toEqual({ status: 'outcome-unknown' });
    expect(signal?.aborted).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('rejects a response that arrives after the timeout', async () => {
    let complete: ((response: Response) => void) | undefined;

    fetchMock.mockImplementation(
      () =>
        new Promise<Response>((resolve) => {
          complete = resolve;
        }),
    );

    const pending = sendStaffChecklistItemChange(change);

    await vi.advanceTimersByTimeAsync(staffApiConfig.requestTimeoutMs);
    complete?.(jsonResponse({ data: item }));

    expect(await pending).toEqual({ status: 'outcome-unknown' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('rejects a response body that finishes after the timeout', async () => {
    let completeBody: ((body: unknown) => void) | undefined;
    const response = jsonResponse({ data: item });

    vi.spyOn(response, 'json').mockImplementation(
      () =>
        new Promise<unknown>((resolve) => {
          completeBody = resolve;
        }),
    );
    fetchMock.mockResolvedValue(response);

    const pending = sendStaffChecklistItemChange(change);

    await vi.advanceTimersByTimeAsync(staffApiConfig.requestTimeoutMs);
    completeBody?.({ data: item });

    expect(await pending).toEqual({ status: 'outcome-unknown' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });
});
