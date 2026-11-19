import type { z } from 'zod';

import type { staffChecklistItemsResponseSchema } from '../utils/staff-checklist-items-response.schema';

export type StaffChecklistItemsResponse = z.infer<typeof staffChecklistItemsResponseSchema>;

export type StaffChecklistItemsResult =
  | Readonly<{
      status: 'resolved';
      data: StaffChecklistItemsResponse;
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
