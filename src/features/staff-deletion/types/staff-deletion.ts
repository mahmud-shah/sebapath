import type { z } from 'zod';

import type { staffApiConfig } from '@/shared/config/staff-api';

import type { staffDeletionTargetSchema } from '../utils/staff-deletion.schema';

export type StaffDeletionKind = keyof typeof staffApiConfig.deletionPaths;

export type StaffDeletionTarget = z.infer<typeof staffDeletionTargetSchema>;

export type StaffDeletionUsageKey =
  | 'departments'
  | 'rooms'
  | 'tests'
  | 'checklistItems'
  | 'notices'
  | 'brokerReports'
  | 'admins'
  | 'invites';

export type StaffDeletionUsage = Readonly<Partial<Record<StaffDeletionUsageKey, number>>>;

export type StaffDeletionOutcome =
  Readonly<{ status: 'deleted' }> | Readonly<{ status: 'in-use'; usage: StaffDeletionUsage }>;

export type StaffDeletionResult =
  | StaffDeletionOutcome
  | Readonly<{
      status:
        | 'invalid'
        | 'signed-out'
        | 'mfa-required'
        | 'account-unavailable'
        | 'forbidden'
        | 'not-found'
        | 'conflict'
        | 'unavailable'
        | 'outcome-unknown';
    }>;
