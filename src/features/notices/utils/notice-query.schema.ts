import { z } from 'zod';

import { noticesConfig } from '@/shared/config/notices';

export const noticeQuerySchema = z.strictObject({
  page: z
    .string()
    .regex(/^[1-9]\d*$/)
    .transform(Number)
    .pipe(z.number().int().min(1).max(noticesConfig.maxPage))
    .default(noticesConfig.defaultPage),
  pageSize: z
    .string()
    .regex(/^[1-9]\d*$/)
    .transform(Number)
    .pipe(z.number().int().min(1).max(noticesConfig.maxPageSize))
    .default(noticesConfig.defaultPageSize),
});
