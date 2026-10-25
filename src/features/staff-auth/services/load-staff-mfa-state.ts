'use client';

import { createStaffBrowserClient } from '@/shared/lib/supabase/create-staff-browser-client';

import type { StaffMfaState } from '../types/staff-mfa-state';

export async function loadStaffMfaState(): Promise<StaffMfaState> {
  try {
    const client = createStaffBrowserClient();
    const userResult = await client.auth.getUser();

    if (userResult.error) {
      return {
        status: userResult.error.name === 'AuthSessionMissingError' ? 'signed-out' : 'unavailable',
      };
    }

    const user = userResult.data.user;

    if (!user || user.is_anonymous) {
      return { status: 'signed-out' };
    }

    const assurance = await client.auth.mfa.getAuthenticatorAssuranceLevel();

    if (assurance.error || !assurance.data) {
      return { status: 'unavailable' };
    }

    if (assurance.data.currentLevel === 'aal2') {
      return {
        status: 'mfa-verified',
        userId: user.id,
      };
    }

    if (assurance.data.currentLevel !== 'aal1') {
      return { status: 'unavailable' };
    }

    const factorResult = await client.auth.mfa.listFactors();

    if (factorResult.error || !factorResult.data) {
      return { status: 'unavailable' };
    }

    const factors = factorResult.data.all;
    const verifiedFactors = factors.filter((factor) => factor.status === 'verified');
    const verifiedTotpFactors = verifiedFactors.filter((factor) => factor.factor_type === 'totp');

    if (verifiedTotpFactors.length > 0) {
      return {
        status: 'verification-required',
        userId: user.id,
        factors: verifiedTotpFactors.map((factor) => ({
          id: factor.id,
          friendlyName: factor.friendly_name ?? null,
        })),
      };
    }

    if (verifiedFactors.length > 0) {
      return { status: 'unsupported-factor' };
    }

    if (assurance.data.nextLevel === 'aal2') {
      return { status: 'unavailable' };
    }

    const unfinishedTotpFactors = factors.filter(
      (factor) => factor.status === 'unverified' && factor.factor_type === 'totp',
    );

    if (unfinishedTotpFactors.length > 0) {
      return {
        status: 'unfinished-enrollment',
        userId: user.id,
        factors: unfinishedTotpFactors.map((factor) => ({
          id: factor.id,
          friendlyName: factor.friendly_name ?? null,
        })),
      };
    }

    if (factors.length > 0) {
      return { status: 'unsupported-factor' };
    }

    return {
      status: 'enrollment-required',
      userId: user.id,
    };
  } catch {
    return { status: 'unavailable' };
  }
}
