import { describe, expect, it } from 'vitest';

import {
  savedStaffReportSchema,
  staffReportChangeSchema,
  staffReportSchema,
  staffReportsQuerySchema,
  staffReportsResponseSchema,
} from './staff-report.schema';

const hospitalId = '10000000-0000-4000-8000-00000000000a';
const reportId = '30000000-0000-4000-8000-00000000000a';
const roomId = '40000000-0000-4000-8000-00000000000a';

const report = {
  report_id: reportId,
  room_id: roomId,
  room_name_bn: 'এক্স-রে কক্ষ',
  room_name_en: 'X-ray room',
  room_number: '101',
  place: null,
  category: 'overcharging',
  status: 'new',
  created_at: '2026-11-27T04:15:00.123456+00:00',
  revision: 0,
};

const roomless = {
  ...report,
  room_id: null,
  room_name_bn: null,
  room_name_en: null,
  room_number: null,
  place: null,
};

describe('staffReportsQuerySchema', () => {
  it('normalizes IDs in the first page query', () => {
    expect(
      staffReportsQuerySchema.parse({
        hospitalId: hospitalId.toUpperCase(),
        status: 'new',
        before: null,
      }),
    ).toEqual({ hospitalId, status: 'new', before: null });
  });

  it('accepts a cursor with microsecond precision', () => {
    expect(
      staffReportsQuerySchema.parse({
        hospitalId,
        status: 'closed',
        before: { createdAt: report.created_at, reportId: reportId.toUpperCase() },
      }),
    ).toEqual({
      hospitalId,
      status: 'closed',
      before: { createdAt: report.created_at, reportId },
    });
  });

  it.each([
    { name: 'missing status', value: { hospitalId, before: null } },
    { name: 'unknown status', value: { hospitalId, status: 'open', before: null } },
    { name: 'null status', value: { hospitalId, status: null, before: null } },
    { name: 'missing cursor', value: { hospitalId, status: 'new' } },
    { name: 'invalid hospital', value: { hospitalId: 'x', status: 'new', before: null } },
    {
      name: 'cursor without an ID',
      value: { hospitalId, status: 'new', before: { createdAt: report.created_at } },
    },
    {
      name: 'cursor without an offset',
      value: {
        hospitalId,
        status: 'new',
        before: { createdAt: '2026-11-27T04:15:00', reportId },
      },
    },
    {
      name: 'cursor finer than a microsecond',
      value: {
        hospitalId,
        status: 'new',
        before: { createdAt: '2026-11-27T04:15:00.1234567+00:00', reportId },
      },
    },
    { name: 'extra field', value: { hospitalId, status: 'new', before: null, limit: 5 } },
  ])('rejects a query with $name', ({ value }) => {
    expect(staffReportsQuerySchema.safeParse(value).success).toBe(false);
  });
});

describe('staffReportSchema', () => {
  it('accepts a report with a room', () => {
    expect(staffReportSchema.parse(report)).toEqual(report);
  });

  it('accepts a report without a room', () => {
    expect(staffReportSchema.parse(roomless)).toEqual(roomless);
  });

  it('accepts a report with a place', () => {
    const atGate = { ...roomless, place: 'main_gate' };

    expect(staffReportSchema.parse(atGate)).toEqual(atGate);
  });

  it.each([
    { name: 'room ID without details', value: { ...roomless, room_id: roomId } },
    { name: 'Bangla room name without a room', value: { ...roomless, room_name_bn: 'কক্ষ' } },
    { name: 'English room name without a room', value: { ...roomless, room_name_en: 'Room' } },
    { name: 'room number without a room', value: { ...roomless, room_number: '1' } },
    { name: 'empty room number', value: { ...report, room_number: '' } },
    { name: 'room and place', value: { ...report, place: 'main_gate' } },
    { name: 'unknown place', value: { ...roomless, place: 'canteen' } },
    {
      name: 'missing place',
      value: Object.fromEntries(Object.entries(roomless).filter(([key]) => key !== 'place')),
    },
    { name: 'unknown category', value: { ...report, category: 'other' } },
    { name: 'unknown status', value: { ...report, status: 'open' } },
    { name: 'negative revision', value: { ...report, revision: -1 } },
    { name: 'unsafe revision', value: { ...report, revision: Number.MAX_SAFE_INTEGER + 1 } },
    { name: 'extra field', value: { ...report, hospital_id: hospitalId } },
  ])('rejects a report with $name', ({ value }) => {
    expect(staffReportSchema.safeParse(value).success).toBe(false);
  });
});

describe('staffReportsResponseSchema', () => {
  const response = {
    user_id: '98000000-0000-4000-8000-00000000000a',
    hospital_id: hospitalId,
    reports: [report],
    has_more: false,
    counts: { new: 1, reviewed: 0, closed: 4 },
  };

  it('accepts a page with counts', () => {
    expect(staffReportsResponseSchema.parse(response)).toEqual(response);
  });

  it.each([
    { name: 'missing count', value: { ...response, counts: { new: 1, reviewed: 0 } } },
    { name: 'negative count', value: { ...response, counts: { new: -1, reviewed: 0, closed: 0 } } },
    {
      name: 'fractional count',
      value: { ...response, counts: { new: 1.5, reviewed: 0, closed: 0 } },
    },
    { name: 'missing has_more', value: { ...response, has_more: undefined } },
  ])('rejects a response with $name', ({ value }) => {
    expect(staffReportsResponseSchema.safeParse(value).success).toBe(false);
  });
});

describe('staffReportChangeSchema', () => {
  it('normalizes IDs', () => {
    expect(
      staffReportChangeSchema.parse({
        hospitalId: hospitalId.toUpperCase(),
        reportId: reportId.toUpperCase(),
        status: 'reviewed',
        expectedRevision: 2,
      }),
    ).toEqual({ hospitalId, reportId, status: 'reviewed', expectedRevision: 2 });
  });

  it.each([
    {
      name: 'null revision',
      value: { hospitalId, reportId, status: 'new', expectedRevision: null },
    },
    {
      name: 'negative revision',
      value: { hospitalId, reportId, status: 'new', expectedRevision: -1 },
    },
    {
      name: 'unknown status',
      value: { hospitalId, reportId, status: 'done', expectedRevision: 0 },
    },
    { name: 'missing report', value: { hospitalId, status: 'new', expectedRevision: 0 } },
    {
      name: 'extra field',
      value: { hospitalId, reportId, status: 'new', expectedRevision: 0, note: 'x' },
    },
  ])('rejects a change with $name', ({ value }) => {
    expect(staffReportChangeSchema.safeParse(value).success).toBe(false);
  });
});

describe('savedStaffReportSchema', () => {
  it('normalizes saved IDs', () => {
    expect(
      savedStaffReportSchema.parse({
        report_id: reportId.toUpperCase(),
        hospital_id: hospitalId.toUpperCase(),
        status: 'closed',
        revision: 1,
      }),
    ).toEqual({ report_id: reportId, hospital_id: hospitalId, status: 'closed', revision: 1 });
  });
});
