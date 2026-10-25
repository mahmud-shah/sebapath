import type { StaffMfaState } from './staff-mfa-state';

export type StaffAuthState =
  | Readonly<{
      status: 'loading';
    }>
  | StaffMfaState;
