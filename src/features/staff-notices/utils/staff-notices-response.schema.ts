import { z } from 'zod';

import { staffNoticeSchema } from './staff-notice.schema';

const uuidSchema = z.uuid().transform((value) => value.toLowerCase());

export const staffNoticesQuerySchema = z.strictObject({
  hospitalId: uuidSchema,
});

export const staffNoticesResponseSchema = z
  .strictObject({
    user_id: uuidSchema,
    hospital_id: uuidSchema,
    notices: z.array(staffNoticeSchema),
  })
  .superRefine((value, context) => {
    const noticeIds = new Set<string>();

    value.notices.forEach((notice, index) => {
      if (notice.hospital_id !== value.hospital_id) {
        context.addIssue({
          code: 'custom',
          path: ['notices', index, 'hospital_id'],
          message: 'The notice must belong to the requested hospital.',
        });
      }

      if (noticeIds.has(notice.notice_id)) {
        context.addIssue({
          code: 'custom',
          path: ['notices', index, 'notice_id'],
          message: 'Notice IDs must be unique.',
        });
      }

      noticeIds.add(notice.notice_id);
    });
  });
