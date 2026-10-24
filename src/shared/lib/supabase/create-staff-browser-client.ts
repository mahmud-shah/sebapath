'use client';

import { createBrowserClient } from '@supabase/ssr';

import { supabaseEnvironmentSchema } from '@/shared/config/supabase-environment.schema';

import type { Database } from './database.types';

export function createStaffBrowserClient() {
  const result = supabaseEnvironmentSchema.safeParse({
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  });

  if (!result.success) {
    throw new Error('STAFF_AUTH_CONFIGURATION_INVALID');
  }

  return createBrowserClient<Database>(
    result.data.NEXT_PUBLIC_SUPABASE_URL,
    result.data.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  );
}
