import 'server-only';

import { createServerClient, type CookieMethodsServer } from '@supabase/ssr';

import { getSupabaseEnvironment } from '@/shared/config/get-supabase-environment';

import type { Database } from './database.types';

type StaffServerCookies = {
  getAll: CookieMethodsServer['getAll'];
  setAll: NonNullable<CookieMethodsServer['setAll']>;
};

export function createStaffServerClient(cookies: StaffServerCookies) {
  const environment = getSupabaseEnvironment();

  return createServerClient<Database>(
    environment.NEXT_PUBLIC_SUPABASE_URL,
    environment.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    {
      cookies: {
        getAll: () => cookies.getAll(),
        setAll: (values, headers) => cookies.setAll(values, headers),
      },
    },
  );
}
