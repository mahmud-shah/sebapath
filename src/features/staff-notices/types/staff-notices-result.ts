import type { z } from 'zod';

import type { staffNoticesResponseSchema } from '../utils/staff-notices-response.schema';

export type StaffNoticesResponse = z.infer<typeof staffNoticesResponseSchema>;

export type StaffNoticesResult =
  | Readonly<{
      status: 'resolved';
      data: StaffNoticesResponse;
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
