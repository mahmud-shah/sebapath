import type { z } from 'zod';

import type { superAdminMembershipSchema } from '../utils/super-admin-membership.schema';

export type SuperAdminMembership = z.infer<typeof superAdminMembershipSchema>;

export type SuperAdminMembershipResult =
  | Readonly<{
      status: 'resolved';
      data: SuperAdminMembership;
    }>
  | Readonly<{
      status:
        | 'invalid'
        | 'signed-out'
        | 'mfa-required'
        | 'account-unavailable'
        | 'forbidden'
        | 'unavailable';
    }>;
