import { describe, expect, it } from 'vitest';

import { staffRoomChangeSchema, staffRoomSchema } from './staff-room.schema';

const hospitalId = '10000000-0000-4000-8000-000000000001';
const roomId = '30000000-0000-4000-8000-000000000001';
const departmentId = '20000000-0000-4000-8000-000000000001';

const change = {
  hospitalId,
  roomId: null,
  departmentId: null,
  slug: 'sample-room',
  nameBn: 'নমুনা সংগ্রহ কক্ষ',
  nameEn: 'Sample Collection Room',
  buildingNameBn: 'প্রধান ভবন',
  buildingNameEn: 'Main Building',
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

const map = {
  mapLatitude: 23.123456,
  mapLongitude: 90.123456,
  mapTargetType: 'entrance',
  mapVerifiedAt: '2026-01-01T00:00:00Z',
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

describe('staff room change validation', () => {
  it('accepts creation with explicit null identity and revision', () => {
    expect(staffRoomChangeSchema.parse(change)).toEqual(change);
  });

  it('accepts an inactive room linked to a department', () => {
    const input = { ...change, departmentId, isActive: false };

    expect(staffRoomChangeSchema.parse(input)).toEqual(input);
  });

  it('accepts an existing room with revision zero', () => {
    const input = { ...change, roomId, expectedRevision: 0 };

    expect(staffRoomChangeSchema.parse(input)).toEqual(input);
  });

  it('rejects a revision for a new room', () => {
    expect(staffRoomChangeSchema.safeParse({ ...change, expectedRevision: 0 }).success).toBe(false);
  });

  it('rejects an existing room without a revision', () => {
    expect(staffRoomChangeSchema.safeParse({ ...change, roomId }).success).toBe(false);
  });

  it.each(Object.keys(change))('requires the %s field explicitly', (field) => {
    const input: Record<string, unknown> = { ...change };
    delete input[field];

    expect(staffRoomChangeSchema.safeParse(input).success).toBe(false);
  });

  it.each(['hospitalId', 'roomId', 'departmentId'])('rejects an invalid %s', (field) => {
    expect(staffRoomChangeSchema.safeParse({ ...change, [field]: 'invalid-id' }).success).toBe(
      false,
    );
  });

  it('normalizes UUID case', () => {
    const uppercaseId = 'ABCDEFAB-1234-4000-8000-ABCDEFABCDEF';

    const parsed = staffRoomChangeSchema.parse({
      ...change,
      hospitalId: uppercaseId,
      roomId: uppercaseId,
      departmentId: uppercaseId,
      expectedRevision: 0,
    });

    expect(parsed.hospitalId).toBe(uppercaseId.toLowerCase());
    expect(parsed.roomId).toBe(uppercaseId.toLowerCase());
    expect(parsed.departmentId).toBe(uppercaseId.toLowerCase());
  });

  it.each([
    '',
    'x',
    'Uppercase',
    '-room',
    'room-',
    'sample--room',
    'sample_room',
    'sample room',
    ' room',
    'room ',
    'room\n',
    'x'.repeat(81),
  ])('rejects invalid slug %j', (slug) => {
    expect(staffRoomChangeSchema.safeParse({ ...change, slug }).success).toBe(false);
  });

  it.each(['ab', 'x'.repeat(80)])('accepts slug length boundary %s', (slug) => {
    expect(staffRoomChangeSchema.safeParse({ ...change, slug }).success).toBe(true);
  });

  it.each([
    ['nameBn', 160],
    ['nameEn', 160],
    ['buildingNameBn', 160],
    ['buildingNameEn', 160],
    ['floorLabelBn', 80],
    ['floorLabelEn', 80],
    ['roomNumber', 40],
  ] as const)('validates and normalizes %s', (field, limit) => {
    for (const value of [null, '', '   ', 'ক'.repeat(limit + 1)]) {
      expect(staffRoomChangeSchema.safeParse({ ...change, [field]: value }).success).toBe(false);
    }

    const parsed = staffRoomChangeSchema.parse({
      ...change,
      [field]: `  ${'ক'.repeat(limit)}  `,
    });

    expect(parsed[field]).toBe('ক'.repeat(limit));
  });

  it('counts Unicode code points rather than UTF-16 code units', () => {
    expect(
      staffRoomChangeSchema.safeParse({
        ...change,
        nameEn: '😀'.repeat(160),
      }).success,
    ).toBe(true);

    expect(
      staffRoomChangeSchema.safeParse({
        ...change,
        nameEn: '😀'.repeat(161),
      }).success,
    ).toBe(false);
  });

  it.each([-32768, -1, 0, 32767])('accepts floor number %s', (floorNumber) => {
    expect(staffRoomChangeSchema.safeParse({ ...change, floorNumber }).success).toBe(true);
  });

  it.each([-32769, 32768, 0.5, '0', null, NaN, Infinity])(
    'rejects floor number %j',
    (floorNumber) => {
      expect(staffRoomChangeSchema.safeParse({ ...change, floorNumber }).success).toBe(false);
    },
  );

  it.each([
    ['landmarkBn', 'landmarkEn', 500],
    ['directionsBn', 'directionsEn', 2000],
  ] as const)('validates the %s and %s pair', (first, second, limit) => {
    expect(staffRoomChangeSchema.safeParse({ ...change, [first]: 'Text' }).success).toBe(false);

    expect(staffRoomChangeSchema.safeParse({ ...change, [second]: 'Text' }).success).toBe(false);

    for (const field of [first, second]) {
      for (const value of ['', '   ', 'ক'.repeat(limit + 1)]) {
        expect(
          staffRoomChangeSchema.safeParse({
            ...change,
            [first]: 'Text',
            [second]: 'Text',
            [field]: value,
          }).success,
        ).toBe(false);
      }
    }

    const parsed = staffRoomChangeSchema.parse({
      ...change,
      [first]: `  ${'ক'.repeat(limit)}  `,
      [second]: '  Text  ',
    });

    expect(parsed[first]).toBe('ক'.repeat(limit));
    expect(parsed[second]).toBe('Text');
  });

  it.each(['true', 'false', 1, 0, null])('rejects active flag %j', (isActive) => {
    expect(staffRoomChangeSchema.safeParse({ ...change, isActive }).success).toBe(false);
  });

  it.each([-1, 0.5, Number.MAX_SAFE_INTEGER + 1, NaN, Infinity, '0', ''])(
    'rejects revision %j',
    (expectedRevision) => {
      expect(
        staffRoomChangeSchema.safeParse({
          ...change,
          roomId,
          expectedRevision,
        }).success,
      ).toBe(false);
    },
  );

  it('accepts the largest safe expected revision', () => {
    expect(
      staffRoomChangeSchema.safeParse({
        ...change,
        roomId,
        expectedRevision: Number.MAX_SAFE_INTEGER,
      }).success,
    ).toBe(true);
  });

  it('accepts complete map data', () => {
    expect(staffRoomChangeSchema.parse({ ...change, ...map })).toEqual({
      ...change,
      ...map,
    });
  });

  it.each(Object.keys(map))('rejects a map missing %s', (field) => {
    expect(
      staffRoomChangeSchema.safeParse({
        ...change,
        ...map,
        [field]: null,
      }).success,
    ).toBe(false);
  });

  it.each([
    ['mapLatitude', -90],
    ['mapLatitude', 90],
    ['mapLongitude', -180],
    ['mapLongitude', 180],
    ['mapLatitude', 0],
    ['mapLongitude', 0.000001],
  ] as const)('accepts coordinate boundary %s=%s', (field, value) => {
    expect(
      staffRoomChangeSchema.safeParse({
        ...change,
        ...map,
        [field]: value,
      }).success,
    ).toBe(true);
  });

  it.each([
    ['mapLatitude', -91],
    ['mapLatitude', 91],
    ['mapLongitude', -181],
    ['mapLongitude', 181],
    ['mapLatitude', 23.1234567],
    ['mapLongitude', 90.1234567],
    ['mapLatitude', 0.0000001],
    ['mapLatitude', NaN],
    ['mapLongitude', Infinity],
    ['mapLatitude', '23.123456'],
  ] as const)('rejects invalid coordinate %s=%s', (field, value) => {
    expect(
      staffRoomChangeSchema.safeParse({
        ...change,
        ...map,
        [field]: value,
      }).success,
    ).toBe(false);
  });

  it.each(['building', 'entrance'])('accepts map target %s', (mapTargetType) => {
    expect(
      staffRoomChangeSchema.safeParse({
        ...change,
        ...map,
        mapTargetType,
      }).success,
    ).toBe(true);
  });

  it.each(['hospital', 'room', '', 'Building'])('rejects map target %j', (mapTargetType) => {
    expect(
      staffRoomChangeSchema.safeParse({
        ...change,
        ...map,
        mapTargetType,
      }).success,
    ).toBe(false);
  });

  it.each([
    '2026-01-01T00:00:00Z',
    '2026-01-01T06:00:00+06:00',
    '2026-01-01T00:00:00.123456+00:00',
  ])('accepts verification timestamp %s', (mapVerifiedAt) => {
    expect(
      staffRoomChangeSchema.safeParse({
        ...change,
        ...map,
        mapVerifiedAt,
      }).success,
    ).toBe(true);
  });

  it.each([
    '',
    'infinity',
    '-infinity',
    'not-a-date',
    '2026-01-01',
    '2026-01-01T00:00:00',
    '2026-02-30T00:00:00Z',
  ])('rejects verification timestamp %j', (mapVerifiedAt) => {
    expect(
      staffRoomChangeSchema.safeParse({
        ...change,
        ...map,
        mapVerifiedAt,
      }).success,
    ).toBe(false);
  });

  it.each(['actorUserId', 'role', 'revision', 'unexpected'])(
    'rejects unexpected request field %s',
    (field) => {
      expect(staffRoomChangeSchema.safeParse({ ...change, [field]: 'unexpected' }).success).toBe(
        false,
      );
    },
  );

  it.each([null, undefined, [], 'room', 1])('rejects non-object request %j', (input) => {
    expect(staffRoomChangeSchema.safeParse(input).success).toBe(false);
  });
});

describe('saved staff room validation', () => {
  it('accepts the room returned by the save function', () => {
    expect(staffRoomSchema.parse(saved)).toEqual(saved);
  });

  it('preserves inactive status, a department link and revision', () => {
    const input = {
      ...saved,
      department_id: departmentId,
      is_active: false,
      revision: 4,
    };

    expect(staffRoomSchema.parse(input)).toEqual(input);
  });

  it.each(Object.keys(saved))('requires returned field %s', (field) => {
    const input: Record<string, unknown> = { ...saved };
    delete input[field];

    expect(staffRoomSchema.safeParse(input).success).toBe(false);
  });

  it.each(['room_id', 'hospital_id', 'department_id'])('rejects invalid returned %s', (field) => {
    expect(staffRoomSchema.safeParse({ ...saved, [field]: 'bad-id' }).success).toBe(false);
  });

  it.each([null, -1, 0.5, Number.MAX_SAFE_INTEGER + 1, '0', NaN, Infinity])(
    'rejects returned revision %j',
    (revision) => {
      expect(staffRoomSchema.safeParse({ ...saved, revision }).success).toBe(false);
    },
  );

  it('rejects an incomplete returned translation pair', () => {
    expect(staffRoomSchema.safeParse({ ...saved, landmark_bn: 'চিহ্ন' }).success).toBe(false);

    expect(staffRoomSchema.safeParse({ ...saved, directions_en: 'Directions' }).success).toBe(
      false,
    );
  });

  it('accepts a complete returned map', () => {
    const input = {
      ...saved,
      map_latitude: map.mapLatitude,
      map_longitude: map.mapLongitude,
      map_target_type: map.mapTargetType,
      map_verified_at: map.mapVerifiedAt,
    };

    expect(staffRoomSchema.parse(input)).toEqual(input);
  });

  it('rejects an incomplete returned map', () => {
    expect(
      staffRoomSchema.safeParse({
        ...saved,
        map_latitude: 23.123456,
        map_longitude: 90.123456,
        map_target_type: 'building',
      }).success,
    ).toBe(false);
  });

  it('rejects an invalid returned floor and active flag', () => {
    expect(staffRoomSchema.safeParse({ ...saved, floor_number: 0.5 }).success).toBe(false);

    expect(staffRoomSchema.safeParse({ ...saved, is_active: 'true' }).success).toBe(false);
  });

  it('rejects unexpected response fields', () => {
    expect(staffRoomSchema.safeParse({ ...saved, actor_user_id: hospitalId }).success).toBe(false);
  });

  it('rejects an API envelope where a room object is expected', () => {
    expect(staffRoomSchema.safeParse({ data: saved }).success).toBe(false);
  });
});
