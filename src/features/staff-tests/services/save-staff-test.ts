import 'server-only';

import { staffAccessSchema } from '@/features/staff-auth/utils/staff-access.schema';
import { apiConfig } from '@/shared/config/api';
import { createStaffServerClient } from '@/shared/lib/supabase/create-staff-server-client';

import type { StaffTest, StaffTestChange } from '../types/staff-test';
import type { StaffTestSaveResult } from '../types/staff-test-save-result';
import { staffTestChangeSchema, staffTestSchema } from '../utils/staff-test.schema';

type StaffServerCookies = Parameters<typeof createStaffServerClient>[0];

function accessFailure(code: string, message: string): StaffTestSaveResult | null {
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

function saveFailure(code: string, message: string): StaffTestSaveResult {
  const denied = accessFailure(code, message);

  if (denied) {
    return denied;
  }

  if (code === 'P0001') {
    if (message === 'TEST_CHANGE_CONFLICT') {
      return { status: 'conflict' };
    }
    if (message === 'TEST_SLUG_CONFLICT') {
      return { status: 'slug-conflict' };
    }
  }

  if (code === '22023') {
    switch (message) {
      case 'INVALID_TEST_CHANGE':
        return { status: 'invalid' };
      case 'HOSPITAL_NOT_FOUND':
        return { status: 'hospital-not-found' };
      case 'DEPARTMENT_NOT_FOUND':
        return { status: 'department-not-found' };
      case 'ROOM_NOT_FOUND':
        return { status: 'room-not-found' };
      case 'TEST_NOT_FOUND':
        return { status: 'test-not-found' };
      case 'TEST_REVISION_LIMIT':
        return { status: 'revision-limit' };
    }
  }

  return { status: 'outcome-unknown' };
}

function matchesChange(test: StaffTest, change: StaffTestChange) {
  const previousRevision = change.expectedRevision;
  const validRevision =
    previousRevision === null
      ? test.revision === 0
      : test.revision === previousRevision ||
        (previousRevision < Number.MAX_SAFE_INTEGER && test.revision === previousRevision + 1);

  const validVerification = !change.priceVerified || test.price_verified_at !== null;

  return (
    test.hospital_id === change.hospitalId &&
    (change.testId === null || test.test_id === change.testId) &&
    test.department_id === change.departmentId &&
    test.room_id === change.roomId &&
    test.payment_room_id === change.paymentRoomId &&
    test.slug === change.slug &&
    test.name_bn === change.nameBn &&
    test.name_en === change.nameEn &&
    test.explanation_bn === change.explanationBn &&
    test.explanation_en === change.explanationEn &&
    test.operating_hours_bn === change.operatingHoursBn &&
    test.operating_hours_en === change.operatingHoursEn &&
    test.sample_collection_hours_bn === change.sampleCollectionHoursBn &&
    test.sample_collection_hours_en === change.sampleCollectionHoursEn &&
    test.report_delivery_bn === change.reportDeliveryBn &&
    test.report_delivery_en === change.reportDeliveryEn &&
    test.fasting_required === change.fastingRequired &&
    test.token_required === change.tokenRequired &&
    test.appointment_required === change.appointmentRequired &&
    test.cost_type === change.costType &&
    test.cost_amount === change.costAmount &&
    test.price_source === change.priceSource &&
    test.is_active === change.isActive &&
    validVerification &&
    validRevision
  );
}

export async function saveStaffTest(
  cookies: StaffServerCookies,
  input: unknown,
): Promise<StaffTestSaveResult> {
  const parsed = staffTestChangeSchema.safeParse(input);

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
      .rpc('save_staff_test', {
        p_hospital_id: change.hospitalId,
        p_test_id: change.testId,
        p_department_id: change.departmentId,
        p_room_id: change.roomId,
        p_payment_room_id: change.paymentRoomId,
        p_slug: change.slug,
        p_name_bn: change.nameBn,
        p_name_en: change.nameEn,
        p_explanation_bn: change.explanationBn,
        p_explanation_en: change.explanationEn,
        p_operating_hours_bn: change.operatingHoursBn,
        p_operating_hours_en: change.operatingHoursEn,
        p_sample_collection_hours_bn: change.sampleCollectionHoursBn,
        p_sample_collection_hours_en: change.sampleCollectionHoursEn,
        p_report_delivery_bn: change.reportDeliveryBn,
        p_report_delivery_en: change.reportDeliveryEn,
        p_fasting_required: change.fastingRequired,
        p_token_required: change.tokenRequired,
        p_appointment_required: change.appointmentRequired,
        p_cost_type: change.costType,
        p_cost_amount: change.costAmount,
        p_price_source: change.priceSource,
        p_price_verified: change.priceVerified,
        p_is_active: change.isActive,
        p_expected_revision: change.expectedRevision,
      })
      .abortSignal(signal);

    if (result.error) {
      return saveFailure(result.error.code, result.error.message);
    }

    const saved = staffTestSchema.safeParse(result.data);

    if (!saved.success || !matchesChange(saved.data, change)) {
      return { status: 'outcome-unknown' };
    }

    return { status: 'saved', data: saved.data };
  } catch {
    return { status: writeAttempted ? 'outcome-unknown' : 'unavailable' };
  }
}
