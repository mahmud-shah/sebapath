import type { SavedStaffReport, StaffReportChange } from '../types/staff-reports';

export function savedReportMatchesChange(
  saved: SavedStaffReport,
  change: StaffReportChange,
): boolean {
  const previous = change.expectedRevision;

  return (
    saved.report_id === change.reportId &&
    saved.hospital_id === change.hospitalId &&
    saved.status === change.status &&
    (saved.revision === previous ||
      (previous < Number.MAX_SAFE_INTEGER && saved.revision === previous + 1))
  );
}
