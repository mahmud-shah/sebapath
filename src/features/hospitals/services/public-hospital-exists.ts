import 'server-only';

import { apiConfig } from '@/shared/config/api';
import { createPublicSupabaseClient } from '@/shared/lib/supabase/create-public-supabase-client';

export async function publicHospitalExists(hospitalId: string): Promise<boolean> {
  const client = createPublicSupabaseClient();

  const { data, error } = await client
    .from('hospitals')
    .select('hospital_id')
    .eq('hospital_id', hospitalId)
    .eq('is_active', true)
    .abortSignal(AbortSignal.timeout(apiConfig.databaseTimeoutMs))
    .maybeSingle();

  if (error) {
    throw new Error('HOSPITAL_LOOKUP_UNAVAILABLE');
  }

  return data !== null;
}
