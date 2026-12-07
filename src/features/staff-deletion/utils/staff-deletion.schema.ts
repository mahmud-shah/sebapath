import { z } from 'zod';

import type { StaffDeletionUsage, StaffDeletionUsageKey } from '../types/staff-deletion';

const uuidSchema = z.uuid().transform((value) => value.toLowerCase());

const countSchema = z.int().min(0).max(Number.MAX_SAFE_INTEGER);

export const staffDeletionTargetSchema = z.strictObject({
  hospitalId: uuidSchema,
  recordId: uuidSchema,
  expectedRevision: z.int().min(0).max(Number.MAX_SAFE_INTEGER),
});

const databaseUsageKeys = {
  departments: 'departments',
  rooms: 'rooms',
  tests: 'tests',
  checklist_items: 'checklistItems',
  notices: 'notices',
  broker_reports: 'brokerReports',
  admins: 'admins',
  invites: 'invites',
} as const satisfies Record<string, StaffDeletionUsageKey>;

type DatabaseUsageKey = keyof typeof databaseUsageKeys;

const databaseUsageKeySchema = z.enum(
  Object.keys(databaseUsageKeys) as [DatabaseUsageKey, ...DatabaseUsageKey[]],
);

export const staffDeletionDatabaseOutcomeSchema = z.discriminatedUnion('status', [
  z.strictObject({ status: z.literal('deleted') }),
  z.strictObject({
    status: z.literal('in-use'),
    usage: z
      .partialRecord(databaseUsageKeySchema, countSchema)
      .refine((usage) => Object.values(usage).some((count) => count > 0))
      .transform((usage): StaffDeletionUsage => {
        const converted: Partial<Record<StaffDeletionUsageKey, number>> = {};

        for (const [key, count] of Object.entries(usage) as [DatabaseUsageKey, number][]) {
          converted[databaseUsageKeys[key]] = count;
        }

        return converted;
      }),
  }),
]);

const usageKeySchema = z.enum([
  'departments',
  'rooms',
  'tests',
  'checklistItems',
  'notices',
  'brokerReports',
  'admins',
  'invites',
]);

export const staffDeletionResponseSchema = z.strictObject({
  data: z.discriminatedUnion('status', [
    z.strictObject({ status: z.literal('deleted') }),
    z.strictObject({
      status: z.literal('in-use'),
      usage: z
        .partialRecord(usageKeySchema, countSchema)
        .refine((usage) => Object.values(usage).some((count) => count > 0)),
    }),
  ]),
});
