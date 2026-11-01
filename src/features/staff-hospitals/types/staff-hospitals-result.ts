import type { z } from 'zod';

import type { staffHospitalsResponseSchema } from '../utils/staff-hospitals-response.schema';

export type StaffHospitalsData = z.infer<typeof staffHospitalsResponseSchema>;

export type StaffHospitalsResult =
  | Readonly<{
      status: 'resolved';
      data: StaffHospitalsData;
    }>
  | Readonly<{
      status: 'signed-out' | 'mfa-required' | 'account-unavailable' | 'forbidden' | 'unavailable';
    }>;
