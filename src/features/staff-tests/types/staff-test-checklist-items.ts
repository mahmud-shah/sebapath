import type { z } from 'zod';

import type {
  savedTestChecklistItemsSchema,
  staffTestChecklistItemSchema,
  staffTestChecklistItemsChangeSchema,
  staffTestChecklistItemsResponseSchema,
} from '../utils/staff-test-checklist-items.schema';

export type StaffTestChecklistItem = z.infer<typeof staffTestChecklistItemSchema>;

export type StaffTestChecklistItems = z.infer<typeof staffTestChecklistItemsResponseSchema>;

export type SavedTestChecklistItems = z.infer<typeof savedTestChecklistItemsSchema>;

export type StaffTestChecklistItemsChange = z.infer<typeof staffTestChecklistItemsChangeSchema>;

export type StaffTestChecklistItemsResult =
  | Readonly<{
      status: 'resolved';
      data: StaffTestChecklistItems;
    }>
  | Readonly<{
      status:
        | 'invalid'
        | 'signed-out'
        | 'mfa-required'
        | 'account-unavailable'
        | 'forbidden'
        | 'hospital-not-found'
        | 'test-not-found'
        | 'unavailable';
    }>;

export type StaffTestChecklistItemsSaveResult =
  | Readonly<{
      status: 'saved';
      data: SavedTestChecklistItems;
    }>
  | Readonly<{
      status:
        | 'invalid'
        | 'signed-out'
        | 'mfa-required'
        | 'account-unavailable'
        | 'forbidden'
        | 'conflict'
        | 'hospital-not-found'
        | 'test-not-found'
        | 'checklist-item-not-found'
        | 'unavailable'
        | 'outcome-unknown';
    }>;
