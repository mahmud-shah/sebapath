import type { z } from 'zod';

import type { hospitalAdminMembershipSchema } from '../utils/hospital-admin-membership.schema';

export type HospitalAdminMembership = z.infer<typeof hospitalAdminMembershipSchema>;

export type HospitalAdminMembershipResult =
  | Readonly<{
      status: 'resolved';
      data: HospitalAdminMembership;
    }>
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
