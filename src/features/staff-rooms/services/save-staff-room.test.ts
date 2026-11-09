import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createStaffServerClient } from '@/shared/lib/supabase/create-staff-server-client';

import { saveStaffRoom } from './save-staff-room';

vi.mock('server-only', () => ({}));
vi.mock('@/shared/lib/supabase/create-staff-server-client', () => ({
  createStaffServerClient: vi.fn(),
}));

const createClient = vi.mocked(createStaffServerClient);
const getUser = vi.fn();
const rpc = vi.fn();
const accessRequest = vi.fn();
const saveRequest = vi.fn();
const cookies = { getAll: vi.fn(() => []), setAll: vi.fn() };

const userId = '98000000-0000-4000-8000-000000000001';
const otherUserId = '98000000-0000-4000-8000-000000000002';
const hospitalId = '10000000-0000-4000-8000-000000000001';
const otherHospitalId = '10000000-0000-4000-8000-000000000002';
const roomId = '30000000-0000-4000-8000-000000000001';
const otherRoomId = '30000000-0000-4000-8000-000000000002';
const departmentId = '20000000-0000-4000-8000-000000000001';

const change = {
  hospitalId,
  roomId: null,
  departmentId: null,
  slug: 'sample-room',
  nameBn: 'কক্ষ',
  nameEn: 'Room',
  buildingNameBn: 'ভবন',
  buildingNameEn: 'Building',
  floorNumber: 0,
  floorLabelBn: 'নিচতলা',
  floorLabelEn: 'Ground floor',
  roomNumber: '101',
  landmarkBn: null,
  landmarkEn: null,
  directionsBn: null,
  directionsEn: null,
  isActive: true,
  mapLatitude: null,
  mapLongitude: null,
  mapTargetType: null,
  mapVerifiedAt: null,
  expectedRevision: null,
};

const saved = {
  room_id: roomId,
  hospital_id: hospitalId,
  department_id: null,
  slug: change.slug,
  name_bn: change.nameBn,
  name_en: change.nameEn,
  building_name_bn: change.buildingNameBn,
  building_name_en: change.buildingNameEn,
  floor_number: change.floorNumber,
  floor_label_bn: change.floorLabelBn,
  floor_label_en: change.floorLabelEn,
  room_number: change.roomNumber,
  landmark_bn: null,
  landmark_en: null,
  directions_bn: null,
  directions_en: null,
  is_active: true,
  map_latitude: null,
  map_longitude: null,
  map_target_type: null,
  map_verified_at: null,
  revision: 0,
};

const mappedChange = {
  ...change,
  mapLatitude: 23.123456,
  mapLongitude: 90.123456,
  mapTargetType: 'entrance',
  mapVerifiedAt: '2026-01-01T06:00:00.123456+06:00',
};

const mappedSaved = {
  ...saved,
  map_latitude: 23.123456,
  map_longitude: 90.123456,
  map_target_type: 'entrance',
  map_verified_at: '2026-01-01T00:00:00.123456+00:00',
};

function access(role: 'super-admin' | 'hospital-admin' | 'none', hospitalIds: string[] = []) {
  return {
    data: { user_id: userId, role, hospital_ids: hospitalIds },
    error: null,
  };
}

function failure(code: string, message: string) {
  return { data: null, error: { code, message } };
}

describe('saveStaffRoom', () => {
  beforeEach(() => {
    vi.resetAllMocks();

    createClient.mockReturnValue({
      auth: { getUser },
      rpc,
    } as unknown as ReturnType<typeof createStaffServerClient>);

    getUser.mockResolvedValue({
      data: { user: { id: userId, is_anonymous: false } },
      error: null,
    });

    accessRequest.mockResolvedValue(access('super-admin'));
    saveRequest.mockResolvedValue({ data: saved, error: null });

    rpc.mockImplementation((name: string) => {
      if (name === 'get_staff_access') {
        return { abortSignal: accessRequest };
      }
      if (name === 'save_staff_room') {
        return { abortSignal: saveRequest };
      }
      throw new Error('Unexpected RPC');
    });
  });

  it('rejects invalid input before creating a client', async () => {
    expect(await saveStaffRoom(cookies, { ...change, expectedRevision: 0 })).toEqual({
      status: 'invalid',
    });
    expect(createClient).not.toHaveBeenCalled();
  });

  it('uses caller cookies and all 22 exact RPC parameters', async () => {
    expect(await saveStaffRoom(cookies, change)).toEqual({ status: 'saved', data: saved });

    expect(createClient).toHaveBeenCalledWith(cookies);
    expect(rpc).toHaveBeenNthCalledWith(1, 'get_staff_access');
    expect(rpc).toHaveBeenNthCalledWith(2, 'save_staff_room', {
      p_hospital_id: hospitalId,
      p_room_id: null,
      p_department_id: null,
      p_slug: change.slug,
      p_name_bn: change.nameBn,
      p_name_en: change.nameEn,
      p_building_name_bn: change.buildingNameBn,
      p_building_name_en: change.buildingNameEn,
      p_floor_number: 0,
      p_floor_label_bn: change.floorLabelBn,
      p_floor_label_en: change.floorLabelEn,
      p_room_number: '101',
      p_landmark_bn: null,
      p_landmark_en: null,
      p_directions_bn: null,
      p_directions_en: null,
      p_is_active: true,
      p_map_latitude: null,
      p_map_longitude: null,
      p_map_target_type: null,
      p_map_verified_at: null,
      p_expected_revision: null,
    });
    expect(accessRequest).toHaveBeenCalledWith(expect.any(AbortSignal));
    expect(saveRequest).toHaveBeenCalledWith(expect.any(AbortSignal));
    expect(rpc).toHaveBeenCalledTimes(2);
  });

  it('sends normalized room text', async () => {
    expect(
      await saveStaffRoom(cookies, {
        ...change,
        nameEn: '  Room  ',
        buildingNameEn: '  Building  ',
        roomNumber: '  101  ',
      }),
    ).toEqual({ status: 'saved', data: saved });

    expect(rpc).toHaveBeenLastCalledWith(
      'save_staff_room',
      expect.objectContaining({
        p_name_en: 'Room',
        p_building_name_en: 'Building',
        p_room_number: '101',
      }),
    );
  });

  it('allows an administrator assigned to the hospital', async () => {
    accessRequest.mockResolvedValue(access('hospital-admin', [hospitalId]));
    expect(await saveStaffRoom(cookies, change)).toEqual({ status: 'saved', data: saved });
  });

  it.each([access('none'), access('hospital-admin', [otherHospitalId])])(
    'rejects a caller without hospital authority',
    async (response) => {
      accessRequest.mockResolvedValue(response);
      expect(await saveStaffRoom(cookies, change)).toEqual({ status: 'forbidden' });
      expect(saveRequest).not.toHaveBeenCalled();
      expect(rpc).toHaveBeenCalledTimes(1);
    },
  );

  it.each([null, { id: userId, is_anonymous: true }])(
    'rejects a missing or anonymous user',
    async (user) => {
      getUser.mockResolvedValue({ data: { user }, error: null });
      expect(await saveStaffRoom(cookies, change)).toEqual({ status: 'signed-out' });
      expect(rpc).not.toHaveBeenCalled();
    },
  );

  it.each([
    ['AuthSessionMissingError', 'signed-out'],
    ['AuthRetryableFetchError', 'unavailable'],
  ])('handles authentication error %s', async (name, status) => {
    getUser.mockResolvedValue({ data: { user: null }, error: { name } });
    expect(await saveStaffRoom(cookies, change)).toEqual({ status });
    expect(rpc).not.toHaveBeenCalled();
  });

  it.each([
    ['AUTHENTICATION_REQUIRED', 'signed-out'],
    ['MFA_REQUIRED', 'mfa-required'],
    ['STAFF_ACCOUNT_UNAVAILABLE', 'account-unavailable'],
    ['HOSPITAL_ACCESS_REQUIRED', 'forbidden'],
  ])('handles access rejection %s before writing', async (message, status) => {
    accessRequest.mockResolvedValue(failure('42501', message));
    expect(await saveStaffRoom(cookies, change)).toEqual({ status });
    expect(saveRequest).not.toHaveBeenCalled();
  });

  it.each([
    null,
    { user_id: otherUserId, role: 'super-admin', hospital_ids: [] },
    { user_id: userId, role: 'unknown', hospital_ids: [] },
    { user_id: userId, role: 'super-admin', hospital_ids: [], extra: true },
  ])('rejects malformed or mismatched access data', async (data) => {
    accessRequest.mockResolvedValue({ data, error: null });
    expect(await saveStaffRoom(cookies, change)).toEqual({ status: 'unavailable' });
    expect(saveRequest).not.toHaveBeenCalled();
  });

  it('requires the expected SQLSTATE for access error mapping', async () => {
    accessRequest.mockResolvedValue(failure('XX000', 'MFA_REQUIRED'));
    expect(await saveStaffRoom(cookies, change)).toEqual({ status: 'unavailable' });
    expect(saveRequest).not.toHaveBeenCalled();
  });

  it.each([4, 5])('accepts an unchanged or incremented revision %s', async (revision) => {
    const data = { ...saved, revision };
    saveRequest.mockResolvedValue({ data, error: null });

    expect(await saveStaffRoom(cookies, { ...change, roomId, expectedRevision: 4 })).toEqual({
      status: 'saved',
      data,
    });

    expect(rpc).toHaveBeenLastCalledWith(
      'save_staff_room',
      expect.objectContaining({ p_room_id: roomId, p_expected_revision: 4 }),
    );
  });

  it('accepts a matching department link and inactive status', async () => {
    const data = { ...saved, department_id: departmentId, is_active: false };
    saveRequest.mockResolvedValue({ data, error: null });

    expect(await saveStaffRoom(cookies, { ...change, departmentId, isActive: false })).toEqual({
      status: 'saved',
      data,
    });

    expect(rpc).toHaveBeenLastCalledWith(
      'save_staff_room',
      expect.objectContaining({ p_department_id: departmentId, p_is_active: false }),
    );
  });

  it.each([
    ['42501', 'AUTHENTICATION_REQUIRED', 'signed-out'],
    ['42501', 'MFA_REQUIRED', 'mfa-required'],
    ['42501', 'STAFF_ACCOUNT_UNAVAILABLE', 'account-unavailable'],
    ['42501', 'HOSPITAL_ACCESS_REQUIRED', 'forbidden'],
    ['P0001', 'ROOM_CHANGE_CONFLICT', 'conflict'],
    ['P0001', 'ROOM_SLUG_CONFLICT', 'slug-conflict'],
    ['22023', 'INVALID_ROOM_CHANGE', 'invalid'],
    ['22023', 'HOSPITAL_NOT_FOUND', 'hospital-not-found'],
    ['22023', 'DEPARTMENT_NOT_FOUND', 'department-not-found'],
    ['22023', 'ROOM_NOT_FOUND', 'room-not-found'],
    ['22023', 'ROOM_REVISION_LIMIT', 'revision-limit'],
  ])('maps save rejection %s/%s', async (code, message, status) => {
    saveRequest.mockResolvedValue(failure(code, message));
    expect(await saveStaffRoom(cookies, change)).toEqual({ status });
    expect(saveRequest).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['XX000', 'ROOM_CHANGE_CONFLICT'],
    ['P0001', 'Unexpected database detail'],
    ['42501', 'Unexpected permission detail'],
    ['22023', 'Unexpected validation detail'],
    ['', 'Network failure'],
  ])('treats an unrecognized save error as uncertain', async (code, message) => {
    saveRequest.mockResolvedValue(failure(code, message));
    expect(await saveStaffRoom(cookies, change)).toEqual({ status: 'outcome-unknown' });
    expect(saveRequest).toHaveBeenCalledTimes(1);
  });

  it.each([
    { hospital_id: otherHospitalId },
    { department_id: departmentId },
    { slug: 'different-room' },
    { name_bn: 'অন্য কক্ষ' },
    { name_en: 'Other Room' },
    { building_name_bn: 'অন্য ভবন' },
    { building_name_en: 'Other Building' },
    { floor_number: 1 },
    { floor_label_bn: 'অন্য তলা' },
    { floor_label_en: 'Other floor' },
    { room_number: '102' },
    { landmark_bn: 'চিহ্ন', landmark_en: 'Landmark' },
    { directions_bn: 'নির্দেশনা', directions_en: 'Directions' },
    { is_active: false },
    { revision: 1 },
    { revision: '0' },
    { extra: true },
  ])('rejects a mismatched or malformed creation response', async (patch) => {
    saveRequest.mockResolvedValue({ data: { ...saved, ...patch }, error: null });
    expect(await saveStaffRoom(cookies, change)).toEqual({ status: 'outcome-unknown' });
    expect(saveRequest).toHaveBeenCalledTimes(1);
  });

  it('rejects a null save response', async () => {
    saveRequest.mockResolvedValue({ data: null, error: null });
    expect(await saveStaffRoom(cookies, change)).toEqual({ status: 'outcome-unknown' });
  });

  it('rejects an update response for another room', async () => {
    saveRequest.mockResolvedValue({
      data: { ...saved, room_id: otherRoomId, revision: 1 },
      error: null,
    });

    expect(await saveStaffRoom(cookies, { ...change, roomId, expectedRevision: 0 })).toEqual({
      status: 'outcome-unknown',
    });
  });

  it.each([3, 6, Number.MAX_SAFE_INTEGER + 1])(
    'rejects an invalid update revision %s',
    async (revision) => {
      saveRequest.mockResolvedValue({ data: { ...saved, revision }, error: null });

      expect(await saveStaffRoom(cookies, { ...change, roomId, expectedRevision: 4 })).toEqual({
        status: 'outcome-unknown',
      });
    },
  );

  it('accepts an unchanged maximum safe revision', async () => {
    const data = { ...saved, revision: Number.MAX_SAFE_INTEGER };
    saveRequest.mockResolvedValue({ data, error: null });

    expect(
      await saveStaffRoom(cookies, {
        ...change,
        roomId,
        expectedRevision: Number.MAX_SAFE_INTEGER,
      }),
    ).toEqual({ status: 'saved', data });
  });

  it('compares equivalent map timestamps across timezone offsets', async () => {
    saveRequest.mockResolvedValue({ data: mappedSaved, error: null });

    expect(await saveStaffRoom(cookies, mappedChange)).toEqual({
      status: 'saved',
      data: mappedSaved,
    });

    expect(rpc).toHaveBeenLastCalledWith(
      'save_staff_room',
      expect.objectContaining({
        p_map_latitude: mappedChange.mapLatitude,
        p_map_longitude: mappedChange.mapLongitude,
        p_map_target_type: mappedChange.mapTargetType,
        p_map_verified_at: mappedChange.mapVerifiedAt,
      }),
    );
  });

  it.each([
    { map_latitude: 23.123457 },
    { map_longitude: 90.123457 },
    { map_target_type: 'building' },
    { map_verified_at: '2026-01-01T00:00:00.123457Z' },
    { map_verified_at: '2026-01-01T00:00:00.123Z' },
    { map_verified_at: '2026-01-01T00:00:00.1234567Z' },
  ])('rejects mismatched map values without losing microseconds', async (patch) => {
    saveRequest.mockResolvedValue({
      data: { ...mappedSaved, ...patch },
      error: null,
    });

    expect(await saveStaffRoom(cookies, mappedChange)).toEqual({
      status: 'outcome-unknown',
    });
  });

  it('rejects unexpected map data when null map fields were submitted', async () => {
    saveRequest.mockResolvedValue({ data: mappedSaved, error: null });
    expect(await saveStaffRoom(cookies, change)).toEqual({ status: 'outcome-unknown' });
  });

  it('rejects missing map data when a map was submitted', async () => {
    expect(await saveStaffRoom(cookies, mappedChange)).toEqual({
      status: 'outcome-unknown',
    });
  });

  it('rejects nonzero precision beyond microseconds before writing', async () => {
    expect(
      await saveStaffRoom(cookies, {
        ...mappedChange,
        mapVerifiedAt: '2026-01-01T00:00:00.1234567Z',
      }),
    ).toEqual({ status: 'invalid' });

    expect(createClient).not.toHaveBeenCalled();
  });

  it('accepts extra trailing zeros without changing the timestamp value', async () => {
    saveRequest.mockResolvedValue({ data: mappedSaved, error: null });

    expect(
      await saveStaffRoom(cookies, {
        ...mappedChange,
        mapVerifiedAt: '2026-01-01T00:00:00.123456000Z',
      }),
    ).toEqual({ status: 'saved', data: mappedSaved });
  });

  it.each([
    ['2026-01-01T00:00:00Z', '2026-01-01T00:00:00.000000+00:00'],
    ['2026-01-01T00:00:00.1Z', '2026-01-01T00:00:00.100000+00:00'],
    ['2026-01-01T00:30:00+06:00', '2025-12-31T18:30:00Z'],
    ['1969-12-31T23:59:59.123456Z', '1969-12-31T23:59:59.123456+00:00'],
  ])('accepts equivalent timestamp %s and %s', async (submitted, returned) => {
    const data = { ...mappedSaved, map_verified_at: returned };
    saveRequest.mockResolvedValue({ data, error: null });

    expect(await saveStaffRoom(cookies, { ...mappedChange, mapVerifiedAt: submitted })).toEqual({
      status: 'saved',
      data,
    });
  });

  it('handles client creation failure before a write', async () => {
    createClient.mockImplementation(() => {
      throw new Error('Private configuration detail');
    });

    expect(await saveStaffRoom(cookies, change)).toEqual({ status: 'unavailable' });
    expect(saveRequest).not.toHaveBeenCalled();
  });

  it('handles authentication failure before a write', async () => {
    getUser.mockRejectedValue(new Error('Private authentication detail'));

    expect(await saveStaffRoom(cookies, change)).toEqual({ status: 'unavailable' });
    expect(rpc).not.toHaveBeenCalled();
  });

  it('handles an access timeout before a write', async () => {
    accessRequest.mockRejectedValue(new DOMException('Timed out', 'TimeoutError'));

    expect(await saveStaffRoom(cookies, change)).toEqual({ status: 'unavailable' });
    expect(saveRequest).not.toHaveBeenCalled();
  });

  it.each([new Error('Private network detail'), new DOMException('Timed out', 'TimeoutError')])(
    'does not retry after losing a save response',
    async (error) => {
      saveRequest.mockRejectedValue(error);

      expect(await saveStaffRoom(cookies, change)).toEqual({ status: 'outcome-unknown' });
      expect(saveRequest).toHaveBeenCalledTimes(1);
      expect(rpc).toHaveBeenCalledTimes(2);
    },
  );
});
