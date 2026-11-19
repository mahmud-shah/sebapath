import type { z } from 'zod';

import type {
  savedTestAliasesSchema,
  staffTestAliasesChangeSchema,
  staffTestAliasesResponseSchema,
  staffTestAliasSchema,
} from '../utils/staff-test-aliases.schema';

export type StaffTestAlias = z.infer<typeof staffTestAliasSchema>;

export type StaffTestAliases = z.infer<typeof staffTestAliasesResponseSchema>;

export type SavedTestAliases = z.infer<typeof savedTestAliasesSchema>;

export type StaffTestAliasesChange = z.infer<typeof staffTestAliasesChangeSchema>;

export type StaffTestAliasesResult =
  | Readonly<{
      status: 'resolved';
      data: StaffTestAliases;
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

export type StaffTestAliasesSaveResult =
  | Readonly<{
      status: 'saved';
      data: SavedTestAliases;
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
