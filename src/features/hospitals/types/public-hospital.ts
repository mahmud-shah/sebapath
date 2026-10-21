import type { Database } from '@/shared/lib/supabase/database.types';

export type PublicHospital = Pick<
  Database['public']['Tables']['hospitals']['Row'],
  | 'hospital_id'
  | 'slug'
  | 'name_bn'
  | 'name_en'
  | 'helpline'
  | 'helpline_verified_at'
  | 'is_demo'
  | 'updated_at'
>;
