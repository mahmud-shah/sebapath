import type { z } from 'zod';

import type { staffTestsResponseSchema } from '../utils/staff-tests-response.schema';

export type StaffTestsResponse = z.infer<typeof staffTestsResponseSchema>;

export type StaffTestsResult =
  | Readonly<{
      status: 'resolved';
      data: StaffTestsResponse;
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
