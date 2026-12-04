import type { StaffSessionFailure } from '../types/staff-invites';

export function mapStaffSessionError(
  error: Readonly<{ code?: string; message: string }>,
): StaffSessionFailure | null {
  if (error.code !== '42501') {
    return null;
  }

  switch (error.message) {
    case 'AUTHENTICATION_REQUIRED':
      return 'signed-out';

    case 'MFA_REQUIRED':
      return 'mfa-required';

    case 'STAFF_ACCOUNT_UNAVAILABLE':
      return 'account-unavailable';

    case 'SUPER_ADMIN_REQUIRED':
      return 'forbidden';

    default:
      return null;
  }
}
