import 'server-only';

import { staffAccessSchema } from '@/features/staff-auth/utils/staff-access.schema';
import { apiConfig } from '@/shared/config/api';
import { createStaffServerClient } from '@/shared/lib/supabase/create-staff-server-client';

import type { StaffTestChecklistItemsSaveResult } from '../types/staff-test-checklist-items';
import { savedChecklistItemsMatchChange } from '../utils/saved-checklist-items-match-change';
import {
  savedTestChecklistItemsSchema,
  staffTestChecklistItemsChangeSchema,
} from '../utils/staff-test-checklist-items.schema';

type StaffServerCookies = Parameters<typeof createStaffServerClient>[0];

function accessFailure(code: string, message: string): StaffTestChecklistItemsSaveResult | null {
  if (code !== '42501') {
    return null;
  }

  switch (message) {
    case 'AUTHENTICATION_REQUIRED':
      return { status: 'signed-out' };
    case 'MFA_REQUIRED':
      return { status: 'mfa-required' };
    case 'STAFF_ACCOUNT_UNAVAILABLE':
      return { status: 'account-unavailable' };
    case 'HOSPITAL_ACCESS_REQUIRED':
      return { status: 'forbidden' };
    default:
      return null;
  }
}

function saveFailure(code: string, message: string): StaffTestChecklistItemsSaveResult {
  const denied = accessFailure(code, message);

  if (denied) {
    return denied;
  }

  if (code === 'P0001' && message === 'TEST_CHECKLIST_ITEMS_CHANGE_CONFLICT') {
    return { status: 'conflict' };
  }

  if (code === '22023') {
    switch (message) {
      case 'INVALID_TEST_CHECKLIST_ITEMS_CHANGE':
        return { status: 'invalid' };
      case 'HOSPITAL_NOT_FOUND':
        return { status: 'hospital-not-found' };
      case 'TEST_NOT_FOUND':
        return { status: 'test-not-found' };
      case 'CHECKLIST_ITEM_NOT_FOUND':
        return { status: 'checklist-item-not-found' };
    }
  }

  return { status: 'outcome-unknown' };
}

export async function saveStaffTestChecklistItems(
  cookies: StaffServerCookies,
  input: unknown,
): Promise<StaffTestChecklistItemsSaveResult> {
  const parsed = staffTestChecklistItemsChangeSchema.safeParse(input);

  if (!parsed.success) {
    return { status: 'invalid' };
  }

  const change = parsed.data;
  let writeAttempted = false;

  try {
    const client = createStaffServerClient(cookies);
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

    const accessResult = await client
      .rpc('get_staff_access')
      .abortSignal(AbortSignal.timeout(apiConfig.databaseTimeoutMs));

    if (accessResult.error) {
      return (
        accessFailure(accessResult.error.code, accessResult.error.message) ?? {
          status: 'unavailable',
        }
      );
    }

    const access = staffAccessSchema.safeParse(accessResult.data);

    if (!access.success || access.data.user_id.toLowerCase() !== user.id.toLowerCase()) {
      return { status: 'unavailable' };
    }

    const authorized =
      access.data.role === 'super-admin' ||
      (access.data.role === 'hospital-admin' &&
        access.data.hospital_ids.some((id) => id.toLowerCase() === change.hospitalId));

    if (!authorized) {
      return { status: 'forbidden' };
    }

    const signal = AbortSignal.timeout(apiConfig.databaseTimeoutMs);
    writeAttempted = true;

    const result = await client
      .rpc('save_staff_test_checklist_items', {
        p_hospital_id: change.hospitalId,
        p_test_id: change.testId,
        p_expected_item_ids: change.expectedItemIds,
        p_item_ids: change.itemIds,
      })
      .abortSignal(signal);

    if (result.error) {
      return saveFailure(result.error.code, result.error.message);
    }

    const saved = savedTestChecklistItemsSchema.safeParse(result.data);

    if (!saved.success || !savedChecklistItemsMatchChange(saved.data, change)) {
      return { status: 'outcome-unknown' };
    }

    return { status: 'saved', data: saved.data };
  } catch {
    return { status: writeAttempted ? 'outcome-unknown' : 'unavailable' };
  }
}
