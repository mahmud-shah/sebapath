import { z } from 'zod';

import { testDirectoryConfig } from '@/shared/config/test-directory';

export const testDirectoryQuerySchema = z.strictObject({
  page: z
    .string()
    .regex(/^[1-9]\d*$/)
    .transform(Number)
    .pipe(z.number().int().min(1).max(testDirectoryConfig.maxPage))
    .default(testDirectoryConfig.defaultPage),
  pageSize: z
    .string()
    .regex(/^[1-9]\d*$/)
    .transform(Number)
    .pipe(z.number().int().min(1).max(testDirectoryConfig.maxPageSize))
    .default(testDirectoryConfig.defaultPageSize),
});
