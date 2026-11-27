import type { z } from 'zod';

import type {
  hospitalAdminSchema,
  hospitalAdminsResponseSchema,
  staffUserLookupResponseSchema,
} from '../utils/hospital-admin-directory.schema';

export type HospitalAdmin = z.infer<typeof hospitalAdminSchema>;
export type HospitalAdminsData = z.infer<typeof hospitalAdminsResponseSchema>;
export type StaffUserLookup = z.infer<typeof staffUserLookupResponseSchema>;

export type HospitalAdminsResult =
  | Readonly<{ status: 'resolved'; data: HospitalAdminsData }>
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

export type StaffUserLookupResult =
  | Readonly<{ status: 'resolved'; data: StaffUserLookup }>
  | Readonly<{
      status:
        | 'invalid'
        | 'signed-out'
        | 'mfa-required'
        | 'account-unavailable'
        | 'forbidden'
        | 'ambiguous'
        | 'unavailable';
    }>;
