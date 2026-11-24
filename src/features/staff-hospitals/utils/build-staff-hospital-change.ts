import {
  parseCoordinate,
  toAsciiDigits,
} from '@/features/staff-rooms/utils/build-staff-room-change';

import type { StaffHospitalChange, StaffHospitalRecord } from '../types/staff-hospital-record';

export type StaffHospitalFormValues = Readonly<{
  slug: string;
  nameBn: string;
  nameEn: string;
  helpline: string;
  helplineConfirmed: boolean;
  mapLatitude: string;
  mapLongitude: string;
  mapTargetType: '' | 'hospital' | 'entrance';
  mapConfirmed: boolean;
  isDemo: boolean;
  isActive: boolean;
}>;

export function getStaffHospitalFormValues(
  hospital: StaffHospitalRecord | null,
): StaffHospitalFormValues {
  return {
    slug: hospital?.slug ?? '',
    nameBn: hospital?.name_bn ?? '',
    nameEn: hospital?.name_en ?? '',
    helpline: hospital?.helpline ?? '',
    helplineConfirmed: false,
    mapLatitude:
      hospital === null || hospital.map_latitude === null ? '' : String(hospital.map_latitude),
    mapLongitude:
      hospital === null || hospital.map_longitude === null ? '' : String(hospital.map_longitude),
    mapTargetType: hospital?.map_target_type ?? '',
    mapConfirmed: false,
    isDemo: hospital?.is_demo ?? true,
    isActive: hospital?.is_active ?? false,
  };
}

export function buildStaffHospitalChange(
  hospital: StaffHospitalRecord | null,
  values: StaffHospitalFormValues,
  now: () => string = () => new Date().toISOString(),
) {
  const helpline = toAsciiDigits(values.helpline).trim();
  const mapLatitude = parseCoordinate(values.mapLatitude);
  const mapLongitude = parseCoordinate(values.mapLongitude);
  const mapTargetType = values.mapTargetType === '' ? null : values.mapTargetType;
  const mapEmpty = mapLatitude === null && mapLongitude === null && mapTargetType === null;

  const mapUnchanged =
    hospital !== null &&
    hospital.map_verified_at !== null &&
    mapLatitude === hospital.map_latitude &&
    mapLongitude === hospital.map_longitude &&
    mapTargetType === hospital.map_target_type;

  const mapVerifiedAt = mapEmpty
    ? null
    : values.mapConfirmed
      ? now()
      : mapUnchanged
        ? hospital.map_verified_at
        : null;

  return {
    hospitalId: hospital?.hospital_id ?? null,
    slug: values.slug,
    nameBn: values.nameBn,
    nameEn: values.nameEn,
    helpline: helpline === '' ? null : helpline,
    helplineVerified: helpline !== '' && values.helplineConfirmed,
    mapLatitude,
    mapLongitude,
    mapTargetType,
    mapVerifiedAt,
    isDemo: values.isDemo,
    isActive: values.isActive,
    expectedRevision: hospital?.revision ?? null,
  };
}

export function helplineNeedsConfirmation(
  hospital: StaffHospitalRecord | null,
  change: StaffHospitalChange,
): boolean {
  return (
    change.helpline !== null && !change.helplineVerified && change.helpline !== hospital?.helpline
  );
}
