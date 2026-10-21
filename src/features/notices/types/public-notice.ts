import type { Database } from '@/shared/lib/supabase/database.types';

export type PublicNotice = Pick<
  Database['public']['Tables']['notices']['Row'],
  | 'notice_id'
  | 'hospital_id'
  | 'test_id'
  | 'room_id'
  | 'title_bn'
  | 'title_en'
  | 'message_bn'
  | 'message_en'
  | 'notice_type'
  | 'starts_at'
  | 'ends_at'
  | 'updated_at'
>;
