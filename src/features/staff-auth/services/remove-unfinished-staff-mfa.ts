'use client';

import { z } from 'zod';

import { createStaffBrowserClient } from '@/shared/lib/supabase/create-staff-browser-client';

import type { StaffMfaRecoveryResult } from '../types/staff-mfa-recovery-result';

const inputSchema = z.strictObject({
  userId: z.uuid(),
  factorId: z.uuid(),
});

const claimsSchema = z.object({
  sub: z.uuid(),
  aal: z.literal('aal1'),
});

const responseSchema = z.object({
  id: z.uuid(),
});

export async function removeUnfinishedStaffMfa(input: unknown): Promise<StaffMfaRecoveryResult> {
  const parsed = inputSchema.safeParse(input);

  if (!parsed.success) {
    return { status: 'error', kind: 'invalid-input' };
  }

  try {
    const client = createStaffBrowserClient();
    const sessionResult = await client.auth.getSession();
    const token = sessionResult.data.session?.access_token;

    if (sessionResult.error || !token) {
      return { status: 'error', kind: 'state-changed' };
    }

    const encodedClaims = token.split('.')[1];

    if (!encodedClaims) {
      return { status: 'error', kind: 'state-changed' };
    }

    const base64 = encodedClaims.replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, '=');

    const claims = claimsSchema.safeParse(JSON.parse(atob(padded)));

    if (!claims.success || claims.data.sub !== parsed.data.userId) {
      return { status: 'error', kind: 'state-changed' };
    }

    // Validate the captured token with Auth before using its account identity.
    const userResult = await client.auth.getUser(token);
    const user = userResult.data.user;

    if (userResult.error) {
      return { status: 'error', kind: 'unavailable' };
    }

    if (!user || user.is_anonymous || user.id !== parsed.data.userId) {
      return { status: 'error', kind: 'state-changed' };
    }

    const factors = user.factors ?? [];
    const target = factors.find((factor) => factor.id === parsed.data.factorId);

    if (
      factors.some((factor) => factor.status === 'verified') ||
      !target ||
      target.factor_type !== 'totp' ||
      target.status !== 'unverified'
    ) {
      return { status: 'error', kind: 'state-changed' };
    }

    const projectUrl = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? '');
    const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

    if (
      projectUrl.protocol !== 'https:' ||
      projectUrl.username ||
      projectUrl.password ||
      !publishableKey?.startsWith('sb_publishable_')
    ) {
      return { status: 'error', kind: 'unavailable' };
    }

    const endpoint = new URL(`/auth/v1/factors/${parsed.data.factorId}`, projectUrl.origin);

    // Keep the original aal1 token even if another tab changes the session.
    const response = await fetch(endpoint, {
      method: 'DELETE',
      headers: {
        apikey: publishableKey,
        Authorization: `Bearer ${token}`,
      },
      credentials: 'omit',
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(10_000),
    });

    if (!response.ok) {
      return {
        status: 'error',
        kind:
          response.status === 429
            ? 'rate-limited'
            : response.status >= 500
              ? 'unavailable'
              : 'state-changed',
      };
    }

    const body: unknown = await response.json();
    const result = responseSchema.safeParse(body);

    if (!result.success || result.data.id !== parsed.data.factorId) {
      return { status: 'error', kind: 'unavailable' };
    }

    return { status: 'removed' };
  } catch {
    return { status: 'error', kind: 'unavailable' };
  }
}
