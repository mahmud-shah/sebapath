import 'server-only';

import { apiConfig } from '@/shared/config/api';
import { createPublicSupabaseClient } from '@/shared/lib/supabase/create-public-supabase-client';

import type { PublicHospital } from '../types/public-hospital';

export async function listPublicHospitals(): Promise<PublicHospital[]> {
  const client = createPublicSupabaseClient();

  const { data, error } = await client
    .from('hospitals')
    .select(
      'hospital_id, slug, name_bn, name_en, helpline, helpline_verified_at, is_demo, updated_at',
    )
    .eq('is_active', true)
    .order('name_bn', { ascending: true })
    .order('hospital_id', { ascending: true })
    .abortSignal(AbortSignal.timeout(apiConfig.databaseTimeoutMs));

  if (error || data === null) {
    throw new Error('HOSPITALS_UNAVAILABLE');
  }

  return data;
}
