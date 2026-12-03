import 'server-only';

import { apiConfig } from '@/shared/config/api';
import { reportsConfig } from '@/shared/config/reports';
import { createPublicSupabaseClient } from '@/shared/lib/supabase/create-public-supabase-client';

import type { ReportRoom } from '../types/report-room';

export async function listReportRooms(hospitalId: string): Promise<ReportRoom[]> {
  const { data, error } = await createPublicSupabaseClient()
    .from('rooms')
    .select('room_id, name_bn, name_en, room_number')
    .eq('hospital_id', hospitalId)
    .eq('is_active', true)
    .order('room_id', { ascending: true })
    .limit(reportsConfig.maxRoomChoices)
    .abortSignal(AbortSignal.timeout(apiConfig.databaseTimeoutMs));

  if (error || data === null) {
    throw new Error('REPORT_ROOMS_UNAVAILABLE');
  }

  return data;
}
