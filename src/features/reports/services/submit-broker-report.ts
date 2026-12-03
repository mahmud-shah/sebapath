import 'server-only';

import { z } from 'zod';

import { apiConfig } from '@/shared/config/api';
import { createServiceSupabaseClient } from '@/shared/lib/supabase/create-service-supabase-client';

import { mapReportDatabaseError } from '../utils/map-report-database-error';

import type { BrokerReportInput } from '../types/broker-report-input';

export async function submitBrokerReport(
  hospitalId: string,
  input: BrokerReportInput,
): Promise<string> {
  const client = createServiceSupabaseClient();

  const { data, error } = await client
    .rpc('submit_broker_report', {
      p_hospital_id: hospitalId,
      p_category: input.category,
      ...(input.room_id ? { p_room_id: input.room_id } : {}),
      ...(input.place ? { p_place: input.place } : {}),
    })
    .abortSignal(AbortSignal.timeout(apiConfig.databaseTimeoutMs));

  if (error) {
    const mappedError = mapReportDatabaseError(error);

    if (mappedError !== null) {
      throw mappedError;
    }

    throw new Error('REPORT_SUBMISSION_UNAVAILABLE');
  }

  const reportId = z.uuid().safeParse(data);

  if (!reportId.success) {
    throw new Error('REPORT_SUBMISSION_UNAVAILABLE');
  }

  return reportId.data;
}
