import type { StaffAccess } from './staff-access';

export type StaffAccessResult =
  | Readonly<{
      status: 'resolved';
      access: StaffAccess;
    }>
  | Readonly<{
      status: 'signed-out' | 'mfa-required' | 'account-unavailable' | 'unavailable';
    }>;
