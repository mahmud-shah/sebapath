import { beforeEach, describe, expect, it, vi } from 'vitest';

import { apiConfig } from '@/shared/config/api';
import { createStaffServerClient } from '@/shared/lib/supabase/create-staff-server-client';

import type { StaffRoom } from '../types/staff-room';
import { loadStaffRooms } from './load-staff-rooms';

vi.mock('server-only', () => ({}));

vi.mock('@/shared/lib/supabase/create-staff-server-client', () => ({
  createStaffServerClient: vi.fn(),
}));

const createClient = vi.mocked(createStaffServerClient);

const userId = '98000000-0000-4000-8000-00000000000a';
const hospitalId = '10000000-0000-4000-8000-00000000000a';
const otherHospitalId = '10000000-0000-4000-8000-00000000000b';
const otherRoomId = '30000000-0000-4000-8000-00000000000b';

const room: StaffRoom = {
  room_id: '30000000-0000-4000-8000-00000000000a',
  hospital_id: hospitalId,
  department_id: null,
  slug: 'sample-room',
  name_bn: 'নমুনা সংগ্রহ কক্ষ',
  name_en: 'Sample Room',
  building_name_bn: 'প্রধান ভবন',
  building_name_en: 'Main Building',
  floor_number: 0,
  floor_label_bn: 'নিচতলা',
  floor_label_en: 'Ground Floor',
  room_number: '101',
  landmark_bn: null,
  landmark_en: null,
  directions_bn: null,
  directions_en: null,
  is_active: true,
  map_latitude: null,
  map_longitude: null,
  map_target_type: null,
  map_verified_at: null,
  revision: 3,
};

function response() {
  return {
    user_id: userId,
    hospital_id: hospitalId,
    rooms: [{ ...room }],
  };
}

type UserResult = {
  data: {
    user: {
      id: string;
      is_anonymous: boolean;
    } | null;
  };
  error: {
    name: string;
  } | null;
};

type RpcResult = {
  data: unknown;
  error: {
    code: string;
    message: string;
  } | null;
};

const getUser = vi.fn<() => Promise<UserResult>>();
const abortSignal = vi.fn<(signal: AbortSignal) => Promise<RpcResult>>();
const rpc = vi.fn();

const cookies: Parameters<typeof createStaffServerClient>[0] = {
  getAll: () => [],
  setAll: () => {},
};

describe('loadStaffRooms', () => {
  beforeEach(() => {
    vi.resetAllMocks();

    getUser.mockResolvedValue({
      data: {
        user: {
          id: userId,
          is_anonymous: false,
        },
      },
      error: null,
    });

    abortSignal.mockResolvedValue({
      data: response(),
      error: null,
    });

    rpc.mockReturnValue({ abortSignal });

    createClient.mockReturnValue({
      auth: { getUser },
      rpc,
    } as unknown as ReturnType<typeof createStaffServerClient>);
  });

  it('returns a validated room listing using the supplied cookie adapter', async () => {
    await expect(loadStaffRooms(cookies, { hospitalId })).resolves.toEqual({
      status: 'resolved',
      data: response(),
    });

    expect(createClient).toHaveBeenCalledExactlyOnceWith(cookies);
    expect(getUser).toHaveBeenCalledTimes(1);
    expect(rpc).toHaveBeenCalledExactlyOnceWith('get_staff_rooms', {
      p_hospital_id: hospitalId,
    });
    expect(abortSignal).toHaveBeenCalledWith(expect.any(AbortSignal));
  });

  it('uses the configured database timeout', async () => {
    const timeout = vi.spyOn(AbortSignal, 'timeout');

    try {
      await loadStaffRooms(cookies, { hospitalId });

      expect(timeout).toHaveBeenCalledWith(apiConfig.databaseTimeoutMs);
    } finally {
      timeout.mockRestore();
    }
  });

  it('normalizes the requested hospital ID', async () => {
    await expect(
      loadStaffRooms(cookies, { hospitalId: hospitalId.toUpperCase() }),
    ).resolves.toEqual({
      status: 'resolved',
      data: response(),
    });

    expect(rpc).toHaveBeenCalledWith('get_staff_rooms', {
      p_hospital_id: hospitalId,
    });
  });

  it('compares caller UUIDs without case differences', async () => {
    getUser.mockResolvedValue({
      data: {
        user: {
          id: userId.toUpperCase(),
          is_anonymous: false,
        },
      },
      error: null,
    });

    await expect(loadStaffRooms(cookies, { hospitalId })).resolves.toEqual({
      status: 'resolved',
      data: response(),
    });
  });

  it('normalizes returned UUIDs before checking identities', async () => {
    abortSignal.mockResolvedValue({
      data: {
        user_id: userId.toUpperCase(),
        hospital_id: hospitalId.toUpperCase(),
        rooms: [
          {
            ...room,
            room_id: room.room_id.toUpperCase(),
            hospital_id: hospitalId.toUpperCase(),
          },
        ],
      },
      error: null,
    });

    await expect(loadStaffRooms(cookies, { hospitalId })).resolves.toEqual({
      status: 'resolved',
      data: response(),
    });
  });

  it.each([
    null,
    undefined,
    {},
    { hospitalId: 'invalid' },
    { hospitalId: null },
    { hospitalId, role: 'super-admin' },
    { hospitalId, userId },
  ])('rejects invalid input before creating a client: %j', async (input) => {
    await expect(loadStaffRooms(cookies, input)).resolves.toEqual({
      status: 'invalid',
    });

    expect(createClient).not.toHaveBeenCalled();
    expect(getUser).not.toHaveBeenCalled();
    expect(rpc).not.toHaveBeenCalled();
  });

  it('handles a missing session', async () => {
    getUser.mockResolvedValue({
      data: { user: null },
      error: { name: 'AuthSessionMissingError' },
    });

    await expect(loadStaffRooms(cookies, { hospitalId })).resolves.toEqual({
      status: 'signed-out',
    });

    expect(rpc).not.toHaveBeenCalled();
  });

  it('handles other authentication errors without requesting rooms', async () => {
    getUser.mockResolvedValue({
      data: { user: null },
      error: { name: 'AuthRetryableFetchError' },
    });

    await expect(loadStaffRooms(cookies, { hospitalId })).resolves.toEqual({
      status: 'unavailable',
    });

    expect(rpc).not.toHaveBeenCalled();
  });

  it('prioritizes an authentication error over an accompanying user', async () => {
    getUser.mockResolvedValue({
      data: {
        user: { id: userId, is_anonymous: false },
      },
      error: { name: 'AuthRetryableFetchError' },
    });

    await expect(loadStaffRooms(cookies, { hospitalId })).resolves.toEqual({
      status: 'unavailable',
    });

    expect(rpc).not.toHaveBeenCalled();
  });

  it('rejects a missing user', async () => {
    getUser.mockResolvedValue({
      data: { user: null },
      error: null,
    });

    await expect(loadStaffRooms(cookies, { hospitalId })).resolves.toEqual({
      status: 'signed-out',
    });

    expect(rpc).not.toHaveBeenCalled();
  });

  it('rejects an anonymous user', async () => {
    getUser.mockResolvedValue({
      data: {
        user: { id: userId, is_anonymous: true },
      },
      error: null,
    });

    await expect(loadStaffRooms(cookies, { hospitalId })).resolves.toEqual({
      status: 'signed-out',
    });

    expect(rpc).not.toHaveBeenCalled();
  });

  it.each([
    ['42501', 'AUTHENTICATION_REQUIRED', 'signed-out'],
    ['42501', 'MFA_REQUIRED', 'mfa-required'],
    ['42501', 'STAFF_ACCOUNT_UNAVAILABLE', 'account-unavailable'],
    ['42501', 'HOSPITAL_ACCESS_REQUIRED', 'forbidden'],
    ['22023', 'INVALID_HOSPITAL_ID', 'invalid'],
    ['22023', 'HOSPITAL_NOT_FOUND', 'hospital-not-found'],
  ] as const)('maps %s / %s to %s', async (code, message, status) => {
    abortSignal.mockResolvedValue({
      data: null,
      error: { code, message },
    });

    await expect(loadStaffRooms(cookies, { hospitalId })).resolves.toEqual({
      status,
    });
  });

  it.each([
    ['XX000', 'MFA_REQUIRED'],
    ['42501', 'HOSPITAL_NOT_FOUND'],
    ['22023', 'HOSPITAL_ACCESS_REQUIRED'],
    ['42501', 'Unexpected permission failure'],
    ['57014', 'canceling statement due to statement timeout'],
  ])('does not misclassify an unexpected error: %s / %s', async (code, message) => {
    abortSignal.mockResolvedValue({
      data: null,
      error: { code, message },
    });

    await expect(loadStaffRooms(cookies, { hospitalId })).resolves.toEqual({
      status: 'unavailable',
    });
  });

  it('prioritizes a database error over accompanying data', async () => {
    abortSignal.mockResolvedValue({
      data: response(),
      error: {
        code: '42501',
        message: 'HOSPITAL_ACCESS_REQUIRED',
      },
    });

    await expect(loadStaffRooms(cookies, { hospitalId })).resolves.toEqual({
      status: 'forbidden',
    });
  });

  it('accepts an empty authorized listing', async () => {
    const data = { ...response(), rooms: [] };
    abortSignal.mockResolvedValue({ data, error: null });

    await expect(loadStaffRooms(cookies, { hospitalId })).resolves.toEqual({
      status: 'resolved',
      data,
    });
  });

  it('preserves inactive rooms and current revisions', async () => {
    const data = {
      ...response(),
      rooms: [{ ...room, is_active: false, revision: 12 }],
    };
    abortSignal.mockResolvedValue({ data, error: null });

    await expect(loadStaffRooms(cookies, { hospitalId })).resolves.toEqual({
      status: 'resolved',
      data,
    });
  });

  it('preserves department links, bilingual details and precise map timestamps', async () => {
    const detailedRoom: StaffRoom = {
      ...room,
      department_id: '20000000-0000-4000-8000-00000000000a',
      floor_number: -1,
      floor_label_bn: 'বেজমেন্ট',
      floor_label_en: 'Basement',
      landmark_bn: 'প্রবেশদ্বারের পাশে',
      landmark_en: 'Beside the entrance',
      directions_bn: 'সোজা যান',
      directions_en: 'Go straight',
      map_latitude: 23.725123,
      map_longitude: 90.398456,
      map_target_type: 'entrance',
      map_verified_at: '2026-01-01T00:00:00.123456+00:00',
    };
    const data = { ...response(), rooms: [detailedRoom] };
    abortSignal.mockResolvedValue({ data, error: null });

    await expect(loadStaffRooms(cookies, { hospitalId })).resolves.toEqual({
      status: 'resolved',
      data,
    });
  });

  it('preserves the returned room order', async () => {
    const data = {
      ...response(),
      rooms: [room, { ...room, room_id: otherRoomId, slug: 'another-room' }],
    };
    abortSignal.mockResolvedValue({ data, error: null });

    await expect(loadStaffRooms(cookies, { hospitalId })).resolves.toEqual({
      status: 'resolved',
      data,
    });
  });

  it('rejects a response belonging to another caller', async () => {
    abortSignal.mockResolvedValue({
      data: {
        ...response(),
        user_id: '98000000-0000-4000-8000-00000000000b',
      },
      error: null,
    });

    await expect(loadStaffRooms(cookies, { hospitalId })).resolves.toEqual({
      status: 'unavailable',
    });
  });

  it('rejects an internally consistent response for the wrong hospital', async () => {
    abortSignal.mockResolvedValue({
      data: {
        ...response(),
        hospital_id: otherHospitalId,
        rooms: [{ ...room, hospital_id: otherHospitalId }],
      },
      error: null,
    });

    await expect(loadStaffRooms(cookies, { hospitalId })).resolves.toEqual({
      status: 'unavailable',
    });
  });

  it('rejects an empty response for the wrong hospital', async () => {
    abortSignal.mockResolvedValue({
      data: {
        ...response(),
        hospital_id: otherHospitalId,
        rooms: [],
      },
      error: null,
    });

    await expect(loadStaffRooms(cookies, { hospitalId })).resolves.toEqual({
      status: 'unavailable',
    });
  });

  it.each<{ name: string; rooms: unknown[] }>([
    {
      name: 'a room from another hospital',
      rooms: [{ ...room, hospital_id: otherHospitalId }],
    },
    {
      name: 'a duplicate room ID',
      rooms: [room, { ...room, slug: 'another-room' }],
    },
    {
      name: 'a duplicate slug',
      rooms: [room, { ...room, room_id: otherRoomId }],
    },
    {
      name: 'a duplicate room ID differing only in case',
      rooms: [
        room,
        {
          ...room,
          room_id: room.room_id.toUpperCase(),
          slug: 'another-room',
        },
      ],
    },
    { name: 'a negative revision', rooms: [{ ...room, revision: -1 }] },
    {
      name: 'an unsafe revision',
      rooms: [{ ...room, revision: Number.MAX_SAFE_INTEGER + 1 }],
    },
    { name: 'incomplete map fields', rooms: [{ ...room, map_latitude: 23 }] },
    { name: 'an untranslated landmark', rooms: [{ ...room, landmark_bn: 'একটি স্থান' }] },
    { name: 'an unexpected field', rooms: [{ ...room, internal_note: 'private' }] },
  ])('rejects room data containing $name', async ({ rooms }) => {
    abortSignal.mockResolvedValue({
      data: { ...response(), rooms },
      error: null,
    });

    await expect(loadStaffRooms(cookies, { hospitalId })).resolves.toEqual({
      status: 'unavailable',
    });
  });

  it.each([null, {}, [], 'invalid', { data: response() }, { ...response(), role: 'super-admin' }])(
    'rejects malformed database data: %j',
    async (data) => {
      abortSignal.mockResolvedValue({ data, error: null });

      await expect(loadStaffRooms(cookies, { hospitalId })).resolves.toEqual({
        status: 'unavailable',
      });
    },
  );

  it('handles client initialization failure', async () => {
    createClient.mockImplementation(() => {
      throw new Error('Configuration failure');
    });

    await expect(loadStaffRooms(cookies, { hospitalId })).resolves.toEqual({
      status: 'unavailable',
    });

    expect(rpc).not.toHaveBeenCalled();
  });

  it('handles a rejected user verification request', async () => {
    getUser.mockRejectedValue(new Error('Authentication request failed'));

    await expect(loadStaffRooms(cookies, { hospitalId })).resolves.toEqual({
      status: 'unavailable',
    });

    expect(rpc).not.toHaveBeenCalled();
  });

  it('handles a synchronous RPC failure', async () => {
    rpc.mockImplementation(() => {
      throw new Error('RPC initialization failed');
    });

    await expect(loadStaffRooms(cookies, { hospitalId })).resolves.toEqual({
      status: 'unavailable',
    });

    expect(rpc).toHaveBeenCalledTimes(1);
  });

  it('handles a rejected database request without retrying', async () => {
    abortSignal.mockRejectedValue(new Error('Database request failed'));

    await expect(loadStaffRooms(cookies, { hospitalId })).resolves.toEqual({
      status: 'unavailable',
    });

    expect(rpc).toHaveBeenCalledTimes(1);
  });

  it('handles an aborted database request', async () => {
    abortSignal.mockRejectedValue(new DOMException('Request timed out', 'TimeoutError'));

    await expect(loadStaffRooms(cookies, { hospitalId })).resolves.toEqual({
      status: 'unavailable',
    });

    expect(rpc).toHaveBeenCalledTimes(1);
  });
});
