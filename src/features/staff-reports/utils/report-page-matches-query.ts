import { timestampMicroseconds } from '@/features/staff-notices/utils/notice-time';

import type { StaffReportsData, StaffReportsQuery } from '../types/staff-reports';

type Position = Readonly<{ createdAt: string; reportId: string }>;

function isBefore(item: Position, limit: Position): boolean {
  const itemTime = timestampMicroseconds(item.createdAt);
  const limitTime = timestampMicroseconds(limit.createdAt);

  if (itemTime === null || limitTime === null) {
    return false;
  }

  return itemTime < limitTime || (itemTime === limitTime && item.reportId < limit.reportId);
}

export function reportPageMatchesQuery(
  data: StaffReportsData,
  query: StaffReportsQuery,
  pageSize: number,
): boolean {
  if (data.reports.length > pageSize || (data.has_more && data.reports.length < pageSize)) {
    return false;
  }

  let previous: Position | null = query.before;

  for (const report of data.reports) {
    const position = { createdAt: report.created_at, reportId: report.report_id };

    if (report.status !== query.status || (previous !== null && !isBefore(position, previous))) {
      return false;
    }

    previous = position;
  }

  return true;
}
