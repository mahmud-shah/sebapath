import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { staffApiConfig } from '@/shared/config/staff-api';

import { sendStaffNoticeChange } from './send-staff-notice-change';

const fetchMock = vi.fn<typeof fetch>();

const hospitalId = '10000000-0000-4000-8000-000000000001';
const noticeId = 'a2000000-0000-4000-8000-000000000001';

const change = {
  hospitalId,
  noticeId: null,
  testId: null,
  roomId: null,
  titleBn: 'এক্স-রে বন্ধ',
  titleEn: 'X-ray closed',
  messageBn: 'মেশিন মেরামত চলছে।',
  messageEn: 'The machine is under repair.',
  noticeType: 'service_unavailable',
  startsAt: null,
  endsAt: null,
  isActive: true,
  expectedRevision: null,
};

const notice = {
  notice_id: noticeId,
  hospital_id: hospitalId,
  test_id: null,
  room_id: null,
  title_bn: change.titleBn,
  title_en: change.titleEn,
  message_bn: change.messageBn,
  message_en: change.messageEn,
  notice_type: change.noticeType,
  starts_at: '2026-11-21T03:00:00.123456+00:00',
  ends_at: null,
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

describe('sendStaffNoticeChange', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
    fetchMock.mockResolvedValue(jsonResponse({ data: notice }));
  });

  afterEach(() => {
    vi.clearAllTimers();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('sends the largest valid change', async () => {
    const input = {
      ...change,
      titleBn: '😀'.repeat(240),
      titleEn: '😀'.repeat(240),
      messageBn: '😀'.repeat(3000),
      messageEn: '😀'.repeat(3000),
    };
    const data = {
      ...notice,
      title_bn: input.titleBn,
      title_en: input.titleEn,
      message_bn: input.messageBn,
      message_en: input.messageEn,
    };
    fetchMock.mockResolvedValue(jsonResponse({ data }));

    expect(new TextEncoder().encode(JSON.stringify(input)).byteLength).toBeLessThanOrEqual(
      staffApiConfig.noticeMutationMaxBodyBytes,
    );
    expect(await sendStaffNoticeChange(input)).toEqual({ status: 'saved', data });
    expect(fetchMock).toHaveBeenCalledWith(
      staffApiConfig.noticesPath,
      expect.objectContaining({ body: JSON.stringify(input) }),
    );
  });

  it('rejects invalid input without sending a request', async () => {
    expect(
      await sendStaffNoticeChange({
        ...change,
        expectedRevision: 0,
      }),
    ).toEqual({ status: 'invalid' });

    expect(fetchMock).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('posts the validated change with session cookies and no caching', async () => {
    expect(await sendStaffNoticeChange(change)).toEqual({
      status: 'saved',
      data: notice,
    });

    expect(fetchMock).toHaveBeenCalledExactlyOnceWith(staffApiConfig.noticesPath, {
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

  it('trims text before sending', async () => {
    expect(
      await sendStaffNoticeChange({
        ...change,
        titleEn: '  X-ray closed  ',
      }),
    ).toEqual({ status: 'saved', data: notice });

    expect(fetchMock).toHaveBeenCalledWith(
      staffApiConfig.noticesPath,
      expect.objectContaining({
        body: JSON.stringify(change),
      }),
    );
  });

  it.each([4, 5])('accepts an unchanged or incremented revision: %s', async (revision) => {
    const data = { ...notice, revision };
    fetchMock.mockResolvedValue(jsonResponse({ data }));

    expect(
      await sendStaffNoticeChange({
        ...change,
        noticeId,
        expectedRevision: 4,
      }),
    ).toEqual({ status: 'saved', data });
  });

  it('accepts a matching deactivation response', async () => {
    const data = { ...notice, is_active: false, revision: 1 };
    fetchMock.mockResolvedValue(jsonResponse({ data }));

    expect(
      await sendStaffNoticeChange({
        ...change,
        noticeId,
        expectedRevision: 0,
        isActive: false,
      }),
    ).toEqual({ status: 'saved', data });
  });

  it.each([
    [400, 'INVALID_NOTICE_CHANGE', 'invalid'],
    [401, 'AUTHENTICATION_REQUIRED', 'signed-out'],
    [403, 'MFA_REQUIRED', 'mfa-required'],
    [403, 'STAFF_ACCOUNT_UNAVAILABLE', 'account-unavailable'],
    [403, 'HOSPITAL_ACCESS_REQUIRED', 'forbidden'],
    [409, 'NOTICE_CHANGE_CONFLICT', 'conflict'],
    [404, 'HOSPITAL_NOT_FOUND', 'hospital-not-found'],
    [404, 'NOTICE_NOT_FOUND', 'notice-not-found'],
    [404, 'TEST_NOT_FOUND', 'test-not-found'],
    [404, 'ROOM_NOT_FOUND', 'room-not-found'],
    [422, 'NOTICE_REVISION_LIMIT', 'revision-limit'],
    [503, 'NOTICE_SAVE_UNAVAILABLE', 'unavailable'],
    [503, 'NOTICE_SAVE_OUTCOME_UNKNOWN', 'outcome-unknown'],
  ] as const)('maps HTTP %s with %s', async (httpStatus, code, status) => {
    fetchMock.mockResolvedValue(jsonResponse({ error: { code } }, httpStatus));

    expect(await sendStaffNoticeChange(change)).toEqual({ status });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it.each([
    null,
    {},
    { data: null },
    { data: notice, extra: true },
    { data: { ...notice, extra: true } },
    { data: { ...notice, hospital_id: '10000000-0000-4000-8000-000000000002' } },
    { data: { ...notice, title_bn: 'অন্য শিরোনাম' } },
    { data: { ...notice, message_en: 'Other message' } },
    { data: { ...notice, notice_type: 'general' } },
    { data: { ...notice, room_id: '30000000-0000-4000-8000-000000000001' } },
    { data: { ...notice, ends_at: '2030-01-01T00:00:00+00:00' } },
    { data: { ...notice, is_active: false } },
    { data: { ...notice, revision: 1 } },
    { data: { ...notice, revision: '0' } },
  ])('rejects malformed or mismatched success data', async (body) => {
    fetchMock.mockResolvedValue(jsonResponse(body));

    expect(await sendStaffNoticeChange(change)).toEqual({
      status: 'outcome-unknown',
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('rejects success data with a different requested start', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ data: notice }));

    expect(
      await sendStaffNoticeChange({ ...change, startsAt: '2026-11-21T09:00:00.123457+06:00' }),
    ).toEqual({ status: 'outcome-unknown' });
  });

  it('accepts the requested start written with another offset', async () => {
    expect(
      await sendStaffNoticeChange({ ...change, startsAt: '2026-11-21T09:00:00.123456+06:00' }),
    ).toEqual({ status: 'saved', data: notice });
  });

  it('rejects an update response for another notice', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({
        data: {
          ...notice,
          notice_id: 'a2000000-0000-4000-8000-000000000002',
          revision: 1,
        },
      }),
    );

    expect(
      await sendStaffNoticeChange({
        ...change,
        noticeId,
        expectedRevision: 0,
      }),
    ).toEqual({ status: 'outcome-unknown' });
  });

  it.each([3, 6, Number.MAX_SAFE_INTEGER + 1])(
    'rejects an invalid update revision: %s',
    async (revision) => {
      fetchMock.mockResolvedValue(jsonResponse({ data: { ...notice, revision } }));

      expect(
        await sendStaffNoticeChange({
          ...change,
          noticeId,
          expectedRevision: 4,
        }),
      ).toEqual({ status: 'outcome-unknown' });
    },
  );

  it('accepts an unchanged maximum safe revision', async () => {
    const data = { ...notice, revision: Number.MAX_SAFE_INTEGER };
    fetchMock.mockResolvedValue(jsonResponse({ data }));

    expect(
      await sendStaffNoticeChange({
        ...change,
        noticeId,
        expectedRevision: Number.MAX_SAFE_INTEGER,
      }),
    ).toEqual({ status: 'saved', data });
  });

  it.each([
    [500, { error: { code: 'MFA_REQUIRED' } }],
    [403, { error: { code: 'UNKNOWN_ERROR' } }],
    [403, { error: { code: 'MFA_REQUIRED', detail: 'Unexpected field' } }],
    [503, {}],
    [201, { data: notice }],
  ] as const)('does not trust an unexpected status or error shape', async (status, body) => {
    fetchMock.mockResolvedValue(jsonResponse(body, status));

    expect(await sendStaffNoticeChange(change)).toEqual({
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

    expect(await sendStaffNoticeChange(change)).toEqual({
      status: 'outcome-unknown',
    });
  });

  it('rejects malformed JSON', async () => {
    fetchMock.mockResolvedValue(
      new Response('{', {
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    expect(await sendStaffNoticeChange(change)).toEqual({
      status: 'outcome-unknown',
    });
    expect(vi.getTimerCount()).toBe(0);
  });

  it('accepts JSON with a charset parameter', async () => {
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ data: notice }), {
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
      }),
    );

    expect(await sendStaffNoticeChange(change)).toEqual({
      status: 'saved',
      data: notice,
    });
  });

  it('does not retry after a network failure', async () => {
    fetchMock.mockRejectedValue(new Error('Private network detail'));

    expect(await sendStaffNoticeChange(change)).toEqual({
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

    const pending = sendStaffNoticeChange(change);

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

    const pending = sendStaffNoticeChange(change);

    await vi.advanceTimersByTimeAsync(staffApiConfig.requestTimeoutMs);
    complete?.(jsonResponse({ data: notice }));

    expect(await pending).toEqual({ status: 'outcome-unknown' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('rejects a response body that finishes after the timeout', async () => {
    let completeBody: ((body: unknown) => void) | undefined;
    const response = jsonResponse({ data: notice });

    vi.spyOn(response, 'json').mockImplementation(
      () =>
        new Promise<unknown>((resolve) => {
          completeBody = resolve;
        }),
    );
    fetchMock.mockResolvedValue(response);

    const pending = sendStaffNoticeChange(change);

    await vi.advanceTimersByTimeAsync(staffApiConfig.requestTimeoutMs);
    completeBody?.({ data: notice });

    expect(await pending).toEqual({ status: 'outcome-unknown' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });
});
