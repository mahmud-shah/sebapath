import { describe, expect, it } from 'vitest';

import type { StaffRoom } from '../types/staff-room';
import { staffRoomsQuerySchema, staffRoomsResponseSchema } from './staff-rooms-response.schema';

const userId = '98000000-0000-4000-8000-00000000000a';
const hospitalId = '10000000-0000-4000-8000-00000000000a';
const otherHospitalId = '10000000-0000-4000-8000-00000000000b';
const departmentId = '20000000-0000-4000-8000-00000000000a';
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

describe('staff rooms query validation', () => {
  it('accepts and normalizes a hospital ID', () => {
    expect(
      staffRoomsQuerySchema.parse({
        hospitalId: hospitalId.toUpperCase(),
      }),
    ).toEqual({ hospitalId });
  });

  it.each([undefined, null, '', 'invalid', 123])('rejects an invalid hospital ID: %j', (value) => {
    expect(staffRoomsQuerySchema.safeParse({ hospitalId: value }).success).toBe(false);
  });

  it('requires a hospital ID', () => {
    expect(staffRoomsQuerySchema.safeParse({}).success).toBe(false);
  });

  it.each([{ userId }, { role: 'super-admin' }, { roomId: room.room_id }])(
    'rejects unexpected query fields',
    (extra) => {
      expect(staffRoomsQuerySchema.safeParse({ hospitalId, ...extra }).success).toBe(false);
    },
  );

  it.each([null, undefined, [], 'query', 1])('rejects non-object queries: %j', (value) => {
    expect(staffRoomsQuerySchema.safeParse(value).success).toBe(false);
  });
});

describe('staff rooms response validation', () => {
  it('accepts a valid response', () => {
    expect(staffRoomsResponseSchema.parse(response())).toEqual(response());
  });

  it('accepts an empty room list', () => {
    const value = { ...response(), rooms: [] };

    expect(staffRoomsResponseSchema.parse(value)).toEqual(value);
  });

  it('preserves inactive rooms and their revisions', () => {
    const value = {
      ...response(),
      rooms: [{ ...room, is_active: false, revision: 8 }],
    };

    expect(staffRoomsResponseSchema.parse(value)).toEqual(value);
  });

  it('preserves nullable department, directions and map fields', () => {
    const parsed = staffRoomsResponseSchema.parse(response());

    expect(parsed.rooms[0]).toEqual(room);
    expect(parsed.rooms[0]?.department_id).toBeNull();
    expect(parsed.rooms[0]?.directions_bn).toBeNull();
    expect(parsed.rooms[0]?.map_verified_at).toBeNull();
  });

  it('preserves complete room details and timestamp precision', () => {
    const detailedRoom: StaffRoom = {
      ...room,
      department_id: departmentId,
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
      map_verified_at: '2026-01-01T06:00:00.123456+06:00',
    };
    const value = { ...response(), rooms: [detailedRoom] };

    expect(staffRoomsResponseSchema.parse(value)).toEqual(value);
  });

  it('normalizes UUIDs before checking hospital consistency', () => {
    const value = {
      user_id: userId.toUpperCase(),
      hospital_id: hospitalId.toUpperCase(),
      rooms: [
        {
          ...room,
          room_id: room.room_id.toUpperCase(),
          hospital_id: hospitalId,
          department_id: departmentId.toUpperCase(),
        },
      ],
    };

    expect(staffRoomsResponseSchema.parse(value)).toEqual({
      ...response(),
      rooms: [{ ...room, department_id: departmentId }],
    });
  });

  it('preserves supplied room order', () => {
    const secondRoom = {
      ...room,
      room_id: otherRoomId,
      slug: 'another-room',
    };
    const value = { ...response(), rooms: [room, secondRoom] };

    expect(staffRoomsResponseSchema.parse(value).rooms).toEqual([room, secondRoom]);
  });

  it('allows distinct rooms to share a department and room number', () => {
    const value = {
      ...response(),
      rooms: [
        { ...room, department_id: departmentId },
        {
          ...room,
          room_id: otherRoomId,
          department_id: departmentId,
          slug: 'second-building-room',
          building_name_bn: 'দ্বিতীয় ভবন',
          building_name_en: 'Second Building',
        },
      ],
    };

    expect(staffRoomsResponseSchema.parse(value)).toEqual(value);
  });

  it('rejects a room belonging to another hospital', () => {
    expect(
      staffRoomsResponseSchema.safeParse({
        ...response(),
        rooms: [{ ...room, hospital_id: otherHospitalId }],
      }).success,
    ).toBe(false);
  });

  it('rejects duplicate room IDs with different slugs', () => {
    expect(
      staffRoomsResponseSchema.safeParse({
        ...response(),
        rooms: [room, { ...room, slug: 'another-room' }],
      }).success,
    ).toBe(false);
  });

  it('rejects duplicate room IDs regardless of UUID letter case', () => {
    expect(
      staffRoomsResponseSchema.safeParse({
        ...response(),
        rooms: [
          room,
          {
            ...room,
            room_id: room.room_id.toUpperCase(),
            slug: 'another-room',
          },
        ],
      }).success,
    ).toBe(false);
  });

  it('rejects duplicate slugs with different room IDs', () => {
    expect(
      staffRoomsResponseSchema.safeParse({
        ...response(),
        rooms: [room, { ...room, room_id: otherRoomId }],
      }).success,
    ).toBe(false);
  });

  it.each(['user_id', 'hospital_id', 'rooms'] as const)('requires the %s field', (field) => {
    const value: Record<string, unknown> = response();
    delete value[field];

    expect(staffRoomsResponseSchema.safeParse(value).success).toBe(false);
  });

  it.each(['user_id', 'hospital_id'] as const)('rejects an invalid %s', (field) => {
    expect(
      staffRoomsResponseSchema.safeParse({
        ...response(),
        [field]: 'invalid',
      }).success,
    ).toBe(false);
  });

  it.each([null, {}, 'rooms', 1])('rejects a non-array room list: %j', (value) => {
    expect(
      staffRoomsResponseSchema.safeParse({
        ...response(),
        rooms: value,
      }).success,
    ).toBe(false);
  });

  it.each([
    { revision: -1 },
    { revision: Number.MAX_SAFE_INTEGER + 1 },
    { revision: '3' },
    { department_id: 'invalid' },
    { floor_number: 0.5 },
    { is_active: 'true' },
    { landmark_bn: 'একটি স্থান' },
    { map_latitude: 23.725123 },
  ])('rejects the entire list when one room is invalid', (invalidFields) => {
    expect(
      staffRoomsResponseSchema.safeParse({
        ...response(),
        rooms: [
          room,
          {
            ...room,
            room_id: otherRoomId,
            slug: 'another-room',
            ...invalidFields,
          },
        ],
      }).success,
    ).toBe(false);
  });

  it('rejects a room missing its revision', () => {
    const incompleteRoom: Record<string, unknown> = { ...room };
    delete incompleteRoom.revision;

    expect(
      staffRoomsResponseSchema.safeParse({
        ...response(),
        rooms: [incompleteRoom],
      }).success,
    ).toBe(false);
  });

  it('rejects unexpected response fields', () => {
    expect(
      staffRoomsResponseSchema.safeParse({
        ...response(),
        role: 'super-admin',
      }).success,
    ).toBe(false);
  });

  it('rejects unexpected room fields', () => {
    expect(
      staffRoomsResponseSchema.safeParse({
        ...response(),
        rooms: [{ ...room, internal_note: 'private' }],
      }).success,
    ).toBe(false);
  });

  it('rejects an API envelope where an RPC response is expected', () => {
    expect(staffRoomsResponseSchema.safeParse({ data: response() }).success).toBe(false);
  });

  it.each([null, undefined, [], 'response', 1])('rejects non-object input: %j', (value) => {
    expect(staffRoomsResponseSchema.safeParse(value).success).toBe(false);
  });
});
