import type { z } from 'zod';

import type { staffDepartmentsResponseSchema } from '../utils/staff-departments-response.schema';

export type StaffDepartmentsResponse = z.infer<typeof staffDepartmentsResponseSchema>;

export type StaffDepartmentsResult =
  | Readonly<{
      status: 'resolved';
      data: StaffDepartmentsResponse;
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
