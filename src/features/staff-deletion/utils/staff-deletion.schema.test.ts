import { describe, expect, it } from 'vitest';

import {
  staffDeletionDatabaseOutcomeSchema,
  staffDeletionResponseSchema,
  staffDeletionTargetSchema,
} from './staff-deletion.schema';

const hospitalId = '10000000-0000-4000-8000-00000000000a';
const recordId = '20000000-0000-4000-8000-00000000000b';

describe('staffDeletionTargetSchema', () => {
  it('lowercases IDs', () => {
    expect(
      staffDeletionTargetSchema.parse({
        hospitalId: hospitalId.toUpperCase(),
        recordId: recordId.toUpperCase(),
        expectedRevision: 4,
      }),
    ).toEqual({ hospitalId, recordId, expectedRevision: 4 });
  });

  it.each([
    { name: 'missing revision', value: { hospitalId, recordId } },
    { name: 'negative revision', value: { hospitalId, recordId, expectedRevision: -1 } },
    { name: 'fractional revision', value: { hospitalId, recordId, expectedRevision: 1.5 } },
    {
      name: 'unsafe revision',
      value: { hospitalId, recordId, expectedRevision: Number.MAX_SAFE_INTEGER + 1 },
    },
    { name: 'invalid ID', value: { hospitalId, recordId: 'room-1', expectedRevision: 0 } },
    { name: 'extra field', value: { hospitalId, recordId, expectedRevision: 0, force: true } },
  ])('rejects $name', ({ value }) => {
    expect(staffDeletionTargetSchema.safeParse(value).success).toBe(false);
  });
});

describe('staffDeletionDatabaseOutcomeSchema', () => {
  it('accepts a deletion', () => {
    expect(staffDeletionDatabaseOutcomeSchema.parse({ status: 'deleted' })).toEqual({
      status: 'deleted',
    });
  });

  it('converts usage names and keeps every count', () => {
    expect(
      staffDeletionDatabaseOutcomeSchema.parse({
        status: 'in-use',
        usage: { tests: 4, notices: 0, broker_reports: 1, checklist_items: 2 },
      }),
    ).toEqual({
      status: 'in-use',
      usage: { tests: 4, notices: 0, brokerReports: 1, checklistItems: 2 },
    });
  });

  it.each([
    { name: 'no usage', value: { status: 'in-use', usage: { tests: 0 } } },
    { name: 'unknown usage', value: { status: 'in-use', usage: { patients: 1 } } },
    { name: 'negative count', value: { status: 'in-use', usage: { tests: -1 } } },
    { name: 'unknown status', value: { status: 'archived' } },
    { name: 'deletion with usage', value: { status: 'deleted', usage: { tests: 1 } } },
  ])('rejects $name', ({ value }) => {
    expect(staffDeletionDatabaseOutcomeSchema.safeParse(value).success).toBe(false);
  });
});

describe('staffDeletionResponseSchema', () => {
  it('accepts both outcomes', () => {
    expect(staffDeletionResponseSchema.parse({ data: { status: 'deleted' } })).toEqual({
      data: { status: 'deleted' },
    });
    expect(
      staffDeletionResponseSchema.parse({
        data: { status: 'in-use', usage: { brokerReports: 2, rooms: 0 } },
      }),
    ).toEqual({ data: { status: 'in-use', usage: { brokerReports: 2, rooms: 0 } } });
  });

  it('rejects database usage names and empty usage', () => {
    expect(
      staffDeletionResponseSchema.safeParse({
        data: { status: 'in-use', usage: { broker_reports: 2 } },
      }).success,
    ).toBe(false);
    expect(
      staffDeletionResponseSchema.safeParse({ data: { status: 'in-use', usage: {} } }).success,
    ).toBe(false);
  });
});
