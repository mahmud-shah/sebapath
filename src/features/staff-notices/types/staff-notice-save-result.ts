import type { StaffNotice } from './staff-notice';

export type StaffNoticeSaveResult =
  | Readonly<{
      status: 'saved';
      data: StaffNotice;
    }>
  | Readonly<{
      status:
        | 'invalid'
        | 'signed-out'
        | 'mfa-required'
        | 'account-unavailable'
        | 'forbidden'
        | 'conflict'
        | 'hospital-not-found'
        | 'notice-not-found'
        | 'test-not-found'
        | 'room-not-found'
        | 'revision-limit'
        | 'unavailable'
        | 'outcome-unknown';
    }>;
