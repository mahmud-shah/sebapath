import { beforeEach, describe, expect, it, vi } from 'vitest';

import { submitBrokerReport } from '@/features/reports/services/submit-broker-report';
import { ReportSubmissionError } from '@/features/reports/types/report-submission-error';
import { reportsConfig } from '@/shared/config/reports';

import { POST } from './route';

vi.mock('@/features/reports/services/submit-broker-report', () => ({
  submitBrokerReport: vi.fn(),
}));

const submitBrokerReportMock = vi.mocked(submitBrokerReport);

const hospitalId = '10000000-0000-4000-8000-000000000001';
const roomId = '30000000-0000-4000-8000-000000000001';
const reportId = 'b1000000-0000-4000-8000-000000000001';
const endpoint = `http://localhost/api/hospitals/${hospitalId}/reports`;

const context = {
  params: Promise.resolve({ hospitalId }),
};

const jsonHeaders = {
  'Content-Type': 'application/json',
};

describe('POST /api/hospitals/[hospitalId]/reports', () => {
  beforeEach(() => {
    submitBrokerReportMock.mockReset();
    submitBrokerReportMock.mockResolvedValue(reportId);
  });

  it.each([
    { category: 'overcharging' },
    { category: 'overcharging', room_id: null },
    { category: 'overcharging', room_id: roomId },
    { category: 'overcharging', place: 'main_gate' },
  ])('accepts a valid report: %j', async (input) => {
    const response = await POST(
      new Request(endpoint, {
        method: 'POST',
        headers: jsonHeaders,
        body: JSON.stringify(input),
      }),
      context,
    );

    expect(response.status).toBe(201);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(await response.json()).toEqual({
      data: { report_id: reportId },
    });
    expect(submitBrokerReportMock).toHaveBeenCalledWith(hospitalId, input);
  });

  it('rejects an invalid hospital ID before submitting', async () => {
    const response = await POST(
      new Request(endpoint, {
        method: 'POST',
        headers: jsonHeaders,
        body: '{"category":"overcharging"}',
      }),
      {
        params: Promise.resolve({ hospitalId: 'invalid' }),
      },
    );

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: { code: 'INVALID_HOSPITAL_ID' },
    });
    expect(submitBrokerReportMock).not.toHaveBeenCalled();
  });

  it('rejects an unsupported content type', async () => {
    const response = await POST(
      new Request(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain' },
        body: '{"category":"overcharging"}',
      }),
      context,
    );

    expect(response.status).toBe(415);
    expect(await response.json()).toEqual({
      error: { code: 'UNSUPPORTED_MEDIA_TYPE' },
    });
    expect(submitBrokerReportMock).not.toHaveBeenCalled();
  });

  it('rejects malformed JSON', async () => {
    const response = await POST(
      new Request(endpoint, {
        method: 'POST',
        headers: jsonHeaders,
        body: '{',
      }),
      context,
    );

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: { code: 'INVALID_JSON' },
    });
    expect(submitBrokerReportMock).not.toHaveBeenCalled();
  });

  it('rejects an oversized body', async () => {
    const response = await POST(
      new Request(endpoint, {
        method: 'POST',
        headers: jsonHeaders,
        body: JSON.stringify('a'.repeat(reportsConfig.maxBodyBytes)),
      }),
      context,
    );

    expect(response.status).toBe(413);
    expect(await response.json()).toEqual({
      error: { code: 'BODY_TOO_LARGE' },
    });
    expect(submitBrokerReportMock).not.toHaveBeenCalled();
  });

  it('rejects a missing body', async () => {
    const response = await POST(
      new Request(endpoint, {
        method: 'POST',
        headers: jsonHeaders,
      }),
      context,
    );

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: { code: 'INVALID_JSON' },
    });
    expect(submitBrokerReportMock).not.toHaveBeenCalled();
  });

  it.each([
    { category: 'other' },
    { category: 'overcharging', room_id: 'invalid' },
    { category: 'overcharging', name: 'fixture' },
    { category: 'overcharging', place: 'canteen' },
    { category: 'overcharging', room_id: roomId, place: 'main_gate' },
  ])('rejects an invalid report body: %j', async (input) => {
    const response = await POST(
      new Request(endpoint, {
        method: 'POST',
        headers: jsonHeaders,
        body: JSON.stringify(input),
      }),
      context,
    );

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: { code: 'INVALID_REPORT_BODY' },
    });
    expect(submitBrokerReportMock).not.toHaveBeenCalled();
  });

  it.each([
    ['HOSPITAL_NOT_FOUND', 404],
    ['REPORT_ROOM_UNAVAILABLE', 400],
    ['REPORT_RATE_LIMITED', 429],
  ] as const)('maps %s to HTTP %i', async (code, status) => {
    submitBrokerReportMock.mockRejectedValue(new ReportSubmissionError(code));

    const response = await POST(
      new Request(endpoint, {
        method: 'POST',
        headers: jsonHeaders,
        body: '{"category":"overcharging"}',
      }),
      context,
    );

    expect(response.status).toBe(status);
    expect(await response.json()).toEqual({
      error: { code },
    });

    if (code === 'REPORT_RATE_LIMITED') {
      expect(response.headers.get('retry-after')).toBe('60');
    }
  });

  it('does not expose an unexpected server failure', async () => {
    submitBrokerReportMock.mockRejectedValue(new Error('Private server configuration details'));

    const response = await POST(
      new Request(endpoint, {
        method: 'POST',
        headers: jsonHeaders,
        body: '{"category":"overcharging"}',
      }),
      context,
    );

    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({
      error: { code: 'REPORT_SUBMISSION_UNAVAILABLE' },
    });
  });
});
