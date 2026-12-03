import { z } from 'zod';

import { timestampMicroseconds } from '@/features/staff-notices/utils/notice-time';
import { reportsConfig } from '@/shared/config/reports';

export const reportStatuses = ['new', 'reviewed', 'closed'] as const;

const uuidSchema = z.uuid().transform((value) => value.toLowerCase());

const revisionSchema = z.int().min(0).max(Number.MAX_SAFE_INTEGER);

const statusSchema = z.enum(reportStatuses);

const timestampSchema = z.iso
  .datetime({ offset: true })
  .refine((value) => timestampMicroseconds(value) !== null, {
    message: 'Timestamps may have at most microsecond precision.',
  });

export const staffReportsQuerySchema = z.strictObject({
  hospitalId: uuidSchema,
  status: statusSchema,
  before: z
    .strictObject({
      createdAt: timestampSchema,
      reportId: uuidSchema,
    })
    .nullable(),
});

export const staffReportSchema = z
  .strictObject({
    report_id: uuidSchema,
    room_id: uuidSchema.nullable(),
    room_name_bn: z.string().min(1).nullable(),
    room_name_en: z.string().min(1).nullable(),
    room_number: z.string().min(1).nullable(),
    place: z.enum(reportsConfig.places).nullable(),
    category: z.enum(reportsConfig.categories),
    status: statusSchema,
    created_at: timestampSchema,
    revision: revisionSchema,
  })
  .refine(
    (report) =>
      [report.room_name_bn, report.room_name_en, report.room_number].every(
        (value) => (value === null) === (report.room_id === null),
      ),
    { message: 'Room details must be present exactly when a room is selected.' },
  )
  .refine((report) => report.room_id === null || report.place === null, {
    message: 'A report names either a room or a place.',
  });

const countSchema = z.int().min(0).max(Number.MAX_SAFE_INTEGER);

export const staffReportsResponseSchema = z.strictObject({
  user_id: uuidSchema,
  hospital_id: uuidSchema,
  reports: z.array(staffReportSchema),
  has_more: z.boolean(),
  counts: z.strictObject({
    new: countSchema,
    reviewed: countSchema,
    closed: countSchema,
  }),
});

export const staffReportChangeSchema = z.strictObject({
  hospitalId: uuidSchema,
  reportId: uuidSchema,
  status: statusSchema,
  expectedRevision: revisionSchema,
});

export const savedStaffReportSchema = z.strictObject({
  report_id: uuidSchema,
  hospital_id: uuidSchema,
  status: statusSchema,
  revision: revisionSchema,
});
