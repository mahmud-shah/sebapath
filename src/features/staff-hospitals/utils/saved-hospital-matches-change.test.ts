import { describe, expect, it } from 'vitest';

import type { StaffHospitalChange, StaffHospitalRecord } from '../types/staff-hospital-record';
import { savedHospitalMatchesChange } from './saved-hospital-matches-change';

const hospitalId = '10000000-0000-4000-8000-000000000001';

const change: StaffHospitalChange = {
  hospitalId,
  slug: 'sylhet-osmani',
  nameBn: 'সিলেট ওসমানী',
  nameEn: 'Sylhet Osmani',
  helpline: '16263',
  helplineVerified: true,
  mapLatitude: 24.9,
  mapLongitude: 91.8,
  mapTargetType: 'hospital',
  mapVerifiedAt: '2026-01-01T06:00:00.123456+06:00',
  isDemo: false,
  isActive: true,
  expectedRevision: 3,
};

const saved: StaffHospitalRecord = {
  hospital_id: hospitalId,
  slug: 'sylhet-osmani',
  name_bn: 'সিলেট ওসমানী',
  name_en: 'Sylhet Osmani',
  helpline: '16263',
  helpline_verified_at: '2026-02-01T00:00:00+00:00',
  map_latitude: 24.9,
  map_longitude: 91.8,
  map_target_type: 'hospital',
  map_verified_at: '2026-01-01T00:00:00.123456+00:00',
  is_demo: false,
  is_active: true,
  revision: 4,
};

describe('savedHospitalMatchesChange', () => {
  it('accepts the saved values, including a map date in another offset', () => {
    expect(savedHospitalMatchesChange(saved, change)).toBe(true);
  });

  it('accepts an unchanged save that kept the revision', () => {
    expect(savedHospitalMatchesChange({ ...saved, revision: 3 }, change)).toBe(true);
  });

  it('accepts any ID for a new hospital at revision zero', () => {
    expect(
      savedHospitalMatchesChange(
        { ...saved, hospital_id: '10000000-0000-4000-8000-000000000009', revision: 0 },
        { ...change, hospitalId: null, expectedRevision: null },
      ),
    ).toBe(true);
  });

  it.each([
    { hospital_id: '10000000-0000-4000-8000-000000000002' },
    { slug: 'other' },
    { name_bn: 'অন্য' },
    { name_en: 'Other' },
    { helpline: '09610' },
    { helpline: null, helpline_verified_at: null },
    { map_latitude: 24.91 },
    { map_longitude: 91.81 },
    { map_target_type: 'entrance' as const },
    { map_verified_at: '2026-01-01T00:00:00.123457+00:00' },
    { is_demo: true },
    { is_active: false },
    { revision: 2 },
    { revision: 5 },
  ])('rejects a saved record with %j', (override) => {
    expect(savedHospitalMatchesChange({ ...saved, ...override }, change)).toBe(false);
  });

  it('rejects a confirmed helpline saved without a verification date', () => {
    expect(savedHospitalMatchesChange({ ...saved, helpline_verified_at: null }, change)).toBe(
      false,
    );
  });

  it('accepts an unconfirmed, unchanged helpline whatever its stored date', () => {
    expect(
      savedHospitalMatchesChange(
        { ...saved, helpline_verified_at: '2025-01-01T00:00:00Z' },
        { ...change, helplineVerified: false },
      ),
    ).toBe(true);
  });

  it('rejects a new hospital saved above revision zero', () => {
    expect(
      savedHospitalMatchesChange(saved, { ...change, hospitalId: null, expectedRevision: null }),
    ).toBe(false);
  });

  it('does not accept a revision past the safe limit', () => {
    expect(
      savedHospitalMatchesChange(
        { ...saved, revision: Number.MAX_SAFE_INTEGER + 1 },
        { ...change, expectedRevision: Number.MAX_SAFE_INTEGER },
      ),
    ).toBe(false);
  });
});
