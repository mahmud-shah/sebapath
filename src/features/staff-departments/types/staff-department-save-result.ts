import type { StaffDepartment } from './staff-department';

export type StaffDepartmentSaveResult =
  | Readonly<{
      status: 'saved';
      data: StaffDepartment;
    }>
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
        | 'department-not-found'
        | 'revision-limit'
        | 'unavailable'
        | 'outcome-unknown';
    }>;
