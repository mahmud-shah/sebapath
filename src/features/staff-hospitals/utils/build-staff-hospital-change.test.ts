import { describe, expect, it } from 'vitest';

import type { StaffHospitalRecord } from '../types/staff-hospital-record';
import {
  buildStaffHospitalChange,
  getStaffHospitalFormValues,
  helplineNeedsConfirmation,
} from './build-staff-hospital-change';
import { staffHospitalChangeSchema } from './staff-hospital-record.schema';

const hospitalId = '10000000-0000-4000-8000-000000000001';
const now = () => '2026-02-01T00:00:00.000Z';

const hospital: StaffHospitalRecord = {
  hospital_id: hospitalId,
  slug: 'sylhet-osmani',
  name_bn: 'সিলেট ওসমানী',
  name_en: 'Sylhet Osmani',
  helpline: '16263',
  helpline_verified_at: '2026-01-01T00:00:00+00:00',
  map_latitude: 24.9,
  map_longitude: 91.8,
  map_target_type: 'hospital',
  map_verified_at: '2026-01-01T00:00:00+00:00',
  is_demo: false,
  is_active: true,
  revision: 3,
};

describe('getStaffHospitalFormValues', () => {
  it('starts a new hospital as hidden demonstration data', () => {
    expect(getStaffHospitalFormValues(null)).toEqual({
      slug: '',
      nameBn: '',
      nameEn: '',
      helpline: '',
      helplineConfirmed: false,
      mapLatitude: '',
      mapLongitude: '',
      mapTargetType: '',
      mapConfirmed: false,
      isDemo: true,
      isActive: false,
    });
  });

  it('copies a stored hospital without pre-confirming anything', () => {
    expect(getStaffHospitalFormValues(hospital)).toEqual({
      slug: 'sylhet-osmani',
      nameBn: 'সিলেট ওসমানী',
      nameEn: 'Sylhet Osmani',
      helpline: '16263',
      helplineConfirmed: false,
      mapLatitude: '24.9',
      mapLongitude: '91.8',
      mapTargetType: 'hospital',
      mapConfirmed: false,
      isDemo: false,
      isActive: true,
    });
  });

  it('leaves empty fields blank for a hospital without helpline or map', () => {
    const values = getStaffHospitalFormValues({
      ...hospital,
      helpline: null,
      helpline_verified_at: null,
      map_latitude: null,
      map_longitude: null,
      map_target_type: null,
      map_verified_at: null,
    });

    expect([
      values.helpline,
      values.mapLatitude,
      values.mapLongitude,
      values.mapTargetType,
    ]).toEqual(['', '', '', '']);
  });
});

describe('buildStaffHospitalChange', () => {
  it('builds an unchanged edit that keeps both verification dates', () => {
    expect(buildStaffHospitalChange(hospital, getStaffHospitalFormValues(hospital), now)).toEqual({
      hospitalId,
      slug: 'sylhet-osmani',
      nameBn: 'সিলেট ওসমানী',
      nameEn: 'Sylhet Osmani',
      helpline: '16263',
      helplineVerified: false,
      mapLatitude: 24.9,
      mapLongitude: 91.8,
      mapTargetType: 'hospital',
      mapVerifiedAt: '2026-01-01T00:00:00+00:00',
      isDemo: false,
      isActive: true,
      expectedRevision: 3,
    });
  });

  it('builds a new hospital with no ID or revision', () => {
    const change = buildStaffHospitalChange(null, {
      ...getStaffHospitalFormValues(null),
      slug: 'new-hospital',
      nameBn: 'নতুন',
      nameEn: 'New',
    });

    expect(change.hospitalId).toBeNull();
    expect(change.expectedRevision).toBeNull();
    expect(change.helpline).toBeNull();
    expect(change.helplineVerified).toBe(false);
    expect(staffHospitalChangeSchema.safeParse(change).success).toBe(true);
  });

  it('converts Bangla digits and trims the helpline', () => {
    const change = buildStaffHospitalChange(hospital, {
      ...getStaffHospitalFormValues(hospital),
      helpline: ' ০৯৬১০ ',
      helplineConfirmed: true,
    });

    expect(change.helpline).toBe('09610');
    expect(change.helplineVerified).toBe(true);
  });

  it('never verifies an empty helpline', () => {
    const change = buildStaffHospitalChange(hospital, {
      ...getStaffHospitalFormValues(hospital),
      helpline: '  ',
      helplineConfirmed: true,
    });

    expect(change.helpline).toBeNull();
    expect(change.helplineVerified).toBe(false);
  });

  it('stamps a changed map only when it was confirmed', () => {
    const moved = { ...getStaffHospitalFormValues(hospital), mapLatitude: '24.91' };

    expect(buildStaffHospitalChange(hospital, moved, now).mapVerifiedAt).toBeNull();
    expect(
      buildStaffHospitalChange(hospital, { ...moved, mapConfirmed: true }, now).mapVerifiedAt,
    ).toBe('2026-02-01T00:00:00.000Z');
  });

  it('stamps an unchanged map again when it was confirmed again', () => {
    expect(
      buildStaffHospitalChange(
        hospital,
        { ...getStaffHospitalFormValues(hospital), mapConfirmed: true },
        now,
      ).mapVerifiedAt,
    ).toBe('2026-02-01T00:00:00.000Z');
  });

  it.each([{ mapLongitude: '91.81' }, { mapTargetType: 'entrance' as const }])(
    'treats %j as a changed map',
    (override) => {
      expect(
        buildStaffHospitalChange(
          hospital,
          { ...getStaffHospitalFormValues(hospital), ...override },
          now,
        ).mapVerifiedAt,
      ).toBeNull();
    },
  );

  it('clears the map verification when the map is cleared', () => {
    const change = buildStaffHospitalChange(
      hospital,
      {
        ...getStaffHospitalFormValues(hospital),
        mapLatitude: '',
        mapLongitude: '',
        mapTargetType: '',
        mapConfirmed: true,
      },
      now,
    );

    expect(change).toMatchObject({
      mapLatitude: null,
      mapLongitude: null,
      mapTargetType: null,
      mapVerifiedAt: null,
    });
  });

  it('accepts Bangla digits in coordinates and rejects malformed ones', () => {
    const values = getStaffHospitalFormValues(hospital);

    expect(
      buildStaffHospitalChange(hospital, { ...values, mapLatitude: '২৪.৯১' }).mapLatitude,
    ).toBe(24.91);
    expect(
      buildStaffHospitalChange(hospital, { ...values, mapLatitude: '24.9.1' }).mapLatitude,
    ).toBeNaN();
  });
});

describe('helplineNeedsConfirmation', () => {
  const edit = buildStaffHospitalChange(hospital, getStaffHospitalFormValues(hospital), now);

  it.each([
    ['an unchanged helpline', hospital, edit, false],
    ['a removed helpline', hospital, { ...edit, helpline: null }, false],
    [
      'a confirmed new number',
      hospital,
      { ...edit, helpline: '09610', helplineVerified: true },
      false,
    ],
    ['an unconfirmed new number', hospital, { ...edit, helpline: '09610' }, true],
    ['an unconfirmed helpline on a new hospital', null, { ...edit, helpline: '16263' }, true],
  ] as const)('reports %s', (_label, stored, change, expected) => {
    expect(helplineNeedsConfirmation(stored, staffHospitalChangeSchema.parse(change))).toBe(
      expected,
    );
  });
});
