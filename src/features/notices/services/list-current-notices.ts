import 'server-only';

import { apiConfig } from '@/shared/config/api';
import { noticesConfig } from '@/shared/config/notices';
import { createPublicSupabaseClient } from '@/shared/lib/supabase/create-public-supabase-client';

import type { PublicNotice } from '../types/public-notice';

// Row-level security returns only active notices inside their publication window.
export async function listCurrentNotices(hospitalId: string): Promise<PublicNotice[]> {
  const { data, error } = await createPublicSupabaseClient()
    .from('notices')
    .select(
      'notice_id, hospital_id, test_id, room_id, title_bn, title_en, message_bn, message_en, notice_type, starts_at, ends_at, updated_at',
    )
    .eq('hospital_id', hospitalId)
    .eq('is_active', true)
    .order('starts_at', { ascending: false })
    .order('notice_id', { ascending: true })
    .limit(noticesConfig.maxPageSize)
    .abortSignal(AbortSignal.timeout(apiConfig.databaseTimeoutMs));

  if (error || data === null) {
    throw new Error('NOTICES_UNAVAILABLE');
  }

  return data;
}
