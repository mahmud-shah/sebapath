import type { z } from 'zod';

import type {
  savedTestPreparationsSchema,
  staffTestPreparationsChangeSchema,
  staffTestPreparationSchema,
  staffTestPreparationsResponseSchema,
} from '../utils/staff-test-preparations.schema';

export type StaffTestPreparation = z.infer<typeof staffTestPreparationSchema>;

export type StaffTestPreparations = z.infer<typeof staffTestPreparationsResponseSchema>;

export type SavedTestPreparations = z.infer<typeof savedTestPreparationsSchema>;

export type StaffTestPreparationsChange = z.infer<typeof staffTestPreparationsChangeSchema>;

export type StaffTestPreparationsResult =
  | Readonly<{
      status: 'resolved';
      data: StaffTestPreparations;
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

export type StaffTestPreparationsSaveResult =
  | Readonly<{
      status: 'saved';
      data: SavedTestPreparations;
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
        | 'unavailable'
        | 'outcome-unknown';
    }>;
