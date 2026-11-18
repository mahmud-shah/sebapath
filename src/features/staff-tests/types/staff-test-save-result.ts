import type { StaffTest } from './staff-test';

export type StaffTestSaveResult =
  | Readonly<{
      status: 'saved';
      data: StaffTest;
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
        | 'room-not-found'
        | 'test-not-found'
        | 'revision-limit'
        | 'unavailable'
        | 'outcome-unknown';
    }>;
