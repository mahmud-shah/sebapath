'use client';

import { z } from 'zod';

import { staffApiConfig } from '@/shared/config/staff-api';

import type { StaffRoomSaveResult } from '../types/staff-room-save-result';
import { staffRoomChangeSchema, staffRoomSchema } from '../utils/staff-room.schema';

const responseSchema = z.strictObject({
  data: staffRoomSchema,
});

const errorSchema = z.strictObject({
  error: z.strictObject({
    code: z.string(),
  }),
});

type FailureStatus = Exclude<StaffRoomSaveResult['status'], 'saved'>;

const errorMappings: ReadonlyArray<readonly [number, string, FailureStatus]> = [
  [400, 'INVALID_ROOM_CHANGE', 'invalid'],
  [401, 'AUTHENTICATION_REQUIRED', 'signed-out'],
  [403, 'MFA_REQUIRED', 'mfa-required'],
  [403, 'STAFF_ACCOUNT_UNAVAILABLE', 'account-unavailable'],
  [403, 'HOSPITAL_ACCESS_REQUIRED', 'forbidden'],
  [409, 'ROOM_CHANGE_CONFLICT', 'conflict'],
  [409, 'ROOM_SLUG_CONFLICT', 'slug-conflict'],
  [404, 'HOSPITAL_NOT_FOUND', 'hospital-not-found'],
  [404, 'DEPARTMENT_NOT_FOUND', 'department-not-found'],
  [404, 'ROOM_NOT_FOUND', 'room-not-found'],
  [422, 'ROOM_REVISION_LIMIT', 'revision-limit'],
  [503, 'ROOM_SAVE_UNAVAILABLE', 'unavailable'],
  [503, 'ROOM_SAVE_OUTCOME_UNKNOWN', 'outcome-unknown'],
];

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

export async function sendStaffRoomChange(input: unknown): Promise<StaffRoomSaveResult> {
  const parsed = staffRoomChangeSchema.safeParse(input);

  if (!parsed.success) {
    return { status: 'invalid' };
  }

  const change = parsed.data;

  if (change.mapVerifiedAt !== null && timestampMicroseconds(change.mapVerifiedAt) === null) {
    return { status: 'invalid' };
  }

  const body = JSON.stringify(change);

  if (new TextEncoder().encode(body).byteLength > staffApiConfig.roomMutationMaxBodyBytes) {
    return { status: 'invalid' };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => {
    controller.abort();
  }, staffApiConfig.requestTimeoutMs);

  try {
    const response = await fetch(staffApiConfig.roomsPath, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      credentials: 'same-origin',
      cache: 'no-store',
      redirect: 'error',
      body,
      signal: controller.signal,
    });

    if (controller.signal.aborted) {
      return { status: 'outcome-unknown' };
    }

    const mediaType = response.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase();

    if (mediaType !== 'application/json') {
      return { status: 'outcome-unknown' };
    }

    const responseBody: unknown = await response.json();

    if (controller.signal.aborted) {
      return { status: 'outcome-unknown' };
    }

    if (response.status === 200) {
      const saved = responseSchema.safeParse(responseBody);

      if (!saved.success) {
        return { status: 'outcome-unknown' };
      }

      const room = saved.data.data;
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
    }

    const error = errorSchema.safeParse(responseBody);

    if (!error.success) {
      return { status: 'outcome-unknown' };
    }

    const mapping = errorMappings.find(
      ([status, code]) => status === response.status && code === error.data.error.code,
    );

    return { status: mapping?.[2] ?? 'outcome-unknown' };
  } catch {
    return { status: 'outcome-unknown' };
  } finally {
    clearTimeout(timeout);
  }
}
