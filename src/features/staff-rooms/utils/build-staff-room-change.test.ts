import { describe, expect, it } from 'vitest';

import type { StaffRoom } from '../types/staff-room';
import {
  buildStaffRoomChange,
  getStaffRoomFormValues,
  type StaffRoomFormValues,
} from './build-staff-room-change';
import { staffRoomChangeSchema } from './staff-room.schema';

const hospitalId = '10000000-0000-4000-8000-000000000001';
const now = () => '2026-11-18T03:00:00.000Z';

const room: StaffRoom = {
  room_id: '30000000-0000-4000-8000-000000000001',
  hospital_id: hospitalId,
  department_id: '20000000-0000-4000-8000-000000000001',
  slug: 'sample-room',
  name_bn: 'নমুনা সংগ্রহ কক্ষ',
  name_en: 'Sample Collection Room',
  building_name_bn: 'প্রধান ভবন',
  building_name_en: 'Main Building',
  floor_number: -1,
  floor_label_bn: 'বেজমেন্ট',
  floor_label_en: 'Basement',
  room_number: 'B-12',
  landmark_bn: 'লিফটের পাশে',
  landmark_en: 'Next to the lift',
  directions_bn: null,
  directions_en: null,
  is_active: true,
  map_latitude: 23.725123,
  map_longitude: 90.398456,
  map_target_type: 'entrance',
  map_verified_at: '2026-01-01T00:00:00.123456+00:00',
  revision: 4,
};

function newRoomValues(overrides: Partial<StaffRoomFormValues> = {}): StaffRoomFormValues {
  return {
    ...getStaffRoomFormValues(null),
    slug: 'x-ray',
    nameBn: 'এক্স-রে কক্ষ',
    nameEn: 'X-ray Room',
    buildingNameBn: 'নতুন ভবন',
    buildingNameEn: 'New Building',
    floorNumber: '2',
    floorLabelBn: 'দোতলা',
    floorLabelEn: 'Second Floor',
    roomNumber: '205',
    ...overrides,
  };
}

describe('getStaffRoomFormValues', () => {
  it('starts a new room empty, active and without a department', () => {
    expect(getStaffRoomFormValues(null)).toEqual({
      slug: '',
      nameBn: '',
      nameEn: '',
      departmentId: '',
      buildingNameBn: '',
      buildingNameEn: '',
      floorNumber: '',
      floorLabelBn: '',
      floorLabelEn: '',
      roomNumber: '',
      landmarkBn: '',
      landmarkEn: '',
      directionsBn: '',
      directionsEn: '',
      isActive: true,
      mapLatitude: '',
      mapLongitude: '',
      mapTargetType: '',
      mapConfirmed: false,
    });
  });

  it('fills the form from an existing room', () => {
    expect(getStaffRoomFormValues(room)).toMatchObject({
      departmentId: room.department_id,
      floorNumber: '-1',
      landmarkBn: 'লিফটের পাশে',
      directionsBn: '',
      mapLatitude: '23.725123',
      mapLongitude: '90.398456',
      mapTargetType: 'entrance',
      mapConfirmed: false,
    });
  });
});

describe('buildStaffRoomChange', () => {
  it('keeps an unchanged existing room identical, including its map verification time', () => {
    const change = buildStaffRoomChange(hospitalId, room, getStaffRoomFormValues(room), now);

    expect(change).toEqual({
      hospitalId,
      roomId: room.room_id,
      departmentId: room.department_id,
      slug: room.slug,
      nameBn: room.name_bn,
      nameEn: room.name_en,
      buildingNameBn: room.building_name_bn,
      buildingNameEn: room.building_name_en,
      floorNumber: -1,
      floorLabelBn: room.floor_label_bn,
      floorLabelEn: room.floor_label_en,
      roomNumber: room.room_number,
      landmarkBn: room.landmark_bn,
      landmarkEn: room.landmark_en,
      directionsBn: null,
      directionsEn: null,
      isActive: true,
      mapLatitude: room.map_latitude,
      mapLongitude: room.map_longitude,
      mapTargetType: room.map_target_type,
      mapVerifiedAt: room.map_verified_at,
      expectedRevision: 4,
    });
    expect(staffRoomChangeSchema.safeParse(change).success).toBe(true);
  });

  it('creates a valid new room without optional details', () => {
    const change = buildStaffRoomChange(hospitalId, null, newRoomValues(), now);

    expect(change).toMatchObject({
      roomId: null,
      departmentId: null,
      floorNumber: 2,
      landmarkBn: null,
      directionsEn: null,
      mapLatitude: null,
      mapLongitude: null,
      mapTargetType: null,
      mapVerifiedAt: null,
      expectedRevision: null,
    });
    expect(staffRoomChangeSchema.safeParse(change).success).toBe(true);
  });

  it('accepts Bangla digits in the floor number and coordinates', () => {
    const change = buildStaffRoomChange(
      hospitalId,
      null,
      newRoomValues({
        floorNumber: '-১',
        mapLatitude: '২৩.৭২৫১২৩',
        mapLongitude: '৯০.৩৯৮৪৫৬',
        mapTargetType: 'building',
        mapConfirmed: true,
      }),
      now,
    );

    expect(change).toMatchObject({
      floorNumber: -1,
      mapLatitude: 23.725123,
      mapLongitude: 90.398456,
      mapTargetType: 'building',
      mapVerifiedAt: '2026-11-18T03:00:00.000Z',
    });
    expect(staffRoomChangeSchema.safeParse(change).success).toBe(true);
  });

  it('treats whitespace-only optional text as not provided', () => {
    const change = buildStaffRoomChange(
      hospitalId,
      null,
      newRoomValues({ landmarkBn: '   ', landmarkEn: '\t' }),
      now,
    );

    expect(change.landmarkBn).toBeNull();
    expect(change.landmarkEn).toBeNull();
  });

  it.each(['', '1.5', 'two', '1e2', '- 1'])('rejects the floor number %j', (floorNumber) => {
    const change = buildStaffRoomChange(hospitalId, null, newRoomValues({ floorNumber }), now);

    expect(Number.isNaN(change.floorNumber)).toBe(true);
    expect(staffRoomChangeSchema.safeParse(change).success).toBe(false);
  });

  it.each(['23.1234567', '1e2', 'north', '23,7'])('rejects the coordinate %j', (mapLatitude) => {
    const change = buildStaffRoomChange(
      hospitalId,
      null,
      newRoomValues({
        mapLatitude,
        mapLongitude: '90.1',
        mapTargetType: 'building',
        mapConfirmed: true,
      }),
      now,
    );

    expect(staffRoomChangeSchema.safeParse(change).success).toBe(false);
  });

  it('requires on-site confirmation for a new map location', () => {
    const change = buildStaffRoomChange(
      hospitalId,
      null,
      newRoomValues({
        mapLatitude: '23.7',
        mapLongitude: '90.4',
        mapTargetType: 'entrance',
      }),
      now,
    );

    expect(change.mapVerifiedAt).toBeNull();
    expect(staffRoomChangeSchema.safeParse(change).success).toBe(false);
  });

  it.each([
    ['latitude', { mapLatitude: '23.725124' }],
    ['longitude', { mapLongitude: '90.398457' }],
    ['destination type', { mapTargetType: 'building' as const }],
  ])('requires new confirmation after changing the map %s', (_field, overrides) => {
    const values = { ...getStaffRoomFormValues(room), ...overrides };

    const unconfirmed = buildStaffRoomChange(hospitalId, room, values, now);
    const confirmed = buildStaffRoomChange(
      hospitalId,
      room,
      { ...values, mapConfirmed: true },
      now,
    );

    expect(unconfirmed.mapVerifiedAt).toBeNull();
    expect(staffRoomChangeSchema.safeParse(unconfirmed).success).toBe(false);
    expect(confirmed.mapVerifiedAt).toBe('2026-11-18T03:00:00.000Z');
    expect(staffRoomChangeSchema.safeParse(confirmed).success).toBe(true);
  });

  it('keeps the original verification time when confirmation is ticked without a map change', () => {
    const change = buildStaffRoomChange(
      hospitalId,
      room,
      { ...getStaffRoomFormValues(room), mapConfirmed: true },
      now,
    );

    expect(change.mapVerifiedAt).toBe(room.map_verified_at);
  });

  it('removes the whole map location when all map fields are cleared', () => {
    const change = buildStaffRoomChange(
      hospitalId,
      room,
      {
        ...getStaffRoomFormValues(room),
        mapLatitude: '',
        mapLongitude: ' ',
        mapTargetType: '',
      },
      now,
    );

    expect(change).toMatchObject({
      mapLatitude: null,
      mapLongitude: null,
      mapTargetType: null,
      mapVerifiedAt: null,
    });
    expect(staffRoomChangeSchema.safeParse(change).success).toBe(true);
  });

  it('rejects a partly entered map location', () => {
    const change = buildStaffRoomChange(
      hospitalId,
      null,
      newRoomValues({ mapLatitude: '23.7', mapConfirmed: true }),
      now,
    );

    expect(staffRoomChangeSchema.safeParse(change).success).toBe(false);
  });

  it('rejects a landmark given in only one language', () => {
    const change = buildStaffRoomChange(
      hospitalId,
      null,
      newRoomValues({ landmarkBn: 'লিফটের পাশে' }),
      now,
    );

    expect(staffRoomChangeSchema.safeParse(change).success).toBe(false);
  });
});
