'use client';

import { createStaffBrowserClient } from '@/shared/lib/supabase/create-staff-browser-client';

import type { StaffAuthChange } from '../types/staff-auth-change';

export function subscribeStaffAuth(onChange: (change: StaffAuthChange) => void): () => void {
  const client = createStaffBrowserClient();
  const pending = new Set<ReturnType<typeof setTimeout>>();
  let active = true;

  const { data } = client.auth.onAuthStateChange((event, session) => {
    if (!active) {
      return;
    }

    const change: StaffAuthChange = {
      event,
      userId:
        event === 'SIGNED_OUT' || session?.user.is_anonymous ? null : (session?.user.id ?? null),
    };

    // Run application callbacks outside Supabase's auth callback.
    const timer = setTimeout(() => {
      pending.delete(timer);

      if (active) {
        onChange(change);
      }
    }, 0);

    pending.add(timer);
  });

  return () => {
    if (!active) {
      return;
    }

    active = false;

    for (const timer of pending) {
      clearTimeout(timer);
    }

    pending.clear();
    data.subscription.unsubscribe();
  };
}
