import type { Database } from '@/shared/lib/supabase/database.types';

export type PublicDepartment = Pick<
  Database['public']['Tables']['departments']['Row'],
  'department_id' | 'hospital_id' | 'slug' | 'name_bn' | 'name_en' | 'updated_at'
>;
