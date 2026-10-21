import 'server-only';

import { searchConfig } from '@/shared/config/search';
import { createPublicSupabaseClient } from '@/shared/lib/supabase/create-public-supabase-client';

export function buildSearchIndexQuery(hospitalId: string, offset: number, signal: AbortSignal) {
  const client = createPublicSupabaseClient();

  return client
    .from('tests')
    .select(
      `
        test_id,
        hospital_id,
        department_id,
        room_id,
        slug,
        name_bn,
        name_en,
        fasting_required,
        cost_type,
        cost_amount,
        price_verified_at,
        updated_at,
        aliases:test_aliases!test_aliases_test_same_hospital_fk(
          alias
        ),
        department:departments!tests_department_same_hospital_fk(
          name_bn,
          name_en
        ),
        room:rooms!tests_room_same_hospital_fk(
          name_bn,
          name_en,
          building_name_bn,
          building_name_en,
          floor_label_bn,
          floor_label_en,
          room_number
        )
      `,
    )
    .eq('hospital_id', hospitalId)
    .eq('is_active', true)
    .order('test_id', { ascending: true })
    .range(offset, offset + searchConfig.indexPageSize - 1)
    .abortSignal(signal);
}
