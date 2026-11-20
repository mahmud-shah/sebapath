import type { z } from 'zod';

import type { staffNoticeChangeSchema, staffNoticeSchema } from '../utils/staff-notice.schema';

export type StaffNoticeChange = z.infer<typeof staffNoticeChangeSchema>;

export type StaffNotice = z.infer<typeof staffNoticeSchema>;
