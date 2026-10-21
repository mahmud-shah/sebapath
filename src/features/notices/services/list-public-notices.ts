import 'server-only';

import { apiConfig } from '@/shared/config/api';
import { createPublicSupabaseClient } from '@/shared/lib/supabase/create-public-supabase-client';

import type { NoticePage } from '../types/notice-page';

export async function listPublicNotices(
  hospitalId: string,
  page: number,
  pageSize: number,
): Promise<NoticePage> {
  const client = createPublicSupabaseClient();
  const offset = (page - 1) * pageSize;

  const { data, error } = await client
    .from('notices')
    .select(
      'notice_id, hospital_id, test_id, room_id, title_bn, title_en, message_bn, message_en, notice_type, starts_at, ends_at, updated_at',
    )
    .eq('hospital_id', hospitalId)
    .eq('is_active', true)
    .order('starts_at', { ascending: false })
    .order('notice_id', { ascending: true })
    .range(offset, offset + pageSize)
    .abortSignal(AbortSignal.timeout(apiConfig.databaseTimeoutMs));

  if (error || data === null) {
    throw new Error('NOTICES_UNAVAILABLE');
  }

  return {
    data: data.slice(0, pageSize),
    pagination: {
      page,
      page_size: pageSize,
      has_more: data.length > pageSize,
    },
  };
}
