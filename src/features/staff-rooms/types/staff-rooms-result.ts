import type { z } from 'zod';

import type { staffRoomsResponseSchema } from '../utils/staff-rooms-response.schema';

export type StaffRoomsResponse = z.infer<typeof staffRoomsResponseSchema>;

export type StaffRoomsResult =
  | Readonly<{
      status: 'resolved';
      data: StaffRoomsResponse;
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
