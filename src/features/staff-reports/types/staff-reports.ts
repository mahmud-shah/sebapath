import type { z } from 'zod';

import type {
  reportStatuses,
  savedStaffReportSchema,
  staffReportChangeSchema,
  staffReportSchema,
  staffReportsQuerySchema,
  staffReportsResponseSchema,
} from '../utils/staff-report.schema';

export type ReportStatus = (typeof reportStatuses)[number];
export type StaffReport = z.infer<typeof staffReportSchema>;
export type StaffReportsQuery = z.infer<typeof staffReportsQuerySchema>;
export type StaffReportsData = z.infer<typeof staffReportsResponseSchema>;
export type StaffReportChange = z.infer<typeof staffReportChangeSchema>;
export type SavedStaffReport = z.infer<typeof savedStaffReportSchema>;

export type StaffReportsResult =
  | Readonly<{ status: 'resolved'; data: StaffReportsData }>
  | Readonly<{
      status:
        | 'invalid'
        | 'signed-out'
        | 'mfa-required'
        | 'account-unavailable'
        | 'forbidden'
        | 'hospital-not-found'
        | 'unavailable';
    }>;

export type StaffReportChangeResult =
  | Readonly<{ status: 'saved'; data: SavedStaffReport }>
  | Readonly<{
      status:
        | 'invalid'
        | 'signed-out'
        | 'mfa-required'
        | 'account-unavailable'
        | 'forbidden'
        | 'conflict'
        | 'report-not-found'
        | 'revision-limit'
        | 'unavailable'
        | 'outcome-unknown';
    }>;
