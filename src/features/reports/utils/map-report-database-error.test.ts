import { describe, expect, it } from 'vitest';

import { mapReportDatabaseError } from './map-report-database-error';

describe('mapReportDatabaseError', () => {
  it.each([
    ['P0002', 'HOSPITAL_NOT_FOUND', 'HOSPITAL_NOT_FOUND'],
    ['22023', 'REPORT_ROOM_UNAVAILABLE', 'REPORT_ROOM_UNAVAILABLE'],
    ['P0001', 'REPORT_RATE_LIMITED', 'REPORT_RATE_LIMITED'],
    ['22023', 'INVALID_REPORT_CATEGORY', 'INVALID_REPORT_BODY'],
    ['22023', 'INVALID_REPORT_LOCATION', 'INVALID_REPORT_BODY'],
  ])('maps %s / %s to %s', (code, message, expected) => {
    expect(mapReportDatabaseError({ code, message })?.code).toBe(expected);
  });

  it.each([
    ['P0001', 'INVALID_REPORT_LOCATION'],
    ['P0001', 'INVALID_REPORT_CATEGORY'],
  ])('ignores %s / %s', (code, message) => {
    expect(mapReportDatabaseError({ code, message })).toBeNull();
  });

  it('does not expose an unrecognized database error', () => {
    expect(
      mapReportDatabaseError({
        code: 'P0001',
        message: 'Private database information',
      }),
    ).toBeNull();
  });
});
