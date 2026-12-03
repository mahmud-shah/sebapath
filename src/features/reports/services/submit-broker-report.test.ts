import { beforeEach, describe, expect, it, vi } from 'vitest';

import { apiConfig } from '@/shared/config/api';
import { createServiceSupabaseClient } from '@/shared/lib/supabase/create-service-supabase-client';

import { ReportSubmissionError } from '../types/report-submission-error';
import { submitBrokerReport } from './submit-broker-report';

vi.mock('server-only', () => ({}));

vi.mock('@/shared/lib/supabase/create-service-supabase-client', () => ({
  createServiceSupabaseClient: vi.fn(),
}));

const hospitalId = '10000000-0000-4000-8000-000000000001';
const roomId = '30000000-0000-4000-8000-000000000001';
const reportId = 'b1000000-0000-4000-8000-000000000001';

const rpc = vi.fn();
const abortSignal = vi.fn();
let response: { data: unknown; error: unknown };

describe('submitBrokerReport', () => {
  beforeEach(() => {
    response = { data: reportId, error: null };
    rpc.mockReset().mockReturnValue({ abortSignal });
    abortSignal.mockReset().mockImplementation(() => Promise.resolve(response));
    vi.mocked(createServiceSupabaseClient).mockReturnValue({ rpc } as unknown as ReturnType<
      typeof createServiceSupabaseClient
    >);
  });

  it.each([
    {
      name: 'only the category',
      input: { category: 'overcharging' },
      args: { p_hospital_id: hospitalId, p_category: 'overcharging' },
    },
    {
      name: 'a room',
      input: { category: 'overcharging', room_id: roomId },
      args: { p_hospital_id: hospitalId, p_category: 'overcharging', p_room_id: roomId },
    },
    {
      name: 'a place',
      input: { category: 'broker_solicitation', room_id: null, place: 'main_gate' },
      args: { p_hospital_id: hospitalId, p_category: 'broker_solicitation', p_place: 'main_gate' },
    },
    {
      name: 'no location',
      input: { category: 'overcharging', room_id: null, place: null },
      args: { p_hospital_id: hospitalId, p_category: 'overcharging' },
    },
  ] as const)('sends $name with a timeout', async ({ input, args }) => {
    const timeout = vi.spyOn(AbortSignal, 'timeout');

    expect(await submitBrokerReport(hospitalId, input)).toBe(reportId);
    expect(rpc).toHaveBeenCalledWith('submit_broker_report', args);
    expect(abortSignal).toHaveBeenCalledWith(expect.any(AbortSignal));
    expect(timeout).toHaveBeenCalledWith(apiConfig.databaseTimeoutMs);
  });

  it('maps a rejected location to an invalid body', async () => {
    response = { data: null, error: { code: '22023', message: 'INVALID_REPORT_LOCATION' } };

    const error = await submitBrokerReport(hospitalId, { category: 'overcharging' }).catch(
      (reason: unknown) => reason,
    );

    expect(error).toBeInstanceOf(ReportSubmissionError);
    expect((error as ReportSubmissionError).code).toBe('INVALID_REPORT_BODY');
  });

  it.each([
    {
      name: 'an unknown database error',
      value: { data: null, error: { code: 'XX000', message: 'Private' } },
    },
    { name: 'a malformed report ID', value: { data: 'report-1', error: null } },
  ])('hides $name', async ({ value }) => {
    response = value;

    await expect(submitBrokerReport(hospitalId, { category: 'overcharging' })).rejects.toThrow(
      'REPORT_SUBMISSION_UNAVAILABLE',
    );
  });
});
