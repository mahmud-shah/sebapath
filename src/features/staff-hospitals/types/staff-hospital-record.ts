import type { z } from 'zod';

import type {
  staffHospitalChangeSchema,
  staffHospitalRecordResponseSchema,
  staffHospitalRecordSchema,
} from '../utils/staff-hospital-record.schema';

export type StaffHospitalRecord = z.infer<typeof staffHospitalRecordSchema>;
export type StaffHospitalRecordData = z.infer<typeof staffHospitalRecordResponseSchema>;
export type StaffHospitalChange = z.infer<typeof staffHospitalChangeSchema>;

export type StaffHospitalRecordResult =
  | Readonly<{ status: 'resolved'; data: StaffHospitalRecordData }>
  | Readonly<{
      status:
        | 'invalid'
        | 'signed-out'
        | 'mfa-required'
        | 'account-unavailable'
        | 'forbidden'
        | 'hospital-not-found'
        | 'unavailable';
    }>;

export type StaffHospitalSaveResult =
  | Readonly<{ status: 'saved'; data: StaffHospitalRecord }>
  | Readonly<{
      status:
        | 'invalid'
        | 'signed-out'
        | 'mfa-required'
        | 'account-unavailable'
        | 'forbidden'
        | 'conflict'
        | 'slug-conflict'
        | 'hospital-not-found'
        | 'revision-limit'
        | 'unavailable'
        | 'outcome-unknown';
    }>;
