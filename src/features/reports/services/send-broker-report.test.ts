import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { publicApiConfig } from '@/shared/config/public-api';

import { sendBrokerReport } from './send-broker-report';

const hospitalId = '10000000-0000-4000-8000-000000000001';
const reportId = '70000000-0000-4000-8000-000000000001';
const fetchMock = vi.fn<typeof fetch>();

describe('sendBrokerReport', () => {
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('submits only validated report fields to the selected hospital', async () => {
    fetchMock.mockResolvedValue(
      Response.json(
        {
          data: {
            report_id: reportId,
          },
        },
        { status: 201 },
      ),
    );

    const result = await sendBrokerReport(hospitalId, {
      category: 'overcharging',
      room_id: '30000000-0000-4000-8000-0000000000AB',
    });

    expect(result).toBe(reportId);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const call = fetchMock.mock.calls[0];

    expect(call?.[0]).toBe(`/api/hospitals/${hospitalId}/reports`);
    expect(call?.[1]).toMatchObject({
      method: 'POST',
      credentials: 'omit',
      cache: 'no-store',
      redirect: 'error',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        category: 'overcharging',
        room_id: '30000000-0000-4000-8000-0000000000ab',
      }),
    });
  });

  it('allows an explicitly unspecified room', async () => {
    fetchMock.mockResolvedValue(Response.json({ data: { report_id: reportId } }, { status: 201 }));

    await sendBrokerReport(hospitalId, {
      category: 'broker_solicitation',
      room_id: null,
    });

    expect(fetchMock.mock.calls[0]?.[1]?.body).toBe(
      JSON.stringify({
        category: 'broker_solicitation',
        room_id: null,
      }),
    );
  });

  it('rejects unexpected personal-data fields before sending', async () => {
    const input = {
      category: 'overcharging' as const,
      phone: 'synthetic-test',
    };

    await expect(sendBrokerReport(hospitalId, input)).rejects.toBeInstanceOf(Error);

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('rejects an invalid hospital ID before sending', async () => {
    await expect(
      sendBrokerReport('invalid', {
        category: 'overcharging',
      }),
    ).rejects.toBeInstanceOf(Error);

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([400, 404, 413, 415, 429, 503])('preserves HTTP %i without retrying', async (status) => {
    fetchMock.mockResolvedValue(Response.json({ error: { code: 'SYNTHETIC_ERROR' } }, { status }));

    await expect(
      sendBrokerReport(hospitalId, {
        category: 'overcharging',
      }),
    ).rejects.toMatchObject({
      code: 'HTTP_ERROR',
      status,
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('rejects an invalid report ID', async () => {
    fetchMock.mockResolvedValue(Response.json({ data: { report_id: 'invalid' } }, { status: 201 }));

    await expect(
      sendBrokerReport(hospitalId, {
        category: 'overcharging',
      }),
    ).rejects.toMatchObject({
      code: 'INVALID_RESPONSE',
    });
  });

  it('rejects a non-JSON success response', async () => {
    fetchMock.mockResolvedValue(
      new Response('<html>Unexpected response</html>', {
        status: 201,
        headers: {
          'Content-Type': 'text/html',
        },
      }),
    );

    await expect(
      sendBrokerReport(hospitalId, {
        category: 'overcharging',
      }),
    ).rejects.toMatchObject({
      code: 'INVALID_RESPONSE',
    });
  });

  it('requires the documented HTTP 201 success status', async () => {
    fetchMock.mockResolvedValue(Response.json({ data: { report_id: reportId } }, { status: 200 }));

    await expect(
      sendBrokerReport(hospitalId, {
        category: 'overcharging',
      }),
    ).rejects.toMatchObject({
      code: 'HTTP_ERROR',
      status: 200,
    });
  });

  it('reports network failure without automatically resubmitting', async () => {
    fetchMock.mockRejectedValue(new TypeError('Synthetic network failure'));

    await expect(
      sendBrokerReport(hospitalId, {
        category: 'overcharging',
      }),
    ).rejects.toMatchObject({
      code: 'NETWORK_ERROR',
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('does not send an already cancelled request', async () => {
    const controller = new AbortController();

    controller.abort();

    await expect(
      sendBrokerReport(
        hospitalId,
        {
          category: 'overcharging',
        },
        controller.signal,
      ),
    ).rejects.toMatchObject({
      name: 'AbortError',
    });

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('supports cancellation while a request is pending', async () => {
    fetchMock.mockImplementation(
      (_url, options) =>
        new Promise<Response>((_resolve, reject) => {
          options?.signal?.addEventListener(
            'abort',
            () => {
              reject(new DOMException('REQUEST_ABORTED', 'AbortError'));
            },
            { once: true },
          );
        }),
    );

    const controller = new AbortController();

    const result = sendBrokerReport(
      hospitalId,
      {
        category: 'overcharging',
      },
      controller.signal,
    );

    const rejection = expect(result).rejects.toMatchObject({
      name: 'AbortError',
    });

    controller.abort();

    await rejection;

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('times out without automatically resubmitting', async () => {
    vi.useFakeTimers();

    fetchMock.mockImplementation(
      (_url, options) =>
        new Promise<Response>((_resolve, reject) => {
          options?.signal?.addEventListener(
            'abort',
            () => {
              reject(new DOMException('REQUEST_ABORTED', 'AbortError'));
            },
            { once: true },
          );
        }),
    );

    const result = sendBrokerReport(hospitalId, {
      category: 'overcharging',
    });

    const rejection = expect(result).rejects.toMatchObject({
      code: 'REQUEST_TIMEOUT',
    });

    await vi.advanceTimersByTimeAsync(publicApiConfig.requestTimeoutMs);

    await rejection;

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('rejects malformed JSON in a success response', async () => {
    fetchMock.mockResolvedValue(
      new Response('{"data":', {
        status: 201,
        headers: {
          'Content-Type': 'application/json',
        },
      }),
    );

    await expect(
      sendBrokerReport(hospitalId, {
        category: 'overcharging',
      }),
    ).rejects.toMatchObject({
      code: 'INVALID_RESPONSE',
    });
  });
});
