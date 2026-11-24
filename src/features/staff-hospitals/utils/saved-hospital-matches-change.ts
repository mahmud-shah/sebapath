import { timestampsMatch } from '@/features/staff-notices/utils/notice-time';

import type { StaffHospitalChange, StaffHospitalRecord } from '../types/staff-hospital-record';

export function savedHospitalMatchesChange(
  hospital: StaffHospitalRecord,
  change: StaffHospitalChange,
): boolean {
  const previousRevision = change.expectedRevision;
  const validRevision =
    previousRevision === null
      ? hospital.revision === 0
      : hospital.revision === previousRevision ||
        (previousRevision < Number.MAX_SAFE_INTEGER && hospital.revision === previousRevision + 1);

  return (
    (change.hospitalId === null || hospital.hospital_id === change.hospitalId) &&
    hospital.slug === change.slug &&
    hospital.name_bn === change.nameBn &&
    hospital.name_en === change.nameEn &&
    hospital.helpline === change.helpline &&
    (!change.helplineVerified || hospital.helpline_verified_at !== null) &&
    hospital.map_latitude === change.mapLatitude &&
    hospital.map_longitude === change.mapLongitude &&
    hospital.map_target_type === change.mapTargetType &&
    timestampsMatch(change.mapVerifiedAt, hospital.map_verified_at) &&
    hospital.is_demo === change.isDemo &&
    hospital.is_active === change.isActive &&
    validRevision
  );
}
