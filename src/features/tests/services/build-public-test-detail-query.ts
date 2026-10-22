import 'server-only';

import { apiConfig } from '@/shared/config/api';
import { createPublicSupabaseClient } from '@/shared/lib/supabase/create-public-supabase-client';

export function buildPublicTestDetailQuery(hospitalId: string, testId: string) {
  const client = createPublicSupabaseClient();

  return client
    .from('tests')
    .select(
      `
        test_id,
        hospital_id,
        department_id,
        room_id,
        payment_room_id,
        slug,
        name_bn,
        name_en,
        explanation_bn,
        explanation_en,
        operating_hours_bn,
        operating_hours_en,
        sample_collection_hours_bn,
        sample_collection_hours_en,
        report_delivery_bn,
        report_delivery_en,
        fasting_required,
        token_required,
        appointment_required,
        cost_type,
        cost_amount,
        price_source,
        price_verified_at,
        updated_at,
        hospital:hospitals!tests_hospital_fk(
          hospital_id,
          name_bn,
          name_en,
          is_demo,
          helpline,
          helpline_verified_at,
          map_latitude,
          map_longitude,
          map_target_type,
          map_verified_at,
          updated_at
        ),
        department:departments!tests_department_same_hospital_fk(
          department_id,
          name_bn,
          name_en,
          updated_at
        ),
        room:rooms!tests_room_same_hospital_fk(
          room_id,
          name_bn,
          name_en,
          building_name_bn,
          building_name_en,
          floor_number,
          floor_label_bn,
          floor_label_en,
          room_number,
          landmark_bn,
          landmark_en,
          directions_bn,
          directions_en,
          map_latitude,
          map_longitude,
          map_target_type,
          map_verified_at,
          updated_at
        ),
        payment_room:rooms!tests_payment_room_same_hospital_fk(
          room_id,
          name_bn,
          name_en,
          building_name_bn,
          building_name_en,
          floor_number,
          floor_label_bn,
          floor_label_en,
          room_number,
          landmark_bn,
          landmark_en,
          directions_bn,
          directions_en,
          map_latitude,
          map_longitude,
          map_target_type,
          map_verified_at,
          updated_at
        ),
        aliases:test_aliases!test_aliases_test_same_hospital_fk(
          alias_id,
          alias,
          language
        ),
        preparations:test_preparations!test_preparations_test_same_hospital_fk(
          preparation_id,
          instruction_bn,
          instruction_en,
          display_order
        ),
        checklist_links:test_checklist_items!test_checklist_items_test_same_hospital_fk(
          item_id,
          item:checklist_items!test_checklist_items_item_same_hospital_fk(
            item_id,
            name_bn,
            name_en,
            description_bn,
            description_en
          )
        )
      `,
    )
    .eq('hospital_id', hospitalId)
    .eq('test_id', testId)
    .eq('is_active', true)
    .abortSignal(AbortSignal.timeout(apiConfig.databaseTimeoutMs))
    .maybeSingle();
}
