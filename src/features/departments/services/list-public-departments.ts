import 'server-only';

import { apiConfig } from '@/shared/config/api';
import { createPublicSupabaseClient } from '@/shared/lib/supabase/create-public-supabase-client';

import type { PublicDepartment } from '../types/public-department';

export async function listPublicDepartments(hospitalId: string): Promise<PublicDepartment[]> {
  const client = createPublicSupabaseClient();

  const { data, error } = await client
    .from('departments')
    .select('department_id, hospital_id, slug, name_bn, name_en, updated_at')
    .eq('hospital_id', hospitalId)
    .eq('is_active', true)
    .order('name_bn', { ascending: true })
    .order('department_id', { ascending: true })
    .abortSignal(AbortSignal.timeout(apiConfig.databaseTimeoutMs));

  if (error || data === null) {
    throw new Error('DEPARTMENTS_UNAVAILABLE');
  }

  return data;
}
