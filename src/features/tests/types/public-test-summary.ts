import type { Database } from '@/shared/lib/supabase/database.types';

export type PublicTestSummary = Pick<
  Database['public']['Tables']['tests']['Row'],
  | 'test_id'
  | 'hospital_id'
  | 'department_id'
  | 'room_id'
  | 'slug'
  | 'name_bn'
  | 'name_en'
  | 'fasting_required'
  | 'cost_type'
  | 'cost_amount'
  | 'price_verified_at'
  | 'updated_at'
>;
