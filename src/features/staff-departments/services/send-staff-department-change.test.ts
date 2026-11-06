import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { staffApiConfig } from '@/shared/config/staff-api';

import { sendStaffDepartmentChange } from './send-staff-department-change';

const fetchMock = vi.fn<typeof fetch>();

const hospitalId = '10000000-0000-4000-8000-000000000001';
const departmentId = 'a2000000-0000-4000-8000-000000000001';

const change = {
  hospitalId,
  departmentId: null,
  slug: 'clinical-pathology',
  nameBn: 'ক্লিনিক্যাল প্যাথলজি',
  nameEn: 'Clinical Pathology',
  isActive: true,
  expectedRevision: null,
};

const department = {
  department_id: departmentId,
  hospital_id: hospitalId,
  slug: change.slug,
  name_bn: change.nameBn,
  name_en: change.nameEn,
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

describe('sendStaffDepartmentChange', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
    fetchMock.mockResolvedValue(jsonResponse({ data: department }));
  });

  afterEach(() => {
    vi.clearAllTimers();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('rejects invalid input without sending a request', async () => {
    expect(
      await sendStaffDepartmentChange({
        ...change,
        expectedRevision: 0,
      }),
    ).toEqual({ status: 'invalid' });

    expect(fetchMock).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('posts the validated change with session cookies and no caching', async () => {
    expect(await sendStaffDepartmentChange(change)).toEqual({
      status: 'saved',
      data: department,
    });

    expect(fetchMock).toHaveBeenCalledExactlyOnceWith(staffApiConfig.departmentsPath, {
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
      await sendStaffDepartmentChange({
        ...change,
        nameEn: '  Clinical Pathology  ',
      }),
    ).toEqual({ status: 'saved', data: department });

    expect(fetchMock).toHaveBeenCalledWith(
      staffApiConfig.departmentsPath,
      expect.objectContaining({
        body: JSON.stringify(change),
      }),
    );
  });

  it.each([4, 5])('accepts an unchanged or incremented revision: %s', async (revision) => {
    const data = { ...department, revision };
    fetchMock.mockResolvedValue(jsonResponse({ data }));

    expect(
      await sendStaffDepartmentChange({
        ...change,
        departmentId,
        expectedRevision: 4,
      }),
    ).toEqual({ status: 'saved', data });
  });

  it('accepts a matching deactivation response', async () => {
    const data = { ...department, is_active: false, revision: 1 };
    fetchMock.mockResolvedValue(jsonResponse({ data }));

    expect(
      await sendStaffDepartmentChange({
        ...change,
        departmentId,
        expectedRevision: 0,
        isActive: false,
      }),
    ).toEqual({ status: 'saved', data });
  });

  it.each([
    [400, 'INVALID_DEPARTMENT_CHANGE', 'invalid'],
    [401, 'AUTHENTICATION_REQUIRED', 'signed-out'],
    [403, 'MFA_REQUIRED', 'mfa-required'],
    [403, 'STAFF_ACCOUNT_UNAVAILABLE', 'account-unavailable'],
    [403, 'HOSPITAL_ACCESS_REQUIRED', 'forbidden'],
    [409, 'DEPARTMENT_CHANGE_CONFLICT', 'conflict'],
    [409, 'DEPARTMENT_SLUG_CONFLICT', 'slug-conflict'],
    [404, 'HOSPITAL_NOT_FOUND', 'hospital-not-found'],
    [404, 'DEPARTMENT_NOT_FOUND', 'department-not-found'],
    [422, 'DEPARTMENT_REVISION_LIMIT', 'revision-limit'],
    [503, 'DEPARTMENT_SAVE_UNAVAILABLE', 'unavailable'],
    [503, 'DEPARTMENT_SAVE_OUTCOME_UNKNOWN', 'outcome-unknown'],
  ] as const)('maps HTTP %s with %s', async (httpStatus, code, status) => {
    fetchMock.mockResolvedValue(jsonResponse({ error: { code } }, httpStatus));

    expect(await sendStaffDepartmentChange(change)).toEqual({ status });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it.each([
    null,
    {},
    { data: null },
    { data: department, extra: true },
    { data: { ...department, extra: true } },
    { data: { ...department, hospital_id: '10000000-0000-4000-8000-000000000002' } },
    { data: { ...department, slug: 'different-slug' } },
    { data: { ...department, name_bn: 'অন্য বিভাগ' } },
    { data: { ...department, name_en: 'Different department' } },
    { data: { ...department, is_active: false } },
    { data: { ...department, revision: 1 } },
    { data: { ...department, revision: '0' } },
  ])('rejects malformed or mismatched success data', async (body) => {
    fetchMock.mockResolvedValue(jsonResponse(body));

    expect(await sendStaffDepartmentChange(change)).toEqual({
      status: 'outcome-unknown',
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('rejects an update response for another department', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({
        data: {
          ...department,
          department_id: 'a2000000-0000-4000-8000-000000000002',
          revision: 1,
        },
      }),
    );

    expect(
      await sendStaffDepartmentChange({
        ...change,
        departmentId,
        expectedRevision: 0,
      }),
    ).toEqual({ status: 'outcome-unknown' });
  });

  it.each([3, 6, Number.MAX_SAFE_INTEGER + 1])(
    'rejects an invalid update revision: %s',
    async (revision) => {
      fetchMock.mockResolvedValue(jsonResponse({ data: { ...department, revision } }));

      expect(
        await sendStaffDepartmentChange({
          ...change,
          departmentId,
          expectedRevision: 4,
        }),
      ).toEqual({ status: 'outcome-unknown' });
    },
  );

  it('accepts an unchanged maximum safe revision', async () => {
    const data = { ...department, revision: Number.MAX_SAFE_INTEGER };
    fetchMock.mockResolvedValue(jsonResponse({ data }));

    expect(
      await sendStaffDepartmentChange({
        ...change,
        departmentId,
        expectedRevision: Number.MAX_SAFE_INTEGER,
      }),
    ).toEqual({ status: 'saved', data });
  });

  it.each([
    [500, { error: { code: 'MFA_REQUIRED' } }],
    [403, { error: { code: 'UNKNOWN_ERROR' } }],
    [403, { error: { code: 'MFA_REQUIRED', detail: 'Unexpected field' } }],
    [503, {}],
    [201, { data: department }],
  ] as const)('does not trust an unexpected status or error shape', async (status, body) => {
    fetchMock.mockResolvedValue(jsonResponse(body, status));

    expect(await sendStaffDepartmentChange(change)).toEqual({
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

    expect(await sendStaffDepartmentChange(change)).toEqual({
      status: 'outcome-unknown',
    });
  });

  it('rejects malformed JSON', async () => {
    fetchMock.mockResolvedValue(
      new Response('{', {
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    expect(await sendStaffDepartmentChange(change)).toEqual({
      status: 'outcome-unknown',
    });
    expect(vi.getTimerCount()).toBe(0);
  });

  it('accepts JSON with a charset parameter', async () => {
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ data: department }), {
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
      }),
    );

    expect(await sendStaffDepartmentChange(change)).toEqual({
      status: 'saved',
      data: department,
    });
  });

  it('does not retry after a network failure', async () => {
    fetchMock.mockRejectedValue(new Error('Private network detail'));

    expect(await sendStaffDepartmentChange(change)).toEqual({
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

    const pending = sendStaffDepartmentChange(change);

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

    const pending = sendStaffDepartmentChange(change);

    await vi.advanceTimersByTimeAsync(staffApiConfig.requestTimeoutMs);
    complete?.(jsonResponse({ data: department }));

    expect(await pending).toEqual({ status: 'outcome-unknown' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('rejects a response body that finishes after the timeout', async () => {
    let completeBody: ((body: unknown) => void) | undefined;
    const response = jsonResponse({ data: department });

    vi.spyOn(response, 'json').mockImplementation(
      () =>
        new Promise<unknown>((resolve) => {
          completeBody = resolve;
        }),
    );
    fetchMock.mockResolvedValue(response);

    const pending = sendStaffDepartmentChange(change);

    await vi.advanceTimersByTimeAsync(staffApiConfig.requestTimeoutMs);
    completeBody?.({ data: department });

    expect(await pending).toEqual({ status: 'outcome-unknown' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });
});
