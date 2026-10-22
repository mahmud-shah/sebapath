import type { Database } from '@/shared/lib/supabase/database.types';

export type MapDestination = Pick<
  Database['public']['Tables']['hospitals']['Row'],
  'map_latitude' | 'map_longitude' | 'map_target_type' | 'map_verified_at'
>;
