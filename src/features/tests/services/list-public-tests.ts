import 'server-only';

import { apiConfig } from '@/shared/config/api';
import { createPublicSupabaseClient } from '@/shared/lib/supabase/create-public-supabase-client';

import type { TestDirectoryPage } from '../types/test-directory-page';

export async function listPublicTests(
  hospitalId: string,
  page: number,
  pageSize: number,
): Promise<TestDirectoryPage> {
  const client = createPublicSupabaseClient();
  const offset = (page - 1) * pageSize;

  const { data, error } = await client
    .from('tests')
    .select(
      'test_id, hospital_id, department_id, room_id, slug, name_bn, name_en, fasting_required, cost_type, cost_amount, price_verified_at, updated_at',
    )
    .eq('hospital_id', hospitalId)
    .eq('is_active', true)
    .order('name_bn', { ascending: true })
    .order('test_id', { ascending: true })
    .range(offset, offset + pageSize)
    .abortSignal(AbortSignal.timeout(apiConfig.databaseTimeoutMs));

  if (error || data === null) {
    throw new Error('TESTS_UNAVAILABLE');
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
