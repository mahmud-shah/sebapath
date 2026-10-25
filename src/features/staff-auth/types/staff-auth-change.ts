import type { AuthChangeEvent } from '@supabase/supabase-js';

export type StaffAuthChange = Readonly<{
  event: AuthChangeEvent;
  userId: string | null;
}>;
