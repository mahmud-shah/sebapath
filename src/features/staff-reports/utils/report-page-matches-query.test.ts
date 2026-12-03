import { describe, expect, it } from 'vitest';

import type {
  ReportStatus,
  StaffReport,
  StaffReportsData,
  StaffReportsQuery,
} from '../types/staff-reports';
import { reportPageMatchesQuery } from './report-page-matches-query';

const hospitalId = '10000000-0000-4000-8000-00000000000a';

function report(reportId: string, createdAt: string, status: ReportStatus = 'new'): StaffReport {
  return {
    report_id: reportId,
    room_id: null,
    room_name_bn: null,
    room_name_en: null,
    room_number: null,
    place: null,
    category: 'overcharging',
    status,
    created_at: createdAt,
    revision: 0,
  };
}

function page(reports: StaffReport[], hasMore = false): StaffReportsData {
  return {
    user_id: '98000000-0000-4000-8000-00000000000a',
    hospital_id: hospitalId,
    reports,
    has_more: hasMore,
    counts: { new: reports.length, reviewed: 0, closed: 0 },
  };
}

const firstPage: StaffReportsQuery = { hospitalId, status: 'new', before: null };

const a = '30000000-0000-4000-8000-00000000000a';
const b = '30000000-0000-4000-8000-00000000000b';

describe('reportPageMatchesQuery', () => {
  it('accepts an empty page', () => {
    expect(reportPageMatchesQuery(page([]), firstPage, 2)).toBe(true);
  });

  it('accepts newest-first reports', () => {
    expect(
      reportPageMatchesQuery(
        page([
          report(a, '2026-11-27T05:00:00.000002+00:00'),
          report(b, '2026-11-27T05:00:00.000001+00:00'),
        ]),
        firstPage,
        2,
      ),
    ).toBe(true);
  });

  it('orders equal times by descending report ID', () => {
    const time = '2026-11-27T05:00:00+00:00';

    expect(reportPageMatchesQuery(page([report(b, time), report(a, time)]), firstPage, 2)).toBe(
      true,
    );
    expect(reportPageMatchesQuery(page([report(a, time), report(b, time)]), firstPage, 2)).toBe(
      false,
    );
  });

  it('compares instants rather than offsets', () => {
    expect(
      reportPageMatchesQuery(
        page([
          report(a, '2026-11-27T11:00:00+06:00'),
          report(b, '2026-11-27T04:59:59.999999+00:00'),
        ]),
        firstPage,
        2,
      ),
    ).toBe(true);
  });

  it('orders by instant when the text order differs', () => {
    expect(
      reportPageMatchesQuery(
        page([report(a, '2026-11-27T10:00:00+06:00'), report(b, '2026-11-27T05:00:00+00:00')]),
        firstPage,
        2,
      ),
    ).toBe(false);
  });

  it('rejects a cursor whose time cannot be read', () => {
    const query = { ...firstPage, before: { createdAt: 'not a time', reportId: b } };

    expect(reportPageMatchesQuery(page([report(a, '2026-11-27T05:00:00+00:00')]), query, 2)).toBe(
      false,
    );
  });

  it('rejects oldest-first reports', () => {
    expect(
      reportPageMatchesQuery(
        page([report(a, '2026-11-27T05:00:00+00:00'), report(b, '2026-11-27T06:00:00+00:00')]),
        firstPage,
        2,
      ),
    ).toBe(false);
  });

  it('rejects a repeated report', () => {
    const item = report(a, '2026-11-27T05:00:00+00:00');

    expect(reportPageMatchesQuery(page([item, item]), firstPage, 2)).toBe(false);
  });

  it('rejects a report with another status', () => {
    expect(
      reportPageMatchesQuery(
        page([report(a, '2026-11-27T05:00:00+00:00', 'closed')]),
        firstPage,
        2,
      ),
    ).toBe(false);
  });

  it('requires every report to come after the cursor', () => {
    const query = {
      ...firstPage,
      before: { createdAt: '2026-11-27T05:00:00+00:00', reportId: b },
    };

    expect(reportPageMatchesQuery(page([report(a, '2026-11-27T05:00:00+00:00')]), query, 2)).toBe(
      true,
    );
    expect(reportPageMatchesQuery(page([report(b, '2026-11-27T05:00:00+00:00')]), query, 2)).toBe(
      false,
    );
    expect(
      reportPageMatchesQuery(page([report(a, '2026-11-27T05:00:00.000001+00:00')]), query, 2),
    ).toBe(false);
  });

  it('rejects a page larger than the page size', () => {
    expect(
      reportPageMatchesQuery(
        page([report(b, '2026-11-27T05:00:01+00:00'), report(a, '2026-11-27T05:00:00+00:00')]),
        firstPage,
        1,
      ),
    ).toBe(false);
  });

  it('accepts more reports only after a full page', () => {
    const items = [report(a, '2026-11-27T05:00:00+00:00')];

    expect(reportPageMatchesQuery(page(items, true), firstPage, 1)).toBe(true);
    expect(reportPageMatchesQuery(page(items, true), firstPage, 2)).toBe(false);
  });
});
