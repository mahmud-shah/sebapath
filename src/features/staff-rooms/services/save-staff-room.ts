import 'server-only';

import { staffAccessSchema } from '@/features/staff-auth/utils/staff-access.schema';
import { apiConfig } from '@/shared/config/api';
import { createStaffServerClient } from '@/shared/lib/supabase/create-staff-server-client';

import type { StaffRoomSaveResult } from '../types/staff-room-save-result';
import { staffRoomChangeSchema, staffRoomSchema } from '../utils/staff-room.schema';

type StaffServerCookies = Parameters<typeof createStaffServerClient>[0];

function timestampMicroseconds(value: string): bigint | null {
  const fractionMatch = /\.(\d+)(?=Z|[+-]\d{2}:\d{2}$)/.exec(value);
  const fraction = (fractionMatch?.[1] ?? '').replace(/0+$/, '');

  if (fraction.length > 6) {
    return null;
  }

  const wholeSecond = value.replace(/\.\d+(?=Z|[+-]\d{2}:\d{2}$)/, '');
  const milliseconds = Date.parse(wholeSecond);

  if (!Number.isFinite(milliseconds)) {
    return null;
  }

  return BigInt(milliseconds) * 1000n + BigInt(fraction.padEnd(6, '0'));
}

function timestampsMatch(expected: string | null, actual: string | null): boolean {
  if (expected === null || actual === null) {
    return expected === actual;
  }

  const expectedValue = timestampMicroseconds(expected);
  const actualValue = timestampMicroseconds(actual);

  return expectedValue !== null && actualValue !== null && expectedValue === actualValue;
}

function accessFailure(code: string, message: string): StaffRoomSaveResult | null {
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

export async function saveStaffRoom(
  cookies: StaffServerCookies,
  input: unknown,
): Promise<StaffRoomSaveResult> {
  const parsed = staffRoomChangeSchema.safeParse(input);

  if (!parsed.success) {
    return { status: 'invalid' };
  }

  const change = parsed.data;

  if (change.mapVerifiedAt !== null && timestampMicroseconds(change.mapVerifiedAt) === null) {
    return { status: 'invalid' };
  }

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
      .rpc('save_staff_room', {
        p_hospital_id: change.hospitalId,
        p_room_id: change.roomId,
        p_department_id: change.departmentId,
        p_slug: change.slug,
        p_name_bn: change.nameBn,
        p_name_en: change.nameEn,
        p_building_name_bn: change.buildingNameBn,
        p_building_name_en: change.buildingNameEn,
        p_floor_number: change.floorNumber,
        p_floor_label_bn: change.floorLabelBn,
        p_floor_label_en: change.floorLabelEn,
        p_room_number: change.roomNumber,
        p_landmark_bn: change.landmarkBn,
        p_landmark_en: change.landmarkEn,
        p_directions_bn: change.directionsBn,
        p_directions_en: change.directionsEn,
        p_is_active: change.isActive,
        p_map_latitude: change.mapLatitude,
        p_map_longitude: change.mapLongitude,
        p_map_target_type: change.mapTargetType,
        p_map_verified_at: change.mapVerifiedAt,
        p_expected_revision: change.expectedRevision,
      })
      .abortSignal(signal);

    if (result.error) {
      const { code, message } = result.error;
      const denied = accessFailure(code, message);

      if (denied) {
        return denied;
      }

      if (code === 'P0001') {
        if (message === 'ROOM_CHANGE_CONFLICT') {
          return { status: 'conflict' };
        }
        if (message === 'ROOM_SLUG_CONFLICT') {
          return { status: 'slug-conflict' };
        }
      }

      if (code === '22023') {
        switch (message) {
          case 'INVALID_ROOM_CHANGE':
            return { status: 'invalid' };
          case 'HOSPITAL_NOT_FOUND':
            return { status: 'hospital-not-found' };
          case 'DEPARTMENT_NOT_FOUND':
            return { status: 'department-not-found' };
          case 'ROOM_NOT_FOUND':
            return { status: 'room-not-found' };
          case 'ROOM_REVISION_LIMIT':
            return { status: 'revision-limit' };
        }
      }

      return { status: 'outcome-unknown' };
    }

    const saved = staffRoomSchema.safeParse(result.data);

    if (!saved.success) {
      return { status: 'outcome-unknown' };
    }

    const room = saved.data;
    const previousRevision = change.expectedRevision;
    const validRevision =
      previousRevision === null
        ? room.revision === 0
        : room.revision === previousRevision ||
          (previousRevision < Number.MAX_SAFE_INTEGER && room.revision === previousRevision + 1);

    if (
      room.hospital_id !== change.hospitalId ||
      (change.roomId !== null && room.room_id !== change.roomId) ||
      room.department_id !== change.departmentId ||
      room.slug !== change.slug ||
      room.name_bn !== change.nameBn ||
      room.name_en !== change.nameEn ||
      room.building_name_bn !== change.buildingNameBn ||
      room.building_name_en !== change.buildingNameEn ||
      room.floor_number !== change.floorNumber ||
      room.floor_label_bn !== change.floorLabelBn ||
      room.floor_label_en !== change.floorLabelEn ||
      room.room_number !== change.roomNumber ||
      room.landmark_bn !== change.landmarkBn ||
      room.landmark_en !== change.landmarkEn ||
      room.directions_bn !== change.directionsBn ||
      room.directions_en !== change.directionsEn ||
      room.is_active !== change.isActive ||
      room.map_latitude !== change.mapLatitude ||
      room.map_longitude !== change.mapLongitude ||
      room.map_target_type !== change.mapTargetType ||
      !timestampsMatch(change.mapVerifiedAt, room.map_verified_at) ||
      !validRevision
    ) {
      return { status: 'outcome-unknown' };
    }

    return { status: 'saved', data: room };
  } catch {
    return { status: writeAttempted ? 'outcome-unknown' : 'unavailable' };
  }
}
